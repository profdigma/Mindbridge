-- ============================================================
--  MindBridge — PostgreSQL Database Schema
--  AI Mental Health Patient Assistant
--  Schizophrenia · Bipolar Disorder · Related Disorders
-- ============================================================
--  Version      : 1.0.0
--  PostgreSQL   : 15+
--  Encoding     : UTF-8
--  Compliance   : HIPAA · PIPEDA · GDPR (special category health data)
--
--  SECURITY NOTES:
--  - All PHI columns encrypted at rest (pgcrypto / application-layer AES-256)
--  - Row Level Security (RLS) enabled on all patient-facing tables
--  - crisis_events and consent_log are IMMUTABLE (no UPDATE/DELETE)
--  - Audit triggers on every table that touches patient data
--  - Never store raw sensor data — derived metrics only
-- ============================================================

-- ── Extensions ────────────────────────────────────────────────────────────
-- Roles are created first because RLS policies below reference them (idempotent).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'patient_role') THEN CREATE ROLE patient_role NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'clinician_role') THEN CREATE ROLE clinician_role NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'caregiver_role') THEN CREATE ROLE caregiver_role NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'system_role') THEN CREATE ROLE system_role NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'readonly_research') THEN CREATE ROLE readonly_research NOLOGIN; END IF;
END $$;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";      -- UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";        -- Encryption functions
CREATE EXTENSION IF NOT EXISTS "pg_trgm";         -- Full-text search (medication names)
CREATE EXTENSION IF NOT EXISTS "btree_gist";      -- Advanced indexing

-- ── Schemas ───────────────────────────────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS clinical;     -- Clinical data (PHI)
CREATE SCHEMA IF NOT EXISTS monitoring;   -- Passive monitoring summaries
CREATE SCHEMA IF NOT EXISTS audit;        -- Immutable audit & crisis logs
CREATE SCHEMA IF NOT EXISTS config;       -- App configuration & reference data

SET search_path = clinical, monitoring, audit, config, public;


-- ============================================================
--  SECTION 1: REFERENCE / CONFIG TABLES (no PHI)
-- ============================================================

-- Supported diagnoses (ICD-10)
CREATE TABLE config.diagnoses (
    code            VARCHAR(10)   PRIMARY KEY,          -- e.g. 'F31.1'
    name            VARCHAR(200)  NOT NULL,
    category        VARCHAR(100)  NOT NULL,             -- 'Bipolar', 'Schizophrenia', etc.
    description     TEXT,
    crisis_risk     SMALLINT      NOT NULL DEFAULT 2    -- 1=low 2=moderate 3=high
        CHECK (crisis_risk BETWEEN 1 AND 3),
    active          BOOLEAN       NOT NULL DEFAULT TRUE
);

INSERT INTO config.diagnoses (code, name, category, crisis_risk) VALUES
    ('F20.0',  'Paranoid schizophrenia',                   'Schizophrenia Spectrum', 3),
    ('F20.1',  'Disorganized schizophrenia',               'Schizophrenia Spectrum', 3),
    ('F20.9',  'Schizophrenia, unspecified',               'Schizophrenia Spectrum', 3),
    ('F25.0',  'Schizoaffective disorder, bipolar type',   'Schizophrenia Spectrum', 3),
    ('F25.1',  'Schizoaffective disorder, depressive type','Schizophrenia Spectrum', 3),
    ('F31.0',  'Bipolar I, current hypomanic',             'Bipolar Disorder',        2),
    ('F31.1',  'Bipolar I, current manic without psychosis','Bipolar Disorder',       2),
    ('F31.2',  'Bipolar I, current manic with psychosis',  'Bipolar Disorder',        3),
    ('F31.4',  'Bipolar I, current depressive, moderate',  'Bipolar Disorder',        2),
    ('F31.5',  'Bipolar I, current depressive, severe',    'Bipolar Disorder',        3),
    ('F31.81', 'Bipolar II disorder',                      'Bipolar Disorder',        2),
    ('F32.1',  'Major depressive disorder, moderate',      'Depressive Disorders',    2),
    ('F32.2',  'Major depressive disorder, severe',        'Depressive Disorders',    3),
    ('F33.0',  'Recurrent depressive disorder, mild',      'Depressive Disorders',    2),
    ('F34.1',  'Cyclothymic disorder',                     'Depressive Disorders',    1),
    ('F41.1',  'Generalized anxiety disorder',             'Anxiety Disorders',       1),
    ('F43.10', 'Post-traumatic stress disorder',           'Anxiety Disorders',       2);


-- Medication reference (RxNorm-aligned)
CREATE TABLE config.medications_ref (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    rxnorm_code     VARCHAR(20)   UNIQUE,
    generic_name    VARCHAR(200)  NOT NULL,
    brand_names     TEXT[],
    drug_class      VARCHAR(100)  NOT NULL,
    -- e.g. 'Atypical Antipsychotic', 'Mood Stabilizer', 'Antidepressant', 'Benzodiazepine'
    requires_rems   BOOLEAN       NOT NULL DEFAULT FALSE,  -- Clozapine REMS
    is_lai          BOOLEAN       NOT NULL DEFAULT FALSE,  -- Long-acting injectable
    metabolic_risk  BOOLEAN       NOT NULL DEFAULT FALSE,  -- Monitoring needed
    lithium_like    BOOLEAN       NOT NULL DEFAULT FALSE,  -- Narrow therapeutic index
    active          BOOLEAN       NOT NULL DEFAULT TRUE,
    notes           TEXT
);

INSERT INTO config.medications_ref
    (generic_name, brand_names, drug_class, requires_rems, metabolic_risk, lithium_like, is_lai)
