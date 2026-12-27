require('dotenv').config();
const http = require('http');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { pool } = require('./services/db');
const { setIo } = require('./services/notifications');

for (const key of ['DATABASE_URL', 'JWT_SECRET', 'ENCRYPTION_KEY']) {
  if (!process.env[key]) { console.error('Missing required env var: ' + key); process.exit(1); }
}
if (process.env.JWT_SECRET.length < 32) { console.error('JWT_SECRET must be at least 32 characters'); process.exit(1); }
if (!/^[0-9a-fA-F]{64}$/.test(process.env.ENCRYPTION_KEY)) { console.error('ENCRYPTION_KEY must be 64 hex characters (32 bytes)'); process.exit(1); }

const app = express();
const server = http.createServer(app);
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

const origins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(helmet());
app.use(cors({ origin: origins.length ? origins : false }));
app.use(express.json({ limit: '100kb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (e) {
    res.status(503).json({ status: 'db_unavailable' });
  }
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/patients', require('./routes/patients'));
app.use('/api/checkins', require('./routes/checkins'));
app.use('/api/medications', require('./routes/medications'));
app.use('/api/crisis', require('./routes/crisis'));
app.use('/api/passive', require('./routes/passive'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api/clinicians', require('./routes/clinicians'));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, req, res, next) => {
  if (err && err.name === 'ZodError') {
    return res.status(400).json({ error: 'Validation failed', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  }
  console.error(err && err.message);
  const status = err && err.status ? err.status : 500;
  res.status(status).json({ error: status < 500 ? err.message : 'Internal server error' });
});

// Real-time crisis alerts for the clinician dashboard. Only authenticated clinicians may connect.
const io = new Server(server, { cors: { origin: origins.length ? origins : false } });
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    const p = jwt.verify(token, process.env.JWT_SECRET, { issuer: 'mindbridge' });
    if (p.role !== 'clinician') return next(new Error('Forbidden'));
    socket.data.clinicianId = p.sub;
    next();
  } catch (e) {
    next(new Error('Unauthorized'));
  }
});
io.on('connection', (socket) => { socket.join('clinician:' + socket.data.clinicianId); });
setIo(io);

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log('MindBridge API listening on port ' + port));

process.on('SIGTERM', () => server.close(() => pool.end().then(() => process.exit(0))));
