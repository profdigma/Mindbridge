// Outbound alerts: Expo push (caregivers) and Socket.IO (clinician dashboard).
let io = null;

const setIo = (instance) => { io = instance; };

async function sendExpoPush(tokens, { title, body, data }) {
  const messages = tokens
    .filter((t) => typeof t === 'string' && /^Expo(nent)?PushToken\[/.test(t))
    .map((to) => ({ to, title, body, data, sound: 'default', priority: 'high' }));
  if (!messages.length) return 0;
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(messages),
  });
  if (!res.ok) throw new Error('Expo push failed with status ' + res.status);
  return messages.length;
}

// Notification text is deliberately generic: no diagnosis, no details, no patient name.
async function notifyCaregivers(patientId, level) {
  const { query } = require('./db');
  const { rows } = await query(
    `SELECT push_token FROM clinical.caregivers
     WHERE patient_id = $1 AND active = TRUE AND can_receive_crisis_alerts = TRUE AND push_token IS NOT NULL`,
    [patientId]
  );
  return sendExpoPush(rows.map((r) => r.push_token), {
    title: 'MindBridge care alert',
    body: 'Someone in your care circle may need support. Please check in with them.',
    data: { type: 'crisis_alert', level },
  });
}

function notifyClinician(clinicianId, payload) {
  if (!io || !clinicianId) return false;
  const room = 'clinician:' + clinicianId;
  const connected = io.sockets.adapter.rooms.get(room);
  if (!connected || connected.size === 0) return false;
  io.to(room).emit('crisis-alert', payload);
  return true;
}

module.exports = { setIo, sendExpoPush, notifyCaregivers, notifyClinician };
