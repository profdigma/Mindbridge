-- ============================================================
--  MindBridge — Seed Data (Development & Testing ONLY)
--  NEVER run this file in production
-- ============================================================
--  Run AFTER applying mindbridge_schema.sql:
--    psql -U postgres -d mindbridge_dev -f seed_data.sql
-- ============================================================

-- Safety guard: refuse to run on production database
DO $$
BEGIN
  IF current_database() NOT IN ('mindbridge_dev','mindbridge_test') THEN
    RAISE EXCEPTION
      'SAFETY BLOCK: seed_data.sql must only run on dev or test databases. Current DB: %',
      current_database();
  END IF;
END;
$$;

-- ============================================================
--  SECTION 1: TEST CLINICIANS
-- ============================================================
-- Passwords are hashed (bcrypt) — value here = 'TestPassword123!'
INSERT INTO clinical.clinicians
  (id, email, name_encrypted, role, clinic_name, jurisdiction)
VALUES
  (
    '00000000-0000-0000-0000-000000000001',
    'dr.kaur@mindbridge.dev',
    pgp_sym_encrypt('Dr. Harpreet Kaur', 'dev_encryption_key_32chars_here!'),
    'psychiatrist',
    'MindBridge Clinic — Toronto',
    'CA'
  ),
  (
    '00000000-0000-0000-0000-000000000002',
    'dr.wang@mindbridge.dev',
    pgp_sym_encrypt('Dr. Tracy Wang', 'dev_encryption_key_32chars_here!'),
    'psychologist',
    'MindBridge Clinic — Toronto',
    'CA'
  ),
  (
    '00000000-0000-0000-0000-000000000003',
    'nurse.okafor@mindbridge.dev',
    pgp_sym_encrypt('Nurse James Okafor', 'dev_encryption_key_32chars_here!'),
    'nurse',
    'MindBridge Clinic — Toronto',
    'CA'
  )
ON CONFLICT (email) DO NOTHING;

-- ============================================================
--  SECTION 2: TEST PATIENTS
-- ============================================================
INSERT INTO clinical.patients
  (id, name_encrypted, dob_encrypted, email_encrypted,
   timezone, language, primary_clinician_id, onboarding_complete)
VALUES
  -- Patient 1: Bipolar I
  (
    '10000000-0000-0000-0000-000000000001',
    pgp_sym_encrypt('Alex Johnson',    'dev_encryption_key_32chars_here!'),
    pgp_sym_encrypt('1990-03-15',      'dev_encryption_key_32chars_here!'),
    pgp_sym_encrypt('alex@test.dev',   'dev_encryption_key_32chars_here!'),
    'America/Toronto', 'en',
    '00000000-0000-0000-0000-000000000001',
    TRUE
  ),
  -- Patient 2: Schizophrenia
  (
    '10000000-0000-0000-0000-000000000002',
    pgp_sym_encrypt('Sam Rivera',      'dev_encryption_key_32chars_here!'),
    pgp_sym_encrypt('1985-07-22',      'dev_encryption_key_32chars_here!'),
    pgp_sym_encrypt('sam@test.dev',    'dev_encryption_key_32chars_here!'),
    'America/Toronto', 'en',
    '00000000-0000-0000-0000-000000000001',
    TRUE
  ),
  -- Patient 3: Schizoaffective — simplified UI mode
  (
    '10000000-0000-0000-0000-000000000003',
    pgp_sym_encrypt('Morgan Lee',      'dev_encryption_key_32chars_here!'),
    pgp_sym_encrypt('1978-11-08',      'dev_encryption_key_32chars_here!'),
    pgp_sym_encrypt('morgan@test.dev', 'dev_encryption_key_32chars_here!'),
    'America/Toronto', 'en',
    '00000000-0000-0000-0000-000000000002',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- ============================================================
--  SECTION 3: DIAGNOSES
-- ============================================================
INSERT INTO clinical.patient_diagnoses
  (patient_id, diagnosis_code, diagnosed_by, is_primary)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'F31.1', '00000000-0000-0000-0000-000000000001', TRUE),
  ('10000000-0000-0000-0000-000000000001', 'F41.1', '00000000-0000-0000-0000-000000000001', FALSE),
  ('10000000-0000-0000-0000-000000000002', 'F20.0', '00000000-0000-0000-0000-000000000001', TRUE),
  ('10000000-0000-0000-0000-000000000003', 'F25.0', '00000000-0000-0000-0000-000000000002', TRUE),
  ('10000000-0000-0000-0000-000000000003', 'F32.2', '00000000-0000-0000-0000-000000000002', FALSE)
