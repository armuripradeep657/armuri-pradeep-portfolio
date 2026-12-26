'use strict';
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const {
  db, init, COLLECTIONS, INT_FIELDS, PROFILE_KEYS, URL_FIELDS, LONG_FIELDS, DATA_DIR,
} = require('./db');
const { streamResumePdf } = require('./resume-pdf');
const {
  isCloudEnabled, syncFromCloud, pushToCloud,
  saveCloudUpload, getCloudUpload, listCloudUploads, deleteCloudUpload,
} = require('./cloud-store');

const PROD = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(DATA_DIR, 'uploads');
const PUBLIC_DIR = path.join(__dirname, 'public');
const COOKIE = 'ap_session';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

init();
const SECRET = getSecret();
ensureAdmin();

/* ------------------------------------------------------------------ helpers */
function getSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32) return process.env.JWT_SECRET;
  const f = path.join(DATA_DIR, '.jwt_secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}

function ensureAdmin() {
  if (db.prepare('SELECT id FROM users LIMIT 1').get()) return;
  const email = (process.env.ADMIN_EMAIL || 'armuripradeepkumar@gmail.com').toLowerCase();
  if (process.env.ADMIN_PASSWORD_HASH && /^\$2[aby]\$\d{2}\$.{53}$/.test(process.env.ADMIN_PASSWORD_HASH)) {
    db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, process.env.ADMIN_PASSWORD_HASH);
    return;
  }
  const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');
  db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, bcrypt.hashSync(password, 12));
  if (!process.env.ADMIN_PASSWORD && !process.env.VERCEL) {
    const file = path.join(DATA_DIR, 'ADMIN_FIRST_LOGIN.txt');
    fs.writeFileSync(
      file,
      `Admin email   : ${email}\nTemp password : ${password}\n\n1) Open /admin and log in.\n2) Go to "Security" and set your own password.\n3) Delete this file.\n`,
      { mode: 0o600 },
    );
    console.log(`\n[admin] Owner account created for ${email}. Temporary password saved in ${file}\n`);
  }
}

function clean(field, value) {
  if (INT_FIELDS.has(field)) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return 0;
    if (field === 'level') return Math.max(0, Math.min(100, n));
    if (field === 'featured') return n ? 1 : 0;
    return Math.max(-100000, Math.min(100000, n));
  }
  const s = String(value ?? '').trim().slice(0, LONG_FIELDS.has(field) ? 6000 : 500);
  if (URL_FIELDS.has(field) && s && !/^(https:\/\/|http:\/\/|\/uploads\/[a-f0-9]{32}\.(jpg|png|webp|gif|pdf)$|\/certs\/[a-z0-9._-]+\.(jpg|png|webp|gif|pdf)$)/i.test(s)) {
    throw new Error(`"${field}" must be a link starting with https:// or an uploaded file`);
  }
  return s;
}

const getProfile = () => {
  const o = {};
  for (const r of db.prepare('SELECT key, value FROM profile').all()) o[r.key] = r.value;
  return o;
};
const listCollection = (name) => db.prepare(`SELECT * FROM ${name} ORDER BY sort_order ASC, id ASC`).all();
const getAllContent = () => {
  const out = { profile: getProfile() };
  for (const name of Object.keys(COLLECTIONS)) out[name] = listCollection(name);
  return out;
};

/* ------------------------------------------------------------------ app */
const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY || process.env.VERCEL) app.set('trust proxy', 1);

// Enforce HTTPS in production
if (PROD) {
  app.use((req, res, next) => {
    const proto = req.get('x-forwarded-proto');
    if (proto && proto !== 'https') {
      return res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
    }
    next();
  });
}

const FILE_RE = /^[a-f0-9]{32}\.(jpg|png|webp|gif|pdf)$/;
const EXT_MIME = {
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.pdf': 'application/pdf',
};

