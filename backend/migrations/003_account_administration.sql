BEGIN;
ALTER TABLE app_accounts
  ADD COLUMN session_version BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN suspended_at TIMESTAMPTZ,
  ADD COLUMN temporary_password_until TIMESTAMPTZ,
  ADD COLUMN last_paid_on DATE,
  ADD COLUMN subscription_due_on DATE,
  ADD CONSTRAINT app_accounts_subscription_dates CHECK (
    last_paid_on IS NULL OR subscription_due_on IS NULL OR last_paid_on <= subscription_due_on
  );
ALTER TABLE app_sessions ADD COLUMN session_version BIGINT NOT NULL DEFAULT 0;
COMMIT;
