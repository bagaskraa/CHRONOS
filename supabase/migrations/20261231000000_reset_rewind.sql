-- A normal CAS cannot move a scenario into another demo generation.
create or replace function agent_world_put(p_owner text, p_scenario text, p_version int, p_data jsonb, p_now timestamptz) returns jsonb
language plpgsql set search_path = public as $$
begin
  if p_version = 0 then
    if coalesce((p_data->>'generation')::int,0) <> 0 then return 'false'; end if;
    insert into agent_world(owner,scenario,version,data,updated_at) values(p_owner,p_scenario,1,p_data,p_now)
      on conflict do nothing;
  else
    update agent_world set version=version+1, data=p_data, updated_at=p_now
      where owner=p_owner and scenario=p_scenario and version=p_version
      and coalesce((data->>'generation')::int,0)=coalesce((p_data->>'generation')::int,0);
  end if;
  return to_jsonb(found);
end $$;

-- Lock jobs before deciding whether cancellation is still safe.
create function agent_cancel_pending(p_owner text,p_scenario text,p_id uuid) returns boolean
language plpgsql set search_path = public as $$
begin
  perform 1 from agent_outbox where owner=p_owner and scenario=p_scenario
    and (p_id is null or run_id=p_id) order by run_id for update;
  if exists (select 1 from agent_outbox where owner=p_owner and scenario=p_scenario
    and (p_id is null or run_id=p_id) and status in ('sending','unknown')) then return false; end if;
  update agent_outbox set status='cancelled', holder=null, lease_until=null
    where owner=p_owner and scenario=p_scenario and (p_id is null or run_id=p_id) and status in ('queued','held');
  return true;
end $$;

create function agent_reset_scenario(p_owner text,p_scenario text,p_version int,p_now timestamptz,p_data jsonb)
returns jsonb language plpgsql set search_path = public as $$
declare
  w agent_world;
  gen int;
begin
  perform pg_advisory_xact_lock(hashtext('agent_decide'),hashtext(p_owner));
  select * into w from agent_world where owner=p_owner and scenario=p_scenario for update;
  if coalesce(w.version,0) <> p_version then return '"conflict"'; end if;
  gen := coalesce((w.data->>'generation')::int,0);
  if exists(select 1 from jsonb_array_elements(w.data->'executions') e where (e->>'heldUntil')::timestamptz > p_now)
    then return '"busy"'; end if;
  if not agent_cancel_pending(p_owner,p_scenario,null) then return '"busy"'; end if;
  insert into agent_world(owner,scenario,version,data,updated_at)
    values(p_owner,p_scenario,p_version+1,p_data || jsonb_build_object('generation',gen+1),p_now)
    on conflict(owner,scenario) do update set version=excluded.version,data=excluded.data,updated_at=p_now
    where agent_world.version=p_version;
  if not found then raise serialization_failure; end if;
  insert into agent_audit_log(owner,scenario,generation,actor,kind,version,outcome)
    values(p_owner,p_scenario,gen,'owner','reset',p_version+1,'ok');
  delete from agent_run where owner=p_owner and scenario=p_scenario;
  return '"ok"';
end $$;

create function agent_commit_undo(p_owner text,p_scenario text,p_id uuid,p_version int,p_data jsonb,p_token_hash text,p_now timestamptz)
returns jsonb language plpgsql set search_path = public as $$
declare
  r agent_run;
  w agent_world;
  gen int;
begin
  perform pg_advisory_xact_lock(hashtext('agent_decide'),hashtext(p_owner));
  select * into r from agent_run where owner=p_owner and scenario=p_scenario and id=p_id and approval_status='approved' for update;
  if not found then return '"conflict"'; end if;
  select * into w from agent_world where owner=p_owner and scenario=p_scenario and version=p_version for update;
  if not found then return '"conflict"'; end if;
  gen := coalesce((w.data->>'generation')::int,0);
  if coalesce((p_data->>'generation')::int,0) <> gen or coalesce((r.data->>'generation')::int,0) <> gen
    or not exists(select 1 from jsonb_array_elements(w.data->'executions') e
      where e->>'runId'=p_id::text and e#>>'{undo,tokenHash}'=p_token_hash and (e#>>'{undo,expiresAt}')::timestamptz > p_now)
    or not exists(select 1 from jsonb_array_elements(p_data->'executions') e
      where e->>'runId'=p_id::text and e->>'status'='reverted')
    then return '"conflict"'; end if;
  if not agent_cancel_pending(p_owner,p_scenario,p_id) then return '"busy"'; end if;
  update agent_world set data=p_data,version=version+1,updated_at=p_now where owner=p_owner and scenario=p_scenario;
  update agent_run set approval_status='reverted' where id=p_id;
  insert into agent_audit_log(owner,scenario,generation,actor,kind,run_id,snapshot_id,version,outcome)
    values(p_owner,p_scenario,gen,'owner','reverted',p_id,r.data->>'snapshotId',p_version+1,'reverted');
  return '"ok"';
end $$;

revoke all on function agent_cancel_pending(text,text,uuid), agent_reset_scenario(text,text,int,timestamptz,jsonb),
  agent_commit_undo(text,text,uuid,int,jsonb,text,timestamptz) from public,anon,authenticated;
grant execute on function agent_cancel_pending(text,text,uuid), agent_reset_scenario(text,text,int,timestamptz,jsonb),
  agent_commit_undo(text,text,uuid,int,jsonb,text,timestamptz) to service_role;
