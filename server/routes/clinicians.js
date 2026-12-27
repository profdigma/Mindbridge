const express = require('express');
const { z } = require('zod');
const { query } = require('../services/db');
const { decrypt } = require('../services/encryption');
const { authenticate, requireRole, wrap, audit } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('clinician'));

// A clinician sees only patients assigned to them who have granted share_clinician consent.
router.get('/patients', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT p.id, p.name_encrypted, lc.check_date AS last_checkin, lc.mood_score, lc.cssrs_positive,
            cs.events_30d, cs.max_level_ever, cs.last_crisis_at
     FROM clinical.patients p
     JOIN clinical.patient_consent_current c ON c.patient_id = p.id AND c.consent_type = 'share_clinician' AND c.granted = TRUE
     LEFT JOIN LATERAL (
       SELECT check_date, mood_score, cssrs_positive FROM clinical.daily_checkins d
       WHERE d.patient_id = p.id ORDER BY check_date DESC LIMIT 1
     ) lc ON TRUE
     LEFT JOIN audit.crisis_summary_clinician cs ON cs.patient_id = p.id
     WHERE p.primary_clinician_id = $1 AND p.account_status = 'active'
     ORDER BY cs.last_crisis_at DESC NULLS LAST`,
    [req.user.id]
  );
  res.json(rows.map((r) => ({
    id: r.id, name: decrypt(r.name_encrypted), lastCheckin: r.last_checkin, mood: r.mood_score,
    flagged: !!r.cssrs_positive, crisisEvents30d: Number(r.events_30d || 0),
    maxCrisisLevel: r.max_level_ever || 0, lastCrisisAt: r.last_crisis_at,
  })));
}));

async function requireAccess(req, res, next) {
  try {
    const patientId = z.string().uuid().parse(req.params.patientId);
    const { rows } = await query(
      `SELECT 1 FROM clinical.patients p
       JOIN clinical.patient_consent_current c ON c.patient_id = p.id AND c.consent_type = 'share_clinician' AND c.granted = TRUE
       WHERE p.id = $2 AND p.primary_clinician_id = $1`,
      [req.user.id, patientId]
    );
    if (!rows.length) return res.status(403).json({ error: 'No access to this patient' });
    req.patientId = patientId;
    next();
  } catch (e) {
    next(e);
  }
}

router.get('/patients/:patientId/overview', requireAccess, wrap(async (req, res) => {
  const id = req.patientId;
  const [mood, adherence, crisis, risk] = await Promise.all([
    query('SELECT check_date, mood_score, sleep_hours, energy_score, cssrs_positive, mood_7d_avg, sleep_7d_avg FROM clinical.mood_trend_14d WHERE patient_id = $1 ORDER BY check_date', [id]),
    query('SELECT name, total_scheduled, total_taken, adherence_pct FROM clinical.medication_adherence_30d WHERE patient_id = $1', [id]),
    query('SELECT id, crisis_level, triggered_by, created_at, caregiver_notified, clinician_notified FROM audit.crisis_events WHERE patient_id = $1 ORDER BY created_at DESC LIMIT 20', [id]),
    query('SELECT signal_date, composite_risk_score, risk_direction FROM monitoring.passive_risk_signal WHERE patient_id = $1 ORDER BY signal_date DESC LIMIT 14', [id]),
  ]);
  await audit(req, id, 'patient_overview', 'clinical_review');
  res.json({ moodTrend: mood.rows, adherence: adherence.rows, crisisEvents: crisis.rows, riskSignals: risk.rows });
}));

module.exports = router;
