BEGIN;
ALTER TABLE app_accounts
  ADD COLUMN accent_text TEXT NOT NULL DEFAULT 'auto'
  CHECK (accent_text IN ('auto', 'light', 'dark'));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'booking_runtime') THEN
    GRANT UPDATE (accent_text) ON app_accounts TO booking_runtime;
  END IF;
END;
$$;
COMMIT;
