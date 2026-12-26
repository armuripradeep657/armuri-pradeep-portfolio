'use strict';
/**
 * Database layer — SQLite (built into Node.js 22+ via node:sqlite).
 * Single-file, zero-config, ACID transactions, WAL mode for fast concurrent reads.
 */
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'portfolio.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

// Whitelisted collections and their columns (anything else is rejected).
const COLLECTIONS = {
  education: ['degree', 'institution', 'location', 'start_year', 'end_year', 'status', 'details', 'sort_order'],
  skills: ['name', 'category', 'level', 'sort_order'],
  projects: ['title', 'description', 'tech', 'image', 'github_url', 'live_url', 'featured', 'sort_order'],
  certifications: ['title', 'issuer', 'date', 'badge', 'details', 'credential_id', 'file_url', 'image', 'sort_order'],
  achievements: ['title', 'organizer', 'date', 'details', 'file_url', 'image', 'sort_order'],
  experience: ['role', 'company', 'start_date', 'end_date', 'details', 'sort_order'],
};

const INT_FIELDS = new Set(['level', 'featured', 'sort_order']);

const PROFILE_KEYS = [
  'name', 'headline', 'roles', 'tagline', 'about', 'status_badge',
  'email', 'phone', 'whatsapp', 'location', 'college', 'degree', 'batch', 'current_year',
  'photo', 'resume_url', 'github', 'linkedin', 'instagram', 'leetcode',
];

const URL_FIELDS = new Set([
  'image', 'github_url', 'live_url', 'file_url', 'photo', 'resume_url',
  'github', 'linkedin', 'instagram', 'leetcode',
]);

const LONG_FIELDS = new Set(['about', 'details', 'description', 'tagline']);

function init() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      token_version INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS security_questions (
      user_id INTEGER PRIMARY KEY,
      q1 TEXT NOT NULL DEFAULT 'What is your favourite place?',
      a1_hash TEXT NOT NULL,
      q2 TEXT NOT NULL DEFAULT 'What is your mother''s name?',
      a2_hash TEXT NOT NULL,
      q3 TEXT NOT NULL DEFAULT 'Who is your favourite person?',
      a3_hash TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS profile (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT, email TEXT, subject TEXT, message TEXT,
      is_read INTEGER NOT NULL DEFAULT 0, ip TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
  `);
  for (const [name, fields] of Object.entries(COLLECTIONS)) {
    const cols = fields
      .map((f) => (INT_FIELDS.has(f) ? `${f} INTEGER NOT NULL DEFAULT 0` : `${f} TEXT NOT NULL DEFAULT ''`))
      .join(', ');
    db.exec(`CREATE TABLE IF NOT EXISTS ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ${cols},
      created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
    // Safe additive migration for any new columns on existing DBs
    const existing = new Set(db.prepare(`PRAGMA table_info(${name})`).all().map((c) => c.name));
    for (const f of fields) {
      if (!existing.has(f)) {
        const def = INT_FIELDS.has(f) ? 'INTEGER NOT NULL DEFAULT 0' : "TEXT NOT NULL DEFAULT ''";
        db.exec(`ALTER TABLE ${name} ADD COLUMN ${f} ${def}`);
      }
    }
  }
  seed();
}

function insert(table, obj) {
  const keys = Object.keys(obj);
  return db
    .prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
    .run(...keys.map((k) => obj[k]));
}

