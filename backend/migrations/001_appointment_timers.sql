BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- Older databases generate appointment IDs without enforcing uniqueness.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_index AS indexes
        JOIN pg_attribute AS columns ON columns.attrelid = indexes.indrelid
        WHERE indexes.indrelid = 'appointments'::regclass
          AND columns.attname = 'id'
          AND indexes.indisunique AND indexes.indisvalid AND indexes.indimmediate
          AND indexes.indpred IS NULL
          AND indexes.indnkeyatts = 1 AND indexes.indkey[0] = columns.attnum
    ) THEN
        ALTER TABLE appointments ADD CONSTRAINT appointments_id_unique UNIQUE (id);
    END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS appointment_timers (
    appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    phase TEXT NOT NULL CHECK (phase IN ('removal', 'cuticle_prep', 'application_finishing', 'polish_art')),
    status TEXT NOT NULL CHECK (status IN ('idle', 'running', 'paused', 'finished')),
    elapsed_ms BIGINT NOT NULL CHECK (elapsed_ms >= 0),
    started_at TIMESTAMPTZ,
    version INTEGER NOT NULL CHECK (version > 0),
    PRIMARY KEY (appointment_id, phase),
    CHECK ((status = 'running') = (started_at IS NOT NULL)),
    CHECK (status <> 'idle' OR elapsed_ms = 0)
);

COMMIT;
