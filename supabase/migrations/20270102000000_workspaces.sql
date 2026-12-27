-- Rooms are indexed from saved runs. Resetting a shop removes its sessions
-- in the same transaction as the runs and approvals, including revisions.
-- Existing runs have no module. Their original IDs still open the full report.
create sequence agent_workspace_order;
alter table agent_run add column session_order bigint;
alter table agent_run alter column session_order set default nextval('agent_workspace_order');
create index agent_session_latest on agent_run
  (owner, scenario, (data->>'sessionId'), created_at desc, session_order desc)
  where data->>'module' is not null;

create function agent_sessions(p_owner text, p_scenario text) returns jsonb
language sql stable set search_path = public as $$
  with latest as (
    select distinct on (data->>'sessionId') id, data, created_at, session_order, approval_status, expires_at
    from agent_run
    where owner = p_owner and scenario = p_scenario
      and data->>'module' is not null and data->>'sessionId' is not null
    order by data->>'sessionId', created_at desc, session_order desc
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id, 'sessionId', r.data->>'sessionId', 'module', r.data->>'module',
      'title', r.data->>'goal', 'at', r.data->>'createdAt',
      'snapshot', coalesce(r.data->>'dataSnapshotId', r.data->>'snapshotId'),
      'tested', jsonb_array_length(r.data#>'{result,tested}') > 0,
      'proposalId', case when r.approval_status is not null then r.id else proposal.id end,
      'expiresAt', coalesce(r.expires_at, proposal.expires_at),
      'status', coalesce(r.approval_status, proposal.approval_status)
    ) || jsonb_strip_nulls(jsonb_build_object('sourceId', r.data->>'sourceId'))
    order by r.created_at desc, r.session_order desc
  ), '[]'::jsonb)
  from latest r left join agent_run proposal
    on proposal.id = (r.data#>>'{followUp,proposalId}')::uuid
    and proposal.owner = p_owner and proposal.scenario = p_scenario;
$$;

create table agent_profile (
  owner text not null,
  scenario text not null,
  data jsonb not null,
  selected bigint not null default nextval('agent_workspace_order'),
  primary key(owner, scenario)
);
alter table agent_profile enable row level security;
revoke all on agent_profile from public, anon, authenticated;
grant select, insert, update, delete on agent_profile to service_role;
revoke all on sequence agent_workspace_order from public, anon, authenticated;
grant usage on sequence agent_workspace_order to service_role;

create function agent_profile_get(p_owner text, p_scenario text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce((select data from agent_profile where owner = p_owner and scenario = p_scenario), '{}'::jsonb);
$$;

create function agent_profile_save(p_owner text, p_scenario text, p_patch jsonb) returns jsonb
language sql set search_path = public as $$
  insert into agent_profile(owner, scenario, data) values(p_owner, p_scenario, p_patch)
  on conflict(owner, scenario) do update
    set data = agent_profile.data || excluded.data, selected = excluded.selected
  returning data;
$$;

create function agent_last_scenario(p_owner text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce((select to_jsonb(scenario) from agent_profile where owner = p_owner order by selected desc limit 1), 'null'::jsonb);
$$;

-- Even a business with no runs may have preferences. Uploads can also expire.
create function agent_profile_clear() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from agent_profile where owner = old.owner and scenario = old.id;
  else
    delete from agent_profile where owner = new.owner and scenario = new.scenario;
  end if;
  return null;
end $$;
create trigger agent_reset_profile after insert on agent_audit_log
  for each row when (new.kind = 'reset') execute function agent_profile_clear();
create trigger agent_expired_profile after delete on agent_upload
  for each row execute function agent_profile_clear();

revoke all on function agent_sessions(text,text), agent_profile_get(text,text), agent_profile_save(text,text,jsonb),
  agent_last_scenario(text), agent_profile_clear() from public, anon, authenticated;
grant execute on function agent_sessions(text,text), agent_profile_get(text,text), agent_profile_save(text,text,jsonb),
  agent_last_scenario(text), agent_profile_clear() to service_role;
