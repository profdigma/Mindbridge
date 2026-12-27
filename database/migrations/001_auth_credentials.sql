-- ============================================================
--  MindBridge migration 001: login credentials
--  Apply AFTER mindbridge_schema.sql:
--    psql -U postgres -d mindbridge_dev -f database/migrations/001_auth_credentials.sql
--  The base schema stores no passwords, so the API needs this table.
--  Emails are stored only as a keyed HMAC hash (see server/services/encryption.js).
-- ============================================================

CREATE TABLE IF NOT EXISTS clinical.credentials (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    subject_type    VARCHAR(20)   NOT NULL CHECK (subject_type IN ('patient', 'clinician')),
    subject_id      UUID          NOT NULL,
    email_hash      TEXT          NOT NULL UNIQUE,
    password_hash   TEXT          NOT NULL,
    failed_attempts INTEGER       NOT NULL DEFAULT 0,
    locked_until    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (subject_type, subject_id)
);

CREATE INDEX IF NOT EXISTS credentials_subject_idx ON clinical.credentials (subject_type, subject_id);
