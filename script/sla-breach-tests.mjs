// Automatic SLA breach sweep tests.
// Run against a NEW disposable review database only:
//   REVIEW_TESTS_ALLOW=1 DATABASE_URL=... node --import tsx script/sla-breach-tests.mjs
// Set REVIEW_URL to also check the HTTP trigger and that the notification and
// the breached status are visible through the normal authenticated API.
import pg from 'pg';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import fs from 'node:fs';

const url = process.env.DATABASE_URL;
if (!url || !/review/.test(new URL(url).pathname) || process.env.REVIEW_TESTS_ALLOW !== '1') {
  throw new Error('Requires an explicitly allowed disposable review DB (REVIEW_TESTS_ALLOW=1, database name containing "review")');
}

const { runSlaBreachSweep } = await import('../server/services/slaSweep.ts');

const pool = new pg.Pool({ connectionString: url, options: '-c timezone=UTC' });
const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${pass ? '' : ': ' + detail}`);
};

const run = crypto.randomUUID().slice(0, 8);
const id = (kind, key) => `slabreach_${kind}_${key}_${run}`;
const now = new Date();
const hours = (h) => new Date(now.getTime() + h * 3600 * 1000);

const tenantA = id('tenant', 'a');
const tenantB = id('tenant', 'b');
const users = {
  aAdmin: { id: id('user', 'aadmin'), role: 'admin', tenantId: tenantA, admin: false, engineer: false },
  aManager: { id: id('user', 'amanager'), role: 'manager', tenantId: tenantA, admin: false, engineer: false },
  aEngineer: { id: id('user', 'aengineer'), role: 'engineer', tenantId: null, admin: false, engineer: true },
  bAdmin: { id: id('user', 'badmin'), role: 'admin', tenantId: tenantB, admin: false, engineer: false },
  sysAdmin: { id: id('user', 'sysadmin'), role: 'admin', tenantId: null, admin: true, engineer: false },
};
const password = crypto.randomBytes(24).toString('hex');
const hash = await bcrypt.hash(password, 10);

for (const [key, tenant] of [['a', tenantA], ['b', tenantB]]) {
  await pool.query('insert into tenants(id,name,status) values($1,$2,$3)', [tenant, `SLA sweep company ${key.toUpperCase()}`, 'active']);
}
for (const [key, user] of Object.entries(users)) {
  await pool.query(
    `insert into users(id,username,password,name,email,role,tenant_id,is_system_admin,is_engineer)
     values($1::varchar,$1::text,$2,$3,$4,$5,$6,$7,$8)`,
    [user.id, hash, `SLA sweep ${key}`, `${key}@review.invalid`, user.role, user.tenantId, user.admin, user.engineer],
  );
}
await pool.query('insert into engineer_company_assignments(id,engineer_id,company_id) values($1,$2,$3)', [
  crypto.randomUUID(), users.aEngineer.id, tenantA,
]);

const tickets = {};
async function ticket(key, spec) {
  const ticketId = id('ticket', key);
  tickets[key] = ticketId;
  await pool.query(
    `insert into tickets(id,title,description,status,priority,tenant_id,created_by_user_id,
       sla_response_due_at,sla_resolve_due_at,first_response_at,assigned_to_engineer_id,
       sla_status,sla_breach_time,resolved_at,closed_at)
     values($1,$2,'Synthetic SLA sweep test',$3,'high',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      ticketId, `SLA sweep ${key}`, spec.status || 'open', spec.tenant || tenantA, users.aAdmin.id,
      spec.responseDue ?? null, spec.resolveDue ?? null, spec.firstResponse ?? null, spec.engineer ?? null,
      spec.slaStatus ?? null, spec.breachTime ?? null, spec.resolvedAt ?? null, spec.closedAt ?? null,
    ],
  );
}

