# Armuri Pradeep — Full-Stack Portfolio

A modern, animated, database-driven personal portfolio for **Armuri Pradeep** (B.Tech CSE — Artificial Intelligence, Saveetha School of Engineering, 2024–2028 batch) with an owner-only Admin CMS.

## Features

- **Unique Theme & Animations ("Neon Aurora")**: Dark/Light theme toggle, hexagonal monogram opening splash animation, interactive neural-network particle canvas, 3D tilt cards, scroll reveal choreography, magnetic buttons, and animated skill bars.
- **Responsive Across All Devices**: Designed for mobile phones, tablets, desktops, and Chrome/Edge/Safari/Firefox browsers.
- **SQLite Database**: Built-in `node:sqlite` database (`data/portfolio.db`) running in WAL mode with ACID transactions — zero external DB setup required.
- **Owner-Only Admin CMS (`/admin`)**:
  - Edit Profile, Education, Skills, Projects, Certifications, Achievements, and Experience.
  - Upload photos, project covers, resume PDF, and certificate PDFs/images (verified by magic bytes).
  - Read, mark read/unread, reply, and delete contact form messages.
  - Change password or sign out of all devices.
- **Full Security**:
  - Public visitors can only view content and submit the contact form.
  - Password hashed with `bcryptjs` (cost 12) + timing-safe login.
  - `HttpOnly`, `SameSite=Strict` JWT session cookies with token-version revocation.
  - Strict Content Security Policy (`helmet`), CSRF header & origin checks, rate limiting on login/contact/API, honeypot bot trap, SQL parameterized queries, and XSS escaping.

## Quick Start

```bash
npm install
npm start
```

- **Public Portfolio**: http://localhost:3000
- **Admin Panel**: http://localhost:3000/admin

### First-Time Admin Login

When you start the server for the first time, it automatically creates your owner account (`armuripradeepkumar@gmail.com`) and saves a temporary password in `data/ADMIN_FIRST_LOGIN.txt`.

1. Open `http://localhost:3000/admin` and sign in.
2. Go to **Security** and set your own strong password (the temporary file is deleted automatically).
3. If you ever forget your password, reset it from the terminal:
   ```bash
   npm run set-password -- "YourNewStrongPassword123"
   ```

## Environment Variables (Optional, for Hosting)

| Variable | Description | Default |
|---|---|---|
| `PORT` | HTTP port | `3000` |
| `NODE_ENV` | Set to `production` behind HTTPS | development |
| `TRUST_PROXY` | Set to `1` behind Render/Railway/Nginx | unset |
| `JWT_SECRET` | 32+ char secret for signing cookies | auto-generated in `data/.jwt_secret` |
| `ADMIN_EMAIL` | Initial owner email | `armuripradeepkumar@gmail.com` |
| `ADMIN_PASSWORD` | Initial owner password | auto-generated |
| `DATA_DIR` | Directory for SQLite DB & uploads | `./data` |
