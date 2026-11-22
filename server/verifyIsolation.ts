import { pool } from "./db";
export const protectedTables = [
  "tenants", "branches", "users", "devices", "tickets", "ticket_messages",
  "ticket_events", "ticket_ratings", "csat_ratings", "engineer_ratings",
  "spare_parts", "inventory_transactions", "engineer_company_assignments",
  "payroll_slips", "payroll_deductions", "payroll_allowances", "employee_evaluations",
  "sla_rules", "notifications", "tenant_alerts", "push_subscriptions", "engineer_attendance",
  "conversations", "messages", "devices_inventory", "direct_conversations", "direct_messages",
  "company_reports", "projects", "network_ping_targets",
];
// Fail at startup, not halfway through a demo, if the review migration is missing.
export async function verifyReviewIsolation() {
  const role = await pool.query("select rolsuper, rolbypassrls, rolcanlogin from pg_roles where rolname='itsource_app'");
  if (!role.rows[0] || role.rows[0].rolsuper || role.rows[0].rolbypassrls || role.rows[0].rolcanlogin) {
    throw new Error("Review isolation role is missing or unsafe. Apply migrations/round4-review-rls.sql to a fresh review DB.");
  }
  const tables = await pool.query(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname=any($1::text[]) and c.relrowsecurity
    and exists(select 1 from pg_policy p where p.polrelid=c.oid)`, [protectedTables]);
  const found = new Set(tables.rows.map(r => r.relname));
  if (protectedTables.some(t => !found.has(t))) throw new Error("Review RLS migration is incomplete. Use a new disposable DB and follow README-AR.md.");
}
