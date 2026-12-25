-- Tables and functions for the AI agent. Only the server may use them, with the service role key.
-- Every rule that must hold under concurrent requests lives in a function, not in the app.

create table agent_quota (
  day date not null,
  key text not null,
  used int not null default 0,
  primary key (day, key)
);

create table agent_lease (
  key text primary key,
  id text not null,
  expires_at timestamptz not null
);

create table agent_metric (
  day date not null,
  name text not null,
  value bigint not null default 0,
  primary key (day, name)
);

create table agent_run (
  id uuid primary key,
  owner text not null,
  -- Each example business has a budget of its own.
  scenario text not null,
  created_at timestamptz not null,
  data jsonb not null,
  cost bigint not null default 0,
  month_limit bigint not null default 0,
  token_hash text,
  approval_status text check (approval_status in ('pending_approval', 'approved', 'rejected', 'superseded', 'reverted')),
  expires_at timestamptz,
  decided_at timestamptz
);
create index agent_run_owner on agent_run (owner, scenario, decided_at);

-- Supplier offers found on the web, shared by everybody.
create table agent_cache (
  key text primary key,
  value jsonb not null,
  saved_at timestamptz not null
);

-- Orders, catalog versions, and history of one visitor in one example business. See src/lib/server/world.ts.
create table agent_world (
  owner text not null,
  scenario text not null,
  version int not null,
  data jsonb not null,
  updated_at timestamptz not null,
  primary key (owner, scenario)
);

-- No policies on purpose: without one, RLS refuses everybody except the service role.
alter table agent_quota enable row level security;
alter table agent_lease enable row level security;
alter table agent_metric enable row level security;
alter table agent_run enable row level security;
alter table agent_cache enable row level security;
alter table agent_world enable row level security;

-- Takes one from every quota, or from none.
create function agent_take_quota(
  p_day date, p_now timestamptz, p_keys text[], p_limits int[],
  p_lease_key text, p_lease_id text, p_lease_seconds int
) returns jsonb language plpgsql set search_path = public as $$
declare
  v_used int;
  v_all int[] := '{}';
begin
  perform pg_advisory_xact_lock(hashtext('agent_quota'));
  delete from agent_quota where day < p_day - 2;
  delete from agent_lease where expires_at <= p_now;

  if p_lease_key is not null and exists (select 1 from agent_lease where key = p_lease_key) then
    return jsonb_build_object('ok', false, 'reason', 'busy');
  end if;

  for i in 1 .. cardinality(p_keys) loop
    select used into v_used from agent_quota where day = p_day and key = p_keys[i];
    v_used := coalesce(v_used, 0);
    if v_used >= p_limits[i] then
      return jsonb_build_object('ok', false, 'reason', 'limit', 'key', p_keys[i]);
    end if;
    v_all := v_all || (v_used + 1);
  end loop;

  insert into agent_quota (day, key, used)
    select p_day, k, 1 from unnest(p_keys) as k
    on conflict (day, key) do update set used = agent_quota.used + 1;
  if p_lease_key is not null then
    insert into agent_lease (key, id, expires_at)
      values (p_lease_key, p_lease_id, p_now + make_interval(secs => p_lease_seconds));
  end if;
  return jsonb_build_object('ok', true, 'used', to_jsonb(v_all));
end $$;

create function agent_release_lease(p_key text, p_id text) returns jsonb
language sql set search_path = public as $$
  delete from agent_lease where key = p_key and id = p_id;
  select 'null'::jsonb;
$$;

create function agent_read_quota(p_day date, p_keys text[]) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(coalesce(q.used, 0) order by k.n), '[]')
  from unnest(p_keys) with ordinality as k(key, n)
  left join agent_quota q on q.day = p_day and q.key = k.key;
$$;

create function agent_save_run(
  p_id uuid, p_owner text, p_now timestamptz, p_data jsonb, p_cost bigint, p_month_limit bigint,
  p_token_hash text, p_expires_at timestamptz
) returns jsonb language sql set search_path = public as $$
  -- Longer than any month, or the monthly budget would forget its first days.
  delete from agent_run where created_at < p_now - interval '40 days';
  insert into agent_run (id, owner, scenario, created_at, data, cost, month_limit, token_hash, approval_status, expires_at)
    values (p_id, p_owner, p_data ->> 'scenarioId', p_now, p_data, p_cost, p_month_limit, p_token_hash,
            case when p_token_hash is null then null else 'pending_approval' end, p_expires_at);
  select 'null'::jsonb;
$$;

