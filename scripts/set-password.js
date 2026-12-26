'use strict';
// Reset the owner password from the terminal (use if you ever forget it).
// Usage:  npm run set-password -- "YourNewStrongPassword123"
const bcrypt = require('bcryptjs');
const { db, init } = require('../db');

init();
const pw = process.argv[2];
if (!pw || pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
  console.error('Password must be 10+ characters and contain letters and numbers.\nUsage: npm run set-password -- "NewPassword123"');
  process.exit(1);
}
const email = (process.argv[3] || process.env.ADMIN_EMAIL || 'armuripradeepkumar@gmail.com').toLowerCase();
const hash = bcrypt.hashSync(pw, 12);
const u = db.prepare('SELECT id FROM users LIMIT 1').get();
if (u) db.prepare('UPDATE users SET email = ?, password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(email, hash, u.id);
else db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, hash);
console.log(`Owner password updated for ${email}. All old sessions were signed out.`);