// Pre-bundled certificates & profile photo: view-only inline headers, no indexing
app.use(
  '/certs',
  express.static(path.join(PUBLIC_DIR, 'certs'), {
    index: false,
    dotfiles: 'deny',
    maxAge: 0,
    setHeaders: (res, filePath) => {
      res.set('Content-Disposition', 'inline');
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('X-Robots-Tag', 'noindex, noarchive, noimageindex');
      res.set('Cross-Origin-Resource-Policy', 'same-origin');
      if (/profile-cutout\.png$/i.test(filePath)) {
        res.set('Cache-Control', 'no-cache, must-revalidate');
      } else {
        res.set('Cache-Control', 'public, max-age=86400');
      }
    },
  }),
);

// Uploaded media: served strictly inline from Private Vercel Blob (cloud) or local UPLOAD_DIR
app.get('/uploads/:name', async (req, res, next) => {
  try {
    const name = req.params.name;
    if (!FILE_RE.test(name)) return res.status(404).end();
    const ext = path.extname(name).toLowerCase();
    const contentType = EXT_MIME[ext] || 'application/octet-stream';
    res.set('Content-Type', contentType);
    res.set('Content-Disposition', 'inline');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Robots-Tag', 'noindex, noarchive, noimageindex');
    res.set('Cross-Origin-Resource-Policy', 'same-origin');
    res.set('Cache-Control', 'private, max-age=86400');

    if (isCloudEnabled()) {
      const blob = await getCloudUpload(name);
      if (blob && blob.stream) {
        for await (const chunk of blob.stream) res.write(chunk);
        return res.end();
      }
    }
    const localPath = path.join(UPLOAD_DIR, name);
    if (fs.existsSync(localPath)) {
      return res.sendFile(name, { root: UPLOAD_DIR });
    }
    res.status(404).end();
  } catch (e) { next(e); }
});

// Live ATS-friendly Resume PDF (the ONLY downloadable document; synced from cloud DB)
app.get('/api/resume/pdf', async (req, res, next) => {
  try {
    await syncFromCloud(db);
    res.set('Cross-Origin-Resource-Policy', 'same-origin');
    await streamResumePdf(res, getAllContent(), { download: false });
  } catch (e) { next(e); }
});
app.get('/api/resume/download', async (req, res, next) => {
  try {
    await syncFromCloud(db);
    res.set('Cross-Origin-Resource-Policy', 'same-origin');
    await streamResumePdf(res, getAllContent(), { download: true });
  } catch (e) { next(e); }
});

// Sync cloud database before every API route (force fresh on auth & mutations)
app.use('/api', async (req, res, next) => {
  try {
    const force = req.method !== 'GET' || req.path.startsWith('/auth');
    await syncFromCloud(db, { force });
    next();
  } catch (e) { next(e); }
});

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        mediaSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'"],
        frameSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        upgradeInsecureRequests: PROD ? [] : null,
      },
    },
    hsts: PROD ? { maxAge: 63072000, includeSubDomains: true, preload: true } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }),
);
app.use((req, res, next) => {
  res.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), interest-cohort=()');
  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// CSRF protection: state-changing API calls must come from our own pages.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Requested-With') !== 'fetch') return res.status(403).json({ error: 'Forbidden' });
  const origin = req.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== req.get('host')) return res.status(403).json({ error: 'Bad origin' });
    } catch {
      return res.status(403).json({ error: 'Bad origin' });
    }
  }
  next();
});

const json429 = (msg) => ({ standardHeaders: 'draft-7', legacyHeaders: false, message: { error: msg } });
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, ...json429('Too many requests, slow down.') }));
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5, skipSuccessfulRequests: true,
  ...json429('Too many login attempts. Try again in 15 minutes.'),
});
const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 8,
  ...json429('Too many recovery attempts. Try again in 15 minutes.'),
});
const msgLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, ...json429('Too many messages. Please try later.') });

/* ------------------------------------------------------------------ auth */
function issueSession(res, user) {
  const token = jwt.sign({ sub: user.id, v: user.token_version }, SECRET, { expiresIn: '8h', algorithm: 'HS256' });
  res.cookie(COOKIE, token, { httpOnly: true, secure: PROD, sameSite: 'strict', maxAge: 8 * 3600 * 1000, path: '/' });
}

