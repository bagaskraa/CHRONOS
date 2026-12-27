-- Independent of run retention and demo resets. No free-text prompts, steps or credentials.
create table agent_audit_log (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  scenario text not null,
  generation int not null default 0,
  actor text not null default 'system',
  run_id uuid,
  occurred_at timestamptz not null default clock_timestamp(),
  kind text not null,
  snapshot_id text,
  version int not null default 0,
  parameters jsonb not null default '{}',
  outcome text not null
);
create index agent_audit_scope on agent_audit_log(owner, scenario, generation, occurred_at desc);
alter table agent_audit_log enable row level security;
revoke all on agent_audit_log from public, anon, authenticated, service_role;
grant insert, select on agent_audit_log to service_role;

-- A failed audit write must roll back the approval, including changes made by agent_reopen.
create function agent_audit_transition() returns trigger language plpgsql set search_path = public as $$
declare
  action jsonb := new.data#>'{result,proposal,action}';
begin
  if new.approval_status is null or new.approval_status = 'reverted'
     or (tg_op = 'UPDATE' and old.approval_status is not distinct from new.approval_status) then
    return new;
  end if;
  insert into agent_audit_log(owner, scenario, generation, actor, run_id, kind, snapshot_id, version, parameters, outcome)
  values (new.owner, new.scenario, coalesce((new.data->>'generation')::int, 0),
    case when new.approval_status in ('approved','rejected') then 'owner' else 'system' end,
    new.id, new.approval_status, new.data->>'snapshotId', coalesce((new.data->>'worldVersion')::int, 0),
    jsonb_build_object('schemaVersion', 1, 'rules', new.data->'rules', 'assumptions', new.data->'assumptions',
      'targetProfit', new.data->'targetProfit', 'action', action->'type', 'cost', new.cost)
      || jsonb_strip_nulls(jsonb_build_object(
        'supplierId', action->'supplierId', 'quantity', action->'quantity', 'unit', action->'unit',
        'quotedCost', action->'cost', 'shippingKnown', action->'shippingKnown',
        'promo', action->'promo', 'task', action->'task', 'days', action->'days')),
    new.approval_status);
  return new;
end $$;
create trigger agent_run_transition after insert or update of approval_status on agent_run
  for each row execute function agent_audit_transition();

create function agent_read_audit(p_owner text, p_scenario text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(a order by occurred_at desc), '[]') from (
    select * from agent_audit_log
    where owner = p_owner and scenario = p_scenario and generation = coalesce((
      select (data->>'generation')::int from agent_world where owner = p_owner and scenario = p_scenario
    ), 0)
    order by occurred_at desc limit 100
  ) a;
$$;

create function agent_revision_failed(p_owner text, p_id uuid) returns jsonb
language sql set search_path = public as $$
  insert into agent_audit_log(owner, scenario, generation, run_id, kind, snapshot_id, version, outcome)
  select owner, scenario, coalesce((data->>'generation')::int,0), id, 'revision_failed',
    data->>'snapshotId', coalesce((data->>'worldVersion')::int,0), 'revision_failed'
  from agent_run where owner = p_owner and id = p_id;
  select 'null'::jsonb;
$$;

create function agent_replace_run(p_old_id uuid, p_owner text, p_data jsonb, p_cost bigint,
  p_month_limit bigint, p_token_hash text, p_expires_at timestamptz)
returns jsonb language plpgsql set search_path = public as $$
declare
  prior agent_run;
  current_world agent_world;
  created timestamptz := (p_data->>'createdAt')::timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('agent_decide'), hashtext(p_owner));
  select * into prior from agent_run where owner = p_owner and id = p_old_id for update;
  if not found or prior.approval_status is distinct from 'pending_approval'
     or prior.expires_at <= created or p_token_hash is null or p_expires_at is null
     or p_data->>'owner' is distinct from prior.owner or p_data->>'scenarioId' is distinct from prior.scenario
     or p_data->>'snapshotId' is distinct from prior.data->>'snapshotId' then return 'false'; end if;
  select * into current_world from agent_world where owner = p_owner and scenario = prior.scenario for update;
  if coalesce((p_data->>'generation')::int,0) <> coalesce((current_world.data->>'generation')::int,0)
     or coalesce((prior.data->>'generation')::int,0) <> coalesce((p_data->>'generation')::int,0)
     or coalesce((p_data->>'worldVersion')::int,0) <> coalesce(current_world.version,0)
  then return 'false'; end if;
  if current_world.data->'quotes' ? p_old_id::text then
    update agent_world set version = version + 1, updated_at = clock_timestamp(),
      data = jsonb_set(data, array['quotes',p_data->>'id'], data->'quotes'->p_old_id::text)
      where owner = p_owner and scenario = prior.scenario;
    p_data := jsonb_set(p_data, '{worldVersion}', to_jsonb(current_world.version + 1));
  end if;
  update agent_run set approval_status = 'superseded' where id = p_old_id;
  insert into agent_run(id, owner, scenario, created_at, data, cost, month_limit, token_hash, approval_status, expires_at)
    values ((p_data->>'id')::uuid, p_owner, prior.scenario, created, p_data, p_cost, p_month_limit,
      p_token_hash, 'pending_approval', p_expires_at);
  return 'true';
end $$;

revoke all on function agent_audit_transition(), agent_read_audit(text,text), agent_revision_failed(text,uuid),
  agent_replace_run(uuid,text,jsonb,bigint,bigint,text,timestamptz) from public, anon, authenticated;
grant execute on function agent_audit_transition(), agent_read_audit(text,text), agent_revision_failed(text,uuid),
  agent_replace_run(uuid,text,jsonb,bigint,bigint,text,timestamptz) to service_role;

create function agent_check_generation() returns trigger language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('agent_decide'), hashtext(new.owner));
  if coalesce((new.data->>'generation')::int, 0) <> coalesce((
    select (data->>'generation')::int from agent_world where owner = new.owner and scenario = new.scenario
  ), 0) then raise exception 'Stale demo generation'; end if;
  return new;
end $$;
create trigger agent_run_generation before insert on agent_run for each row execute function agent_check_generation();
revoke all on function agent_check_generation() from public, anon, authenticated;
grant execute on function agent_check_generation() to service_role;