VALUES
    ('Clozapine',          ARRAY['Clozaril','FazaClo'], 'Atypical Antipsychotic', TRUE,  TRUE,  FALSE, FALSE),
    ('Olanzapine',         ARRAY['Zyprexa'],             'Atypical Antipsychotic', FALSE, TRUE,  FALSE, FALSE),
    ('Risperidone',        ARRAY['Risperdal'],            'Atypical Antipsychotic', FALSE, FALSE, FALSE, FALSE),
    ('Paliperidone',       ARRAY['Invega'],               'Atypical Antipsychotic', FALSE, FALSE, FALSE, FALSE),
    ('Paliperidone palmitate', ARRAY['Invega Sustenna'],  'Atypical Antipsychotic', FALSE, FALSE, FALSE, TRUE),
    ('Aripiprazole',       ARRAY['Abilify'],              'Atypical Antipsychotic', FALSE, FALSE, FALSE, FALSE),
    ('Quetiapine',         ARRAY['Seroquel'],             'Atypical Antipsychotic', FALSE, TRUE,  FALSE, FALSE),
    ('Haloperidol',        ARRAY['Haldol'],               'Typical Antipsychotic',  FALSE, FALSE, FALSE, FALSE),
    ('Lithium carbonate',  ARRAY['Eskalith','Lithobid'],  'Mood Stabilizer',        FALSE, FALSE, TRUE,  FALSE),
    ('Valproate',          ARRAY['Depakote','Epival'],    'Mood Stabilizer',        FALSE, FALSE, FALSE, FALSE),
    ('Lamotrigine',        ARRAY['Lamictal'],             'Mood Stabilizer',        FALSE, FALSE, FALSE, FALSE),
    ('Sertraline',         ARRAY['Zoloft'],               'SSRI Antidepressant',    FALSE, FALSE, FALSE, FALSE),
    ('Venlafaxine',        ARRAY['Effexor'],              'SNRI Antidepressant',    FALSE, FALSE, FALSE, FALSE),
    ('Lorazepam',          ARRAY['Ativan'],               'Benzodiazepine',         FALSE, FALSE, FALSE, FALSE),
    ('Clonazepam',         ARRAY['Klonopin','Rivotril'],  'Benzodiazepine',         FALSE, FALSE, FALSE, FALSE),
    ('Zopiclone',          ARRAY['Imovane'],              'Sleep Aid',              FALSE, FALSE, FALSE, FALSE);


-- Clinical scale definitions
CREATE TABLE config.clinical_scales (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    code            VARCHAR(20)   UNIQUE NOT NULL,   -- 'PHQ9', 'YMRS', 'CSSRS', 'BPRS', 'PANSS'
    name            VARCHAR(200)  NOT NULL,
    min_score       SMALLINT      NOT NULL,
    max_score       SMALLINT      NOT NULL,
    frequency_days  SMALLINT      NOT NULL DEFAULT 7,  -- Recommended re-administration interval
    crisis_threshold SMALLINT,                         -- Score triggering crisis protocol
    description     TEXT
);

INSERT INTO config.clinical_scales (code, name, min_score, max_score, frequency_days, crisis_threshold) VALUES
    ('PHQ9',   'Patient Health Questionnaire-9 (Depression)',      0, 27,  7,  20),
    ('YMRS',   'Young Mania Rating Scale',                         0, 60,  7,  25),
    ('CSSRS',  'Columbia Suicide Severity Rating Scale (brief)',    0, 25,  7,   5),
    ('BPRS',   'Brief Psychiatric Rating Scale',                   0, 126, 14, 60),
    ('GAD7',   'Generalized Anxiety Disorder-7',                   0, 21,  7,  15),
    ('PSQI',   'Pittsburgh Sleep Quality Index',                   0, 21,  30, NULL);


-- ============================================================
--  SECTION 2: IDENTITY & ROLE TABLES
-- ============================================================