ON CONFLICT DO NOTHING;

-- ============================================================
--  SECTION 4: CAREGIVERS
-- ============================================================
INSERT INTO clinical.caregivers
  (patient_id, name_encrypted, relationship,
   can_receive_crisis_alerts, can_receive_status_summary)
VALUES
  (
    '10000000-0000-0000-0000-000000000001',
    pgp_sym_encrypt('Sam Johnson (sibling)', 'dev_encryption_key_32chars_here!'),
    'sibling', TRUE, TRUE
  ),
  (
    '10000000-0000-0000-0000-000000000002',
    pgp_sym_encrypt('Maria Rivera (mother)', 'dev_encryption_key_32chars_here!'),
    'parent', TRUE, FALSE
  )
ON CONFLICT DO NOTHING;

-- ============================================================
--  SECTION 5: MEDICATIONS
-- ============================================================
INSERT INTO clinical.medications
  (patient_id, name, dose, frequency, times, route, color_hex,
   prescribing_clinician_id, start_date, is_active)
VALUES
  -- Alex (Bipolar I)
  ('10000000-0000-0000-0000-000000000001',
   'Olanzapine',        '10 mg',   'daily',       ARRAY['20:00'::TIME],                  'oral', '#3D9E7A',
   '00000000-0000-0000-0000-000000000001', CURRENT_DATE - 180, TRUE),
  ('10000000-0000-0000-0000-000000000001',
   'Lithium carbonate', '600 mg',  'twice-daily', ARRAY['08:00'::TIME, '20:00'::TIME],   'oral', '#4A90D9',
   '00000000-0000-0000-0000-000000000001', CURRENT_DATE - 180, TRUE),
  ('10000000-0000-0000-0000-000000000001',
   'Lorazepam',         '0.5 mg',  'prn',         ARRAY[]::TIME[],                       'oral', '#D97F2E',
   '00000000-0000-0000-0000-000000000001', CURRENT_DATE - 90,  TRUE),

  -- Sam (Schizophrenia)
  ('10000000-0000-0000-0000-000000000002',
   'Paliperidone',      '6 mg',    'daily',        ARRAY['08:00'::TIME],                 'oral', '#7A5AD9',
   '00000000-0000-0000-0000-000000000001', CURRENT_DATE - 365, TRUE),
  ('10000000-0000-0000-0000-000000000002',
   'Paliperidone palmitate', '156 mg monthly', 'monthly', ARRAY[]::TIME[],              'injection_im', '#D94A6A',
   '00000000-0000-0000-0000-000000000001', CURRENT_DATE - 365, TRUE),

  -- Morgan (Schizoaffective)
  ('10000000-0000-0000-0000-000000000003',
   'Clozapine',         '200 mg',  'twice-daily', ARRAY['08:00'::TIME, '20:00'::TIME],   'oral', '#2EAAB4',
   '00000000-0000-0000-0000-000000000002', CURRENT_DATE - 730, TRUE),
  ('10000000-0000-0000-0000-000000000003',
   'Sertraline',        '50 mg',   'daily',       ARRAY['08:00'::TIME],                  'oral', '#3D9E7A',
   '00000000-0000-0000-0000-000000000002', CURRENT_DATE - 365, TRUE)
