/* =====================================================================
   Admin CMS — owner-only editing. All writes require a valid session
   cookie (httpOnly, SameSite=Strict) + custom header; verified server-side.
   ===================================================================== */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
  const safeUrl = (u) => (/^(https?:\/\/|\/uploads\/|\/certs\/)/i.test(String(u || '')) ? String(u) : '');

  // [key, label, type, required, hint, full]
  const PROFILE_FIELDS = [
    ['photo', 'Profile photo', 'photo', 0, 'Upload from your device or take a photo with your camera (JPG, PNG, WEBP up to 10 MB)', 'full'],
    ['name', 'Full name', 'text', 1], ['headline', 'Headline', 'text'],
    ['roles', 'Typing roles (comma separated)', 'text', 0, 'Shown with the typing animation in the hero', 'full'],
    ['tagline', 'Hero tagline', 'textarea', 0, '', 'full'],
    ['about', 'About me', 'textarea', 0, 'Leave an empty line between paragraphs', 'full'],
    ['status_badge', 'Status badge', 'text'], ['current_year', 'Current year (e.g. 3rd Year)', 'text'],
    ['degree', 'Degree', 'text'], ['college', 'College', 'text'], ['batch', 'Batch', 'text'], ['location', 'Location', 'text'],
    ['email', 'Email', 'text'], ['phone', 'Phone', 'text'],
    ['whatsapp', 'WhatsApp number (with country code, digits only)', 'text'],
    ['resume_url', 'Custom Resume PDF (optional — leave empty to use auto-generated live Resume)', 'file', 0, 'Upload a PDF from your device or paste a direct PDF link', 'full'],
    ['github', 'GitHub URL', 'url'], ['linkedin', 'LinkedIn URL', 'url'], ['instagram', 'Instagram URL', 'url'], ['leetcode', 'LeetCode URL', 'url'],
  ];

  const SCHEMA = {
    education: { label: 'Education', sub: 'Degrees and schools', t: 'degree', s: 'institution', fields: [
      ['degree', 'Degree / Course', 'text', 1, '', 'full'], ['institution', 'Institution', 'text', 0, '', 'full'], ['location', 'Location', 'text'],
      ['status', 'Status (e.g. Pursuing — 3rd Year)', 'text'], ['start_year', 'Start year', 'text'], ['end_year', 'End year', 'text'],
      ['details', 'Details', 'textarea', 0, '', 'full'], ['sort_order', 'Display order', 'number']] },
    skills: { label: 'Skills', sub: 'Grouped by category with level bars', t: 'name', s: 'category', fields: [
      ['name', 'Skill name', 'text', 1], ['category', 'Category (e.g. Programming)', 'text'],
      ['level', 'Level', 'range', 0, '', 'full'], ['sort_order', 'Display order', 'number']] },
    projects: { label: 'Projects', sub: 'Your work & builds', t: 'title', s: 'tech', img: 'image', fields: [
      ['title', 'Title', 'text', 1, '', 'full'], ['description', 'Description', 'textarea', 0, '', 'full'],
      ['tech', 'Technologies (comma separated)', 'text', 0, '', 'full'], ['image', 'Cover image', 'image', 0, '', 'full'],
      ['github_url', 'GitHub / code URL', 'url'], ['live_url', 'Live demo URL', 'url'],
      ['featured', 'Mark as featured', 'checkbox'], ['sort_order', 'Display order', 'number']] },
    certifications: { label: 'Certifications', sub: 'Courses & certificates', t: 'title', s: 'issuer', img: 'image', fields: [
      ['title', 'Certificate title', 'text', 1, '', 'full'], ['issuer', 'Issuer', 'text'], ['date', 'Date (e.g. Jan – Apr 2026)', 'text'],
      ['badge', 'Badge (e.g. Elite, Gold, Topper)', 'text'], ['credential_id', 'Credential / Roll no.', 'text'],
      ['details', 'Details', 'textarea', 0, '', 'full'],
      ['file_url', 'Certificate PDF / File', 'file', 0, 'Upload PDF/image from your device or paste a link', 'full'],
      ['image', 'Certificate preview image (HD)', 'image', 0, 'Upload from device or capture with camera', 'full'],
      ['sort_order', 'Display order', 'number']] },
    achievements: { label: 'Achievements', sub: 'Seminars, events, awards', t: 'title', s: 'organizer', img: 'image', fields: [
      ['title', 'Title', 'text', 1, '', 'full'], ['organizer', 'Organizer', 'text'], ['date', 'Date', 'text'],
      ['details', 'Details', 'textarea', 0, '', 'full'],
      ['file_url', 'Certificate PDF / File', 'file', 0, 'Upload PDF/image from your device or paste a link', 'full'],
      ['image', 'Certificate preview image (HD)', 'image', 0, 'Upload from device or capture with camera', 'full'],
      ['sort_order', 'Display order', 'number']] },
    experience: { label: 'Experience', sub: 'Internships & jobs (section hidden while empty)', t: 'role', s: 'company', fields: [
      ['role', 'Role', 'text', 1], ['company', 'Company', 'text'], ['start_date', 'Start', 'text'], ['end_date', 'End (or Present)', 'text'],
      ['details', 'Details', 'textarea', 0, '', 'full'], ['sort_order', 'Display order', 'number']] },
  };

  const TABS = [
    ['profile', 'Profile'], ...Object.entries(SCHEMA).map(([k, v]) => [k, v.label]),
    ['messages', 'Messages'], ['files', 'Files'], ['security', 'Security'],
  ];

  let content = null, current = 'profile', messages = [];

  // ---------------------------------------------------------------- API
  async function api(url, opts = {}) {
    const headers = { 'X-Requested-With': 'fetch', Accept: 'application/json', ...(opts.headers || {}) };
    if (opts.body && !(opts.body instanceof FormData)) { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.body); }
    const res = await fetch(url, { credentials: 'same-origin', ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !url.includes('/auth/')) { showLogin(); throw new Error(data.error || 'Please log in again'); }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  // ---------------------------------------------------------------- LOGIN BG NAME ANIMATION
  let bgTypingStarted = false;
  function startLoginBgTyping() {
    if (bgTypingStarted) return;
    bgTypingStarted = true;
    const el = $('#loginBgTyped');
    if (!el) return;
    const phrases = [
      'ENTERING OWNER VAULT // ARMURI PRADEEP',
      'ARMURI PRADEEP — B.TECH CSE (AI)',
      'IDENTITY CHECK // ARMURI PRADEEP',
    ];
    let p = 0, i = 0, del = false;
    (function step() {
      if ($('#loginView').classList.contains('hidden')) { setTimeout(step, 400); return; }
      const word = phrases[p];
      el.textContent = word.slice(0, i);
      if (!del && i < word.length) { i++; setTimeout(step, 65); }
      else if (!del) { del = true; setTimeout(step, 1600); }
      else if (i > 0) { i--; setTimeout(step, 30); }
      else { del = false; p = (p + 1) % phrases.length; setTimeout(step, 350); }
    })();
  }

  // ---------------------------------------------------------------- ACCESS OPEN ANIMATION (15s on login)
  function playAccessOpen(ownerName = 'ARMURI PRADEEP', durationSec = 15) {
    return new Promise((resolve) => {
      const ov = $('#accessOverlay');
      if (!ov) return resolve();
      const reduce = false;
      const nameUp = (ownerName || 'ARMURI PRADEEP').toUpperCase();
      const ownerEl = $('#accessOwner');
      if (ownerEl) ownerEl.textContent = reduce ? nameUp : '';
      const barFill = $('#accessBarFill');
      const subEl = $('#accessSub');
      const timerEl = $('#accessTimer');
      ov.classList.remove('hidden', 'open-doors');
      ov.setAttribute('aria-hidden', 'false');

      const totalMs = reduce ? 400 : durationSec * 1000;
      const tStart = performance.now();
      const phases = [
        'VERIFYING OWNER IDENTITY & CRYPTO KEY',
        'ENTERING OWNER SIGNATURE...',
        'DECRYPTING SECURE SQLITE PORTFOLIO VAULT',
        'LOADING HD CERTIFICATES & LIVE RESUME ENGINE',
        `ACCESS OPEN · ${nameUp} — OPENING DETAILS`,
      ];

      // Continuous emerald/cyan/gold quantum particle fountains + pulsing shockwave rings
      const cv = $('#vaultCanvas');
      let rafId = 0, lastWave = 0, lastTypedLen = 0;
      const pal = ['#00f5a0', '#38e8ff', '#ffcf5c'];
      const pts = [];
      const waves = [];
      let ctx = null, w = innerWidth, h = innerHeight;

      if (cv && !reduce) {
        ctx = cv.getContext('2d');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        cv.width = w * dpr; cv.height = h * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      function spawnBurst(count, speedMul = 1) {
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (1.6 + Math.random() * 4.8) * speedMul;
          pts.push({
            x: w / 2, y: h / 2,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            r: 1.4 + Math.random() * 2.4,
            c: pal[i % 3], life: 1,
          });
        }
      }
      if (!reduce) { spawnBurst(54, 1.1); waves.push({ r: 30, a: 0.9, c: '#00f5a0' }); }

      let finished = false;
      function finish() {
        if (finished) return;
        finished = true;
        if (ownerEl) ownerEl.textContent = nameUp;
        resolve(); // reveal dashboard right behind the opening vault doors
        ov.classList.add('open-doors');
        setTimeout(() => {
          cancelAnimationFrame(rafId);
          ov.classList.add('hidden');
          ov.classList.remove('open-doors');
          ov.setAttribute('aria-hidden', 'true');
        }, reduce ? 220 : 1150);
      }

      function tick(now) {
        const elapsed = now - tStart;
        const k = Math.min(1, elapsed / totalMs);
        const remSec = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));

        // Dramatically enter full name one letter at a time across 8% -> 82% of the 15s unlock
        // (~0.8s per letter on 15s login), firing a glowing spark burst on every character, then hold bright!
        if (ownerEl && !reduce) {
          const typeK = Math.max(0, Math.min(1, (k - 0.08) / 0.74));
          const len = Math.floor(typeK * nameUp.length);
          if (len > lastTypedLen) {
            lastTypedLen = len;
            ownerEl.textContent = nameUp.slice(0, len);
            if (nameUp[len - 1] !== ' ') {
              spawnBurst(18, 0.9);
            }
            if (len === nameUp.length) {
              spawnBurst(56, 1.35);
              waves.push({ r: 36, a: 0.95, c: '#ffcf5c' });
            }
          }
        }

        if (barFill) barFill.style.width = `${(k * 100).toFixed(1)}%`;
        if (timerEl) {
          timerEl.innerHTML = remSec > 0
            ? `OPENING DETAILS IN <strong>${remSec}s</strong>`
            : '<strong>ACCESS OPEN — REVEALING DETAILS</strong>';
        }
        if (subEl) {
          const idx = Math.min(phases.length - 1, Math.floor(k * phases.length));
          subEl.textContent = phases[idx];
        }

        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          if (now - lastWave > 2200 && k < 0.96) {
            lastWave = now;
            spawnBurst(36, 0.95);
            waves.push({ r: 40, a: 0.7, c: pal[waves.length % 3] });
          }
          for (let i = waves.length - 1; i >= 0; i--) {
            const wv = waves[i];
            wv.r += 4.2; wv.a -= 0.008;
            if (wv.a <= 0) { waves.splice(i, 1); continue; }
            ctx.strokeStyle = wv.c;
            ctx.globalAlpha = wv.a;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(w / 2, h / 2, wv.r, 0, Math.PI * 2); ctx.stroke();
          }
          for (let i = pts.length - 1; i >= 0; i--) {
            const p = pts[i];
            p.x += p.vx; p.y += p.vy; p.vx *= 0.986; p.vy *= 0.986; p.life -= 0.0085;
            if (p.life <= 0) { pts.splice(i, 1); continue; }
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.c;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        if (k >= 1) return finish();
        rafId = requestAnimationFrame(tick);
      }
      rafId = requestAnimationFrame(tick);
    });
  }

  // ---------------------------------------------------------------- AUTH & RECOVERY
  let recoveryEmail = '';
  let resetTokenFromUrl = new URLSearchParams(location.search).get('reset') || '';

  function showLogin() {
    $('#appView').classList.add('hidden');
    $('#loginView').classList.remove('hidden');
    startLoginBgTyping();
    if (resetTokenFromUrl) {
      openRecovery('token');
    } else {
      $('#forgotCard').classList.add('hidden');
      $('#loginForm').classList.remove('hidden');
    }
  }

  function openRecovery(mode = 'questions') {
    $('#loginForm').classList.add('hidden');
    $('#forgotCard').classList.remove('hidden');
    setRecStatus('');
    const tabsBar = $('.rec-tabs');
    if (mode === 'token') {
      tabsBar.classList.add('hidden');
      $('#recQuestionsPane').classList.add('hidden');
      $('#recEmailPane').classList.add('hidden');
      $('#recTokenPane').classList.remove('hidden');
      return;
    }
    tabsBar.classList.remove('hidden');
    $('#recTokenPane').classList.add('hidden');
    $$('.rec-tab').forEach((b) => b.classList.toggle('active', b.dataset.rec === mode));
    $('#recQuestionsPane').classList.toggle('hidden', mode !== 'questions');
    $('#recEmailPane').classList.toggle('hidden', mode !== 'email');
  }

  function setRecStatus(msg, cls = '') {
    const el = $('#recStatus');
    el.textContent = msg;
    el.className = `form-status ${cls}`;
  }

  $('#openForgotBtn').addEventListener('click', () => openRecovery('questions'));
  $('#backToLoginBtn').addEventListener('click', () => {
    if (resetTokenFromUrl) {
      resetTokenFromUrl = '';
      history.replaceState({}, '', '/admin');
    }
    $('#forgotCard').classList.add('hidden');
    $('#loginForm').classList.remove('hidden');
  });
  $$('.rec-tab').forEach((b) => b.addEventListener('click', () => openRecovery(b.dataset.rec)));

  // Step 1: Load user's 3 security questions
  $('#loadSqForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    recoveryEmail = String(f.get('email') || '').trim();
    setRecStatus('Checking recovery questions…');
    try {
      const r = await api('/api/auth/recovery/questions', { method: 'POST', body: { email: recoveryEmail } });
      if (!r.configured) {
        $('#resetSqForm').classList.add('hidden');
        setRecStatus(r.message || 'Security questions are not set up yet.', 'err');
        return;
      }
      $('#sqLabel1').textContent = r.questions[0];
      $('#sqLabel2').textContent = r.questions[1];
      $('#sqLabel3').textContent = r.questions[2];
      $('#resetSqForm').classList.remove('hidden');
      setRecStatus('Answer all 3 security questions below to reset your password.', 'ok');
    } catch (err) { setRecStatus(err.message, 'err'); }
  });

  // Step 2: Verify 3 answers & reset password
  $('#resetSqForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    if (f.get('next') !== f.get('confirm')) return setRecStatus('New passwords do not match.', 'err');
    setRecStatus('Verifying answers…');
    try {
      await api('/api/auth/recovery/reset-by-questions', {
        method: 'POST',
        body: { email: recoveryEmail, a1: f.get('a1'), a2: f.get('a2'), a3: f.get('a3'), next: f.get('next') },
      });
      e.target.reset();
      $('#resetSqForm').classList.add('hidden');
      toast('Password reset successfully ✓ — sign in with your new password');
      $('#forgotCard').classList.add('hidden');
      $('#loginForm').classList.remove('hidden');
    } catch (err) { setRecStatus(err.message, 'err'); }
  });

  // Email reset link request
  $('#recEmailForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setRecStatus('Sending reset link…');
    try {
      const r = await api('/api/auth/recovery/request-email', { method: 'POST', body: { email: f.get('email') } });
      setRecStatus(r.message || 'Reset link sent! Check your inbox.', 'ok');
    } catch (err) { setRecStatus(err.message, 'err'); }
  });

  // Complete email token reset (?reset=...)
  $('#recTokenForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    if (f.get('next') !== f.get('confirm')) return setRecStatus('New passwords do not match.', 'err');
    setRecStatus('Saving new password…');
    try {
      await api('/api/auth/recovery/reset-by-token', { method: 'POST', body: { token: resetTokenFromUrl, next: f.get('next') } });
      e.target.reset();
      resetTokenFromUrl = '';
      history.replaceState({}, '', '/admin');
      toast('Password updated ✓ — sign in now');
      $('#forgotCard').classList.add('hidden');
      $('#loginForm').classList.remove('hidden');
    } catch (err) { setRecStatus(err.message, 'err'); }
  });

  async function showApp({ animateAccess = false, durationSec = 15 } = {}) {
    await refresh();
    if (animateAccess) {
      await playAccessOpen(content?.profile?.name || 'ARMURI PRADEEP', durationSec);
    }
    $('#loginView').classList.add('hidden');
    const appEl = $('#appView');
    appEl.classList.remove('hidden', 'reveal-dash');
    void appEl.offsetWidth;
    appEl.classList.add('reveal-dash');
    renderTabs(); go(current);
  }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target), btn = $('button', e.target);
    btn.disabled = true; $('#loginError').textContent = '';
    try {
      await api('/api/auth/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } });
      e.target.reset();
      await showApp({ animateAccess: true, durationSec: 15 });
      toast('Access Open — Welcome, ARMURI PRADEEP');
    }
    catch (err) { $('#loginError').textContent = err.message; }
    finally { btn.disabled = false; }
  });
  // Log out -> immediately open the main portfolio page (/)
  $('#logoutBtn').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    location.href = '/';
  });

  async function refresh() {
    content = await fetch('/api/content', { cache: 'no-store' }).then((r) => r.json());
    messages = await api('/api/messages').catch(() => []);
  }

  // ---------------------------------------------------------------- TABS
  function renderTabs() {
    $('#tabs').innerHTML = TABS.map(([k, l]) => {
      let c = '';
      if (SCHEMA[k]) c = `<span class="count">${content[k].length}</span>`;
      if (k === 'messages') { const n = messages.filter((m) => !m.is_read).length; c = `<span class="count ${n ? 'new' : ''}">${n || messages.length}</span>`; }
      return `<button data-tab="${k}" class="${k === current ? 'active' : ''}">${esc(l)}${c}</button>`;
    }).join('');
  }
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });

  function go(tab) {
    current = tab;
    $$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $('#panelActions').innerHTML = '';
    if (tab === 'profile') return renderProfile();
    if (tab === 'messages') return renderMessages();
    if (tab === 'files') return renderFiles();
    if (tab === 'security') return renderSecurity();
    renderCollection(tab);
  }
  const setHead = (t, s) => { $('#panelTitle').textContent = t; $('#panelSub').textContent = s || ''; };

  // ---------------------------------------------------------------- CAMERA MODAL
  const camModal = $('#camModal'), camVideo = $('#camVideo'), camSnap = $('#camSnap'), camCanvas = $('#camCanvas');
  let camStream = null, camFacing = 'user', camBlob = null, camCallback = null;

  function stopStream() {
    if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; }
    camVideo.srcObject = null;
  }

  async function startCamera(facing = 'user') {
    stopStream();
    camFacing = facing;
    camBlob = null;
    camSnap.classList.add('hidden');
    camVideo.classList.remove('hidden');
    camVideo.classList.toggle('mirrored', facing === 'user');
    $('#camCapture').classList.remove('hidden');
    $('#camRetake').classList.add('hidden');
    $('#camUse').classList.add('hidden');
    camStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false,
    });
    camVideo.srcObject = camStream;
    await camVideo.play();
  }

  async function openCamera(onCaptureBlob, fallbackInput) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (fallbackInput) { fallbackInput.click(); return; }
      return toast('Camera is not supported in this browser. Please upload from device.');
    }
    camCallback = onCaptureBlob;
    camModal.classList.add('open');
    camModal.setAttribute('aria-hidden', 'false');
    try {
      await startCamera('user');
    } catch (err) {
      closeCamera();
      if (fallbackInput && /notallowed|notfound|notreadable/i.test(err.name || '')) {
        toast('Opening device camera picker…');
        fallbackInput.click();
      } else {
        toast('Could not open camera: ' + (err.message || 'Permission denied'));
      }
    }
  }

  function closeCamera() {
    stopStream();
    camBlob = null;
    camCallback = null;
    camModal.classList.remove('open');
    camModal.setAttribute('aria-hidden', 'true');
  }

  $('#camClose').addEventListener('click', closeCamera);
  camModal.addEventListener('click', (e) => { if (e.target === camModal) closeCamera(); });
  $('#camFlip').addEventListener('click', () => {
    startCamera(camFacing === 'user' ? 'environment' : 'user').catch(() => toast('Only one camera available'));
  });
  $('#camCapture').addEventListener('click', () => {
    const vw = camVideo.videoWidth || 1080, vh = camVideo.videoHeight || 810;
    camCanvas.width = vw; camCanvas.height = vh;
    const ctx = camCanvas.getContext('2d');
    if (camFacing === 'user') { ctx.translate(vw, 0); ctx.scale(-1, 1); }
    ctx.drawImage(camVideo, 0, 0, vw, vh);
    camCanvas.toBlob((blob) => {
      if (!blob) return toast('Could not capture photo');
      camBlob = blob;
      camSnap.src = URL.createObjectURL(blob);
      camVideo.classList.add('hidden');
      camSnap.classList.remove('hidden');
      $('#camCapture').classList.add('hidden');
      $('#camRetake').classList.remove('hidden');
      $('#camUse').classList.remove('hidden');
    }, 'image/jpeg', 0.92);
  });
  $('#camRetake').addEventListener('click', () => {
    camBlob = null;
    camSnap.classList.add('hidden');
    camVideo.classList.remove('hidden');
    $('#camCapture').classList.remove('hidden');
    $('#camRetake').classList.add('hidden');
    $('#camUse').classList.add('hidden');
  });
  $('#camUse').addEventListener('click', async () => {
    if (!camBlob || !camCallback) return;
    const cb = camCallback, blob = camBlob;
    const useBtn = $('#camUse');
    useBtn.disabled = true;
    try {
      await cb(blob);
      closeCamera();
    } finally {
      useBtn.disabled = false;
    }
  });

  // ---------------------------------------------------------------- FIELD BUILDER
  function fieldHtml([key, label, type = 'text', req, hint, full], val) {
    const v = val ?? '';
    const cls = `fld ${full ? 'full' : ''}`;
    const lab = `<span>${esc(label)}${req ? ' <b>*</b>' : ''}</span>`;
    const h = hint ? `<small class="hint">${esc(hint)}</small>` : '';

    switch (type) {
      case 'textarea':
        return `<label class="${cls}">${lab}<textarea name="${key}" ${req ? 'required' : ''}>${esc(v)}</textarea>${h}</label>`;
      case 'number':
        return `<label class="${cls}">${lab}<input type="number" name="${key}" value="${esc(v || 0)}">${h}</label>`;
      case 'range':
        return `<label class="${cls}">${lab}<div class="range-row"><input type="range" min="0" max="100" name="${key}" value="${esc(v || 70)}"><output>${esc(v || 70)}</output>%</div></label>`;
      case 'checkbox':
        return `<label class="${cls} check"><input type="checkbox" name="${key}" ${Number(v) ? 'checked' : ''}> ${esc(label)}</label>`;

      // Profile Photo: Device Upload + Live Camera ONLY (no link text input)
      case 'photo': {
        const u = safeUrl(v);
        return `<div class="${cls}">${lab}
          <input type="hidden" name="${key}" value="${esc(v)}">
          <div class="photo-picker">
            <div class="photo-avatar" data-avatar-preview="${key}">${u ? `<img src="${esc(u)}" alt="Profile photo">` : 'AP'}</div>
            <div class="photo-controls">
              <div class="photo-btns">
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-for="${key}">
                <input type="file" accept="image/*" capture="user" data-cam-fallback="${key}">
                <button type="button" class="btn btn-primary sm" data-upload="${key}"><span>Upload from Device</span></button>
                <button type="button" class="btn btn-ghost sm" data-camera="${key}"><span>Take Photo (Camera)</span></button>
                <button type="button" class="act danger ${u ? '' : 'hidden'}" data-clear="${key}">Remove</button>
              </div>
              ${h}
            </div>
          </div>
        </div>`;
      }

      // PDF / Document: Upload from Device OR Paste Link
      case 'file':
        return `<div class="${cls}">${lab}
          <div class="doc-picker">
            <div class="doc-top">
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-for="${key}">
              <button type="button" class="btn btn-primary sm" data-upload="${key}"><span>Upload PDF / File from Device</span></button>
              <span class="doc-or">OR</span>
              <span class="hint">paste a direct link below</span>
            </div>
            <div class="doc-link-row">
              <input type="text" name="${key}" value="${esc(v)}" data-link-input="${key}" placeholder="Paste PDF / document link (https://...)">
              <button type="button" class="act danger" data-clear="${key}" title="Remove">✕</button>
            </div>
            <div class="preview" data-preview="${key}">${previewHtml(v)}</div>
          </div>${h}</div>`;

      // General Image (Project Cover / Certificate HD Image): Device Upload + Camera + Optional Link
      case 'image':
        return `<div class="${cls}">${lab}
          <div class="doc-picker">
            <div class="doc-top">
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-for="${key}">
              <input type="file" accept="image/*" capture="environment" data-cam-fallback="${key}">
              <button type="button" class="btn btn-primary sm" data-upload="${key}"><span>Upload from Device</span></button>
              <button type="button" class="btn btn-ghost sm" data-camera="${key}"><span>Camera</span></button>
              <button type="button" class="act danger" data-clear="${key}" title="Remove">✕</button>
            </div>
            <div class="doc-link-row">
              <input type="text" name="${key}" value="${esc(v)}" data-link-input="${key}" placeholder="Uploaded automatically or paste https:// image link">
            </div>
            <div class="preview" data-preview="${key}">${previewHtml(v)}</div>
          </div>${h}</div>`;

      default:
        return `<label class="${cls}">${lab}<input type="${type === 'url' ? 'url' : 'text'}" name="${key}" value="${esc(v)}" ${req ? 'required' : ''} ${type === 'url' ? 'placeholder="https://"' : ''}>${h}</label>`;
    }
  }

  function previewHtml(v) {
    const u = safeUrl(v);
    if (!u) return '';
    const sourceBadge = u.startsWith('/uploads/') ? '<span class="doc-badge">Uploaded from device</span>' : '<span class="doc-badge">External link</span>';
    if (/\.(jpg|jpeg|png|webp|gif)$/i.test(u)) return `<img src="${esc(u)}" alt="">${sourceBadge}<a href="${esc(u)}" target="_blank" rel="noopener">Open ↗</a>`;
    return `${sourceBadge} <a href="${esc(u)}" target="_blank" rel="noopener">Open PDF / File ↗</a>`;
  }

  function setFieldValue(root, key, url) {
    const input = $(`[name="${key}"]`, root);
    if (input) input.value = url;
    const avatarPrev = $(`[data-avatar-preview="${key}"]`, root);
    if (avatarPrev) {
      avatarPrev.innerHTML = url ? `<img src="${esc(url)}" alt="Profile photo">` : 'AP';
      const clearBtn = $(`[data-clear="${key}"]`, root);
      if (clearBtn) clearBtn.classList.toggle('hidden', !url);
    }
    const prev = $(`[data-preview="${key}"]`, root);
    if (prev) prev.innerHTML = previewHtml(url);
  }

  async function uploadFileToServer(file, filename = 'photo.jpg') {
    if (file.size > 10 * 1024 * 1024) throw new Error('File too large (max 10 MB)');
    const fd = new FormData();
    fd.append('file', file, file.name || filename);
    const r = await api('/api/upload', { method: 'POST', body: fd });
    return r.url;
  }

  function bindFieldEvents(root) {
    $$('input[type=range]', root).forEach((r) => r.addEventListener('input', () => { r.nextElementSibling.textContent = r.value; }));
    $$('[data-upload]', root).forEach((b) => b.addEventListener('click', () => $(`input[type=file][data-for="${b.dataset.upload}"]`, root).click()));
    $$('[data-clear]', root).forEach((b) => b.addEventListener('click', () => setFieldValue(root, b.dataset.clear, '')));
    $$('[data-link-input]', root).forEach((inp) => inp.addEventListener('input', () => {
      const k = inp.dataset.linkInput;
      const prev = $(`[data-preview="${k}"]`, root);
      if (prev) prev.innerHTML = previewHtml(inp.value.trim());
    }));

    // File upload handler (both device picker and native camera fallback)
    $$('input[type=file]', root).forEach((inp) => inp.addEventListener('change', async () => {
      const file = inp.files[0]; if (!file) return;
      const k = inp.dataset.for || inp.dataset.camFallback;
      const btn = $(`[data-upload="${k}"]`, root);
      const oldText = btn ? btn.textContent : '';
      if (btn) { btn.textContent = 'Uploading…'; btn.disabled = true; }
      try {
        const url = await uploadFileToServer(file);
        setFieldValue(root, k, url);
        toast('Uploaded ✓ — click Save to apply');
      } catch (err) { toast(err.message); }
      finally {
        if (btn) { btn.innerHTML = `<span>${esc(oldText)}</span>`; btn.disabled = false; }
        inp.value = '';
      }
    }));

    // Live Camera Capture handler
    $$('[data-camera]', root).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.camera;
      const fallback = $(`input[type=file][data-cam-fallback="${k}"]`, root);
      openCamera(async (blob) => {
        try {
          const url = await uploadFileToServer(blob, `camera_${Date.now()}.jpg`);
          setFieldValue(root, k, url);
          toast('Photo captured & uploaded ✓ — click Save to apply');
        } catch (err) { toast(err.message); }
      }, fallback);
    }));
  }

  function collect(root, fields) {
    const out = {};
    for (const [key, , type] of fields) {
      const el = $(`[name="${key}"]`, root);
      if (!el) continue;
      out[key] = type === 'checkbox' ? (el.checked ? 1 : 0) : el.value;
    }
    return out;
  }

  // ---------------------------------------------------------------- PROFILE
  function renderProfile() {
    setHead('Profile', 'Your personal details shown across the site & live Resume');
    $('#panelBody').innerHTML = `<form class="form-card glass" id="profileForm"><div class="grid2">${PROFILE_FIELDS.map((f) => fieldHtml(f, content.profile[f[0]])).join('')}</div>
      <div class="save-bar"><button class="btn btn-primary" type="submit"><span>Save profile</span></button></div></form>`;
    const form = $('#profileForm');
    bindFieldEvents(form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { content.profile = await api('/api/profile', { method: 'PUT', body: collect(form, PROFILE_FIELDS) }); toast('Profile saved ✓ — live on your site'); }
      catch (err) { toast(err.message); }
    });
  }

  // ---------------------------------------------------------------- COLLECTIONS
  function renderCollection(col) {
    const sc = SCHEMA[col];
    setHead(sc.label, sc.sub);
    $('#panelActions').innerHTML = `<button class="btn btn-primary" id="addBtn"><span>+ Add new</span></button>`;
    $('#addBtn').addEventListener('click', () => openEditor(col, null));
    const list = content[col];
    $('#panelBody').innerHTML = list.length ? `<div class="items">${list.map((it) => {
      const img = sc.img && safeUrl(it[sc.img]);
      const initials = String(it[sc.t] || '?').trim().slice(0, 2).toUpperCase();
      return `<div class="item glass">
        <span class="order">#${esc(it.sort_order)}</span>
        <span class="thumb">${img ? `<img src="${esc(img)}" alt="">` : esc(initials)}</span>
        <div class="meta"><h3>${esc(it[sc.t])}</h3><p>${esc(it[sc.s] || '')}${col === 'skills' ? ` · ${esc(it.level)}%` : ''}</p></div>
        <div class="acts"><button class="act" data-edit="${it.id}">Edit</button><button class="act danger" data-del="${it.id}">Delete</button></div></div>`;
    }).join('')}</div>` : `<p class="empty">Nothing here yet. Click "Add new".</p>`;
    $$('.item').forEach((el, i) => { el.style.animationDelay = `${i * 0.04}s`; });
    $$('[data-edit]').forEach((b) => b.addEventListener('click', () => openEditor(col, list.find((x) => x.id === Number(b.dataset.edit)))));
    $$('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const it = list.find((x) => x.id === Number(b.dataset.del));
      if (!confirm(`Delete "${it[sc.t]}"? This cannot be undone.`)) return;
      try { await api(`/api/c/${col}/${it.id}`, { method: 'DELETE' }); content[col] = list.filter((x) => x.id !== it.id); renderTabs(); renderCollection(col); toast('Deleted'); }
      catch (err) { toast(err.message); }
    }));
  }

  let editing = null;
  function openEditor(col, item) {
    const sc = SCHEMA[col];
    editing = { col, item };
    $('#drawerTitle').textContent = `${item ? 'Edit' : 'Add'} ${sc.label.replace(/s$/, '')}`;
    const defaults = { sort_order: (content[col].reduce((m, x) => Math.max(m, x.sort_order), 0) + 1) };
    $('#drawerBody').innerHTML = `<div class="grid2">${sc.fields.map((f) => fieldHtml(f, item ? item[f[0]] : defaults[f[0]])).join('')}</div>`;
    bindFieldEvents($('#drawerBody'));
    $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false');
    setTimeout(() => $('#drawerBody input, #drawerBody textarea')?.focus(), 300);
  }
  const closeDrawer = () => { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); editing = null; };
  $('#drawerClose').addEventListener('click', closeDrawer);
  $('#drawerCancel').addEventListener('click', closeDrawer);
  $('#drawer').addEventListener('click', (e) => { if (e.target.id === 'drawer') closeDrawer(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeCamera(); closeDrawer(); } });
  $('#drawerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!editing) return;
    const { col, item } = editing, sc = SCHEMA[col];
    const data = collect($('#drawerBody'), sc.fields);
    const reqd = sc.fields.find((f) => f[3] && !String(data[f[0]]).trim());
    if (reqd) return toast(`${reqd[1]} is required`);
    try {
      const saved = item ? await api(`/api/c/${col}/${item.id}`, { method: 'PUT', body: data }) : await api(`/api/c/${col}`, { method: 'POST', body: data });
      content[col] = item ? content[col].map((x) => (x.id === saved.id ? saved : x)) : [...content[col], saved];
      content[col].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
      closeDrawer(); renderTabs(); renderCollection(col); toast('Saved ✓ — live on your site');
    } catch (err) { toast(err.message); }
  });

  // ---------------------------------------------------------------- MESSAGES
  function renderMessages() {
    setHead('Messages', 'Sent from the contact form on your site');
    $('#panelActions').innerHTML = `<button class="btn btn-ghost" id="reloadMsgs"><span>Refresh</span></button>`;
    $('#reloadMsgs').addEventListener('click', async () => { messages = await api('/api/messages'); renderTabs(); renderMessages(); });
    $('#panelBody').innerHTML = messages.length ? `<div class="items">${messages.map((m) => `
      <article class="msg glass ${m.is_read ? '' : 'unread'}">
        <div class="msg-top"><div><strong>${esc(m.name)}</strong> · <a href="mailto:${esc(m.email)}">${esc(m.email)}</a></div><time>${esc(new Date(m.created_at.replace(' ', 'T') + 'Z').toLocaleString())}</time></div>
        ${m.subject ? `<div><b>${esc(m.subject)}</b></div>` : ''}<p>${esc(m.message)}</p>
        <div class="acts"><a class="act" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: ' + (m.subject || 'Your message'))}">Reply</a>
        <button class="act" data-read="${m.id}" data-v="${m.is_read ? 0 : 1}">${m.is_read ? 'Mark unread' : 'Mark read'}</button>
        <button class="act danger" data-mdel="${m.id}">Delete</button></div></article>`).join('')}</div>` : '<p class="empty">No messages yet.</p>';
    $$('[data-read]').forEach((b) => b.addEventListener('click', async () => {
      await api(`/api/messages/${b.dataset.read}`, { method: 'PATCH', body: { is_read: Number(b.dataset.v) } });
      messages = messages.map((m) => (m.id === Number(b.dataset.read) ? { ...m, is_read: Number(b.dataset.v) } : m)); renderTabs(); renderMessages();
    }));
    $$('[data-mdel]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Delete this message?')) return;
      await api(`/api/messages/${b.dataset.mdel}`, { method: 'DELETE' });
      messages = messages.filter((m) => m.id !== Number(b.dataset.mdel)); renderTabs(); renderMessages();
    }));
  }

  // ---------------------------------------------------------------- FILES
  async function renderFiles() {
    setHead('Files', 'Everything you have uploaded (images & PDFs)');
    $('#panelBody').innerHTML = '<p class="muted">Loading…</p>';
    try {
      const files = await api('/api/uploads');
      $('#panelBody').innerHTML = files.length ? `<div class="files">${files.map((f) => `
        <div class="file-card glass"><div class="fprev">${/\.pdf$/.test(f.name) ? 'PDF' : `<img src="${esc(f.url)}" alt="" loading="lazy">`}</div>
        <small>${(f.size / 1024).toFixed(0)} KB · ${esc(new Date(f.modified).toLocaleDateString())}</small>
        <div class="acts"><a class="act" href="${esc(f.url)}" target="_blank" rel="noopener">Open</a><button class="act" data-copy="${esc(f.url)}">Copy link</button><button class="act danger" data-fdel="${esc(f.name)}">Delete</button></div></div>`).join('')}</div>`
        : '<p class="empty">No files uploaded yet. Upload from Profile, Projects or Certifications.</p>';
      $$('[data-copy]').forEach((b) => b.addEventListener('click', () => navigator.clipboard?.writeText(b.dataset.copy).then(() => toast('Link copied'))));
      $$('[data-fdel]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm('Delete this file permanently? Anything using it will show nothing.')) return;
        try { await api(`/api/uploads/${b.dataset.fdel}`, { method: 'DELETE' }); renderFiles(); toast('File deleted'); } catch (err) { toast(err.message); }
      }));
    } catch (err) { $('#panelBody').innerHTML = `<p class="empty">${esc(err.message)}</p>`; }
  }

  // ---------------------------------------------------------------- SECURITY
  async function renderSecurity() {
    setHead('Security', 'Password, recovery security questions & active sessions');
    const sq = await api('/api/auth/security-questions').catch(() => ({
      configured: false,
      questions: ['What is your favourite place?', "What is your mother's name?", 'Who is your favourite person?'],
    }));
    $('#panelBody').innerHTML = `
      <form class="form-card glass" id="pwForm" autocomplete="off">
        <h3>Change password</h3>
        <p class="hint">Use 10+ characters with letters and numbers. Changing it signs out every other device.</p>
        <input type="text" name="username" autocomplete="username" value="" hidden>
        <label class="fld"><span>Current password</span><input type="password" name="current" required autocomplete="current-password"></label>
        <div class="grid2">
          <label class="fld"><span>New password</span><input type="password" name="next" required autocomplete="new-password" minlength="10"></label>
          <label class="fld"><span>Confirm new password</span><input type="password" name="confirm" required autocomplete="new-password"></label>
        </div>
        <div class="save-bar"><button class="btn btn-primary" type="submit"><span>Update password</span></button></div>
      </form>

      <form class="form-card glass" id="sqForm" autocomplete="off">
        <div class="sq-head">
          <h3>Recovery Security Questions (Forgot Password)</h3>
          <span class="sq-status ${sq.configured ? 'ok' : 'warn'}" id="sqBadge">${sq.configured ? 'Configured ✓' : 'Not set up yet'}</span>
        </div>
        <p class="hint">Set your secret answers (encrypted with bcrypt) so you can reset your password anytime from "Forgot password?".</p>
        <div class="grid2">
          <label class="fld"><span>Question 1</span><input type="text" name="q1" required value="${esc(sq.questions[0])}"></label>
          <label class="fld"><span>Your Answer 1 (e.g. Favourite Place)</span><input type="text" name="a1" required placeholder="Enter secret answer"></label>
          <label class="fld"><span>Question 2</span><input type="text" name="q2" required value="${esc(sq.questions[1])}"></label>
          <label class="fld"><span>Your Answer 2 (e.g. Mother's Name)</span><input type="text" name="a2" required placeholder="Enter secret answer"></label>
          <label class="fld"><span>Question 3</span><input type="text" name="q3" required value="${esc(sq.questions[2])}"></label>
          <label class="fld"><span>Your Answer 3 (e.g. Favourite Person)</span><input type="text" name="a3" required placeholder="Enter secret answer"></label>
          <label class="fld full"><span>Confirm with your Current Password</span><input type="password" name="current" required autocomplete="current-password" placeholder="Required to save security questions"></label>
        </div>
        <div class="save-bar"><button class="btn btn-primary" type="submit"><span>Save Recovery Questions</span></button></div>
      </form>

      <div class="form-card glass">
        <h3>Sessions</h3>
        <p class="hint">Sessions expire automatically after 8 hours. Lost a device? Sign out everywhere.</p>
        <div><button class="btn btn-ghost" id="logoutAll"><span>Sign out of all devices</span></button></div>
      </div>`;
    $$('.form-card').forEach((c, i) => { if (i) c.style.marginTop = '1.2rem'; });
    $('#pwForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      if (f.get('next') !== f.get('confirm')) return toast('New passwords do not match');
      try { await api('/api/auth/password', { method: 'PUT', body: { current: f.get('current'), next: f.get('next') } }); e.target.reset(); toast('Password updated ✓'); }
      catch (err) { toast(err.message); }
    });
    $('#sqForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      try {
        await api('/api/auth/security-questions', {
          method: 'PUT',
          body: {
            current: f.get('current'),
            q1: f.get('q1'), a1: f.get('a1'),
            q2: f.get('q2'), a2: f.get('a2'),
            q3: f.get('q3'), a3: f.get('a3'),
          },
        });
        e.target.querySelectorAll('[name=a1],[name=a2],[name=a3],[name=current]').forEach((i) => { i.value = ''; });
        const b = $('#sqBadge'); b.className = 'sq-status ok'; b.textContent = 'Configured ✓';
        toast('Recovery security questions saved ✓');
      } catch (err) { toast(err.message); }
    });
    $('#logoutAll').addEventListener('click', async () => {
      if (!confirm('Sign out of all devices (including this one)?')) return;
      await api('/api/auth/logout-all', { method: 'POST' }).catch(() => {});
      location.href = '/';
    });
  }

  // ---------------------------------------------------------------- TOAST
  let tt;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2800); }

  // ---------------------------------------------------------------- BOOT
  if (resetTokenFromUrl) showLogin();
  else api('/api/auth/me').then(() => showApp({ animateAccess: true, durationSec: 2.2 })).catch(showLogin);
})();
