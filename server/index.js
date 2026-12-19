// server/index.js — minimal backend scaffolding
const express = require('express');
const { Pool } = require('pg');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();
app.use(helmet());
app.use(express.json());

// Rate limiting
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }));

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/checkins', require('./routes/checkins'));       // Daily check-in data
app.use('/api/medications', require('./routes/medications')); // Medication logs
app.use('/api/crisis', require('./routes/crisis'));           // Crisis alerts (WebSocket)
app.use('/api/clinician', require('./routes/clinician'));     // Clinician dashboard
app.use('/api/passive', require('./routes/passive'));         // Passive monitoring summaries

// WebSocket for real-time crisis alerts to clinician dashboard
const { Server } = require('socket.io');
const io = new Server(server);
io.on('connection', (socket) => {
  socket.on('join-clinician-room', ({ clinicianId, token }) => {
    // Verify token, join room for real-time alerts
  });
});

app.listen(3000);
