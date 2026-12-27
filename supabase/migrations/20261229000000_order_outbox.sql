create table agent_outbox (
  owner text not null,
  scenario text not null,
  run_id uuid not null unique,
  generation int not null,
  idempotency_key text not null,
  payload jsonb not null,
  status text not null check (status in ('queued','sending','sent','held','unknown','cancelled')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null,
  lease_until timestamptz,
  holder text,
  message_id text,
  last_error text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (owner, idempotency_key)
);
create index agent_ready on agent_outbox(next_attempt_at) where status = 'queued';
create index agent_expired on agent_outbox(lease_until) where status = 'sending';
alter table agent_outbox enable row level security;
revoke all on agent_outbox from anon, authenticated;
grant all on agent_outbox to service_role;

create function agent_commit_order(p_record jsonb, p_version int, p_world jsonb, p_key text, p_email jsonb)
returns jsonb language plpgsql set search_path = public as $$
declare
  r agent_run%rowtype;
  g int := coalesce((p_record->>'generation')::int, 0);
  t timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('agent_decide'),hashtext(p_record->>'owner'));
  select * into r from agent_run where id=(p_record->>'id')::uuid and owner=p_record->>'owner'
    and scenario=p_record->>'scenarioId' and approval_status='approved'
    and coalesce((data->>'generation')::int,0)=g
    and data->>'proposalHash'=p_record->>'proposalHash' for update;
  if not found then return '"conflict"'; end if;
  if exists(select from agent_outbox where owner=r.owner and run_id=r.id and idempotency_key=p_key) then return '"existing"'; end if;
  select (o->>'createdAt')::timestamptz into t from jsonb_array_elements(p_world->'orders') o where o->>'runId'=r.id::text;
  if t is null or coalesce((p_world->>'generation')::int,0) <> g then return '"conflict"'; end if;
  update agent_world set version=version+1,data=p_world,updated_at=t where owner=r.owner and scenario=r.scenario
    and version=p_version and coalesce((data->>'generation')::int,0)=g;
  if not found then return '"conflict"'; end if;
  insert into agent_outbox(owner,scenario,run_id,generation,idempotency_key,payload,status,next_attempt_at,created_at,updated_at)
    values(r.owner,r.scenario,r.id,g,p_key,p_email,'queued',t,t,t);
  insert into agent_audit_log(owner,scenario,generation,run_id,kind,snapshot_id,version,parameters,outcome)
    values(r.owner,r.scenario,g,r.id,'order',r.data->>'snapshotId',p_version+1,
      jsonb_build_object('action','pesan_sampel','cost',r.cost,'supplierId',r.data#>>'{result,proposal,action,supplierId}',
        'quantity',r.data#>'{result,proposal,action,quantity}','unit',r.data#>>'{result,proposal,action,unit}'),'created');
  return '"created"';
end $$;

create function agent_read_job(p_owner text,p_run uuid) returns jsonb language sql set search_path = public as $$
  select to_jsonb(j) from agent_outbox j where owner=p_owner and run_id=p_run
$$;

create function agent_claim_jobs(p_now timestamptz,p_limit int,p_holder text,p_run uuid)
returns jsonb language sql set search_path = public as $$
  with ready as (
    select run_id,status='sending' as expired from agent_outbox
    where (p_run is null or run_id=p_run) and
      ((status='queued' and next_attempt_at<=p_now) or (status='sending' and lease_until<=p_now))
    order by next_attempt_at limit p_limit for update skip locked
  ), claimed as (
    update agent_outbox j set status='sending', holder=p_holder, lease_until=p_now+interval '60 seconds',
      attempts=attempts+case when expired then 0 else 1 end
    from ready where j.run_id=ready.run_id returning j.*,ready.expired
  ) select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from claimed c
$$;

create function agent_finish_job(p_job jsonb,p_version int,p_world jsonb,p_holder text)
returns jsonb language plpgsql set search_path = public as $$
declare
  j agent_outbox%rowtype;
  t timestamptz := (p_job->>'updated_at')::timestamptz;
begin
  perform 1 from agent_world where owner=p_job->>'owner' and scenario=p_job->>'scenario' and version=p_version for update;
  if not found then return 'false'; end if;
  select * into j from agent_outbox where run_id=(p_job->>'run_id')::uuid and owner=p_job->>'owner' and scenario=p_job->>'scenario'
    and status <> 'cancelled' and ((p_holder is null and p_job->>'status'='sent') or holder=p_holder) for update;
  if not found then return 'false'; end if;
  update agent_world set data=p_world,version=version+1,updated_at=t where owner=j.owner and scenario=j.scenario;
  update agent_outbox set status=p_job->>'status', message_id=p_job->>'message_id', last_error=p_job->>'last_error',
    updated_at=t, next_attempt_at=(p_job->>'next_attempt_at')::timestamptz, holder=null, lease_until=null where run_id=j.run_id;
  return 'true';
end $$;

revoke execute on function agent_commit_order, agent_read_job, agent_claim_jobs, agent_finish_job from public, anon, authenticated;
grant execute on function agent_commit_order, agent_read_job, agent_claim_jobs, agent_finish_job to service_role;
