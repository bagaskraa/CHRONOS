// Integration check against a disposable local Docker database. Never reads .env.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

const context = ["--context", "desktop-linux"];
const docker = (...args) => execFileSync("docker", [...context, ...args], { encoding: "utf8", windowsHide: true, timeout: 30000 }).trim();
assert.match(docker("context", "inspect", "desktop-linux", "--format", "{{.Endpoints.docker.Host}}"), /^(npipe|unix):/);
const id = docker("run", "--pull=never", "--rm", "-d", "--network=none", "-e", "POSTGRES_PASSWORD=" + randomUUID(), "postgres:16-alpine");
const psql = [...context, "exec", "-i", id, "psql", "-U", "postgres", "-XqAt", "-v", "ON_ERROR_STOP=1"];
const sql = (query) => execFileSync("docker", psql, { input: query, encoding: "utf8", windowsHide: true, timeout: 20000 }).trim();
function session() {
  const child = spawn("docker", psql, { windowsHide: true, timeout: 25000 });
  let stdout = "";
  child.stdout.on("data", chunk => { stdout += chunk; });
  child.stderr.pipe(process.stderr);
  const done = new Promise(resolve => child.on("close", code => resolve({ code, result: stdout.trim() })));
  return { input: child.stdin, done, output: () => stdout.trim() };
}
async function until(check) {
  for (let n = 0; n < 50; n++) {
    if (check()) return;
    await wait(120);
  }
  throw Error("Timed out waiting for PostgreSQL");
}

try {
  await until(() => docker("exec", id, "sh", "-c", "pg_isready -h 127.0.0.1 -U postgres -q && echo ready || echo waiting") === "ready");
  const dir = "supabase/migrations";
  const files = readdirSync(dir).filter(f => f.endsWith(".sql")).sort();
  sql("create role anon; create role authenticated; create role service_role bypassrls;");
  for (const f of files) sql("begin;\n" + readFileSync(dir + "/" + f, "utf8") + "\ncommit;");
  console.log("Applied", files.length, "migrations");
  for (const replaceFirst of [true, false]) {
    const old = randomUUID(), next = randomUUID();
    const owner = "owner-" + old;
    const data = (key) => JSON.stringify({ id: key, owner, snapshotId: "snapshot", scenarioId: "S1", createdAt: new Date().toISOString() });
    sql(`set role service_role; select agent_save_run('${old}','${owner}',now(),'${data(old)}',40000,50000,'token',now()+interval '30 min');`);
    const replace = `select agent_replace_run('${old}','${owner}','${data(next)}',40000,50000,'new',now()+interval '30 min');`;
    const approve = `select agent_decide('${old}','${owner}','token',now(),true);`;
    const first = session();
    first.input.write("begin; set role service_role; " + (replaceFirst ? replace : approve) + "\n");
    await until(() => first.output().length > 0);
    const second = session();
    second.input.end("set application_name='chronos_waiter'; set role service_role; " + (replaceFirst ? approve : replace));
    await until(() => sql("select count(*) from pg_stat_activity where application_name='chronos_waiter' and wait_event_type='Lock'") === "1");
    first.input.end("commit;\n");
    const results = await Promise.all([first.done, second.done]);
    assert.deepEqual(results.map(r => r.code), [0, 0]);
    assert.deepEqual(results.map(r => JSON.parse(r.result)), replaceFirst ? [true, "already_decided"] : ["approved", false]);
    assert.equal(sql(`select count(*) from agent_run where owner='${owner}' and approval_status in ('approved','pending_approval')`), "1");
    console.log("PASS", replaceFirst ? "replace before approval" : "approval before replace");
  }
  sql(`insert into agent_outbox(owner,scenario,run_id,generation,idempotency_key,payload,status,next_attempt_at,created_at,updated_at)
       values ('demo','S1',gen_random_uuid(),0,'sample','{}','queued',now(),now(),now());`);
  const claim = holder => `set role service_role; select jsonb_array_length(agent_claim_jobs(now(),1,'${holder}',null));`;
  const worker = session();
  worker.input.write("begin; " + claim("first") + "\n");
  await until(() => worker.output() === "1");
  assert.equal(sql(claim("second")), "0");
  worker.input.end("commit;\n");
  assert.equal((await worker.done).code, 0);
  assert.equal(sql("select holder, attempts from agent_outbox"), "first|1");
  console.log("PASS simultaneous workers claim a single job once");
  sql("update agent_outbox set status='unknown',last_error='tidak_pasti',holder=null,lease_until=null,updated_at=now()");
  assert.equal(sql(claim("early")), "0");
  sql("update agent_outbox set updated_at=now()-interval '15 minutes'");
  assert.equal(sql("set role service_role; select agent_claim_jobs(now(),1,'review',null)->0->>'expired'"), "true");
  assert.equal(sql(claim("duplicate")), "0");
  assert.equal(sql("select holder, attempts from agent_outbox"), "review|1");
  console.log("PASS unresolved delivery claimed only for review, without a new attempt");
} finally {
  docker("rm", "-f", id);
}
