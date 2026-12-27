const express = require('express');
const { z } = require('zod');
const { pool, query } = require('../services/db');
const { encrypt, decrypt } = require('../services/encryption');
const { authenticate, requireRole, wrap } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('patient'));

router.get('/me', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT p.timezone, p.language, p.health_literacy, p.cognitive_support, p.onboarding_complete,
            p.name_encrypted, c.name_encrypted AS clinician_name, c.phone_encrypted AS clinician_phone
     FROM clinical.patients p
     LEFT JOIN clinical.clinicians c ON c.id = p.primary_clinician_id
     WHERE p.id = $1`,
    [req.user.id]
  );
  const p = rows[0];
  if (!p) return res.status(404).json({ error: 'Patient not found' });
  res.json({
    id: req.user.id,
    name: decrypt(p.name_encrypted),
    timezone: p.timezone,
    language: p.language,
    healthLiteracy: p.health_literacy,
    cognitiveSupport: p.cognitive_support,
    onboardingComplete: p.onboarding_complete,
    clinician: p.clinician_name ? { name: decrypt(p.clinician_name), phone: decrypt(p.clinician_phone) } : null,
  });
}));

const patchSchema = z.object({
  timezone: z.string().max(50),
  language: z.string().max(10),
  healthLiteracy: z.enum(['simplified', 'standard', 'advanced']),
  cognitiveSupport: z.boolean(),
  onboardingComplete: z.boolean(),
}).partial();

router.patch('/me', wrap(async (req, res) => {
  const b = patchSchema.parse(req.body);
  const columns = { timezone: 'timezone', language: 'language', healthLiteracy: 'health_literacy', cognitiveSupport: 'cognitive_support', onboardingComplete: 'onboarding_complete' };
  const sets = [];
  const vals = [];
  for (const [key, col] of Object.entries(columns)) {
    if (b[key] !== undefined) { vals.push(b[key]); sets.push(col + ' = $' + vals.length); }
  }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to update' });
  vals.push(req.user.id);
  await query('UPDATE clinical.patients SET ' + sets.join(', ') + ' WHERE id = $' + vals.length, vals);
  res.json({ ok: true });
}));

// ---- Consent (append-only audit log) ----
const consentSchema = z.object({
  consentType: z.string().regex(/^[a-z0-9_-]{3,100}$/),
  granted: z.boolean(),
  consentTextVersion: z.string().min(1).max(10),
  appVersion: z.string().max(20).optional(),
  platform: z.enum(['ios', 'android']).optional(),
});

router.post('/me/consents', wrap(async (req, res) => {
  const b = consentSchema.parse(req.body);
  await query(
    `INSERT INTO audit.consent_log (patient_id, consent_type, granted, ip_address, app_version, platform, consent_text_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [req.user.id, b.consentType, b.granted, req.ip || null, b.appVersion || null, b.platform || null, b.consentTextVersion]
  );
  res.status(201).json({ ok: true });
}));

router.get('/me/consents', wrap(async (req, res) => {
  const { rows } = await query(
    'SELECT consent_type, granted, granted_at FROM clinical.patient_consent_current WHERE patient_id = $1',
    [req.user.id]
  );
  res.json(rows.map((r) => ({ consentType: r.consent_type, granted: r.granted, grantedAt: r.granted_at })));
}));

// ---- Caregivers ----
const caregiverSchema = z.object({
  name: z.string().trim().min(1).max(200),
  relationship: z.enum(['parent', 'spouse', 'sibling', 'friend', 'other']),
  phone: z.string().max(40).optional(),
  email: z.string().email().max(254).optional(),
  pushToken: z.string().max(200).optional(),
  canReceiveCrisisAlerts: z.boolean().default(false),
  canReceiveStatusSummary: z.boolean().default(false),
  canReceiveMissedCheckin: z.boolean().default(false),
  canReceiveMedMissed: z.boolean().default(false),
});

router.get('/me/caregivers', wrap(async (req, res) => {
  const { rows } = await query('SELECT * FROM clinical.caregivers WHERE patient_id = $1 AND active = TRUE ORDER BY created_at', [req.user.id]);
  res.json(rows.map((r) => ({
    id: r.id,
    name: decrypt(r.name_encrypted),
    relationship: r.relationship,
    phone: decrypt(r.phone_encrypted),
    canReceiveCrisisAlerts: r.can_receive_crisis_alerts,
    canReceiveStatusSummary: r.can_receive_status_summary,
    canReceiveMissedCheckin: r.can_receive_missed_checkin,
    canReceiveMedMissed: r.can_receive_med_missed,
  })));
}));

router.post('/me/caregivers', wrap(async (req, res) => {
  const b = caregiverSchema.parse(req.body);
  const { rows } = await query(
    `INSERT INTO clinical.caregivers
       (patient_id, name_encrypted, relationship, phone_encrypted, email_encrypted, push_token,
        can_receive_crisis_alerts, can_receive_status_summary, can_receive_missed_checkin, can_receive_med_missed)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [req.user.id, encrypt(b.name), b.relationship, encrypt(b.phone), encrypt(b.email), b.pushToken || null,
      b.canReceiveCrisisAlerts, b.canReceiveStatusSummary, b.canReceiveMissedCheckin, b.canReceiveMedMissed]
  );
  res.status(201).json({ id: rows[0].id });
}));

router.delete('/me/caregivers/:id', wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  await query('UPDATE clinical.caregivers SET active = FALSE WHERE id = $1 AND patient_id = $2', [id, req.user.id]);
  res.json({ ok: true });
}));

// ---- Safety plan (versioned: a new row per update, old rows kept) ----
const planSchema = z.object({
  warningSigns: z.array(z.string().max(300)).max(20).default([]),
  copingStrategies: z.array(z.string().max(300)).max(20).default([]),
  wellnessTools: z.array(z.string().max(300)).max(20).default([]),
  earlyWarningSigns: z.array(z.string().max(300)).max(20).default([]),
});

router.get('/me/safety-plan', wrap(async (req, res) => {
  const { rows } = await query('SELECT * FROM clinical.safety_plans WHERE patient_id = $1 AND active = TRUE', [req.user.id]);
  const r = rows[0];
  if (!r) return res.json(null);
  res.json({
    version: r.version,
    warningSigns: r.warning_signs,
    copingStrategies: r.internal_coping_strategies,
    wellnessTools: r.wellness_tools,
    earlyWarningSigns: r.early_warning_signs,
    crisisLine: r.crisis_line,
    emergencyNumber: r.emergency_number,
  });
}));

router.put('/me/safety-plan', wrap(async (req, res) => {
  const b = planSchema.parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const prev = await client.query('SELECT version FROM clinical.safety_plans WHERE patient_id = $1 AND active = TRUE FOR UPDATE', [req.user.id]);
    const version = prev.rows[0] ? prev.rows[0].version + 1 : 1;
    await client.query('UPDATE clinical.safety_plans SET active = FALSE WHERE patient_id = $1 AND active = TRUE', [req.user.id]);
    await client.query(
      `INSERT INTO clinical.safety_plans (patient_id, warning_signs, internal_coping_strategies, wellness_tools, early_warning_signs, version, last_reviewed)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE)`,
      [req.user.id, b.warningSigns, b.copingStrategies, b.wellnessTools, b.earlyWarningSigns, version]
    );
    await client.query('COMMIT');
    res.json({ version });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}));

module.exports = router;
