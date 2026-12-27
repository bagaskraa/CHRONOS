-- Only the escalation path may claim an unresolved delivery. Mark it expired
-- so even a worker from the previous release cannot send it again.
create index agent_unresolved on agent_outbox(updated_at) where status = 'unknown';

create or replace function agent_claim_jobs(p_now timestamptz,p_limit int,p_holder text,p_run uuid)
returns jsonb language sql set search_path = public as $$
  with ready as (
    select run_id, status <> 'queued' as expired from agent_outbox
    where (p_run is null or run_id=p_run) and (
      (status='queued' and next_attempt_at<=p_now) or
      (status='sending' and lease_until<=p_now) or
      (status='unknown' and updated_at<=p_now-interval '15 minutes')
    )
    order by next_attempt_at limit p_limit for update skip locked
  ), claimed as (
    update agent_outbox j set status='sending', holder=p_holder, lease_until=p_now+interval '60 seconds',
      attempts=attempts+case when expired then 0 else 1 end
    from ready where j.run_id=ready.run_id returning j.*,ready.expired
  ) select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from claimed c
$$;

revoke execute on function agent_claim_jobs from public, anon, authenticated;
grant execute on function agent_claim_jobs to service_role;
