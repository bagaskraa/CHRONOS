-- Businesses that an owner uploaded. The data is compressed JSON, because the raw sales take megabytes.
create table agent_upload (
  owner text not null,
  id text not null,
  info jsonb not null,
  data jsonb not null,
  updated_at timestamptz not null,
  primary key (owner, id)
);
-- No policies on purpose: without one, RLS refuses everybody except the service role.
alter table agent_upload enable row level security;

-- Replaces the data of a known id, or adds a new one. False means the owner already has the most that is allowed.
create function agent_upload_put(p_owner text, p_id text, p_data jsonb, p_max int, p_now timestamptz) returns jsonb
language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('agent_upload'), hashtext(p_owner));
  delete from agent_upload where updated_at < p_now - interval '40 days';
  if (select count(*) from agent_upload where owner = p_owner and id <> p_id) >= p_max then return 'false'; end if;
  insert into agent_upload (owner, id, info, data, updated_at) values (p_owner, p_id, p_data -> 'info', p_data -> 'dataset', p_now)
    on conflict (owner, id) do update set info = excluded.info, data = excluded.data, updated_at = excluded.updated_at;
  return 'true';
end $$;

create function agent_upload_get(p_owner text, p_id text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce((select jsonb_build_object('info', info, 'dataset', data) from agent_upload where owner = p_owner and id = p_id), 'null'::jsonb);
$$;

create function agent_upload_list(p_owner text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'info', info) order by updated_at desc), '[]') from agent_upload where owner = p_owner;
$$;

create function agent_upload_delete(p_owner text, p_id text) returns jsonb
language sql set search_path = public as $$
  delete from agent_upload where owner = p_owner and id = p_id;
  select 'null'::jsonb;
$$;

-- Supabase lets anon and authenticated call new functions through its API unless told otherwise.
do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'agent\_upload\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke all on agent_upload from anon, authenticated;
grant all on agent_upload to service_role;