create function agent_get_run(p_id uuid, p_owner text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce((
    select jsonb_build_object('data', data, 'status', approval_status, 'expires_at', expires_at)
    from agent_run where id = p_id and owner = p_owner
  ), 'null'::jsonb);
$$;

-- Money already approved this calendar month, in Jakarta time.
create function agent_month_spend(p_owner text, p_scenario text, p_now timestamptz) returns jsonb
language sql stable set search_path = public as $$
  select to_jsonb(coalesce(sum(cost), 0)) from agent_run
  where owner = p_owner and scenario = p_scenario and approval_status = 'approved'
    and date_trunc('month', decided_at at time zone 'Asia/Jakarta') = date_trunc('month', p_now at time zone 'Asia/Jakarta');
$$;

-- One decision per proposal. The budget is checked again here, because two proposals can wait at once.
create function agent_decide(
  p_id uuid, p_owner text, p_token_hash text, p_now timestamptz, p_approve boolean
) returns jsonb language plpgsql set search_path = public as $$
declare
  v_run agent_run;
begin
  perform pg_advisory_xact_lock(hashtext('agent_decide'), hashtext(p_owner));
  select * into v_run from agent_run where id = p_id and owner = p_owner for update;
  if not found or v_run.approval_status is null then return '"not_found"'; end if;
  if v_run.token_hash is distinct from p_token_hash then return '"wrong_token"'; end if;
  if v_run.approval_status <> 'pending_approval' then return '"already_decided"'; end if;
  if v_run.expires_at <= p_now then return '"expired"'; end if;
  if p_approve and v_run.cost > 0
    and (agent_month_spend(p_owner, v_run.scenario, p_now) #>> '{}')::numeric + v_run.cost > v_run.month_limit then
    return '"over_budget"';
  end if;
  update agent_run
    set approval_status = case when p_approve then 'approved' else 'rejected' end, decided_at = p_now
    where id = p_id;
  return to_jsonb(case when p_approve then 'approved' else 'rejected' end);
end $$;

-- A changed assumption makes the waiting proposal invalid. False means it was already approved.
create function agent_supersede(p_id uuid, p_owner text) returns jsonb
language plpgsql set search_path = public as $$
declare
  v_status text;
begin
  perform pg_advisory_xact_lock(hashtext('agent_decide'), hashtext(p_owner));
  select approval_status into v_status from agent_run where id = p_id and owner = p_owner for update;
  if v_status in ('approved', 'reverted') then return 'false'; end if;
  update agent_run set approval_status = 'superseded'
    where id = p_id and owner = p_owner and approval_status = 'pending_approval';
  return 'true';
end $$;

-- The price moved after the approval, so that approval no longer counts. Without a new token the run is dropped.
create function agent_reopen(
  p_id uuid, p_owner text, p_data jsonb, p_cost bigint, p_token_hash text, p_expires_at timestamptz
) returns jsonb language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('agent_decide'), hashtext(p_owner));
  update agent_run set data = p_data, cost = p_cost, token_hash = p_token_hash, decided_at = null,
      expires_at = coalesce(p_expires_at, expires_at),
      approval_status = case when p_token_hash is null then 'superseded' else 'pending_approval' end
    where id = p_id and owner = p_owner and approval_status = 'approved';
  return to_jsonb(found);
end $$;

create function agent_mark_reverted(p_id uuid, p_owner text) returns jsonb
language sql set search_path = public as $$
  update agent_run set approval_status = 'reverted' where id = p_id and owner = p_owner and approval_status = 'approved';
  select 'null'::jsonb;
$$;

-- Resets the demo. Quotas live in another table on purpose, so a reset gives no extra tries.
create function agent_clear_runs(p_owner text, p_scenario text) returns jsonb
language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('agent_decide'), hashtext(p_owner));
  delete from agent_run where owner = p_owner and scenario = p_scenario;
  return 'null'::jsonb;
end $$;

create function agent_world_get(p_owner text, p_scenario text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce((
    select jsonb_build_object('version', version, 'world', data) from agent_world where owner = p_owner and scenario = p_scenario
  ), 'null'::jsonb);
$$;

-- Saves only on top of the version the caller has read. False means somebody else was faster.
create function agent_world_put(p_owner text, p_scenario text, p_version int, p_data jsonb, p_now timestamptz) returns jsonb
language plpgsql set search_path = public as $$
begin
  delete from agent_world where updated_at < p_now - interval '40 days' and not (owner = p_owner and scenario = p_scenario);
  if p_version = 0 then
    insert into agent_world (owner, scenario, version, data, updated_at) values (p_owner, p_scenario, 1, p_data, p_now)
      on conflict do nothing;
  else
    update agent_world set version = version + 1, data = p_data, updated_at = p_now
      where owner = p_owner and scenario = p_scenario and version = p_version;
  end if;
  return to_jsonb(found);
end $$;

create function agent_add_metrics(p_day date, p_values jsonb) returns jsonb
language sql set search_path = public as $$
  insert into agent_metric (day, name, value)
    select p_day, key, value::bigint from jsonb_each_text(p_values) order by key
    on conflict (day, name) do update set value = agent_metric.value + excluded.value;
  select 'null'::jsonb;
$$;

create function agent_read_metrics(p_day date) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_object_agg(name, value), '{}') from agent_metric where day = p_day;
$$;

create function agent_cache_get(p_key text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce((select value from agent_cache where key = p_key), 'null'::jsonb);
$$;

create function agent_cache_put(p_key text, p_data jsonb, p_now timestamptz) returns jsonb
language sql set search_path = public as $$
  delete from agent_cache where saved_at < p_now - interval '30 days';
  insert into agent_cache (key, value, saved_at) values (p_key, p_data, p_now)
    on conflict (key) do update set value = excluded.value, saved_at = excluded.saved_at;
  select 'null'::jsonb;
$$;

-- Supabase lets anon and authenticated call new functions through its API unless told otherwise.
do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'agent\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke all on agent_quota, agent_lease, agent_metric, agent_run, agent_cache, agent_world from anon, authenticated;
grant all on agent_quota, agent_lease, agent_metric, agent_run, agent_cache, agent_world to service_role;