function requireAdmin(req, res, next) {
  const token = req.cookies[COOKIE];
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const p = jwt.verify(token, SECRET, { algorithms: ['HS256'] });
    const u = db.prepare('SELECT id, email, token_version FROM users WHERE id = ?').get(p.sub);
    if (!u || u.token_version !== p.v) throw new Error('revoked');
    req.user = u;
    res.set('Cache-Control', 'no-store');
    next();
  } catch {
    res.clearCookie(COOKIE, { path: '/' });
    res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

const DUMMY_HASH = bcrypt.hashSync('timing-safe-dummy-password', 12);

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 200);
  const password = String(req.body?.password || '').slice(0, 200);
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok) return res.status(401).json({ error: 'Invalid email or password' });
  issueSession(res, u);
  res.json({ ok: true, email: u.email });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAdmin, (req, res) => res.json({ email: req.user.email }));

app.put('/api/auth/password', requireAdmin, async (req, res) => {
  const current = String(req.body?.current || '');
  const next = String(req.body?.next || '');
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!(await bcrypt.compare(current, u.password_hash))) return res.status(400).json({ error: 'Current password is wrong' });
  if (next.length < 10 || next.length > 128 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) {
    return res.status(400).json({ error: 'New password needs 10+ characters with letters and numbers' });
  }
  db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
    .run(await bcrypt.hash(next, 12), u.id);
  await pushToCloud(db);
  issueSession(res, db.prepare('SELECT * FROM users WHERE id = ?').get(u.id));
  const f = path.join(DATA_DIR, 'ADMIN_FIRST_LOGIN.txt');
  if (fs.existsSync(f)) fs.unlinkSync(f);
  res.json({ ok: true });
});

app.post('/api/auth/logout-all', requireAdmin, async (req, res) => {
  db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(req.user.id);
  await pushToCloud(db);
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ password recovery (security questions + email reset) */
const DEFAULT_QUESTIONS = [
  'What is your favourite place?',
  "What is your mother's name?",
  'Who is your favourite person?',
];
const normAns = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 120);
const strongPw = (pw) => pw.length >= 10 && pw.length <= 128 && /[A-Za-z]/.test(pw) && /\d/.test(pw);

app.get('/api/auth/security-questions', requireAdmin, (req, res) => {
  const row = db.prepare('SELECT q1, q2, q3 FROM security_questions WHERE user_id = ?').get(req.user.id);
  res.json({
    configured: Boolean(row),
    questions: row ? [row.q1, row.q2, row.q3] : DEFAULT_QUESTIONS,
  });
});

app.put('/api/auth/security-questions', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!(await bcrypt.compare(String(b.current || ''), u.password_hash))) {
    return res.status(400).json({ error: 'Current password is wrong' });
  }
  const q1 = String(b.q1 || DEFAULT_QUESTIONS[0]).trim().slice(0, 160) || DEFAULT_QUESTIONS[0];
  const q2 = String(b.q2 || DEFAULT_QUESTIONS[1]).trim().slice(0, 160) || DEFAULT_QUESTIONS[1];
  const q3 = String(b.q3 || DEFAULT_QUESTIONS[2]).trim().slice(0, 160) || DEFAULT_QUESTIONS[2];
  const a1 = normAns(b.a1), a2 = normAns(b.a2), a3 = normAns(b.a3);
  if (a1.length < 2 || a2.length < 2 || a3.length < 2) {
    return res.status(400).json({ error: 'Please answer all 3 security questions (at least 2 characters each).' });
  }
  const [h1, h2, h3] = await Promise.all([bcrypt.hash(a1, 12), bcrypt.hash(a2, 12), bcrypt.hash(a3, 12)]);
  db.prepare(`
    INSERT INTO security_questions (user_id, q1, a1_hash, q2, a2_hash, q3, a3_hash, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      q1 = excluded.q1, a1_hash = excluded.a1_hash,
      q2 = excluded.q2, a2_hash = excluded.a2_hash,
      q3 = excluded.q3, a3_hash = excluded.a3_hash,
      updated_at = CURRENT_TIMESTAMP
  `).run(u.id, q1, h1, q2, h2, q3, h3);
  await pushToCloud(db);
  res.json({ ok: true, configured: true, questions: [q1, q2, q3] });
});

