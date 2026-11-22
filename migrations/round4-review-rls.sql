-- Run ONLY on a fresh, disposable review DB after drizzle-kit push.
-- Run as schema owner with CREATEROLE. No changes to existing/live databases.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'itsource_app') THEN
    CREATE ROLE itsource_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $$;
GRANT itsource_app TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO itsource_app;
-- Explicit table list: do not grant access to session/auth tables.
GRANT SELECT, INSERT, UPDATE, DELETE ON tenants, branches, users, devices,
 tickets, ticket_messages, ticket_events, ticket_ratings, csat_ratings,
 engineer_ratings, spare_parts, inventory_transactions,
 engineer_company_assignments, payroll_slips, payroll_deductions,
 payroll_allowances, employee_evaluations, sla_rules, notifications,
 tenant_alerts, push_subscriptions, engineer_attendance, conversations,
 messages, devices_inventory, direct_conversations, direct_messages,
 company_reports, projects, network_ping_targets TO itsource_app;

CREATE OR REPLACE FUNCTION public.it_staff() RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('app.is_staff', true), '') = 'true' $$;
CREATE OR REPLACE FUNCTION public.it_user() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id', true), '') $$;
CREATE OR REPLACE FUNCTION public.it_engineer() RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('app.is_engineer', true), '') = 'true' $$;

-- Assignment policy is non-recursive. No SECURITY DEFINER needed.
ALTER TABLE engineer_company_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS request_scope ON engineer_company_assignments;
CREATE POLICY request_scope ON engineer_company_assignments TO itsource_app
 USING (it_staff() OR engineer_id = it_user()) WITH CHECK (it_staff());
CREATE OR REPLACE FUNCTION public.it_tenant(target text) RETURNS boolean
LANGUAGE sql STABLE AS $$
 SELECT it_staff() OR (it_user() IS NOT NULL AND (
   (NOT it_engineer() AND target = nullif(current_setting('app.tenant_id', true), ''))
   OR (it_engineer() AND EXISTS (SELECT 1 FROM engineer_company_assignments a
       WHERE a.engineer_id = it_user() AND a.company_id = target AND a.is_active))
 ))
$$;

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['branches','devices','tickets','ticket_events','ticket_ratings',
 'csat_ratings','engineer_ratings','spare_parts','tenant_alerts','devices_inventory'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('DROP POLICY IF EXISTS request_scope ON %I',t);
   EXECUTE format('CREATE POLICY request_scope ON %I TO itsource_app USING (it_tenant(tenant_id)) WITH CHECK (it_tenant(tenant_id))',t);
 END LOOP;
END $$;

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
CREATE POLICY request_scope ON tenants TO itsource_app USING (it_tenant(id)) WITH CHECK (it_staff());
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY request_scope ON users TO itsource_app
 USING (it_staff() OR id = it_user() OR it_tenant(tenant_id)
   OR (it_engineer() AND (is_system_admin OR role='engineer')))
 WITH CHECK (it_staff() OR (id = it_user() AND tenant_id = nullif(current_setting('app.tenant_id',true),'')));
ALTER TABLE ticket_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY request_scope ON ticket_messages TO itsource_app
 USING (EXISTS (SELECT 1 FROM tickets t WHERE t.id = ticket_id) AND
   (NOT is_internal_note OR it_staff() OR it_engineer()))
 WITH CHECK (EXISTS (SELECT 1 FROM tickets t WHERE t.id = ticket_id) AND
   (NOT is_internal_note OR it_staff() OR it_engineer()));
ALTER TABLE inventory_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY request_scope ON inventory_transactions TO itsource_app
 USING (EXISTS (SELECT 1 FROM spare_parts s WHERE s.id = spare_part_id))
 WITH CHECK (EXISTS (SELECT 1 FROM spare_parts s WHERE s.id = spare_part_id));
ALTER TABLE company_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_scope ON company_reports FOR SELECT TO itsource_app
 USING (it_tenant(tenant_id) AND (it_staff() OR it_engineer() OR status='published'));
CREATE POLICY write_scope ON company_reports FOR ALL TO itsource_app
 USING (it_staff() OR (it_engineer() AND engineer_id=it_user() AND it_tenant(tenant_id)))
 WITH CHECK (it_staff() OR (it_engineer() AND engineer_id=it_user() AND it_tenant(tenant_id)));
-- ALL also grants SELECT. The write condition never allows a client user.
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY request_scope ON projects TO itsource_app USING (it_staff()) WITH CHECK (it_staff());
ALTER TABLE sla_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_scope ON sla_rules FOR SELECT TO itsource_app USING (it_user() IS NOT NULL);
CREATE POLICY write_scope ON sla_rules FOR ALL TO itsource_app USING (it_staff()) WITH CHECK (it_staff());
CREATE UNIQUE INDEX IF NOT EXISTS sla_rules_priority_unique ON sla_rules(priority);
ALTER TABLE sla_rules ADD CONSTRAINT sla_positive_hours CHECK
 (response_time_hours BETWEEN 1 AND 8760 AND resolution_time_hours BETWEEN response_time_hours AND 8760);

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['payroll_slips','engineer_attendance','network_ping_targets'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('CREATE POLICY request_scope ON %I TO itsource_app USING (it_staff() OR engineer_id=it_user()) WITH CHECK (it_staff() OR engineer_id=it_user())',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['payroll_deductions','payroll_allowances'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('CREATE POLICY request_scope ON %I TO itsource_app USING (EXISTS (SELECT 1 FROM payroll_slips p WHERE p.id=payroll_slip_id)) WITH CHECK (EXISTS (SELECT 1 FROM payroll_slips p WHERE p.id=payroll_slip_id))',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['notifications','push_subscriptions','employee_evaluations'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('CREATE POLICY request_scope ON %I TO itsource_app USING (it_staff() OR user_id=it_user()) WITH CHECK (it_staff() OR user_id=it_user())',t);
 END LOOP;
 -- AI conversation rows have no owner column in this schema. Do not expose
 -- them across client companies. Live AI remains unverified.
 FOREACH t IN ARRAY ARRAY['conversations','messages'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('CREATE POLICY request_scope ON %I TO itsource_app USING (it_staff()) WITH CHECK (it_staff())',t);
 END LOOP;
END $$;
ALTER TABLE direct_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY request_scope ON direct_conversations TO itsource_app
 USING (it_user() IN (participant_a_id,participant_b_id))
 WITH CHECK (it_user() IN (participant_a_id,participant_b_id));
ALTER TABLE direct_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY request_scope ON direct_messages TO itsource_app
 USING (EXISTS (SELECT 1 FROM direct_conversations c WHERE c.id=conversation_id))
 WITH CHECK (sender_id=it_user() AND EXISTS (SELECT 1 FROM direct_conversations c WHERE c.id=conversation_id));
-- Child rows cannot claim company A while pointing at company B's ticket.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['ticket_events','ticket_ratings','csat_ratings','engineer_ratings'] LOOP
   EXECUTE format('DROP POLICY request_scope ON %I',t);
   EXECUTE format('CREATE POLICY request_scope ON %I TO itsource_app USING (it_tenant(tenant_id) AND EXISTS (SELECT 1 FROM tickets p WHERE p.id=ticket_id AND p.tenant_id=%I.tenant_id)) WITH CHECK (it_tenant(tenant_id) AND EXISTS (SELECT 1 FROM tickets p WHERE p.id=ticket_id AND p.tenant_id=%I.tenant_id))',t,t,t);
 END LOOP;
END $$;
COMMIT;
