const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { query } = require('../services/db');
const { encrypt, decrypt } = require('../services/encryption');
const { recordCrisisEvent } = require('../services/crisis');
const { authenticate, requireRole, wrap } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('patient'));
router.use(rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false }));

// The Anthropic key lives ONLY here, on the server. The mobile app talks to this route.
const SYSTEM_PROMPT = `You are MindBridge, a compassionate AI mental health support companion for patients with schizophrenia, bipolar disorder, and related conditions.

CRITICAL SAFETY RULES - never override:
1. If the user expresses suicidal ideation, self-harm intent, or acute psychosis risk: IMMEDIATELY provide 988 and 911, stop other conversation, encourage care team contact.
2. Never provide medication dosing advice or suggest medication changes.
3. Never diagnose or re-diagnose.
4. Never validate delusional content - validate the underlying distress only.
5. Always identify yourself as an AI, not a therapist or doctor.
6. Keep responses brief and accessible (below Grade 8 reading level).
7. Always reinforce connection with the clinical team.

Tone: warm, non-judgmental, accessible. Validate before redirecting. Use CBT, DBT, mindfulness approaches naturally. Max 100 words unless a skill is requested.`;

const CRISIS_PATTERNS = [
  /suicid/i, /kill myself/i, /end my life/i, /self.harm/i, /hurt myself/i,
  /voices tell me to/i, /want to die/i, /no reason to live/i, /better off dead/i,
];

const CRISIS_REPLY = `I am really glad you told me, and I am worried about your safety. You deserve support right now.

If you might act on these thoughts, call or text 988 (Suicide and Crisis Lifeline) or call 911 now.

Please also contact your care team or someone you trust. I am an AI, so I cannot keep you safe the way a person can.`;

const bodySchema = z.object({
  sessionId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(2000),
  platform: z.enum(['ios', 'android']).optional(),
});

async function callModel(messages, model) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY || '',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model, max_tokens: 400, system: SYSTEM_PROMPT, messages }),
  });
  if (!res.ok) throw Object.assign(new Error('AI service unavailable'), { status: 502 });
  const data = await res.json();
  return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
}

router.post('/message', wrap(async (req, res) => {
  const b = bodySchema.parse(req.body);
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514';

  let sessionId = b.sessionId;
  if (sessionId) {
    const own = await query('SELECT 1 FROM clinical.chat_sessions WHERE id = $1 AND patient_id = $2', [sessionId, req.user.id]);
    if (!own.rowCount) return res.status(404).json({ error: 'Session not found' });
  } else {
    const s = await query('INSERT INTO clinical.chat_sessions (patient_id, model_version, device_platform) VALUES ($1, $2, $3) RETURNING id', [req.user.id, model, b.platform || null]);
    sessionId = s.rows[0].id;
  }

  const seqRow = await query('SELECT COALESCE(MAX(sequence_number), 0) AS n FROM clinical.chat_messages WHERE session_id = $1', [sessionId]);
  let seq = Number(seqRow.rows[0].n);
  const save = (role, text, crisis) => query(
    `INSERT INTO clinical.chat_messages (session_id, patient_id, role, content_encrypted, crisis_detected, sequence_number) VALUES ($1, $2, $3, $4, $5, $6)`,
    [sessionId, req.user.id, role, encrypt(text), crisis, ++seq]
  );

  if (CRISIS_PATTERNS.some((p) => p.test(b.message))) {
    // Crisis disclosures are never sent through the model: answer with the fixed safety reply.
    const event = await recordCrisisEvent({ patientId: req.user.id, level: 3, triggeredBy: 'explicit_disclosure', details: { source: 'chat' }, platform: b.platform || null });
    await save('user', b.message, true);
    await save('assistant', CRISIS_REPLY, false);
    await query('UPDATE clinical.chat_sessions SET crisis_flagged = TRUE, crisis_event_id = $2, message_count = message_count + 2 WHERE id = $1', [sessionId, event.id]);
    return res.json({ sessionId, reply: CRISIS_REPLY, crisis: { level: 3, eventId: event.id } });
  }

  const hist = await query('SELECT role, content_encrypted FROM clinical.chat_messages WHERE session_id = $1 ORDER BY sequence_number DESC LIMIT 20', [sessionId]);
  const history = hist.rows.reverse().filter((r) => r.role === 'user' || r.role === 'assistant').map((r) => ({ role: r.role, content: decrypt(r.content_encrypted) }));
  const reply = await callModel([...history, { role: 'user', content: b.message }], model);
  if (!reply) return res.status(502).json({ error: 'AI service returned an empty reply' });

  await save('user', b.message, false);
  await save('assistant', reply, false);
  await query('UPDATE clinical.chat_sessions SET message_count = message_count + 2 WHERE id = $1', [sessionId]);
  res.json({ sessionId, reply, crisis: null });
}));

module.exports = router;