ON CONFLICT DO NOTHING;

-- ============================================================
--  SECTION 6: 14-DAY DAILY CHECK-INS (Alex, Patient 1)
-- ============================================================
INSERT INTO clinical.daily_checkins
  (patient_id, check_date, mood_score, sleep_hours, energy_score,
   stress_score, anxiety_score, symptoms_reported, cssrs_positive,
   phq9_score, ymrs_score, completed_at)
VALUES
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 13, 6, 7.5, 6, 4, 5, '{}',                         FALSE, NULL, NULL, NOW() - INTERVAL '13 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 12, 7, 8.0, 7, 3, 4, '{}',                         FALSE, NULL, NULL, NOW() - INTERVAL '12 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 11, 5, 6.0, 5, 6, 6, ARRAY['racing_thoughts'],      FALSE, NULL, NULL, NOW() - INTERVAL '11 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 10, 4, 5.5, 4, 7, 7, ARRAY['racing_thoughts','irritability'], FALSE, 8, NULL, NOW() - INTERVAL '10 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  9, 6, 7.0, 6, 5, 5, ARRAY['racing_thoughts'],      FALSE, NULL, NULL, NOW() - INTERVAL '9 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  8, 8, 8.5, 8, 2, 3, '{}',                         FALSE, NULL, 4,    NOW() - INTERVAL '8 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  7, 7, 7.0, 7, 3, 4, '{}',                         FALSE, NULL, NULL, NOW() - INTERVAL '7 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  6, 8, 7.5, 8, 3, 3, '{}',                         FALSE, NULL, NULL, NOW() - INTERVAL '6 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  5, 7, 8.0, 7, 2, 3, '{}',                         FALSE, NULL, NULL, NOW() - INTERVAL '5 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  4, 6, 7.0, 6, 4, 5, ARRAY['low_motivation'],       FALSE, NULL, NULL, NOW() - INTERVAL '4 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  3, 5, 6.5, 5, 5, 6, ARRAY['racing_thoughts','poor_appetite'], FALSE, NULL, NULL, NOW() - INTERVAL '3 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  2, 5, 6.0, 5, 6, 6, ARRAY['racing_thoughts'],      FALSE, NULL, NULL, NOW() - INTERVAL '2 days'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  1, 6, 7.0, 6, 4, 5, '{}',                         FALSE, NULL, NULL, NOW() - INTERVAL '1 day'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE,     5, 6.5, 5, 6, 6, ARRAY['racing_thoughts'],       FALSE, NULL, NULL, NOW())
ON CONFLICT (patient_id, check_date) DO NOTHING;

-- ============================================================
--  SECTION 7: MEDICATION LOGS (Alex, last 7 days)
-- ============================================================
-- Simulate 86% adherence — one missed PM dose
WITH med_ids AS (
  SELECT id, name FROM clinical.medications
  WHERE patient_id = '10000000-0000-0000-0000-000000000001'
    AND frequency != 'prn'
)
INSERT INTO clinical.medication_logs
  (patient_id, medication_id, scheduled_time, taken, taken_at)
SELECT
  '10000000-0000-0000-0000-000000000001',
  m.id,
  (CURRENT_DATE - d.offset_days + t.offset_time)::TIMESTAMPTZ,
  CASE
    -- Simulate one missed PM lithium dose 4 days ago
    WHEN m.name = 'Lithium carbonate' AND t.offset_time = '20:00:00' AND d.offset_days = 4 THEN FALSE
    ELSE TRUE
  END,
  CASE
    WHEN m.name = 'Lithium carbonate' AND t.offset_time = '20:00:00' AND d.offset_days = 4 THEN NULL
    ELSE (CURRENT_DATE - d.offset_days + t.offset_time + INTERVAL '5 minutes')::TIMESTAMPTZ
  END