// Missed first response: response deadline passed, nobody replied.
await ticket('response', { responseDue: hours(-2), resolveDue: hours(6) });
// Missed resolution: first reply was in time, resolution deadline passed.
await ticket('resolve', { status: 'in_progress', responseDue: hours(-10), firstResponse: hours(-9), resolveDue: hours(-1) });
// Still inside both deadlines.
await ticket('future', { responseDue: hours(1), resolveDue: hours(5) });
// Already finished: closed and resolved tickets are never breached.
await ticket('closed', { status: 'closed', responseDue: hours(-9), resolveDue: hours(-5), closedAt: hours(-4) });
await ticket('resolved', { status: 'resolved', responseDue: hours(-9), resolveDue: hours(-5), resolvedAt: hours(-4) });
// Already marked by an earlier sweep: must not be touched again.
await ticket('already', { resolveDue: hours(-5), slaStatus: 'breached', breachTime: hours(-4) });
// Replied in time: the response deadline cannot breach it.
await ticket('replied', { responseDue: hours(-1), firstResponse: hours(-2), resolveDue: hours(3) });
// Other company, overdue: must not be touched by a sweep scoped to company A.
await ticket('other', { tenant: tenantB, responseDue: hours(-4), resolveDue: hours(-3) });
// Overdue and assigned to an engineer: the engineer must be notified too.
await ticket('assigned', { resolveDue: hours(-2), engineer: users.aEngineer.id });

const countEvents = async (tenant) =>
  (await pool.query("select count(*)::int as n from ticket_events where tenant_id=$1 and type='SLA_BREACH'", [tenant])).rows[0].n;
const countNotifications = async (user) =>
  (await pool.query('select count(*)::int as n from notifications where user_id=$1', [user])).rows[0].n;
const ticketRow = async (ticketId) =>
  (await pool.query('select status,sla_status,sla_breach_time,title from tickets where id=$1', [ticketId])).rows[0];

// ---------------------------------------------------------------------------
// 1. A sweep scoped to one company
// ---------------------------------------------------------------------------
const first = await runSlaBreachSweep({ now, tenantIds: [tenantA] });
check('Sweep reports one company scanned', first.tenantsScanned === 1, JSON.stringify(first.tenantsScanned));
check('Sweep marks exactly the three overdue open tickets', first.ticketsBreached === 3, JSON.stringify(first.breaches));
check(
  'Sweep reports the missed first response as the reason',
  first.breaches.find((b) => b.ticketId === tickets.response)?.reason === 'response_time',
  JSON.stringify(first.breaches),
);
check(
  'Sweep reports the missed resolution as the reason',
  first.breaches.find((b) => b.ticketId === tickets.resolve)?.reason === 'resolution_time',
  JSON.stringify(first.breaches),
);

const responseRow = await ticketRow(tickets.response);
const resolveRow = await ticketRow(tickets.resolve);
check('Breached ticket stores sla_status=breached', responseRow.sla_status === 'breached', JSON.stringify(responseRow));
check('Breached ticket stores a breach time', !!responseRow.sla_breach_time, JSON.stringify(responseRow));
check('Resolution breach stores sla_status=breached', resolveRow.sla_status === 'breached', JSON.stringify(resolveRow));
check('Ticket status is left alone by the sweep', responseRow.status === 'open', JSON.stringify(responseRow));

for (const key of ['future', 'closed', 'resolved', 'replied']) {
  const row = await ticketRow(tickets[key]);
  check(`Not-yet-due or finished ticket untouched (${key})`, row.sla_status === null && row.sla_breach_time === null, JSON.stringify(row));
}
const alreadyRow = await ticketRow(tickets.already);
const alreadySame = (await pool.query('select sla_breach_time = $2::timestamp as same from tickets where id=$1', [tickets.already, hours(-4)])).rows[0].same;
check(
  'Ticket already marked breached keeps its original breach time',
  alreadyRow.sla_status === 'breached' && alreadySame === true,
  JSON.stringify(alreadyRow),
);

const otherRow = await ticketRow(tickets.other);
check('Company B ticket untouched by a sweep scoped to company A', otherRow.sla_status === null && otherRow.sla_breach_time === null, JSON.stringify(otherRow));

check('Three SLA_BREACH events written for company A', (await countEvents(tenantA)) === 3, String(await countEvents(tenantA)));
check('No SLA_BREACH event written for company B', (await countEvents(tenantB)) === 0, String(await countEvents(tenantB)));

