-- Isolation par établissement (RLS) et droits du rôle applicatif.
-- L'application ouvre chaque transaction métier avec :
--   SET LOCAL ROLE myschool_app;
--   set_config('app.school_id', <uuid>, true); set_config('app.user_id', <uuid>, true);
-- Le propriétaire des tables (migrations, seed, authentification) n'est pas soumis à la RLS.
-- Rien ne se supprime : aucun droit DELETE n'est accordé au rôle applicatif.

DO $$ BEGIN
  CREATE ROLE myschool_app NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
GRANT myschool_app TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO myschool_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_school_id() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.school_id', true), '')::uuid $$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_school_id() TO myschool_app;
--> statement-breakpoint
ALTER TABLE school ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY school_tenant ON school TO myschool_app USING (id = app_school_id());
--> statement-breakpoint
GRANT SELECT ON school TO myschool_app;
--> statement-breakpoint
GRANT SELECT ON app_user TO myschool_app;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'school_year','level','track','staff','class','teaching','membership',
    'student','person','student_person','enrollment','study_group','group_membership',
    'health_record','support_plan'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I TO myschool_app USING (school_id = app_school_id()) WITH CHECK (school_id = app_school_id())', t || '_tenant', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %I TO myschool_app', t);
  END LOOP;
  -- Historique en insertion seule : consentements et journal d'audit.
  FOREACH t IN ARRAY ARRAY['consent','audit_log'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I TO myschool_app USING (school_id = app_school_id()) WITH CHECK (school_id = app_school_id())', t || '_tenant', t);
    EXECUTE format('GRANT SELECT, INSERT ON %I TO myschool_app', t);
  END LOOP;
END $$;
--> statement-breakpoint
GRANT USAGE ON SEQUENCE audit_log_id_seq TO myschool_app;
