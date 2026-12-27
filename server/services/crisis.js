const { query } = require('./db');
const { notifyCaregivers, notifyClinician } = require('./notifications');

// Levels: 0 none, 1 elevated concern, 2 moderate, 3 high, 4 imminent.
// Decision support only. Thresholds MUST be reviewed by qualified clinicians before launch.
function assessCheckin(c, recent = []) {
  const triggers = [];
  let level = 0;
  const bump = (l, t) => { triggers.push(t); level = Math.max(level, l); };

  if (c.cssrs_ideation) bump(2, 'Reported suicidal ideation');
  if (c.cssrs_behavior) bump(3, 'Reported recent suicidal behavior');
  if (c.cssrs_plan) bump(3, 'Reported a suicide plan');
  if (c.cssrs_intent) bump(3, 'Reported suicidal intent');
  if (c.cssrs_plan && c.cssrs_intent) bump(4, 'Reported a plan with intent');
  if (c.mood_score !== null && c.mood_score !== undefined && c.mood_score <= 2) bump(2, 'Severe low mood');

  const sleeps = [c.sleep_hours, ...recent.map((r) => r.sleep_hours)]
    .filter((v) => v !== null && v !== undefined)
    .slice(0, 3)
    .map(Number);
  if (sleeps.length === 3 && sleeps.every((s) => s < 5)) bump(2, 'Severely disrupted sleep (3 nights under 5 hours)');

  return { level, triggers };
}

// crisis_events is immutable (UPDATE/DELETE are blocked by rules), so we notify first and
// then insert a single row recording what actually happened.
async function recordCrisisEvent({ patientId, level, triggeredBy, details = {}, platform = null, appVersion = null }) {
  const consents = await query(
    `SELECT consent_type FROM clinical.patient_consent_current
     WHERE patient_id = $1 AND granted = TRUE AND consent_type = 'crisis_escalation'`,
    [patientId]
  );
  const escalationConsented = consents.rows.length > 0;

  let caregiverNotified = false;
  let clinicianNotified = false;
  if (level >= 2 && escalationConsented) {
    try {
      caregiverNotified = (await notifyCaregivers(patientId, level)) > 0;
    } catch (e) { console.error('Caregiver notification failed:', e.message); }
    try {
      const p = await query('SELECT primary_clinician_id FROM clinical.patients WHERE id = $1', [patientId]);
      clinicianNotified = notifyClinician(p.rows[0] && p.rows[0].primary_clinician_id, {
        patientId, level, at: new Date().toISOString(),
      });
    } catch (e) { console.error('Clinician notification failed:', e.message); }
  }

  const { rows } = await query(
    `INSERT INTO audit.crisis_events
       (patient_id, crisis_level, triggered_by, trigger_details, in_app_response_shown, coping_tools_offered,
        crisis_lines_shown, caregiver_notified, caregiver_notified_at, clinician_notified, clinician_notified_at,
        emergency_services_prompted, device_platform, app_version)
     VALUES ($1, $2, $3, $4, TRUE, $5, $6, $7, CASE WHEN $7 THEN NOW() END, $8, CASE WHEN $8 THEN NOW() END, $9, $10, $11)
     RETURNING id, created_at`,
    [patientId, level, triggeredBy, JSON.stringify(details), level <= 2, level >= 2, caregiverNotified, clinicianNotified, level >= 4, platform, appVersion]
  );
  return { id: rows[0].id, level, caregiverNotified, clinicianNotified, escalationConsented };
}

module.exports = { assessCheckin, recordCrisisEvent };
