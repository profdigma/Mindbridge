const express = require('express');
const { z } = require('zod');
const { query } = require('../services/db');
const { encrypt } = require('../services/encryption');
const { assessCheckin, recordCrisisEvent } = require('../services/crisis');
const { authenticate, requireRole, wrap } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('patient'));

const score10 = z.number().int().min(1).max(10);
const checkinSchema = z.object({
  date: z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/),
  mood: score10,
  sleepHours: z.number().min(0).max(24).optional(),
  sleepQuality: z.number().int().min(1).max(5).optional(),
  energy: score10.optional(),
  stress: score10.optional(),
  anxiety: score10.optional(),
  appetite: z.number().int().min(1).max(5).optional(),
  symptoms: z.array(z.string().regex(/^[a-z_]{2,50}$/)).max(30).default([]),
  cssrs: z.object({
    ideation: z.boolean(), plan: z.boolean(), intent: z.boolean(), behavior: z.boolean(),
  }).default({ ideation: false, plan: false, intent: false, behavior: false }),
  phq9Score: z.number().int().min(0).max(27).optional(),
  gad7Score: z.number().int().min(0).max(21).optional(),
  notes: z.string().max(2000).optional(),
  durationSeconds: z.number().int().min(0).max(32000).optional(),
  platform: z.enum(['ios', 'android']).optional(),
  appVersion: z.string().max(20).optional(),
});

const polarity = (mood) => (mood <= 3 ? 'depressed' : mood >= 8 ? 'elevated' : 'neutral');

router.post('/', wrap(async (req, res) => {
  const b = checkinSchema.parse(req.body);
  const positive = b.cssrs.ideation || b.cssrs.plan || b.cssrs.intent || b.cssrs.behavior;

  const { rows } = await query(
    `INSERT INTO clinical.daily_checkins
       (patient_id, check_date, mood_score, mood_polarity, sleep_hours, sleep_quality, energy_score, stress_score,
        anxiety_score, appetite_score, symptoms_reported, cssrs_ideation, cssrs_plan, cssrs_intent, cssrs_behavior,
        cssrs_positive, phq9_score, gad7_score, notes_encrypted, duration_seconds, device_platform)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
     ON CONFLICT (patient_id, check_date) DO UPDATE SET
       mood_score = EXCLUDED.mood_score, mood_polarity = EXCLUDED.mood_polarity, sleep_hours = EXCLUDED.sleep_hours,
       sleep_quality = EXCLUDED.sleep_quality, energy_score = EXCLUDED.energy_score, stress_score = EXCLUDED.stress_score,
       anxiety_score = EXCLUDED.anxiety_score, appetite_score = EXCLUDED.appetite_score,
       symptoms_reported = EXCLUDED.symptoms_reported, cssrs_ideation = EXCLUDED.cssrs_ideation,
       cssrs_plan = EXCLUDED.cssrs_plan, cssrs_intent = EXCLUDED.cssrs_intent, cssrs_behavior = EXCLUDED.cssrs_behavior,
       cssrs_positive = EXCLUDED.cssrs_positive, phq9_score = EXCLUDED.phq9_score, gad7_score = EXCLUDED.gad7_score,
       notes_encrypted = EXCLUDED.notes_encrypted, duration_seconds = EXCLUDED.duration_seconds,
       device_platform = EXCLUDED.device_platform, completed_at = NOW()
     RETURNING id, mood_score, sleep_hours, cssrs_ideation, cssrs_plan, cssrs_intent, cssrs_behavior`,
    [req.user.id, b.date, b.mood, polarity(b.mood), b.sleepHours ?? null, b.sleepQuality ?? null, b.energy ?? null,
      b.stress ?? null, b.anxiety ?? null, b.appetite ?? null, b.symptoms, b.cssrs.ideation, b.cssrs.plan,
      b.cssrs.intent, b.cssrs.behavior, positive, b.phq9Score ?? null, b.gad7Score ?? null,
      b.notes ? encrypt(b.notes) : null, b.durationSeconds ?? null, b.platform ?? null]
  );
  const saved = rows[0];

  const prev = await query(
    'SELECT sleep_hours FROM clinical.daily_checkins WHERE patient_id = $1 AND check_date < $2 ORDER BY check_date DESC LIMIT 2',
    [req.user.id, b.date]
  );
  const { level, triggers } = assessCheckin(saved, prev.rows);
  let crisis = null;
  if (level >= 2) {
    const event = await recordCrisisEvent({
      patientId: req.user.id, level, triggeredBy: positive ? 'cssrs_response' : 'checkin_pattern',
      details: { triggers }, platform: b.platform || null, appVersion: b.appVersion || null,
    });
    crisis = { level, eventId: event.id };
  }
  res.status(201).json({ id: saved.id, crisis });
}));

router.get('/', wrap(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 90);
  const { rows } = await query(
    `SELECT check_date, mood_score, sleep_hours, energy_score, stress_score, anxiety_score, symptoms_reported, cssrs_positive
     FROM clinical.daily_checkins WHERE patient_id = $1 AND check_date >= CURRENT_DATE - $2::int ORDER BY check_date DESC`,
    [req.user.id, days]
  );
  res.json(rows.map((r) => ({
    date: r.check_date, mood: r.mood_score, sleep: r.sleep_hours === null ? null : Number(r.sleep_hours),
    energy: r.energy_score, stress: r.stress_score, anxiety: r.anxiety_score,
    symptoms: r.symptoms_reported, flagged: r.cssrs_positive,
  })));
}));

module.exports = router;
