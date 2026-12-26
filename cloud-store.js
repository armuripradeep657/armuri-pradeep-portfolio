'use strict';
/**
 * Private Cloud Persistence Layer (Vercel Blob — access: 'private').
 * - When BLOB_READ_WRITE_TOKEN is present (Vercel Production/Preview):
 *   1) Persists the entire SQLite database state atomically to `state/portfolio-db.json`
 *      inside the PRIVATE Blob store (never publicly accessible!) and hydrates across
 *      serverless instances so every admin change syncs immediately everywhere.
 *   2) Stores all uploaded photos/PDFs securely under `uploads/<filename>` inside
 *      the PRIVATE Blob store and streams them strictly through our Express route.
 * - Locally (without BLOB_READ_WRITE_TOKEN): no-op; local SQLite + disk uploads are used.
 */
const { COLLECTIONS } = require('./db');

const STATE_KEY = 'state/portfolio-db.json';
const UPLOAD_PREFIX = 'uploads/';

let _blob = null;
async function blobSdk() {
  if (!_blob) _blob = await import('@vercel/blob');
  return _blob;
}

const isCloudEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

let lastSyncMs = 0;
let syncInFlight = null;

function exportDbSnapshot(db) {
  const snap = {
    version: Date.now(),
    users: db.prepare('SELECT id, email, password_hash, token_version, created_at FROM users').all(),
    security_questions: db.prepare('SELECT user_id, q1, a1_hash, q2, a2_hash, q3, a3_hash, updated_at FROM security_questions').all(),
    password_resets: db.prepare('SELECT id, user_id, token_hash, expires_at, used, created_at FROM password_resets').all(),
    profile: db.prepare('SELECT key, value FROM profile').all(),
    messages: db.prepare('SELECT id, name, email, subject, message, is_read, ip, created_at FROM messages').all(),
    collections: {},
  };
  for (const name of Object.keys(COLLECTIONS)) {
    snap.collections[name] = db.prepare(`SELECT * FROM ${name}`).all();
  }
  return snap;
}

function hydrateDbFromSnapshot(db, snap) {
  if (!snap || typeof snap !== 'object') return;
  db.exec('BEGIN');
  try {
    if (Array.isArray(snap.users) && snap.users.length) {
      db.exec('DELETE FROM users');
      const st = db.prepare('INSERT INTO users (id, email, password_hash, token_version, created_at) VALUES (?, ?, ?, ?, ?)');
      for (const u of snap.users) st.run(u.id, u.email, u.password_hash, u.token_version ?? 0, u.created_at || '');
    }
    if (Array.isArray(snap.security_questions)) {
      db.exec('DELETE FROM security_questions');
      const st = db.prepare('INSERT INTO security_questions (user_id, q1, a1_hash, q2, a2_hash, q3, a3_hash, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const s of snap.security_questions) st.run(s.user_id, s.q1, s.a1_hash, s.q2, s.a2_hash, s.q3, s.a3_hash, s.updated_at || '');
    }
    if (Array.isArray(snap.password_resets)) {
      db.exec('DELETE FROM password_resets');
      const st = db.prepare('INSERT INTO password_resets (id, user_id, token_hash, expires_at, used, created_at) VALUES (?, ?, ?, ?, ?, ?)');
      for (const r of snap.password_resets) st.run(r.id, r.user_id, r.token_hash, r.expires_at, r.used ?? 0, r.created_at || '');
    }
    if (Array.isArray(snap.profile) && snap.profile.length) {
      db.exec('DELETE FROM profile');
      const st = db.prepare('INSERT INTO profile (key, value) VALUES (?, ?)');
      for (const r of snap.profile) {
        const val = r.key === 'photo' && (r.value === '/certs/profile-photo.webp' || r.value === '/certs/profile-photo.jpg')
          ? '/certs/profile-cutout.png'
          : (r.value ?? '');
        st.run(r.key, val);
      }
    }
    if (Array.isArray(snap.messages)) {
      db.exec('DELETE FROM messages');
      const st = db.prepare('INSERT INTO messages (id, name, email, subject, message, is_read, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const m of snap.messages) st.run(m.id, m.name ?? '', m.email ?? '', m.subject ?? '', m.message ?? '', m.is_read ?? 0, m.ip ?? '', m.created_at || '');
    }
    if (snap.collections && typeof snap.collections === 'object') {
      for (const [name, fields] of Object.entries(COLLECTIONS)) {
        const rows = snap.collections[name];
        if (!Array.isArray(rows)) continue;
        db.exec(`DELETE FROM ${name}`);
        const cols = ['id', ...fields, 'created_at', 'updated_at'];
        const st = db.prepare(`INSERT INTO ${name} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`);
        for (const row of rows) {
          st.run(...cols.map((c) => row[c] ?? (c === 'created_at' || c === 'updated_at' ? '' : '')));
        }
      }
    }
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('version', ?)").run(String(snap.version || Date.now()));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

async function readStreamText(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

async function syncFromCloud(db, { force = false } = {}) {
  if (!isCloudEnabled()) return;
  const now = Date.now();
  if (!force && now - lastSyncMs < 1500) return;
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    try {
      const { get } = await blobSdk();
      const res = await get(STATE_KEY, { access: 'private', useCache: false });
      lastSyncMs = Date.now();
      if (!res || res.statusCode !== 200 || !res.stream) return;
      const text = await readStreamText(res.stream);
      const snap = JSON.parse(text);
      const localV = Number(db.prepare("SELECT value FROM meta WHERE key = 'version'").get()?.value || 0);
      if ((snap.version || 0) > localV) {
        hydrateDbFromSnapshot(db, snap);
      }
    } catch (err) {
      // If state doesn't exist yet on first boot, ignore cleanly
      if (!/not found|404|BlobNotFoundError/i.test(String(err?.message || err?.name || ''))) {
        console.error('[cloud-store] syncFromCloud error:', err.message);
      }
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

async function pushToCloud(db) {
  const version = Date.now();
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('version', ?)").run(String(version));
  if (!isCloudEnabled()) return version;
  const snap = exportDbSnapshot(db);
  snap.version = version;
  const { put } = await blobSdk();
  await put(STATE_KEY, JSON.stringify(snap), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
  lastSyncMs = Date.now();
  return version;
}

async function saveCloudUpload(filename, buffer, contentType) {
  const { put } = await blobSdk();
  await put(UPLOAD_PREFIX + filename, buffer, {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType,
  });
}

async function getCloudUpload(filename) {
  const { get } = await blobSdk();
  try {
    const res = await get(UPLOAD_PREFIX + filename, { access: 'private' });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    return res;
  } catch {
    return null;
  }
}

async function listCloudUploads(fileRe) {
  const { list } = await blobSdk();
  const { blobs } = await list({ prefix: UPLOAD_PREFIX, limit: 500 });
  return blobs
    .map((b) => {
      const name = b.pathname.slice(UPLOAD_PREFIX.length);
      return { name, url: `/uploads/${name}`, size: b.size, modified: b.uploadedAt };
    })
    .filter((f) => fileRe.test(f.name))
    .sort((a, b) => new Date(b.modified) - new Date(a.modified));
}

async function deleteCloudUpload(filename) {
  const { del } = await blobSdk();
  await del(UPLOAD_PREFIX + filename);
}

module.exports = {
  isCloudEnabled,
  syncFromCloud,
  pushToCloud,
  saveCloudUpload,
  getCloudUpload,
  listCloudUploads,
  deleteCloudUpload,
};