const responseEvent = (await pool.query("select tenant_id,meta from ticket_events where ticket_id=$1 and type='SLA_BREACH'", [tickets.response])).rows[0];
check('Event carries the ticket company', responseEvent?.tenant_id === tenantA, JSON.stringify(responseEvent));
check('Event meta records the reason and the deadline', responseEvent?.meta?.reason === 'response_time' && !!responseEvent?.meta?.dueAt, JSON.stringify(responseEvent?.meta));
check('Event meta records how it was detected', responseEvent?.meta?.detectedBy === 'sla_breach_sweep', JSON.stringify(responseEvent?.meta));

check('Company admin notified for each breach', (await countNotifications(users.aAdmin.id)) === 3, String(await countNotifications(users.aAdmin.id)));
check('Company manager notified for each breach', (await countNotifications(users.aManager.id)) === 3, String(await countNotifications(users.aManager.id)));
check('Assigned engineer notified for their own ticket', (await countNotifications(users.aEngineer.id)) === 1, String(await countNotifications(users.aEngineer.id)));
check('Company B admin not notified about company A', (await countNotifications(users.bAdmin.id)) === 0, String(await countNotifications(users.bAdmin.id)));
check('System administrator is not notified per breach', (await countNotifications(users.sysAdmin.id)) === 0, String(await countNotifications(users.sysAdmin.id)));

const engineerNotification = (await pool.query('select title,message,type,link from notifications where user_id=$1', [users.aEngineer.id])).rows[0];
check(
  'Engineer notification links to the engineer ticket page',
  engineerNotification?.link === `/engineer/tickets/${tickets.assigned}`,
  JSON.stringify(engineerNotification),
);
check('Breach notification is an error-level notification', engineerNotification?.type === 'error', JSON.stringify(engineerNotification));

// ---------------------------------------------------------------------------
// 2. Running the same sweep again produces nothing new
// ---------------------------------------------------------------------------
const second = await runSlaBreachSweep({ now, tenantIds: [tenantA] });
check('Second sweep marks no new ticket', second.ticketsBreached === 0 && second.eventsWritten === 0 && second.notificationsCreated === 0, JSON.stringify(second));
check('Second sweep writes no extra event', (await countEvents(tenantA)) === 3, String(await countEvents(tenantA)));
check('Second sweep writes no extra notification', (await countNotifications(users.aAdmin.id)) === 3, String(await countNotifications(users.aAdmin.id)));

// ---------------------------------------------------------------------------
// 3. A full sweep covers the other company, and nothing else
// ---------------------------------------------------------------------------
const third = await runSlaBreachSweep({ now });
check('Full sweep scans every active company', third.tenantsScanned >= 2, String(third.tenantsScanned));
check('Full sweep marks only company B overdue ticket', third.ticketsBreached === 1 && third.breaches[0]?.ticketId === tickets.other, JSON.stringify(third.breaches));
check('Company B admin notified about their own ticket', (await countNotifications(users.bAdmin.id)) === 1, String(await countNotifications(users.bAdmin.id)));
check('Company A admin gets nothing new from the full sweep', (await countNotifications(users.aAdmin.id)) === 3, String(await countNotifications(users.aAdmin.id)));
check('Company A keeps exactly three events', (await countEvents(tenantA)) === 3, String(await countEvents(tenantA)));

const fourth = await runSlaBreachSweep({ now });
check('Repeat full sweep marks nothing', fourth.ticketsBreached === 0, JSON.stringify(fourth.breaches));

// ---------------------------------------------------------------------------
// 4. Two sweeps at the same time cannot double-mark a ticket
// ---------------------------------------------------------------------------
await ticket('race', { resolveDue: hours(-1) });
const [raceA, raceB] = await Promise.all([
  runSlaBreachSweep({ now, tenantIds: [tenantA] }),
  runSlaBreachSweep({ now, tenantIds: [tenantA] }),
]);
const raceMarks = raceA.breaches.filter((b) => b.ticketId === tickets.race).length + raceB.breaches.filter((b) => b.ticketId === tickets.race).length;
const raceEvents = (await pool.query("select count(*)::int as n from ticket_events where ticket_id=$1 and type='SLA_BREACH'", [tickets.race])).rows[0].n;
const raceNotifications = (await pool.query("select count(*)::int as n from notifications where message like $1", [`%"SLA sweep race"%`])).rows[0].n;
check('Two concurrent sweeps mark the ticket once', raceMarks === 1, `marks=${raceMarks}`);
check('Two concurrent sweeps write one event', raceEvents === 1, `events=${raceEvents}`);
check('Two concurrent sweeps write one notification per person', raceNotifications === 2, `notifications=${raceNotifications}`);

