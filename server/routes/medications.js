const express = require('express');
const { z } = require('zod');
const { query } = require('../services/db');
const { authenticate, requireRole, wrap } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('patient'));

const hhmm = (t) => String(t).slice(0, 5);
const timeRe = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

router.get('/', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT id, name, dose, frequency, times::text[] AS times, route, is_prn, is_lai, lai_interval_days, lai_next_due,
            color_hex, side_effects_watch, notes, start_date
     FROM clinical.medications
     WHERE patient_id = $1 AND is_active = TRUE AND (end_date IS NULL OR end_date >= CURRENT_DATE)
     ORDER BY display_order, name`,
    [req.user.id]
  );
  res.json(rows.map((m) => ({
    id: m.id, name: m.name, dose: m.dose, frequency: m.frequency, times: (m.times || []).map(hhmm),
    route: m.route, isPrn: m.is_prn, isLai: m.is_lai, laiIntervalDays: m.lai_interval_days,
    laiNextDue: m.lai_next_due, color: m.color_hex, sideEffectsToWatch: m.side_effects_watch || [],
    notes: m.notes, startDate: m.start_date,
  })));
}));

const createSchema = z.object({
  name: z.string().trim().min(1).max(200),
  dose: z.string().trim().min(1).max(100),
  frequency: z.enum(['daily', 'twice-daily', 'three-times-daily', 'weekly', 'monthly', 'prn', 'custom']),
  times: z.array(z.string().regex(timeRe)).max(8).default([]),
  route: z.enum(['oral', 'injection_im', 'injection_sc', 'transdermal', 'sublingual', 'inhaled']).default('oral'),
  isLai: z.boolean().default(false),
  laiIntervalDays: z.number().int().min(1).max(365).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#2E9E7C'),
  notes: z.string().max(1000).optional(),
  sideEffectsToWatch: z.array(z.string().max(100)).max(20).default([]),
});

router.post('/', wrap(async (req, res) => {
  const b = createSchema.parse(req.body);
  const { rows } = await query(
    `INSERT INTO clinical.medications
       (patient_id, name, dose, frequency, times, route, is_prn, is_lai, lai_interval_days, color_hex, notes, side_effects_watch)
     VALUES ($1, $2, $3, $4, $5::time[], $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
    [req.user.id, b.name, b.dose, b.frequency, b.times, b.route, b.frequency === 'prn', b.isLai,
      b.laiIntervalDays ?? null, b.color, b.notes ?? null, b.sideEffectsToWatch]
  );
  res.status(201).json({ id: rows[0].id });
}));

router.delete('/:id', wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  await query('UPDATE clinical.medications SET is_active = FALSE, end_date = CURRENT_DATE WHERE id = $1 AND patient_id = $2', [id, req.user.id]);
  res.json({ ok: true });
}));

// Today's scheduled doses in the patient's own timezone, with any log already recorded.
router.get('/today', wrap(async (req, res) => {
  const tzRow = await query('SELECT timezone FROM clinical.patients WHERE id = $1', [req.user.id]);
  const tz = (tzRow.rows[0] && tzRow.rows[0].timezone) || 'UTC';
  const { rows } = await query(
    `SELECT m.id AS medication_id, m.name, m.dose, m.color_hex, m.is_lai, tt.tod::text AS time_of_day,
            (((NOW() AT TIME ZONE $2)::date + tt.tod) AT TIME ZONE $2) AS scheduled_time,
            ml.taken, ml.taken_at, ml.skipped, ml.skip_reason
     FROM clinical.medications m
     CROSS JOIN LATERAL unnest(m.times) AS tt(tod)
     LEFT JOIN clinical.medication_logs ml
       ON ml.medication_id = m.id AND ml.scheduled_time = (((NOW() AT TIME ZONE $2)::date + tt.tod) AT TIME ZONE $2)
     WHERE m.patient_id = $1 AND m.is_active = TRUE AND m.is_prn = FALSE
       AND (m.end_date IS NULL OR m.end_date >= (NOW() AT TIME ZONE $2)::date)
     ORDER BY tt.tod, m.display_order`,
    [req.user.id, tz]
  );
  res.json(rows.map((r) => ({
    medicationId: r.medication_id, name: r.name, dose: r.dose, color: r.color_hex, isLai: r.is_lai,
    time: hhmm(r.time_of_day), scheduledTime: r.scheduled_time,
    taken: !!r.taken, takenAt: r.taken_at, skipped: !!r.skipped, skipReason: r.skip_reason,
  })));
}));

const logSchema = z.object({
  medicationId: z.string().uuid(),
  scheduledTime: z.string().datetime({ offset: true }),
  taken: z.boolean(),
  skipped: z.boolean().default(false),
  skipReason: z.enum(['forgot', 'side_effects', 'felt_well', 'cost', 'supply', 'other']).optional(),
  sideEffects: z.array(z.string().max(100)).max(20).default([]),
  notes: z.string().max(500).optional(),
});

router.post('/log', wrap(async (req, res) => {
  const b = logSchema.parse(req.body);
  const owns = await query('SELECT 1 FROM clinical.medications WHERE id = $1 AND patient_id = $2', [b.medicationId, req.user.id]);
  if (!owns.rowCount) return res.status(404).json({ error: 'Medication not found' });
  const taken = b.taken && !b.skipped;
  await query(
    `INSERT INTO clinical.medication_logs
       (patient_id, medication_id, scheduled_time, taken, taken_at, skipped, skip_reason, side_effects_reported, notes)
     VALUES ($1, $2, $3, $4, CASE WHEN $4 THEN NOW() END, $5, $6, $7, $8)
     ON CONFLICT (medication_id, scheduled_time) DO UPDATE SET
       taken = EXCLUDED.taken, taken_at = EXCLUDED.taken_at, skipped = EXCLUDED.skipped, skip_reason = EXCLUDED.skip_reason,
       side_effects_reported = EXCLUDED.side_effects_reported, notes = EXCLUDED.notes`,
    [req.user.id, b.medicationId, b.scheduledTime, taken, b.skipped, b.skipReason ?? null, b.sideEffects, b.notes ?? null]
  );
  res.status(201).json({ ok: true });
}));

router.get('/adherence', wrap(async (req, res) => {
  const { rows } = await query('SELECT name, total_scheduled, total_taken, adherence_pct FROM clinical.medication_adherence_30d WHERE patient_id = $1', [req.user.id]);
  res.json(rows.map((r) => ({
    name: r.name, scheduled: Number(r.total_scheduled), taken: Number(r.total_taken),
    adherencePct: r.adherence_pct === null ? null : Number(r.adherence_pct),
  })));
}));

module.exports = router;
