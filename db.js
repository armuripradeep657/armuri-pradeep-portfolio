'use strict';
/**
 * Database layer — SQLite (built into Node.js 22+ via node:sqlite).
 * Single-file, zero-config, ACID transactions, WAL mode for fast concurrent reads.
 */
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/portfolio-data' : path.join(__dirname, 'data'));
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
      photo: '/certs/profile-photo.webp',
      resume_url: '',
      github: 'https://github.com/armuripradeep657',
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
      title: 'SIMATS Campus Placement Management System',
      description:
        'Full-stack placement portal for student registration, company management, and recruitment tracking.\nImplemented role-based authentication, student profile management, and placement analytics.',
      tech: 'TypeScript, React, Database, Role-Based Auth, Vercel',
      image: '',
      github_url: 'https://github.com/armuripradeep657/campus-placement-management',
      live_url: 'https://campus-placement-management-psi.vercel.app/',
      featured: 1, sort_order: 1,
    });

    insert('projects', {
      title: 'FoodBridge AI — Surplus Food Redistribution',
      description:
        'Enterprise AI-powered surplus food donation and NGO redistribution platform.\nConnects restaurants and donors to local NGOs using Haversine geospatial matching and AI microbiological expiry prediction.',
      tech: 'Next.js, TypeScript, Predictive AI, Tailwind CSS, GitHub Pages',
      image: '',
      github_url: 'https://github.com/armuripradeep657/foodbridge-ai',
      live_url: 'https://armuripradeep657.github.io/foodbridge-ai/',
      featured: 1, sort_order: 2,
    });

    insert('projects', {
      title: 'Grand Stay — Hotel Booking Web App',
      description:
        'Interactive hotel room reservation and hospitality booking platform with room browsing, booking workflows, and responsive UI.',
      tech: 'TypeScript, React, Web App, Vercel',
      image: '',
      github_url: 'https://github.com/armuripradeep657/Hotel-booking',
      live_url: 'https://hotel-booking-grand-stay.vercel.app/',
      featured: 1, sort_order: 3,
    });

    insert('projects', {
      title: 'Usha Cement Work — Billing & Business Management',
      description:
        'Production billing and business management web application built for tracking orders, invoices, customers, and daily operations.',
      tech: 'TypeScript, React, Billing System, Vercel',
      image: '',
      github_url: 'https://github.com/armuripradeep657/Usha',
      live_url: 'https://ushacementwork-ucw.vercel.app/',
      featured: 0, sort_order: 4,
    });

    insert('projects', {
      title: 'Sri Lakshmi Penchil Narasimha Swamy Cement Work',
      description:
        'Dedicated digital billing and business management web portal for managing cement work estimates, billing records, and client workflows.',
      tech: 'TypeScript, React, Invoicing, Vercel',
      image: '',
      github_url: 'https://github.com/armuripradeep657/Sri-Lakshmi-Penchil-Narasimha-Swamy-Cement-Work-',
      live_url: 'https://slpnscw-slp-bill-1072.vercel.app/',
      featured: 0, sort_order: 5,
    });

    insert('projects', {
      title: 'Campus Placement Allocation Portal',
      description:
        'Interactive campus placement allocation platform streamlining student placement matching, recruitment schedules, and status tracking.',
      tech: 'TypeScript, React, Placement Allocation, Vercel',
      image: '',
      github_url: 'https://github.com/armuripradeep657/campus-placement-management-system',
      live_url: 'https://campus-placement-management-system-olive.vercel.app/',
      featured: 0, sort_order: 6,
    });

    insert('projects', {
      title: 'Intelligent Student Course Registration Using Relation',
      description:
        'Web-based intelligent course registration system with prerequisite verification and timetable conflict detection.\nImplemented relation matrix and graph-based course dependency analysis for personalized course recommendations.',
      tech: 'TypeScript, Graph Algorithms, Relation Matrix, Web UI',
      image: '',
      github_url: 'https://github.com/armuripradeep657/Student-course-registration',
      live_url: '',
      featured: 0, sort_order: 7,
    });

    insert('projects', {
      title: 'Hostel Allocation Management System',
      description:
        'Hostel room allocation system for efficient room assignment, room availability tracking, student accommodation management, and administrative controls.',
      tech: 'TypeScript, Database, Allocation Engine, Admin Controls',
      image: '',
      github_url: 'https://github.com/armuripradeep657/HOSTEL-ALLOCATION',
      live_url: '',
      featured: 0, sort_order: 8,
    });

    insert('projects', {
      title: 'SmartFleet — Intelligent Vehicle Booking System',
      description:
        'Intelligent vehicle rental and reservation management system featuring AI recommendations, predictive maintenance, GPS tracking, and dynamic pricing.',
      tech: 'C++, TypeScript, AI Recommendation, Dynamic Pricing',
      image: '',
      github_url: 'https://github.com/armuripradeep657/Vehicle-Booking-System',
      live_url: '',
      featured: 0, sort_order: 9,
    });

    insert('projects', {
      title: 'REDFORGE — LLM-Driven Red-Teaming Generator',
      description:
        'LLM-driven synthetic attack scenario generator designed for automated AI red-teaming and security evaluation workflows.',
      tech: 'TypeScript, LLMs, AI Security, Red-Teaming',
      image: '',
      github_url: 'https://github.com/armuripradeep657/redforge',
      live_url: '',
      featured: 0, sort_order: 10,
    });

    insert('certifications', {
      title: 'Introduction to Internet of Things',
      issuer: 'NPTEL · IIT Kharagpur (SWAYAM)',
      date: 'Jan – Apr 2026',
      badge: 'Elite',
      details:
        '12-week course funded by MoE, Govt. of India. Consolidated score 61% (Assignments 23.75/25, Proctored exam 37.5/75). 4 credits recommended.',
      credential_id: 'NPTEL26CS37S1151500593',
      file_url: '/certs/nptel-iot-elite.pdf', image: '', sort_order: 1,
    });

    insert('certifications', {
      title: 'Vibeathon — VelTech CyberCatalyst 2026',
      issuer: 'Vel Tech University · Dept. of CSE (Cyber Security), SoC',
      date: '12 – 13 Feb 2026',
      badge: 'National Conclave',
      details:
        'Certificate of Participation for actively participating in VIBEATHON as part of VelTech CyberCatalyst 2026, a National Level Academia-Industry Conclave in Chennai.',
      credential_id: '',
      file_url: '/certs/vibeathon-cybercatalyst-2026.jpg',
      image: '/certs/vibeathon-cybercatalyst-2026.jpg',
      sort_order: 2,
    });

    insert('certifications', {
      title: 'Hardware Hackathon 3.0',
      issuer: 'Prathyusha Engineering College · Dept. of ECE (IEEE / GDG)',
      date: '06 Mar 2026',
      badge: 'Hackathon',
      details:
        'Certificate of Participation for active participation in Hardware Hackathon 3.0 held at Prathyusha Engineering College (Autonomous, NAAC A Grade).',
      credential_id: '',
      file_url: '/certs/hardware-hackathon-3.jpg',
      image: '/certs/hardware-hackathon-3.jpg',
      sort_order: 3,
    });

    insert('certifications', {
      title: 'Ethical Hacking',
      issuer: 'Cybersecurity Training & Certification',
      date: '2025 – 2026',
      badge: 'Verified',
      details:
        'Hands-on foundations in ethical hacking, vulnerability assessment, network security fundamentals, and secure software practices.',
      credential_id: '',
      file_url: '', image: '', sort_order: 4,
    });

    insert('achievements', {
      title: 'One Day Seminar — Integrated Solar into Rural Development',
      organizer: 'Department of Spatial Informatics, SIMATS Engineering',
      date: '03 Jul 2024',
      details:
        'Awarded a Certificate of Participation for actively participating in the seminar on integrating solar energy into rural development.',
      file_url: '/certs/simats-solar-seminar.pdf', image: '', sort_order: 1,
    });

    insert('achievements', {
      title: 'International Day for the Preservation of Ozone Layer — Quiz (100%)',
      organizer: 'Government Degree College, Jaggampeta · Dept. of Chemistry',
      date: '16 Sep 2025',
      details:
        'Participated in the online quiz on "International Day for the Preservation of Ozone Layer" and secured 100% marks. Certificate ID: KGUNMK-CE000225.',
      file_url: '/certs/ozone-layer-quiz-100.jpg',
      image: '/certs/ozone-layer-quiz-100.jpg',
      sort_order: 2,
    });

    insert('achievements', {
      title: 'Antariksh Challenge: Exploring Space Knowledge',
      organizer: 'PVKN Government College (A), Chittoor · Dept. of Physics & Electronics',
      date: '23 Aug 2025',
      details:
        'Successfully completed the National Level Online Quiz on "Antariksh Challenge: Exploring Space Knowledge" in celebration of National Space Day.',
      file_url: '/certs/antariksh-space-challenge.jpg',
      image: '/certs/antariksh-space-challenge.jpg',
      sort_order: 3,
    });

    insert('achievements', {
      title: 'Quiz on the Income Tax Act, 2025',
      organizer: 'Income Tax Department (CBDT, New Delhi) · MyGov',
      date: '2025',
      details:
        'Certificate of Participation from the Directorate of Income Tax (CBDT) & MyGov for awareness on simplified provisions, taxpayer-friendly measures, and key reforms under the Income Tax Act, 2025.',
      file_url: '/certs/income-tax-act-2025.jpg',
      image: '/certs/income-tax-act-2025.jpg',
      sort_order: 4,
    });

    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', ?)").run(new Date().toISOString());
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

module.exports = { db, init, COLLECTIONS, INT_FIELDS, PROFILE_KEYS, URL_FIELDS, LONG_FIELDS, DATA_DIR };
