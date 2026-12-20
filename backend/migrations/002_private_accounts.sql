BEGIN;
SET LOCAL lock_timeout = '8s';

CREATE TABLE app_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9][a-z0-9_.-]{2,63}$'),
  password_hash TEXT,
  accent TEXT NOT NULL DEFAULT '#e1c5d7',
  avatar TEXT,
  work_hours JSONB
);
INSERT INTO app_accounts (username) VALUES ('nicki');

CREATE TABLE app_sessions (
  token_hash TEXT PRIMARY KEY,
  account_id UUID NOT NULL REFERENCES app_accounts(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX app_sessions_expiration ON app_sessions (expires_at);

CREATE TABLE app_login_limits (
  bucket TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL
);
CREATE INDEX app_login_limits_expiration ON app_login_limits (expires_at);

ALTER TABLE clients ADD COLUMN account_id UUID REFERENCES app_accounts(id);
ALTER TABLE appointments ADD COLUMN account_id UUID REFERENCES app_accounts(id);
ALTER TABLE appointment_timers ADD COLUMN account_id UUID REFERENCES app_accounts(id);

UPDATE clients SET account_id = (SELECT id FROM app_accounts WHERE username = 'nicki');
UPDATE appointments SET account_id = (SELECT id FROM app_accounts WHERE username = 'nicki');
UPDATE appointment_timers SET account_id = (SELECT id FROM app_accounts WHERE username = 'nicki');

CREATE FUNCTION current_booking_account() RETURNS UUID
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('booking.account_id', true), '')::uuid
$$;

DO $$
DECLARE relation_name TEXT;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY['clients', 'appointments', 'appointment_timers'] LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN account_id SET NOT NULL, ALTER COLUMN account_id SET DEFAULT current_booking_account()', relation_name);
  END LOOP;
END;
$$;

ALTER TABLE clients ADD UNIQUE (account_id, id);
ALTER TABLE appointments ADD UNIQUE (account_id, id);
ALTER TABLE appointments ADD FOREIGN KEY (account_id, client_id) REFERENCES clients(account_id, id);
ALTER TABLE appointment_timers ADD FOREIGN KEY (account_id, appointment_id) REFERENCES appointments(account_id, id) ON DELETE CASCADE;

CREATE EXTENSION IF NOT EXISTS btree_gist;
DO $$
DECLARE old_constraint RECORD;
BEGIN
  FOR old_constraint IN SELECT conname FROM pg_constraint WHERE conrelid = 'appointments'::regclass AND contype = 'x'
    AND pg_get_constraintdef(oid) LIKE '%start_time%end_time%' LOOP
    EXECUTE format('ALTER TABLE appointments DROP CONSTRAINT %I', old_constraint.conname);
  END LOOP;
END;
$$;
ALTER TABLE appointments ADD CONSTRAINT appointments_account_no_overlap
  EXCLUDE USING gist (account_id WITH =, tsrange(start_time, end_time, '[)') WITH &&)
  WHERE (status <> 'cancelled');

CREATE TABLE appointment_phases (
  account_id UUID NOT NULL DEFAULT current_booking_account() REFERENCES app_accounts(id),
  phase TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  name TEXT CHECK (length(trim(name)) BETWEEN 1 AND 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, phase)
);
INSERT INTO appointment_phases (account_id, phase) SELECT id, phase
FROM app_accounts CROSS JOIN unnest(ARRAY['removal','cuticle_prep','application_finishing','polish_art']) AS legacy(phase)
WHERE username = 'nicki';
ALTER TABLE appointment_timers DROP CONSTRAINT appointment_timers_phase_check;
ALTER TABLE appointment_timers ADD FOREIGN KEY (account_id, phase) REFERENCES appointment_phases(account_id, phase);

CREATE ROLE booking_tenant NOLOGIN;
GRANT booking_tenant TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO booking_tenant;
GRANT SELECT, INSERT, UPDATE, DELETE ON clients, appointments, appointment_timers, appointment_phases TO booking_tenant;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO booking_tenant;
GRANT SELECT (id, work_hours) ON app_accounts TO booking_tenant;
ALTER TABLE app_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY booking_profile ON app_accounts TO booking_tenant USING (id = current_booking_account());
DO $$
DECLARE relation_name TEXT;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY['clients', 'appointments', 'appointment_timers', 'appointment_phases'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('CREATE POLICY booking_isolation ON %I TO booking_tenant USING (account_id = current_booking_account()) WITH CHECK (account_id = current_booking_account())', relation_name);
  END LOOP;
END;
$$;

CREATE FUNCTION enforce_booking_hours() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE settings JSONB;
DECLARE slot JSONB;
BEGIN
  IF NEW.status = 'cancelled' OR (TG_OP = 'UPDATE' AND
      NEW.start_time = OLD.start_time AND NEW.end_time = OLD.end_time AND OLD.status <> 'cancelled') THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(80231, hashtext(NEW.account_id::text));
  SELECT work_hours INTO settings FROM app_accounts WHERE id = NEW.account_id;
  IF settings IS NULL THEN RETURN NEW; END IF;
  slot := settings -> extract(dow FROM NEW.start_time)::integer;
  IF slot IS NULL OR slot = 'null'::jsonb OR NEW.start_time::date <> NEW.end_time::date
      OR NEW.start_time::time < (slot->>'start')::time OR NEW.end_time::time > (slot->>'end')::time THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'outside_work_hours';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER appointment_work_hours BEFORE INSERT OR UPDATE ON appointments
FOR EACH ROW EXECUTE FUNCTION enforce_booking_hours();

COMMIT;