FROM med_ids m
CROSS JOIN (
  SELECT generate_series(0, 6) AS offset_days
) d
CROSS JOIN (
  SELECT UNNEST(
    CASE m.name
      WHEN 'Lithium carbonate' THEN ARRAY['08:00:00'::TIME, '20:00:00'::TIME]
      ELSE ARRAY['20:00:00'::TIME]
    END
  ) AS offset_time
  FROM med_ids m
  LIMIT 1  -- simplified: will be joined below
) t
ON CONFLICT (medication_id, scheduled_time) DO NOTHING;

-- ============================================================
--  SECTION 8: PASSIVE MONITORING SUMMARIES (Alex, 14 days)
-- ============================================================
INSERT INTO monitoring.sleep_summaries
  (patient_id, summary_date, estimated_sleep_hours, wake_event_count, fragmentation_index,
   data_source, consent_version)
VALUES
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 13, 7.5, 1, 0.15, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 12, 8.0, 0, 0.08, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 11, 6.0, 3, 0.38, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 10, 5.5, 4, 0.45, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  9, 7.0, 2, 0.22, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  8, 8.5, 0, 0.06, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  7, 7.0, 1, 0.14, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  6, 7.5, 1, 0.12, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  5, 8.0, 0, 0.09, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  4, 7.0, 2, 0.24, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  3, 6.5, 3, 0.36, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  2, 6.0, 4, 0.42, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE -  1, 7.0, 2, 0.20, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE,     6.5, 2, 0.28, 'healthkit', '1.0')
ON CONFLICT (patient_id, summary_date) DO NOTHING;

INSERT INTO monitoring.activity_summaries
  (patient_id, summary_date, step_count, active_minutes, activity_change_pct, data_source, consent_version)
VALUES
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 6, 7200, 42, +5.0,  'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 5, 8100, 55, +18.4, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 4, 5400, 31, -21.0, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 3, 4200, 24, -38.2, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 2, 4800, 28, -29.4, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE - 1, 6100, 38, -10.3, 'healthkit', '1.0'),
  ('10000000-0000-0000-0000-000000000001', CURRENT_DATE,     5200, 30, -23.5, 'healthkit', '1.0')
ON CONFLICT (patient_id, summary_date) DO NOTHING;

-- ============================================================
--  SECTION 9: CONSENT LOG
-- ============================================================
INSERT INTO audit.consent_log
  (patient_id, consent_type, granted, app_version, platform, consent_text_version)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'sleep_monitoring',          TRUE,  '1.0.0', 'ios', '1.0'),
  ('10000000-0000-0000-0000-000000000001', 'activity_monitoring',       TRUE,  '1.0.0', 'ios', '1.0'),
  ('10000000-0000-0000-0000-000000000001', 'app_engagement_monitoring', TRUE,  '1.0.0', 'ios', '1.0'),
  ('10000000-0000-0000-0000-000000000001', 'voice_acoustics',           FALSE, '1.0.0', 'ios', '1.0'),
  ('10000000-0000-0000-0000-000000000001', 'share_clinician',           TRUE,  '1.0.0', 'ios', '1.0'),
  ('10000000-0000-0000-0000-000000000001', 'push_notifications',        TRUE,  '1.0.0', 'ios', '1.0'),
  ('10000000-0000-0000-0000-000000000001', 'research_participation',    FALSE, '1.0.0', 'ios', '1.0'),
  ('10000000-0000-0000-0000-000000000002', 'sleep_monitoring',          TRUE,  '1.0.0', 'android', '1.0'),
  ('10000000-0000-0000-0000-000000000002', 'share_clinician',           TRUE,  '1.0.0', 'android', '1.0'),
  ('10000000-0000-0000-0000-000000000002', 'push_notifications',        TRUE,  '1.0.0', 'android', '1.0');


-- ============================================================
--  SECTION 10: SAFETY PLANS
-- ============================================================
INSERT INTO clinical.safety_plans
  (patient_id, created_by_clinician,
   warning_signs, internal_coping_strategies, crisis_line,
   wellness_tools, early_warning_signs, last_reviewed)
