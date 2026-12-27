const jwt = require('jsonwebtoken');
const { query } = require('../services/db');

const sign = (id, role) =>
  jwt.sign({ sub: id, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
    issuer: 'mindbridge',
  });

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const p = jwt.verify(token, process.env.JWT_SECRET, { issuer: 'mindbridge' });
    req.user = { id: p.sub, role: p.role };
    next();
  } catch (e) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

const requireRole = (...roles) => (req, res, next) =>
  req.user && roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Forbidden' });

// Lets async route handlers throw without crashing the process.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Immutable audit trail (audit.data_access_log) for every clinician read of patient data.
async function audit(req, patientId, tableName, purpose) {
  try {
    await query(
      `INSERT INTO audit.data_access_log (accessed_by, accessed_by_role, patient_id, table_name, action, purpose, ip_address)
       VALUES ($1, $2, $3, $4, 'SELECT', $5, $6)`,
      [req.user.id, req.user.role, patientId, tableName, purpose, req.ip || null]
    );
  } catch (e) {
    console.error('Audit log write failed:', e.message);
  }
}

module.exports = { sign, authenticate, requireRole, wrap, audit };