// ---------------------------------------------------------------------------
// 5. HTTP trigger and the effect seen through the normal API
// ---------------------------------------------------------------------------
const root = process.env.REVIEW_URL;
if (root) {
  if (!/^http:\/\/127\.0\.0\.1:/.test(root)) throw new Error('Loopback review server only');
  // The login limiter allows five attempts per window; earlier suites in the
  // same run use them. This is a disposable review database.
  await pool.query('delete from auth_throttle');
  const login = async (user) => {
    const r = await fetch(root + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: user.id, password }),
    });
    return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  let r = await fetch(root + '/api/admin/sla-sweep', { method: 'POST' });
  check('Unauthenticated sweep trigger rejected', r.status === 401, String(r.status));

  const tenantAdmin = await login(users.aAdmin);
  check('Company admin can log in', tenantAdmin.status === 200, String(tenantAdmin.status));
  r = await fetch(root + '/api/admin/sla-sweep', { method: 'POST', headers: { cookie: tenantAdmin.cookie } });
  check('Company admin cannot trigger a system-wide sweep', r.status === 403, String(r.status));

  const sysAdmin = await login(users.sysAdmin);
  r = await fetch(root + '/api/admin/sla-sweep', { method: 'POST', headers: { cookie: sysAdmin.cookie } });
  const sweepBody = r.status === 200 ? await r.json() : null;
  check('IT administrator can trigger the sweep', r.status === 200 && typeof sweepBody?.ticketsBreached === 'number', `${r.status} ${JSON.stringify(sweepBody)}`);

  r = await fetch(root + '/api/notifications', { headers: { cookie: tenantAdmin.cookie } });
  const notificationList = r.status === 200 ? await r.json() : [];
  const breachNotifications = notificationList.filter((n) => String(n.title).startsWith('SLA breached'));
  check('Breach notifications reach the company admin through the API', breachNotifications.length === 4, `count=${breachNotifications.length}`);

  r = await fetch(root + '/api/tickets', { headers: { cookie: tenantAdmin.cookie } });
  const ticketList = r.status === 200 ? await r.json() : [];
  const breachedTicket = ticketList.find((t) => t.id === tickets.response);
  check(
    'Company admin sees the ticket as breached through the API',
    breachedTicket?.slaStatus === 'breached' && !!breachedTicket?.slaBreachTime,
    JSON.stringify(breachedTicket),
  );
  check('Company admin sees no other company ticket', ticketList.every((t) => !t.tenantId || t.tenantId === tenantA), 'cross-company row in list');
} else {
  console.log('SKIP HTTP trigger checks (REVIEW_URL not set)');
}

// ---------------------------------------------------------------------------
// Cleanup
// ---------------------------------------------------------------------------
await pool.query('delete from notifications where user_id = any($1::varchar[])', [Object.values(users).map((u) => u.id)]);
await pool.query('delete from ticket_events where tenant_id = any($1::varchar[])', [[tenantA, tenantB]]);
await pool.query('delete from tickets where tenant_id = any($1::varchar[])', [[tenantA, tenantB]]);
await pool.query('delete from engineer_company_assignments where company_id = any($1::varchar[])', [[tenantA, tenantB]]);
await pool.query('delete from users where id = any($1::varchar[])', [Object.values(users).map((u) => u.id)]);
await pool.query('delete from tenants where id = any($1::varchar[])', [[tenantA, tenantB]]);
await pool.end();

const output = process.env.SLA_RESULTS_DIR || '.sla-results';
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(
  `${output}/sla-breach.json`,
  JSON.stringify(
    {
      testedAt: new Date().toISOString(),
      scope: 'Disposable review database; sweep module called directly, plus the HTTP trigger when REVIEW_URL is set',
      results,
      passed: results.filter((x) => x.pass).length,
      total: results.length,
    },
    null,
    2,
  ),
);
console.log(`\n${results.filter((x) => x.pass).length}/${results.length} checks passed`);
process.exitCode = results.some((x) => !x.pass) ? 1 : 0;