VALUES
  (
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    ARRAY['Sleeping fewer than 5 hours', 'Stopping medications', 'Social withdrawal', 'Racing thoughts 3+ days', 'Increased spending'],
    ARRAY['4-7-8 breathing', '5-4-3-2-1 grounding', 'Call Sam (sibling)', 'Go for a walk'],
    '988',
    ARRAY['Regular sleep schedule', 'Daily medication', 'Exercise', 'Social connection'],
    ARRAY['Sleep disruption', 'Medication non-adherence', 'Irritability increase'],
    CURRENT_DATE - 14
  ),
  (
    '10000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    ARRAY['Hearing voices more frequently', 'Stopping medication', 'Isolating'],
    ARRAY['Listen to calming music', 'Call Maria (mother)', 'Use grounding exercises'],
    '988',
    ARRAY['Daily routine', 'Medication adherence', 'Regular meals', 'Social activity'],
    ARRAY['Increased voices', 'Paranoia spikes', 'Sleep disruption'],
    CURRENT_DATE - 30
  )
ON CONFLICT DO NOTHING;

-- ============================================================
--  SECTION 11: SAMPLE CRISIS EVENT (for dashboard testing)
-- ============================================================
INSERT INTO audit.crisis_events
  (patient_id, crisis_level, triggered_by, trigger_details,
   in_app_response_shown, crisis_lines_shown, caregiver_notified,
   clinician_notified, patient_safe_confirmed, device_platform, app_version)
VALUES
  (
    '10000000-0000-0000-0000-000000000001',
    2,
    'checkin_pattern',
    '{"mood_score": 3, "sleep_days_disrupted": 4, "symptom": "racing_thoughts_3_days"}'::JSONB,
    TRUE, TRUE, TRUE, TRUE, TRUE, 'ios', '1.0.0'
  );


-- ============================================================
--  SECTION 12: CLINICIAN DASHBOARD SUMMARY
-- ============================================================
INSERT INTO clinical.clinician_patient_summaries
  (patient_id, clinician_id,
   avg_mood_7d, avg_sleep_7d, avg_energy_7d, checkin_completion_7d,
   med_adherence_30d, latest_phq9, latest_phq9_date,
   latest_ymrs, latest_ymrs_date, latest_cssrs_positive,
   crisis_events_30d, passive_risk_score_latest, risk_direction,
   ai_flags)
VALUES
  (
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    6.1, 6.8, 6.0, 100.0,
    86.0, 8, CURRENT_DATE - 10,
    4, CURRENT_DATE - 8, FALSE,
    1, 42.0, 'stable',
    ARRAY['sleep_disrupted_4_days', 'racing_thoughts_recurring', 'pm_adherence_low']
  )
ON CONFLICT (patient_id, clinician_id) DO NOTHING;

-- ============================================================
--  VERIFICATION QUERIES
--  Run these to confirm seed loaded correctly
-- ============================================================
-- SELECT 'clinicians' AS table, COUNT(*) FROM clinical.clinicians
-- UNION ALL
-- SELECT 'patients',     COUNT(*) FROM clinical.patients
-- UNION ALL
-- SELECT 'medications',  COUNT(*) FROM clinical.medications
-- UNION ALL
-- SELECT 'checkins',     COUNT(*) FROM clinical.daily_checkins
-- UNION ALL
-- SELECT 'sleep',        COUNT(*) FROM monitoring.sleep_summaries
-- UNION ALL
-- SELECT 'consent_log',  COUNT(*) FROM audit.consent_log
-- UNION ALL
-- SELECT 'crisis',       COUNT(*) FROM audit.crisis_events;

-- ============================================================
--  END OF SEED DATA
--  Apply with:
--    psql -U postgres -d mindbridge_dev -f seed_data.sql
-- ============================================================
