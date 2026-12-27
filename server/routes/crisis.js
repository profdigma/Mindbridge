const express = require('express');
const { z } = require('zod');
const { query } = require('../services/db');
const { recordCrisisEvent } = require('../services/crisis');
const { authenticate, requireRole, wrap } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('patient'));

const eventSchema = z.object({
  level: z.number().int().min(1).max(4),
  triggeredBy: z.enum(['cssrs_response', 'explicit_disclosure', 'passive_signal', 'checkin_pattern', 'missed_engagement']),
  details: z.record(z.union([z.string().max(200), z.number(), z.boolean()])).default({}),
  platform: z.enum(['ios', 'android']).optional(),
  appVersion: z.string().max(20).optional(),
});

// The app reports an event it detected on-device (never include free-text message content).
router.post('/event', wrap(async (req, res) => {
  const b = eventSchema.parse(req.body);
  const event = await recordCrisisEvent({
    patientId: req.user.id, level: b.level, triggeredBy: b.triggeredBy,
    details: b.details, platform: b.platform || null, appVersion: b.appVersion || null,
  });
  res.status(201).json({ eventId: event.id, level: event.level });
}));

router.get('/events', wrap(async (req, res) => {
  const { rows } = await query(
    'SELECT id, crisis_level, triggered_by, created_at FROM audit.crisis_events WHERE patient_id = $1 ORDER BY created_at DESC LIMIT 50',
    [req.user.id]
  );
  res.json(rows.map((r) => ({ id: r.id, level: r.crisis_level, triggeredBy: r.triggered_by, createdAt: r.created_at })));
}));

module.exports = router;
