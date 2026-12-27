const express = require('express');
const { z } = require('zod');
const { query } = require('../services/db');
const { authenticate, requireRole, wrap } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('patient'));

// Only derived daily metrics are accepted. No raw sensor data, no location, no message content.
const schema = z.object({
  date: z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/),
  consentVersion: z.string().min(1).max(10),
  sleep: z.object({
    hours: z.number().min(0).max(24),
    fragmentation: z.number().min(0).max(1).optional(),
    wakeEvents: z.number().int().min(0).max(100).optional(),
    source: z.enum(['accelerometer', 'healthkit', 'health_connect', 'wearable']).default('accelerometer'),
  }).optional(),
  activity: z.object({
    steps: z.number().int().min(0).max(200000),
    activeMinutes: z.number().int().min(0).max(1440).optional(),
    sedentaryMinutes: z.number().int().min(0).max(1440).optional(),
    source: z.enum(['healthkit', 'health_connect', 'pedometer', 'wearable']).default('pedometer'),
  }).optional(),
  engagement: z.object({
    checkinCompleted: z.boolean(),
    chatSessionCount: z.number().int().min(0).max(1000).default(0),
    copingToolUsed: z.boolean().default(false),
    medLogInteractions: z.number().int().min(0).max(1000).default(0),
    daysSinceLastCheckin: z.number().int().min(0).max(365).optional(),
    engagementScore: z.number().min(0).max(1).optional(),
  }).optional(),
});

router.post('/summary', wrap(async (req, res) => {
  const b = schema.parse(req.body);
  const consents = await query(
    'SELECT consent_type FROM clinical.patient_consent_current WHERE patient_id = $1 AND granted = TRUE',
    [req.user.id]
  );
  const granted = new Set(consents.rows.map((r) => r.consent_type));
  const stored = [];
  const denied = [];

  if (b.sleep) {
    if (!granted.has('sleep_monitoring')) denied.push('sleep');
    else {
      await query(
        `INSERT INTO monitoring.sleep_summaries (patient_id, summary_date, estimated_sleep_hours, fragmentation_index, wake_event_count, data_source, consent_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (patient_id, summary_date) DO UPDATE SET estimated_sleep_hours = EXCLUDED.estimated_sleep_hours,
           fragmentation_index = EXCLUDED.fragmentation_index, wake_event_count = EXCLUDED.wake_event_count, data_source = EXCLUDED.data_source`,
        [req.user.id, b.date, b.sleep.hours, b.sleep.fragmentation ?? null, b.sleep.wakeEvents ?? null, b.sleep.source, b.consentVersion]
      );
      stored.push('sleep');
    }
  }
  if (b.activity) {
    if (!granted.has('activity_monitoring')) denied.push('activity');
    else {
      await query(
        `INSERT INTO monitoring.activity_summaries (patient_id, summary_date, step_count, active_minutes, sedentary_minutes, data_source, consent_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (patient_id, summary_date) DO UPDATE SET step_count = EXCLUDED.step_count, active_minutes = EXCLUDED.active_minutes,
           sedentary_minutes = EXCLUDED.sedentary_minutes, data_source = EXCLUDED.data_source`,
        [req.user.id, b.date, b.activity.steps, b.activity.activeMinutes ?? null, b.activity.sedentaryMinutes ?? null, b.activity.source, b.consentVersion]
      );
      stored.push('activity');
    }
  }
  if (b.engagement) {
    if (!granted.has('app_engagement_monitoring')) denied.push('engagement');
    else {
      const e = b.engagement;
      await query(
        `INSERT INTO monitoring.app_engagement_summaries (patient_id, summary_date, checkin_completed, chat_session_count, coping_tool_used, med_log_interactions, days_since_last_checkin, engagement_score)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (patient_id, summary_date) DO UPDATE SET checkin_completed = EXCLUDED.checkin_completed, chat_session_count = EXCLUDED.chat_session_count,
           coping_tool_used = EXCLUDED.coping_tool_used, med_log_interactions = EXCLUDED.med_log_interactions,
           days_since_last_checkin = EXCLUDED.days_since_last_checkin, engagement_score = EXCLUDED.engagement_score`,
        [req.user.id, b.date, e.checkinCompleted, e.chatSessionCount, e.copingToolUsed, e.medLogInteractions, e.daysSinceLastCheckin ?? null, e.engagementScore ?? null]
      );
      stored.push('engagement');
    }
  }
  res.status(denied.length && !stored.length ? 403 : 201).json({ stored, deniedNoConsent: denied });
}));

module.exports = router;