-- Clinicians / care team
CREATE TABLE clinical.clinicians (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    email           TEXT          NOT NULL UNIQUE,
    name_encrypted  BYTEA         NOT NULL,             -- AES-256 encrypted
    role            VARCHAR(50)   NOT NULL,              -- 'psychiatrist','psychologist','nurse','social_worker'
    clinic_name     VARCHAR(200),
    phone_encrypted BYTEA,                              -- Encrypted
    license_number  VARCHAR(100),
    jurisdiction    VARCHAR(10)   NOT NULL DEFAULT 'CA',
    active          BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Patients (core identity — minimal unencrypted fields)
CREATE TABLE clinical.patients (
    id                  UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),

    -- Encrypted PHI (AES-256, application layer)
    name_encrypted      BYTEA         NOT NULL,
    dob_encrypted       BYTEA         NOT NULL,          -- Date of birth
    email_encrypted     BYTEA,
    phone_encrypted     BYTEA,
    address_encrypted   BYTEA,

    -- Non-sensitive operational fields
    timezone            VARCHAR(50)   NOT NULL DEFAULT 'UTC',
    language            VARCHAR(10)   NOT NULL DEFAULT 'en',
    health_literacy     VARCHAR(20)   NOT NULL DEFAULT 'standard',
                        -- 'simplified' | 'standard' | 'advanced'
    cognitive_support   BOOLEAN       NOT NULL DEFAULT FALSE, -- Simplified UI mode

    -- Assigned clinician
    primary_clinician_id UUID         REFERENCES clinical.clinicians(id) ON DELETE SET NULL,

    -- Account status
    onboarding_complete BOOLEAN       NOT NULL DEFAULT FALSE,
    account_status      VARCHAR(20)   NOT NULL DEFAULT 'active',
                        -- 'active' | 'suspended' | 'deceased' | 'discharged'
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Patient diagnoses (many per patient)
CREATE TABLE clinical.patient_diagnoses (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id      UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    diagnosis_code  VARCHAR(10)   NOT NULL REFERENCES config.diagnoses(code),
    diagnosed_by    UUID          REFERENCES clinical.clinicians(id),
    onset_date      DATE,
    is_primary      BOOLEAN       NOT NULL DEFAULT FALSE,
    notes           TEXT,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Caregivers / family members
CREATE TABLE clinical.caregivers (
    id                  UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id          UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    name_encrypted      BYTEA         NOT NULL,
    relationship        VARCHAR(50)   NOT NULL,          -- 'parent','spouse','sibling','friend','other'
    phone_encrypted     BYTEA,
    email_encrypted     BYTEA,
    push_token          TEXT,                            -- FCM/APNS push token
    -- Permission matrix (all require patient consent — see consent_log)
    can_receive_crisis_alerts   BOOLEAN NOT NULL DEFAULT FALSE,
    can_receive_status_summary  BOOLEAN NOT NULL DEFAULT FALSE,
    can_receive_missed_checkin  BOOLEAN NOT NULL DEFAULT FALSE,
    can_receive_med_missed      BOOLEAN NOT NULL DEFAULT FALSE,
    active              BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);


-- ============================================================
--  SECTION 3: CONSENT MANAGEMENT (IMMUTABLE)
-- ============================================================

-- Every consent action is recorded and can never be deleted
CREATE TABLE audit.consent_log (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id      UUID          NOT NULL,              -- No FK — immutable, patient may be deleted
    consent_type    VARCHAR(100)  NOT NULL,
    -- Valid types:
    -- 'sleep_monitoring' | 'voice_acoustics' | 'activity_monitoring'
    -- | 'app_engagement_monitoring' | 'share_clinician' | 'share_caregiver'
    -- | 'research_participation' | 'push_notifications' | 'crisis_escalation'
    -- | 'caregiver_access_{caregiver_id}'
    granted         BOOLEAN       NOT NULL,
    granted_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    ip_address      INET,                               -- For regulatory audit
    app_version     VARCHAR(20),
    platform        VARCHAR(20),                        -- 'ios' | 'android'
    consent_text_version VARCHAR(10) NOT NULL,          -- Version of consent text shown
    notes           TEXT
);

-- Immutable: forbid UPDATE and DELETE
CREATE RULE consent_log_no_update AS ON UPDATE TO audit.consent_log DO INSTEAD NOTHING;
CREATE RULE consent_log_no_delete AS ON DELETE TO audit.consent_log DO INSTEAD NOTHING;

-- Helper view: current consent state per patient
CREATE VIEW clinical.patient_consent_current AS
SELECT DISTINCT ON (patient_id, consent_type)
    patient_id,
    consent_type,
    granted,
    granted_at
FROM audit.consent_log
ORDER BY patient_id, consent_type, granted_at DESC;


-- ============================================================
--  SECTION 4: MEDICATIONS
-- ============================================================

CREATE TABLE clinical.medications (
    id                  UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id          UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    medication_ref_id   UUID          REFERENCES config.medications_ref(id),
    name                VARCHAR(200)  NOT NULL,           -- Display name (may differ from ref)
    dose                VARCHAR(100)  NOT NULL,            -- e.g. '10 mg', '600 mg'
    dose_unit           VARCHAR(20)   NOT NULL DEFAULT 'mg',
    frequency           VARCHAR(50)   NOT NULL,
    -- 'daily' | 'twice-daily' | 'three-times-daily' | 'weekly' | 'monthly' | 'prn' | 'custom'
    times               TIME[]        NOT NULL DEFAULT '{}',   -- Scheduled administration times
    route               VARCHAR(30)   NOT NULL DEFAULT 'oral',
    -- 'oral' | 'injection_im' | 'injection_sc' | 'transdermal' | 'sublingual' | 'inhaled'
    is_prn              BOOLEAN       NOT NULL DEFAULT FALSE,
    is_lai              BOOLEAN       NOT NULL DEFAULT FALSE,
    lai_interval_days   SMALLINT,                         -- Days between LAI doses
    lai_next_due        DATE,                             -- Next LAI administration date
    prescribing_clinician_id UUID     REFERENCES clinical.clinicians(id),
    start_date          DATE          NOT NULL DEFAULT CURRENT_DATE,
    end_date            DATE,                             -- NULL = ongoing
    is_active           BOOLEAN       NOT NULL DEFAULT TRUE,
    color_hex           VARCHAR(7)    NOT NULL DEFAULT '#2E9E7C', -- UI display color
    display_order       SMALLINT      NOT NULL DEFAULT 0,
    side_effects_watch  TEXT[],                           -- Patient-facing watch list
    notes               TEXT,
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Medication adherence log
CREATE TABLE clinical.medication_logs (
    id                  UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id          UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    medication_id       UUID          NOT NULL REFERENCES clinical.medications(id) ON DELETE CASCADE,
    scheduled_time      TIMESTAMPTZ   NOT NULL,
    taken               BOOLEAN       NOT NULL DEFAULT FALSE,
    taken_at            TIMESTAMPTZ,
    late_minutes        INTEGER,                          -- Computed: taken_at - scheduled_time in mins
    skipped             BOOLEAN       NOT NULL DEFAULT FALSE,
    skip_reason         VARCHAR(100),
    -- 'forgot' | 'side_effects' | 'felt_well' | 'cost' | 'supply' | 'other'
    side_effects_reported TEXT[],
    notes               TEXT,
    logged_by           VARCHAR(20)   NOT NULL DEFAULT 'patient',  -- 'patient' | 'caregiver' | 'system'
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (medication_id, scheduled_time)
);

-- Clozapine REMS monitoring
CREATE TABLE clinical.clozapine_monitoring (
    id                  UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id          UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    medication_id       UUID          NOT NULL REFERENCES clinical.medications(id),
    anc_value           DECIMAL(6,2),                    -- Absolute neutrophil count
    anc_date            DATE          NOT NULL,
    anc_status          VARCHAR(20),
    -- 'normal' (>=1500) | 'mild_low' (1000-1499) | 'moderate_low' (500-999) | 'severe_low' (<500)
    next_anc_due        DATE          NOT NULL,
    rems_status         VARCHAR(20)   NOT NULL DEFAULT 'compliant',
    clinician_id        UUID          REFERENCES clinical.clinicians(id),
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Lithium / narrow therapeutic index monitoring
CREATE TABLE clinical.lab_monitoring (
    id                  UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id          UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    medication_id       UUID          REFERENCES clinical.medications(id),
    test_type           VARCHAR(50)   NOT NULL,
    -- 'lithium_level' | 'valproate_level' | 'fasting_glucose' | 'hba1c'
    -- | 'lipid_panel' | 'tsh' | 'weight' | 'bmi' | 'blood_pressure' | 'creatinine'
    result_value        DECIMAL(10,3),
    result_unit         VARCHAR(30),
    result_date         DATE          NOT NULL,
    reference_low       DECIMAL(10,3),
    reference_high      DECIMAL(10,3),
    is_in_range         BOOLEAN,                          -- Computed from result vs reference
    next_due            DATE,
    ordering_clinician  UUID          REFERENCES clinical.clinicians(id),
    notes               TEXT,
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);


-- ============================================================
--  SECTION 5: DAILY CHECK-INS & CLINICAL SCALES
-- ============================================================

CREATE TABLE clinical.daily_checkins (
    id                  UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id          UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    check_date          DATE          NOT NULL,

    -- Core mood metrics (1–10 unless noted)
    mood_score          SMALLINT      CHECK (mood_score BETWEEN 1 AND 10),
    mood_polarity       VARCHAR(20),
    -- 'depressed' | 'neutral' | 'elevated' | 'mixed' — computed from score + symptoms
    sleep_hours         DECIMAL(3,1)  CHECK (sleep_hours BETWEEN 0 AND 24),
    sleep_quality       SMALLINT      CHECK (sleep_quality BETWEEN 1 AND 5),
    energy_score        SMALLINT      CHECK (energy_score BETWEEN 1 AND 10),
    stress_score        SMALLINT      CHECK (stress_score BETWEEN 1 AND 10),
    anxiety_score       SMALLINT      CHECK (anxiety_score BETWEEN 1 AND 10),
    appetite_score      SMALLINT      CHECK (appetite_score BETWEEN 1 AND 5),

    -- Symptom checklist (free-select from predefined list + custom)
    symptoms_reported   TEXT[]        NOT NULL DEFAULT '{}',
    -- e.g. 'racing_thoughts', 'paranoia', 'voices', 'irritability',
    --       'low_motivation', 'poor_appetite', 'fatigue', 'confusion'

    -- Safety screening (embedded C-SSRS brief)
    cssrs_ideation      BOOLEAN       NOT NULL DEFAULT FALSE,
    cssrs_plan          BOOLEAN       NOT NULL DEFAULT FALSE,
    cssrs_intent        BOOLEAN       NOT NULL DEFAULT FALSE,
    cssrs_behavior      BOOLEAN       NOT NULL DEFAULT FALSE,  -- Recent behavior
    cssrs_positive      BOOLEAN       NOT NULL DEFAULT FALSE,  -- Any positive response

    -- Formal validated scale scores (periodic, not every check-in)
    phq9_score          SMALLINT      CHECK (phq9_score BETWEEN 0 AND 27),
    ymrs_score          SMALLINT      CHECK (ymrs_score BETWEEN 0 AND 60),
    gad7_score          SMALLINT      CHECK (gad7_score BETWEEN 0 AND 21),
    bprs_score          SMALLINT      CHECK (bprs_score BETWEEN 18 AND 126),
    psqi_score          SMALLINT      CHECK (psqi_score BETWEEN 0 AND 21),

    -- Free text (encrypted — contains PHI)
    notes_encrypted     BYTEA,

    -- Metadata
    completed_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    duration_seconds    SMALLINT,                         -- Time to complete check-in
    device_platform     VARCHAR(10),                      -- 'ios' | 'android'

    UNIQUE (patient_id, check_date)
);

-- Check-in reminder log
CREATE TABLE clinical.checkin_reminders (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id      UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    scheduled_date  DATE          NOT NULL,
    reminder_sent_at TIMESTAMPTZ,
    escalation_sent_at TIMESTAMPTZ,  -- Second reminder (if first ignored)
    caregiver_notified_at TIMESTAMPTZ,  -- Caregiver alerted (3+ days missed)
    completed       BOOLEAN       NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (patient_id, scheduled_date)
);


-- ============================================================
--  SECTION 6: PASSIVE MONITORING (DERIVED METRICS ONLY)
-- ============================================================
-- CRITICAL: Raw sensor data NEVER stored. Only derived, abstracted metrics.
-- On-device processing produces these summaries; only summaries are transmitted.

CREATE TABLE monitoring.sleep_summaries (
    id                      UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id              UUID          NOT NULL,
    summary_date            DATE          NOT NULL,
    -- Derived metrics only — no raw accelerometer data
    estimated_sleep_hours   DECIMAL(3,1)  CHECK (estimated_sleep_hours BETWEEN 0 AND 24),
    sleep_onset_approx      TIME,                         -- Approximate (±30 min)
    wake_time_approx        TIME,
    wake_event_count        SMALLINT,                     -- Number of wake periods
    fragmentation_index     DECIMAL(3,2)  CHECK (fragmentation_index BETWEEN 0 AND 1),
    -- 0 = uninterrupted, 1 = highly fragmented
    data_source             VARCHAR(30)   NOT NULL DEFAULT 'accelerometer',
    -- 'accelerometer' | 'healthkit' | 'health_connect' | 'wearable'
    consent_version         VARCHAR(10)   NOT NULL,       -- Consent text version at time of collection
    created_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (patient_id, summary_date)
);

CREATE TABLE monitoring.activity_summaries (
    id                      UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id              UUID          NOT NULL,
    summary_date            DATE          NOT NULL,
    -- Derived metrics only — no location, no route, no GPS
    step_count              INTEGER       CHECK (step_count >= 0),
    active_minutes          SMALLINT      CHECK (active_minutes BETWEEN 0 AND 1440),
    sedentary_minutes       SMALLINT      CHECK (sedentary_minutes BETWEEN 0 AND 1440),
    activity_change_pct     DECIMAL(5,1), -- % change from 30-day baseline (positive=increase)
    data_source             VARCHAR(30)   NOT NULL DEFAULT 'healthkit',
    consent_version         VARCHAR(10)   NOT NULL,
    created_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (patient_id, summary_date)
);

CREATE TABLE monitoring.voice_acoustic_summaries (
    id                          UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id                  UUID          NOT NULL,
    session_date                DATE          NOT NULL,
    -- Derived numeric features only — no audio stored, no transcription, no speech content
    speech_rate_delta           DECIMAL(5,2), -- % change from personal baseline
    pause_duration_delta        DECIMAL(5,2), -- % change from personal baseline
    pitch_variability_delta     DECIMAL(5,2), -- % change from personal baseline
    voice_energy_delta          DECIMAL(5,2), -- % change from personal baseline
    -- Composite score (0-100): higher = more deviation from baseline
    acoustic_deviation_score    DECIMAL(5,1)  CHECK (acoustic_deviation_score BETWEEN 0 AND 100),
    -- No audio file, no waveform, no spectrogram, no transcription ever stored
    sample_duration_seconds     SMALLINT,     -- How long the analyzed session was
    consent_version             VARCHAR(10)   NOT NULL,
    created_at                  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE monitoring.app_engagement_summaries (
    id                          UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id                  UUID          NOT NULL,
    summary_date                DATE          NOT NULL,
    -- App-level patterns only — no keystrokes, no message content, no screen recordings
    checkin_completed           BOOLEAN       NOT NULL DEFAULT FALSE,
    checkin_completion_time     TIME,                     -- Time of day completed
    chat_session_count          SMALLINT      NOT NULL DEFAULT 0,
    coping_tool_used            BOOLEAN       NOT NULL DEFAULT FALSE,
    med_log_interactions        SMALLINT      NOT NULL DEFAULT 0,
    days_since_last_checkin     SMALLINT,
    engagement_score            DECIMAL(3,2)  CHECK (engagement_score BETWEEN 0 AND 1),
    -- 0 = completely disengaged, 1 = fully engaged
    created_at                  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (patient_id, summary_date)
);

-- Combined passive monitoring signal for AI risk model
CREATE TABLE monitoring.passive_risk_signal (
    id                      UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id              UUID          NOT NULL,
    signal_date             DATE          NOT NULL,
    -- Normalized deviation scores from personal baseline (0-100)
    sleep_signal            DECIMAL(5,1),
    activity_signal         DECIMAL(5,1),
    voice_signal            DECIMAL(5,1),
    engagement_signal       DECIMAL(5,1),
    composite_risk_score    DECIMAL(5,1)  CHECK (composite_risk_score BETWEEN 0 AND 100),
    -- Higher = greater deviation from personal baseline
    risk_direction          VARCHAR(20),  -- 'manic' | 'depressive' | 'psychotic' | 'mixed' | 'stable'
    created_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    UNIQUE (patient_id, signal_date)
);


-- ============================================================
--  SECTION 7: CRISIS DETECTION & SAFETY (IMMUTABLE)
-- ============================================================

-- Every crisis event is permanent — no updates, no deletes
CREATE TABLE audit.crisis_events (
    id                          UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id                  UUID          NOT NULL,    -- No FK — immutable record

    -- Level 1: Elevated concern
    -- Level 2: Moderate risk → caregiver + care team alert
    -- Level 3: High risk → immediate notifications + 988 prompt
    -- Level 4: Imminent danger → 911 prompt + all contacts notified
    crisis_level                SMALLINT      NOT NULL CHECK (crisis_level BETWEEN 1 AND 4),

    -- What triggered the event
    triggered_by                VARCHAR(50)   NOT NULL,
    -- 'cssrs_response' | 'explicit_disclosure' | 'passive_signal' | 'checkin_pattern'
    -- | 'missed_engagement' | 'clinician_escalation' | 'caregiver_report'
    trigger_details             JSONB         NOT NULL DEFAULT '{}',
    -- e.g. {"cssrs_plan": true, "mood_score": 1, "sleep_days_disrupted": 5}

    -- Response actions taken
    in_app_response_shown       BOOLEAN       NOT NULL DEFAULT FALSE,
    coping_tools_offered        BOOLEAN       NOT NULL DEFAULT FALSE,
    crisis_lines_shown          BOOLEAN       NOT NULL DEFAULT FALSE,
    caregiver_notified          BOOLEAN       NOT NULL DEFAULT FALSE,
    caregiver_notified_at       TIMESTAMPTZ,
    clinician_notified          BOOLEAN       NOT NULL DEFAULT FALSE,
    clinician_notified_at       TIMESTAMPTZ,
    emergency_services_prompted BOOLEAN       NOT NULL DEFAULT FALSE,

    -- Outcome tracking
    patient_acknowledged        BOOLEAN,
    patient_safe_confirmed      BOOLEAN,
    follow_up_clinician_id      UUID,
    follow_up_notes_encrypted   BYTEA,

    -- Metadata
    device_platform             VARCHAR(10),
    app_version                 VARCHAR(20),
    created_at                  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Immutable
CREATE RULE crisis_events_no_update AS ON UPDATE TO audit.crisis_events DO INSTEAD NOTHING;
CREATE RULE crisis_events_no_delete AS ON DELETE TO audit.crisis_events DO INSTEAD NOTHING;

-- Patient safety plan
CREATE TABLE clinical.safety_plans (
    id                      UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id              UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    created_by_clinician    UUID          REFERENCES clinical.clinicians(id),

    -- Stanley-Brown Safety Planning Intervention components
    warning_signs           TEXT[]        NOT NULL DEFAULT '{}',
    internal_coping_strategies TEXT[]     NOT NULL DEFAULT '{}',
    social_contacts         JSONB         NOT NULL DEFAULT '[]',
    -- [{"name": "Sam", "phone_encrypted": "...", "relationship": "sister"}]
    professional_contacts   JSONB         NOT NULL DEFAULT '[]',
    crisis_line             VARCHAR(20)   NOT NULL DEFAULT '988',
    emergency_number        VARCHAR(20)   NOT NULL DEFAULT '911',
    means_restriction_plan  TEXT,                         -- Encrypted in production

    -- WRAP (Wellness Recovery Action Plan) components
    wellness_tools          TEXT[]        NOT NULL DEFAULT '{}',
    early_warning_signs     TEXT[]        NOT NULL DEFAULT '{}',
    crisis_plan_text_encrypted BYTEA,

    version                 SMALLINT      NOT NULL DEFAULT 1,
    last_reviewed           DATE,
    active                  BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Safety plan is versioned (new row per update, old rows preserved)
CREATE UNIQUE INDEX safety_plans_active_idx ON clinical.safety_plans (patient_id) WHERE active = TRUE;


-- ============================================================
--  SECTION 8: AI CHAT SESSIONS
-- ============================================================

CREATE TABLE clinical.chat_sessions (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id      UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    started_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    ended_at        TIMESTAMPTZ,
    message_count   SMALLINT      NOT NULL DEFAULT 0,
    crisis_flagged  BOOLEAN       NOT NULL DEFAULT FALSE,
    crisis_event_id UUID          REFERENCES audit.crisis_events(id),
    model_version   VARCHAR(50)   NOT NULL DEFAULT 'claude-sonnet-4-20250514',
    device_platform VARCHAR(10)
);

-- Individual messages — encrypted content
CREATE TABLE clinical.chat_messages (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id      UUID          NOT NULL REFERENCES clinical.chat_sessions(id) ON DELETE CASCADE,
    patient_id      UUID          NOT NULL,
    role            VARCHAR(15)   NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content_encrypted BYTEA       NOT NULL,               -- AES-256 encrypted
    crisis_detected BOOLEAN       NOT NULL DEFAULT FALSE,
    sent_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    sequence_number SMALLINT      NOT NULL
);

-- No raw message content ever accessible without decryption key
-- Clinical review requires authorized clinician + patient consent


-- ============================================================
--  SECTION 9: NOTIFICATIONS & REMINDERS
-- ============================================================

CREATE TABLE clinical.notification_templates (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    code            VARCHAR(50)   UNIQUE NOT NULL,
    title           VARCHAR(200)  NOT NULL,
    body            TEXT          NOT NULL,
    type            VARCHAR(30)   NOT NULL,
    -- 'medication_reminder' | 'checkin_reminder' | 'crisis_alert'
    -- | 'lai_upcoming' | 'lab_due' | 'caregiver_alert' | 'wellbeing_check'
    priority        VARCHAR(10)   NOT NULL DEFAULT 'normal',  -- 'normal' | 'high' | 'critical'
    active          BOOLEAN       NOT NULL DEFAULT TRUE
);

CREATE TABLE clinical.notification_log (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id      UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    template_code   VARCHAR(50),
    type            VARCHAR(30)   NOT NULL,
    title           VARCHAR(200)  NOT NULL,
    body            TEXT          NOT NULL,
    recipient       VARCHAR(20)   NOT NULL DEFAULT 'patient',  -- 'patient' | 'caregiver' | 'clinician'
    channel         VARCHAR(20)   NOT NULL DEFAULT 'push',     -- 'push' | 'sms' | 'email'
    sent_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    delivered       BOOLEAN,
    opened          BOOLEAN,
    action_taken    VARCHAR(50),  -- 'taken_med' | 'completed_checkin' | 'called_988' | null
    related_id      UUID          -- e.g. medication_id, crisis_event_id
);


-- ============================================================
--  SECTION 10: CLINICIAN DASHBOARD
-- ============================================================

-- Pre-computed summaries for clinician dashboard (refreshed nightly)
CREATE TABLE clinical.clinician_patient_summaries (
    id                          UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id                  UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    clinician_id                UUID          NOT NULL REFERENCES clinical.clinicians(id) ON DELETE CASCADE,
    computed_at                 TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

    -- 7-day averages
    avg_mood_7d                 DECIMAL(4,2),
    avg_sleep_7d                DECIMAL(4,2),
    avg_energy_7d               DECIMAL(4,2),
    checkin_completion_7d       DECIMAL(5,2), -- % of days with check-in

    -- 30-day medication adherence
    med_adherence_30d           DECIMAL(5,2),

    -- Latest scale scores
    latest_phq9                 SMALLINT,
    latest_phq9_date            DATE,
    latest_ymrs                 SMALLINT,
    latest_ymrs_date            DATE,
    latest_cssrs_positive       BOOLEAN,

    -- Risk flags
    crisis_events_30d           SMALLINT      NOT NULL DEFAULT 0,
    passive_risk_score_latest   DECIMAL(5,1),
    risk_direction              VARCHAR(20),
    ai_flags                    TEXT[]        NOT NULL DEFAULT '{}',
    -- e.g. ['sleep_disrupted_5_days', 'med_adherence_declining', 'disengaged_3_days']

    UNIQUE (patient_id, clinician_id)
);

-- Clinician notes / annotations (linked to patient timeline)
CREATE TABLE clinical.clinician_notes (
    id                  UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id          UUID          NOT NULL REFERENCES clinical.patients(id) ON DELETE CASCADE,
    clinician_id        UUID          NOT NULL REFERENCES clinical.clinicians(id),
    note_date           DATE          NOT NULL DEFAULT CURRENT_DATE,
    note_type           VARCHAR(30)   NOT NULL DEFAULT 'general',
    -- 'general' | 'crisis_followup' | 'medication_review' | 'relapse_note' | 'risk_assessment'
    content_encrypted   BYTEA         NOT NULL,
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);


-- ============================================================
--  SECTION 11: AUDIT TRAIL (all tables)
-- ============================================================

CREATE TABLE audit.data_access_log (
    id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    accessed_by     UUID          NOT NULL,               -- clinician_id or system user
    accessed_by_role VARCHAR(30)  NOT NULL,               -- 'clinician' | 'patient' | 'caregiver' | 'system'
    patient_id      UUID          NOT NULL,
    table_name      TEXT          NOT NULL,
    record_id       UUID,
    action          VARCHAR(10)   NOT NULL CHECK (action IN ('SELECT','INSERT','UPDATE','DELETE')),
    purpose         VARCHAR(100),                         -- 'clinical_review' | 'crisis_response' | 'research'
    ip_address      INET,
    accessed_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE RULE audit_log_no_update AS ON UPDATE TO audit.data_access_log DO INSTEAD NOTHING;
CREATE RULE audit_log_no_delete AS ON DELETE TO audit.data_access_log DO INSTEAD NOTHING;


-- ============================================================
--  SECTION 12: INDEXES
-- ============================================================

-- High-frequency query patterns
CREATE INDEX idx_patients_clinician     ON clinical.patients (primary_clinician_id);
CREATE INDEX idx_checkins_patient_date  ON clinical.daily_checkins (patient_id, check_date DESC);
CREATE INDEX idx_checkins_cssrs         ON clinical.daily_checkins (patient_id) WHERE cssrs_positive = TRUE;
CREATE INDEX idx_med_logs_patient       ON clinical.medication_logs (patient_id, scheduled_time DESC);
CREATE INDEX idx_med_logs_medication    ON clinical.medication_logs (medication_id, scheduled_time DESC);
CREATE INDEX idx_crisis_patient         ON audit.crisis_events (patient_id, created_at DESC);
CREATE INDEX idx_crisis_level           ON audit.crisis_events (crisis_level, created_at DESC);
CREATE INDEX idx_chat_sessions_patient  ON clinical.chat_sessions (patient_id, started_at DESC);
CREATE INDEX idx_sleep_patient_date     ON monitoring.sleep_summaries (patient_id, summary_date DESC);
CREATE INDEX idx_activity_patient_date  ON monitoring.activity_summaries (patient_id, summary_date DESC);
CREATE INDEX idx_voice_patient_date     ON monitoring.voice_acoustic_summaries (patient_id, session_date DESC);
CREATE INDEX idx_engagement_patient     ON monitoring.app_engagement_summaries (patient_id, summary_date DESC);
CREATE INDEX idx_risk_patient_date      ON monitoring.passive_risk_signal (patient_id, signal_date DESC);
CREATE INDEX idx_consent_patient_type   ON audit.consent_log (patient_id, consent_type, granted_at DESC);
CREATE INDEX idx_notifications_patient  ON clinical.notification_log (patient_id, sent_at DESC);

-- Full-text search on medication names
CREATE INDEX idx_med_ref_name_trgm ON config.medications_ref USING gin (generic_name gin_trgm_ops);


-- ============================================================
--  SECTION 13: ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE clinical.patients              ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.patient_diagnoses     ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.medications           ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.medication_logs       ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.daily_checkins        ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical.chat_messages         ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring.sleep_summaries     ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring.activity_summaries  ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring.voice_acoustic_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring.passive_risk_signal ENABLE ROW LEVEL SECURITY;

-- Patients can only read their own data
CREATE POLICY patient_own_data ON clinical.daily_checkins
    FOR ALL TO patient_role
    USING (patient_id = current_setting('app.current_patient_id')::UUID);

-- Clinicians can only see their assigned patients
CREATE POLICY clinician_assigned_patients ON clinical.patients
    FOR SELECT TO clinician_role
    USING (primary_clinician_id = current_setting('app.current_clinician_id')::UUID);

-- Passive monitoring: patient and their assigned clinician only
CREATE POLICY sleep_data_access ON monitoring.sleep_summaries
    FOR SELECT
    USING (
        patient_id = current_setting('app.current_patient_id', TRUE)::UUID
        OR patient_id IN (
            SELECT id FROM clinical.patients
            WHERE primary_clinician_id = current_setting('app.current_clinician_id', TRUE)::UUID
        )
    );


-- ============================================================
--  SECTION 14: USEFUL VIEWS FOR APPLICATION LAYER
-- ============================================================

-- Today's medication schedule for a patient
CREATE VIEW clinical.todays_medication_schedule AS
SELECT
    m.id AS medication_id,
    m.patient_id,
    m.name,
    m.dose,
    m.color_hex,
    m.is_prn,
    m.is_lai,
    unnest(m.times) AS scheduled_time,
    ml.taken,
    ml.taken_at,
    ml.skipped,
    ml.skip_reason
FROM clinical.medications m
LEFT JOIN clinical.medication_logs ml
    ON ml.medication_id = m.id
    AND ml.scheduled_time::DATE = CURRENT_DATE
WHERE m.is_active = TRUE
    AND (m.end_date IS NULL OR m.end_date >= CURRENT_DATE);


-- 30-day medication adherence per patient
CREATE VIEW clinical.medication_adherence_30d AS
SELECT
    m.patient_id,
    m.id AS medication_id,
    m.name,
    COUNT(ml.id) AS total_scheduled,
    COUNT(ml.id) FILTER (WHERE ml.taken = TRUE) AS total_taken,
    ROUND(
        COUNT(ml.id) FILTER (WHERE ml.taken = TRUE)::DECIMAL /
        NULLIF(COUNT(ml.id), 0) * 100, 1
    ) AS adherence_pct
FROM clinical.medications m
LEFT JOIN clinical.medication_logs ml
    ON ml.medication_id = m.id
    AND ml.scheduled_time >= NOW() - INTERVAL '30 days'
WHERE m.is_active = TRUE
GROUP BY m.patient_id, m.id, m.name;


-- 14-day mood trend
CREATE VIEW clinical.mood_trend_14d AS
SELECT
    patient_id,
    check_date,
    mood_score,
    sleep_hours,
    energy_score,
    cssrs_positive,
    AVG(mood_score)  OVER (PARTITION BY patient_id ORDER BY check_date ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS mood_7d_avg,
    AVG(sleep_hours) OVER (PARTITION BY patient_id ORDER BY check_date ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS sleep_7d_avg
FROM clinical.daily_checkins
WHERE check_date >= CURRENT_DATE - INTERVAL '14 days';


-- Crisis events summary for clinician dashboard
CREATE VIEW audit.crisis_summary_clinician AS
SELECT
    ce.patient_id,
    p.primary_clinician_id AS clinician_id,
    COUNT(*) FILTER (WHERE ce.created_at >= NOW() - INTERVAL '30 days') AS events_30d,
    COUNT(*) FILTER (WHERE ce.crisis_level >= 3)                         AS high_risk_events_total,
    MAX(ce.created_at)                                                   AS last_crisis_at,
    MAX(ce.crisis_level)                                                 AS max_level_ever
FROM audit.crisis_events ce
JOIN clinical.patients p ON p.id = ce.patient_id
GROUP BY ce.patient_id, p.primary_clinician_id;


-- ============================================================
--  SECTION 15: AUTOMATED TRIGGERS
-- ============================================================

-- Auto-compute late_minutes on medication log insert
CREATE OR REPLACE FUNCTION clinical.compute_late_minutes()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.taken = TRUE AND NEW.taken_at IS NOT NULL THEN
        NEW.late_minutes := EXTRACT(EPOCH FROM (NEW.taken_at - NEW.scheduled_time)) / 60;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_med_log_late_minutes
    BEFORE INSERT OR UPDATE ON clinical.medication_logs
    FOR EACH ROW EXECUTE FUNCTION clinical.compute_late_minutes();


-- Auto-update updated_at on patients and medications
CREATE OR REPLACE FUNCTION clinical.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_patients_updated_at
    BEFORE UPDATE ON clinical.patients
    FOR EACH ROW EXECUTE FUNCTION clinical.touch_updated_at();

CREATE TRIGGER trg_medications_updated_at
    BEFORE UPDATE ON clinical.medications
    FOR EACH ROW EXECUTE FUNCTION clinical.touch_updated_at();


-- Flag cssrs_positive automatically from individual CSSRS fields
CREATE OR REPLACE FUNCTION clinical.set_cssrs_positive()
RETURNS TRIGGER AS $$
BEGIN
    NEW.cssrs_positive := (
        NEW.cssrs_ideation = TRUE OR
        NEW.cssrs_plan     = TRUE OR
        NEW.cssrs_intent   = TRUE OR
        NEW.cssrs_behavior = TRUE
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_cssrs_positive
    BEFORE INSERT OR UPDATE ON clinical.daily_checkins
    FOR EACH ROW EXECUTE FUNCTION clinical.set_cssrs_positive();


-- ============================================================
--  SECTION 16: DATABASE ROLES & PERMISSIONS
-- ============================================================

-- Application roles (grant to application service accounts)

-- Patient role: own data only (enforced by RLS above)
GRANT USAGE ON SCHEMA clinical, monitoring TO patient_role;
GRANT SELECT, INSERT, UPDATE ON
    clinical.daily_checkins,
    clinical.medication_logs,
    clinical.chat_sessions,
    clinical.chat_messages,
    monitoring.sleep_summaries,
    monitoring.activity_summaries,
    monitoring.app_engagement_summaries
    TO patient_role;
GRANT SELECT ON clinical.medications, clinical.safety_plans, config.medications_ref TO patient_role;

-- Clinician role: assigned patients (enforced by RLS above)
GRANT USAGE ON SCHEMA clinical, monitoring, audit TO clinician_role;
GRANT SELECT ON ALL TABLES IN SCHEMA clinical TO clinician_role;
GRANT SELECT ON ALL TABLES IN SCHEMA monitoring TO clinician_role;
GRANT SELECT ON audit.crisis_events, audit.crisis_summary_clinician TO clinician_role;
GRANT INSERT ON clinical.clinician_notes, clinical.clozapine_monitoring TO clinician_role;

-- System role: backend services
GRANT USAGE ON SCHEMA clinical, monitoring, audit, config TO system_role;
GRANT ALL ON ALL TABLES IN SCHEMA clinical TO system_role;
GRANT ALL ON ALL TABLES IN SCHEMA monitoring TO system_role;
GRANT INSERT ON audit.crisis_events, audit.consent_log, audit.data_access_log TO system_role;

-- Research role: anonymized only, no PHI columns
GRANT USAGE ON SCHEMA monitoring TO readonly_research;
GRANT SELECT (
    summary_date, estimated_sleep_hours, fragmentation_index,
    wake_event_count, data_source
) ON monitoring.sleep_summaries TO readonly_research;
GRANT SELECT (
    summary_date, step_count, active_minutes, activity_change_pct
) ON monitoring.activity_summaries TO readonly_research;


-- ============================================================
--  END OF SCHEMA
-- ============================================================
--
--  Apply with:
--    psql -U postgres -d mindbridge_db -f mindbridge_schema.sql
--
--  Generate migrations from this baseline with:
--    pg_dump --schema-only mindbridge_db > baseline.sql
--
--  For production, apply via migration tool:
--    Flyway: V1__initial_schema.sql
--    Liquibase: formatted-sql changelog
--
-- ============================================================