app.post('/api/auth/recovery/questions', recoveryLimiter, (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 200);
  const u = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  const row = u ? db.prepare('SELECT q1, q2, q3 FROM security_questions WHERE user_id = ?').get(u.id) : null;
  if (!row) {
    return res.json({
      configured: false,
      questions: DEFAULT_QUESTIONS,
      message: 'Security questions are not set up for this account yet. Sign in and set them under Security -> Recovery Questions.',
    });
  }
  res.json({ configured: true, questions: [row.q1, row.q2, row.q3] });
});

app.post('/api/auth/recovery/reset-by-questions', recoveryLimiter, async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || '').trim().toLowerCase().slice(0, 200);
  const next = String(b.next || '');
  if (!strongPw(next)) {
    return res.status(400).json({ error: 'New password needs 10+ characters with letters and numbers' });
  }
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const sq = u ? db.prepare('SELECT * FROM security_questions WHERE user_id = ?').get(u.id) : null;
  const [ok1, ok2, ok3] = await Promise.all([
    bcrypt.compare(normAns(b.a1), sq ? sq.a1_hash : DUMMY_HASH),
    bcrypt.compare(normAns(b.a2), sq ? sq.a2_hash : DUMMY_HASH),
    bcrypt.compare(normAns(b.a3), sq ? sq.a3_hash : DUMMY_HASH),
  ]);
  if (!u || !sq || !ok1 || !ok2 || !ok3) {
    return res.status(401).json({ error: 'One or more security answers did not match.' });
  }
  db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
    .run(await bcrypt.hash(next, 12), u.id);
  await pushToCloud(db);
  const f = path.join(DATA_DIR, 'ADMIN_FIRST_LOGIN.txt');
  if (fs.existsSync(f)) fs.unlinkSync(f);
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

app.post('/api/auth/recovery/request-email', recoveryLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 200);
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return res.status(400).json({
      smtpConfigured: false,
      error: 'Email SMTP is not configured on this server yet. Use Security Questions to reset right now, or configure SMTP_HOST, SMTP_USER & SMTP_PASS for email reset links.',
    });
  }
  const u = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);
  if (u) {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = Date.now() + 15 * 60 * 1000;
    db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(u.id);
    db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)').run(u.id, tokenHash, expiresAt);
    await pushToCloud(db);
    const origin = `${req.protocol}://${req.get('host')}`;
    const resetLink = `${origin}/admin?reset=${encodeURIComponent(rawToken)}`;
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      });
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: u.email,
        subject: 'ARMURI PRADEEP Portfolio — Password Reset Link',
        text: `Click this link to reset your Owner Admin password (valid for 15 minutes):\n\n${resetLink}\n\nIf you did not request this, ignore this email.`,
        html: `<p>Click the button below to reset your <strong>ARMURI PRADEEP</strong> Owner Admin password (valid for 15 minutes):</p><p><a href="${resetLink}" style="display:inline-block;padding:12px 20px;background:#00a88f;color:#fff;text-decoration:none;border-radius:8px;font-weight:700">Reset Password</a></p><p>Or copy this link: ${resetLink}</p>`,
      });
    } catch (err) {
      console.error('[smtp] reset email error:', err.message);
      return res.status(500).json({ error: 'Could not send reset email. Check your SMTP settings or use Security Questions.' });
    }
  }
  res.json({ ok: true, message: 'If that owner email exists, a reset link has been sent (valid for 15 minutes).' });
});