function seed() {
  const done = db.prepare("SELECT value FROM meta WHERE key = 'seeded'").get();
  if (done) return;

  db.exec('BEGIN');
  try {
    const profile = {
      name: 'ARMURI PRADEEP',
      headline: 'B.Tech CSE (Artificial Intelligence) Student',
      roles: 'B.Tech CSE (AI) Student, AI & Machine Learning Enthusiast, IoT Explorer, Aspiring Software Engineer',
      tagline:
        'Turning curiosity into intelligent solutions — learning, building and growing every day at Saveetha School of Engineering.',
      about:
        "I'm Armuri Pradeep, a 3rd-year B.Tech Computer Science & Engineering (Artificial Intelligence) student at Saveetha School of Engineering (SIMATS), Chennai, from the 2024 – 2028 batch.\n\nMotivated CSE (AI) student seeking software development and AI/ML opportunities where I can apply my skills in Java, Python, web development, databases, and Artificial Intelligence to build innovative, scalable, and efficient software solutions. I love solving real-world problems through hands-on projects, hackathons, and verified certifications like NPTEL's Introduction to Internet of Things (Elite, IIT Kharagpur).",
      status_badge: 'Open to internships & opportunities',
      email: 'armuripradeepkumar@gmail.com',
      phone: '+91 90591 79771',
      whatsapp: '919059179771',
      location: 'Chennai, Tamil Nadu, India',
      college: 'Saveetha School of Engineering (SIMATS)',
      degree: 'B.Tech CSE — Artificial Intelligence',
      batch: '2024 – 2028',
      current_year: '3rd Year',
      photo: '',
      resume_url: '',
      github: '',
      linkedin: '',
      instagram: '',
      leetcode: '',
    };
    const up = db.prepare('INSERT OR REPLACE INTO profile (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(profile)) up.run(k, v);

    insert('education', {
      degree: 'B.Tech — Computer Science & Engineering (Artificial Intelligence)',
      institution: 'Saveetha School of Engineering, SIMATS',
      location: 'Thandalam, Chennai, Tamil Nadu',
      start_year: '2024',
      end_year: '2028',
      status: 'Pursuing — 3rd Year',
      details:
        'NAAC A++ accredited, NIRF ranked institution. Core focus on Artificial Intelligence, Machine Learning, Data Structures, IoT and Software Engineering.',
      sort_order: 1,
    });

    const skills = [
      ['Java', 'Languages', 82], ['Python', 'Languages', 82], ['C', 'Languages', 75],
      ['C++', 'Languages', 74], ['SQL', 'Languages', 76], ['JavaScript', 'Languages', 75],
      ['HTML & CSS', 'Web & Databases', 84], ['Node.js', 'Web & Databases', 68],
      ['MySQL', 'Web & Databases', 76], ['Firebase', 'Web & Databases', 72],
      ['Machine Learning', 'AI & Core CS', 72], ['Data Structures & Algorithms', 'AI & Core CS', 76],
      ['Internet of Things', 'IoT & Tools', 78], ['Git & GitHub', 'IoT & Tools', 75],
      ['VS Code & NetBeans', 'IoT & Tools', 82], ['Google Colab', 'IoT & Tools', 78],
    ];
    skills.forEach(([name, category, level], i) => insert('skills', { name, category, level, sort_order: i + 1 }));

    insert('projects', {
      title: 'Java-Based Campus Placement Management System',
      description:
        'Developed a placement management portal for student registration, company management, and recruitment tracking.\nImplemented role-based authentication, student profile management, and placement analytics.\nIntegrated Java backend with database connectivity for efficient data management.',
      tech: 'Java, MySQL, JDBC, Role-Based Auth, Analytics',
      image: '', github_url: '', live_url: '', featured: 1, sort_order: 1,
    });

    insert('projects', {
      title: 'Intelligent Student Course Registration Using Relation',
      description:
        'Designed a web-based intelligent course registration system with prerequisite verification and timetable conflict detection.\nImplemented relation matrix and graph-based course dependency analysis for personalized course recommendations.\nIntegrated automated credit validation and academic planning features.',
      tech: 'HTML, CSS, JavaScript, Graph Algorithms, Relation Matrix',
      image: '', github_url: '', live_url: '', featured: 1, sort_order: 2,
    });

    insert('projects', {
      title: 'Hostel Allocation Management System',
      description:
        'Developed a hostel room allocation system for efficient room assignment and student accommodation management.\nImplemented room availability tracking, allocation management, and administrative controls.',
      tech: 'Java, Database, Web UI, Admin Controls',
      image: '', github_url: '', live_url: '', featured: 0, sort_order: 3,
    });

    insert('projects', {
      title: 'Secure Personal Portfolio (Full-Stack)',
      description:
        'A full-stack, database-driven portfolio with an owner-only admin CMS, JWT authentication, bcrypt password hashing, SQLite storage, live PDF resume generation, secure file uploads and custom animations — responsive on every device.',
      tech: 'Node.js, Express, SQLite, PDFKit, JavaScript, Security',
      image: '', github_url: '', live_url: '', featured: 0, sort_order: 4,
    });

    insert('certifications', {
      title: 'Introduction to Internet of Things',
      issuer: 'NPTEL · IIT Kharagpur (SWAYAM)',
      date: 'Jan – Apr 2026',
      badge: 'Elite',
      details:
        '12-week course funded by MoE, Govt. of India. Consolidated score 61% (Assignments 23.75/25, Proctored exam 37.5/75). 4 credits recommended.',
      credential_id: 'NPTEL26CS37S1151500593',
      file_url: '', image: '', sort_order: 1,
    });

    insert('certifications', {
      title: 'Ethical Hacking',
      issuer: 'Cybersecurity Training & Certification',
      date: '2025 – 2026',
      badge: 'Verified',
      details:
        'Hands-on foundations in ethical hacking, vulnerability assessment, network security fundamentals, and secure software practices.',
      credential_id: '',
      file_url: '', image: '', sort_order: 2,
    });

    insert('certifications', {
      title: 'Hackathon Participation',
      issuer: 'Inter-College Technical Hackathon',
      date: '2025 – 2026',
      badge: 'Participant',
      details:
        'Collaborated under tight deadlines to ideate, build, and pitch working software prototypes addressing real-world challenges.',
      credential_id: '',
      file_url: '', image: '', sort_order: 3,
    });

    insert('achievements', {
      title: 'One Day Seminar — Integrated Solar into Rural Development',
      organizer: 'Department of Spatial Informatics, SIMATS Engineering',
      date: '03 Jul 2024',
      details:
        'Awarded a Certificate of Participation for actively participating in the seminar on integrating solar energy into rural development.',
      file_url: '', sort_order: 1,
    });

    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', ?)").run(new Date().toISOString());
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

module.exports = { db, init, COLLECTIONS, INT_FIELDS, PROFILE_KEYS, URL_FIELDS, LONG_FIELDS, DATA_DIR };