app.post('/api/auth/recovery/reset-by-token', recoveryLimiter, async (req, res) => {
  const token = String(req.body?.token || '').trim();
  const next = String(req.body?.next || '');
  if (!token) return res.status(400).json({ error: 'Reset link is missing or invalid.' });
  if (!strongPw(next)) {
    return res.status(400).json({ error: 'New password needs 10+ characters with letters and numbers' });
  }
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const row = db.prepare('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0').get(tokenHash);
  if (!row || row.expires_at < Date.now()) {
    return res.status(400).json({ error: 'Reset link is invalid or has expired. Please request a new one.' });
  }
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(row.id);
    db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
      .run(await bcrypt.hash(next, 12), row.user_id);
    db.exec('COMMIT');
    await pushToCloud(db);
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  }
  const f = path.join(DATA_DIR, 'ADMIN_FIRST_LOGIN.txt');
  if (fs.existsSync(f)) fs.unlinkSync(f);
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ public content & live version */
app.get('/api/version', (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  const v = db.prepare("SELECT value FROM meta WHERE key = 'version'").get()?.value || '1';
  res.json({ version: v, cloud: isCloudEnabled() });
});

app.get('/api/content', (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  const out = getAllContent();
  out.version = db.prepare("SELECT value FROM meta WHERE key = 'version'").get()?.value || '1';
  res.json(out);
});

/* ------------------------------------------------------------------ admin: profile & collections */
app.put('/api/profile', requireAdmin, async (req, res) => {
  try {
    const up = db.prepare(
      'INSERT INTO profile (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    );
    const body = req.body || {};
    const entries = PROFILE_KEYS.filter((k) => Object.hasOwn(body, k)).map((k) => [k, clean(k, body[k])]);
    db.exec('BEGIN');
    for (const [k, v] of entries) up.run(k, v);
    db.exec('COMMIT');
    await pushToCloud(db);
    res.json(getProfile());
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    res.status(400).json({ error: e.message });
  }
});

function collectionOr404(req, res) {
  const fields = Object.hasOwn(COLLECTIONS, req.params.col) ? COLLECTIONS[req.params.col] : null;
  if (!fields) res.status(404).json({ error: 'Unknown collection' });
  return fields;
}

app.post('/api/c/:col', requireAdmin, async (req, res) => {
  const fields = collectionOr404(req, res);
  if (!fields) return;
  try {
    const body = req.body || {};
    const keys = fields.filter((f) => Object.hasOwn(body, f));
    if (!keys.length) return res.status(400).json({ error: 'Nothing to save' });
    const vals = keys.map((k) => clean(k, body[k]));
    const r = db
      .prepare(`INSERT INTO ${req.params.col} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
      .run(...vals);
    await pushToCloud(db);
    res.json(db.prepare(`SELECT * FROM ${req.params.col} WHERE id = ?`).get(r.lastInsertRowid));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.put('/api/c/:col/:id', requireAdmin, async (req, res) => {
  const fields = collectionOr404(req, res);
  if (!fields) return;
  const id = parseInt(req.params.id, 10);
  try {
    const body = req.body || {};
    const keys = fields.filter((f) => Object.hasOwn(body, f));
    if (!keys.length) return res.status(400).json({ error: 'Nothing to save' });
    const vals = keys.map((k) => clean(k, body[k]));
    const r = db
      .prepare(`UPDATE ${req.params.col} SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(...vals, id);
    if (!r.changes) return res.status(404).json({ error: 'Not found' });
    await pushToCloud(db);
    res.json(db.prepare(`SELECT * FROM ${req.params.col} WHERE id = ?`).get(id));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.delete('/api/c/:col/:id', requireAdmin, async (req, res) => {
  const fields = collectionOr404(req, res);
  if (!fields) return;
  const r = db.prepare(`DELETE FROM ${req.params.col} WHERE id = ?`).run(parseInt(req.params.id, 10));
  if (!r.changes) return res.status(404).json({ error: 'Not found' });
  await pushToCloud(db);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ admin: uploads (Private Vercel Blob / local) */
const MIME = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'application/pdf': '.pdf',
};
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (req, file, cb) =>
    MIME[file.mimetype] ? cb(null, true) : cb(new Error('Only JPG, PNG, WEBP, GIF or PDF files are allowed')),
});

function magicBytesOk(buf, mimetype) {
  if (!buf || buf.length < 12) return false;
  switch (mimetype) {
    case 'image/jpeg': return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'image/png': return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'image/gif': return buf.subarray(0, 4).toString('latin1') === 'GIF8';
    case 'image/webp': return buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP';
    case 'application/pdf': return buf.subarray(0, 5).toString('latin1') === '%PDF-';
    default: return false;
  }
}

app.post('/api/upload', requireAdmin, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File too large (max 10 MB)' : err.message });
    if (!req.file || !req.file.buffer) return res.status(400).json({ error: 'No file received' });
    if (!magicBytesOk(req.file.buffer, req.file.mimetype)) {
      return res.status(400).json({ error: 'File content does not match its type' });
    }
    try {
      const filename = crypto.randomBytes(16).toString('hex') + MIME[req.file.mimetype];
      if (isCloudEnabled()) {
        await saveCloudUpload(filename, req.file.buffer, req.file.mimetype);
      } else {
        fs.writeFileSync(path.join(UPLOAD_DIR, filename), req.file.buffer);
      }
      res.json({ url: `/uploads/${filename}`, name: req.file.originalname, size: req.file.size });
    } catch (e) {
      console.error('[upload]', e);
      res.status(500).json({ error: 'Could not store uploaded file' });
    }
  });
});

app.get('/api/uploads', requireAdmin, async (req, res, next) => {
  try {
    if (isCloudEnabled()) return res.json(await listCloudUploads(FILE_RE));
    const files = fs.readdirSync(UPLOAD_DIR).filter((f) => FILE_RE.test(f)).map((f) => {
      const st = fs.statSync(path.join(UPLOAD_DIR, f));
      return { name: f, url: `/uploads/${f}`, size: st.size, modified: st.mtime };
    }).sort((a, b) => b.modified - a.modified);
    res.json(files);
  } catch (e) { next(e); }
});

app.delete('/api/uploads/:name', requireAdmin, async (req, res, next) => {
  try {
    if (!FILE_RE.test(req.params.name)) return res.status(400).json({ error: 'Bad file name' });
    if (isCloudEnabled()) {
      await deleteCloudUpload(req.params.name);
      return res.json({ ok: true });
    }
    const fp = path.join(UPLOAD_DIR, req.params.name);
    if (!fs.existsSync(fp)) return res.status(404).json({ error: 'Not found' });
    fs.unlinkSync(fp);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ------------------------------------------------------------------ messages (contact form) */
const EMAIL_RE = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,}$/i;
app.post('/api/messages', msgLimiter, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (b.website) return res.json({ ok: true }); // honeypot: silently drop bots
    const name = String(b.name || '').trim().slice(0, 100);
    const email = String(b.email || '').trim().slice(0, 200);
    const subject = String(b.subject || '').trim().slice(0, 200);
    const message = String(b.message || '').trim().slice(0, 3000);
    if (name.length < 2) return res.status(400).json({ error: 'Please enter your name' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email' });
    if (message.length < 5) return res.status(400).json({ error: 'Message is too short' });
    db.prepare('INSERT INTO messages (name, email, subject, message, ip) VALUES (?, ?, ?, ?, ?)')
      .run(name, email, subject, message, req.ip || '');
    await pushToCloud(db);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
app.get('/api/messages', requireAdmin, (req, res) =>
  res.json(db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 500').all()));
app.patch('/api/messages/:id', requireAdmin, async (req, res, next) => {
  try {
    db.prepare('UPDATE messages SET is_read = ? WHERE id = ?').run(req.body?.is_read ? 1 : 0, parseInt(req.params.id, 10));
    await pushToCloud(db);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
app.delete('/api/messages/:id', requireAdmin, async (req, res, next) => {
  try {
    db.prepare('DELETE FROM messages WHERE id = ?').run(parseInt(req.params.id, 10));
    await pushToCloud(db);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ------------------------------------------------------------------ pages */
app.get(['/admin', '/admin/'], (req, res) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.set('Cache-Control', 'no-store');
  res.sendFile('admin.html', { root: PUBLIC_DIR });
});
app.get(['/resume', '/resume/'], (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile('resume.html', { root: PUBLIC_DIR });
});
app.use(
  express.static(PUBLIC_DIR, {
    index: 'index.html',
    extensions: ['html'],
    maxAge: 0,
    setHeaders: (res, fp) => {
      if (/\.(html|css|js)$/i.test(fp)) res.set('Cache-Control', 'no-cache, must-revalidate');
    },
  }),
);

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((req, res) => res.status(404).sendFile('404.html', { root: PUBLIC_DIR }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  res.status(500).json({ error: 'Server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n  Portfolio running  ->  http://localhost:${PORT}`);
    console.log(`  Admin panel        ->  http://localhost:${PORT}/admin\n`);
  });
}

module.exports = app;
