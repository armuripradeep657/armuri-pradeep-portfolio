/* =====================================================================
   Portfolio front-end — renders content from the database (read-only)
   ===================================================================== */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = false;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  // ---------- security helpers: everything from the DB is escaped ----------
  const esc = (v) => String(v ?? '').replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
  const safeUrl = (u) => { u = String(u || '').trim(); return /^(https?:\/\/|\/uploads\/|\/certs\/|mailto:|tel:)/i.test(u) ? u : ''; };
  const paras = (t) => esc(t).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');

  const ICON = {
    mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    phone: '<svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    cap: '<svg viewBox="0 0 24 24"><path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    award: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="6"/><path d="M8.2 13.2 7 22l5-3 5 3-1.2-8.8"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>',
    code: '<svg viewBox="0 0 24 24"><path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/></svg>',
    globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/></svg>',
    brain: '<svg viewBox="0 0 24 24"><path d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 1 5 3 3 0 0 0 4 3V3zM15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-1 5 3 3 0 0 1-4 3V3z"/></svg>',
    chip: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    ext: '<svg viewBox="0 0 24 24"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>',
    github: '<svg viewBox="0 0 24 24"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.9a3.4 3.4 0 0 0-.9-2.6c3.1-.4 6.4-1.5 6.4-7A5.4 5.4 0 0 0 20 4.8 5 5 0 0 0 19.9 1S18.7.6 16 2.5a13.4 13.4 0 0 0-7 0C6.3.6 5.1 1 5.1 1A5 5 0 0 0 5 4.8a5.4 5.4 0 0 0-1.5 3.7c0 5.4 3.3 6.6 6.4 7A3.4 3.4 0 0 0 9 18.1V22"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z"/><circle cx="4" cy="4" r="2"/></svg>',
    instagram: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6"/></svg>',
    leetcode: '<svg viewBox="0 0 24 24"><path d="M14 4 6 12l8 8M10 12h10"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.4 8.4 0 1 1 21 11.5z"/><path d="M8.5 9.5c.5 2.5 3 5 5.5 5.5l1.2-1.2 2 1-.5 1.5c-3.5.5-8.5-4.5-8-8L10.2 7l1 2z"/></svg>',
    file: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>',
  };
  const catIcon = (c) => { c = c.toLowerCase(); return c.includes('web') ? ICON.globe : c.includes('ai') || c.includes('data') || c.includes('ml') ? ICON.brain : c.includes('iot') || c.includes('tool') ? ICON.chip : ICON.code; };

  // ================================================================ LOADER: DEVELOPER FLEX (NEON AURORA)
  const loader = $('#loader');
  const fxStage = $('#fxStage'), fxWord = $('#fxWord'), fxSub = $('#fxSub'), fxSkip = $('#fxSkip');
  const lcv = $('#loaderCanvas'), lctx = lcv.getContext('2d');
  const NAME_STR = 'ARMURI PRADEEP';
  const PORT_STR = 'PORTFOLIO';

  let dataReady = false, loaderDone = false, portraitPhotoUrl = '';
  let lw = 0, lh = 0, ldpr = 1, rafLoader = 0;
  const timers = [];
  const later = (fn, ms) => { const id = setTimeout(() => { if (!loaderDone) fn(); }, ms); timers.push(id); };

  function sizeLoader() {
    ldpr = Math.min(window.devicePixelRatio || 1, 2);
    lw = innerWidth; lh = innerHeight;
    lcv.width = lw * ldpr; lcv.height = lh * ldpr;
    lctx.setTransform(ldpr, 0, 0, ldpr, 0, 0);
  }
  sizeLoader();
  const onLoaderResize = () => { if (!loaderDone) sizeLoader(); };
  addEventListener('resize', onLoaderResize);

  // Canvas state for orb, kick sparks, shockwaves & stardust portrait particles
  const tStart = performance.now();
  const pal = ['#ffffff', '#00f5d4', '#7b61ff', '#ff4f9a'];
  let stage = 'orb'; // orb -> kick -> hold -> morph -> scatter -> assemble -> exit
  let kickIdx = -1, kickX = 0, kickTilt = -0.72;
  const microSparks = [], ripples = [];
  let starPts = [], portraitBuilt = false, scatterT0 = 0, assembleT0 = 0;

  function addSparks(x, y, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.4 + Math.random() * 4.5;
      microSparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 1.2 + Math.random() * 2.2, c: pal[i % pal.length], a: 1 });
    }
  }

  // Generate high-contrast portrait target points (from user's real photo if uploaded, else stylized backlit developer silhouette)
  function sampleCanvasTargets(srcCanvas, sw, sh) {
    const d = srcCanvas.getContext('2d').getImageData(0, 0, sw, sh).data;
    const pts = [];
    const scale = Math.min(lw * 0.56, lh * 0.62) / sw;
    const ox = lw / 2 - (sw * scale) / 2;
    const oy = lh * 0.43 - (sh * scale) / 2;
    const step = lw < 640 ? 3 : 2;

    for (let y = 0; y < sh; y += step) {
      for (let x = 0; x < sw; x += step) {
        const idx = (y * sw + x) * 4;
        const alpha = d[idx + 3];
        if (alpha < 40) continue;
        const lum = (0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]) / 255;
        // Keep bright highlights + rim-lit midtones for dramatic backlit particle portrait look
        if (lum > 0.24 && Math.random() < Math.min(1, lum * 1.15)) {
          const edgeTint = x < sw * 0.36 ? '#00f5d4' : x > sw * 0.68 ? '#ff4f9a' : '#7b61ff';
          const col = lum > 0.72 ? '#ffffff' : (Math.random() < 0.58 ? '#e6eeff' : edgeTint);
          pts.push({
            x: Math.random() * lw,
            y: Math.random() * lh,
            vx: (Math.random() - 0.5) * 0.6,
            vy: (Math.random() - 0.5) * 0.6,
            tx: ox + x * scale + (Math.random() - 0.5) * 2.2,
            ty: oy + y * scale + (Math.random() - 0.5) * 2.2,
            r: 0.95 + lum * 1.35,
            c: col,
            alpha: 0.35 + lum * 0.65,
            delay: Math.random() * 0.35,
          });
        }
      }
    }
    // Cap cleanly at ~2400 particles for locked 60fps on mobile & desktop
    const maxN = lw < 640 ? 1400 : 2400;
    if (pts.length > maxN) {
      for (let i = pts.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pts[i], pts[j]] = [pts[j], pts[i]];
      }
      pts.length = maxN;
    }
    // Add ~260 ambient background stars that remain gently floating in space
    const bgStars = lw < 640 ? 140 : 260;
    for (let i = 0; i < bgStars; i++) {
      const sx = Math.random() * lw, sy = Math.random() * lh;
      pts.push({
        x: sx, y: sy, vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
        tx: sx, ty: sy, r: 0.7 + Math.random() * 1.1,
        c: pal[i % pal.length], alpha: 0.22 + Math.random() * 0.35, delay: 0, ambient: true,
      });
    }
    return pts;
  }

  function drawStylizedPortrait(c, s) {
    c.clearRect(0, 0, s, s);
    // Dramatic top-left & right rim-lit developer bust silhouette (inspired by reference video)
    // Backlit shoulders & hoodie/collar
    const shGrad = c.createRadialGradient(s * 0.5, s * 0.85, s * 0.05, s * 0.5, s * 0.9, s * 0.48);
    shGrad.addColorStop(0, '#999');
    shGrad.addColorStop(0.55, '#555');
    shGrad.addColorStop(1, '#111');
    c.fillStyle = shGrad;
    c.beginPath();
    c.moveTo(s * 0.14, s * 0.98);
    c.quadraticCurveTo(s * 0.22, s * 0.72, s * 0.42, s * 0.67);
    c.lineTo(s * 0.58, s * 0.67);
    c.quadraticCurveTo(s * 0.78, s * 0.72, s * 0.86, s * 0.98);
    c.closePath();
    c.fill();
    // Bright rim highlight on shoulders
    c.strokeStyle = '#ffffff';
    c.lineWidth = s * 0.025;
    c.beginPath();
    c.moveTo(s * 0.18, s * 0.94);
    c.quadraticCurveTo(s * 0.25, s * 0.73, s * 0.42, s * 0.68);
    c.moveTo(s * 0.58, s * 0.68);
    c.quadraticCurveTo(s * 0.75, s * 0.73, s * 0.82, s * 0.94);
    c.stroke();

    // Neck
    c.fillStyle = '#555';
    c.fillRect(s * 0.43, s * 0.56, s * 0.14, s * 0.14);

    // Head base with dramatic directional lighting (bright left cheek/forehead, moody right shadow)
    const headGrad = c.createRadialGradient(s * 0.42, s * 0.36, s * 0.04, s * 0.5, s * 0.42, s * 0.24);
    headGrad.addColorStop(0, '#ffffff');
    headGrad.addColorStop(0.55, '#a8a8a8');
    headGrad.addColorStop(0.85, '#3a3a3a');
    headGrad.addColorStop(1, '#111');
    c.fillStyle = headGrad;
    c.beginPath();
    c.ellipse(s * 0.5, s * 0.41, s * 0.165, s * 0.21, 0, 0, Math.PI * 2);
    c.fill();

    // Rim-lit hair crown silhouette (high-contrast bright texture on top)
    c.fillStyle = '#e8e8e8';
    c.beginPath();
    c.moveTo(s * 0.32, s * 0.35);
    c.quadraticCurveTo(s * 0.29, s * 0.17, s * 0.45, s * 0.14);
    c.quadraticCurveTo(s * 0.58, s * 0.11, s * 0.68, s * 0.20);
    c.quadraticCurveTo(s * 0.72, s * 0.29, s * 0.67, s * 0.36);
    c.quadraticCurveTo(s * 0.62, s * 0.25, s * 0.49, s * 0.24);
    c.quadraticCurveTo(s * 0.36, s * 0.25, s * 0.32, s * 0.35);
    c.closePath();
    c.fill();

    // Signature dark sunglasses / tech visor frames with crisp white rim reflections
    c.fillStyle = '#070707';
    c.strokeStyle = '#ffffff';
    c.lineWidth = s * 0.018;
    // Left lens
    c.beginPath(); c.roundRect(s * 0.355, s * 0.355, s * 0.125, s * 0.075, s * 0.02); c.fill(); c.stroke();
    // Right lens
    c.beginPath(); c.roundRect(s * 0.52, s * 0.355, s * 0.125, s * 0.075, s * 0.02); c.fill(); c.stroke();
    // Bridge
    c.beginPath(); c.moveTo(s * 0.48, s * 0.38); c.lineTo(s * 0.52, s * 0.38); c.stroke();

    // Subtle beard / jaw rim highlight
    c.strokeStyle = '#d8d8d8';
    c.lineWidth = s * 0.015;
    c.beginPath();
    c.arc(s * 0.5, s * 0.44, s * 0.15, Math.PI * 0.18, Math.PI * 0.82);
    c.stroke();
  }

  function buildPortrait() {
    if (portraitBuilt) return;
    portraitBuilt = true;
    const size = 180;
    const off = document.createElement('canvas');
    off.width = size; off.height = size;
    const octx = off.getContext('2d', { willReadFrequently: true });

    if (portraitPhotoUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const minSide = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - minSide) / 2;
        const sy = Math.max(0, (img.naturalHeight - minSide) * 0.25);
        octx.clearRect(0, 0, size, size);
        // Circular soft-edge crop of user's real photo
        octx.save();
        octx.beginPath(); octx.arc(size / 2, size / 2, size * 0.47, 0, Math.PI * 2); octx.clip();
        octx.filter = 'contrast(1.35) brightness(1.05)';
        octx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        octx.restore();
        starPts = sampleCanvasTargets(off, size, size);
      };
      img.onerror = () => {
        drawStylizedPortrait(octx, size);
        starPts = sampleCanvasTargets(off, size, size);
      };
      img.src = portraitPhotoUrl;
    } else {
      drawStylizedPortrait(octx, size);
      starPts = sampleCanvasTargets(off, size, size);
    }
  }

  function finishLoader() {
    if (loaderDone) return;
    loaderDone = true;
    timers.forEach(clearTimeout);
    loader.classList.add('opening');
    document.body.classList.remove('loading');
    document.body.classList.add('ready');
    startTyping();
    setTimeout(() => {
      cancelAnimationFrame(rafLoader);
      loader.classList.add('gone');
      removeEventListener('resize', onLoaderResize);
    }, reduceMotion ? 120 : 950);
  }

  fxSkip.addEventListener('click', finishLoader);

  // Master Choreography Timeline (mirrors viral video in Neon Aurora theme)
  if (reduceMotion) {
    fxWord.textContent = PORT_STR;
    fxWord.classList.add('is-portfolio');
    fxSub.classList.add('show');
    later(finishLoader, 350);
  } else {
    later(() => fxSkip.classList.add('show'), 1600);

    // Stage 2 (1.75s): Kick out ARMURI PRADEEP letter-by-letter
    later(() => {
      stage = 'kick';
      const chars = [...NAME_STR];
      chars.forEach((ch, i) => {
        later(() => {
          kickIdx = i;
          const sp = document.createElement('span');
          sp.className = ch === ' ' ? 'fx-ch space' : 'fx-ch';
          sp.textContent = ch === ' ' ? '\u00A0' : ch;
          fxWord.appendChild(sp);
          const rect = sp.getBoundingClientRect();
          kickX = rect.left + rect.width / 2;
          if (ch !== ' ') addSparks(kickX, lh / 2, 12);
        }, i * 165);
      });
    }, 1750);

    // Stage 3 (4.25s): Pop orb & hold monumental ARMURI PRADEEP
    later(() => {
      stage = 'hold';
      addSparks(kickX || lw * 0.72, lh / 2, 26);
      ripples.push({ x: lw / 2, y: lh / 2, r: 24, a: 0.65, c: '#7b61ff' });
    }, 4250);

    // Stage 4 (5.75s): Left-to-right kinetic morph ARMURI PRADEEP -> PORTFOLIO
    later(() => {
      stage = 'morph';
      const spans = $$('.fx-ch', fxWord);
      for (let i = 0; i < spans.length; i++) {
        later(() => {
          const sp = spans[i];
          const rect = sp.getBoundingClientRect();
          if (i < PORT_STR.length) {
            sp.classList.remove('space');
            sp.textContent = PORT_STR[i];
            sp.classList.add('morphing');
            addSparks(rect.left + rect.width / 2, rect.top + rect.height / 2, 10);
            later(() => sp.classList.add('morphed'), 380);
          } else {
            sp.classList.add('vanish');
            addSparks(rect.left + rect.width / 2, rect.top + rect.height / 2, 8);
          }
          if (i === PORT_STR.length - 1) {
            fxWord.classList.add('is-portfolio');
            later(() => fxSub.classList.add('show'), 220);
          }
        }, i * 130);
      }
    }, 5750);

    // Stage 5a (7.75s): Erupt Neon Aurora starfield particles behind PORTFOLIO
    later(() => {
      stage = 'scatter';
      scatterT0 = performance.now();
      fxStage.classList.add('settle-low');
      buildPortrait();
    }, 7750);

    // Stage 5b (8.45s): Swirl & magnetically lock stardust into high-contrast Portrait!
    later(() => {
      stage = 'assemble';
      assembleT0 = performance.now();
    }, 8450);

    // Exit cleanly into live portfolio (11.5s) once data is ready
    later(() => {
      const waitData = () => (dataReady ? finishLoader() : later(waitData, 100));
      waitData();
    }, 11500);
  }

  function drawLoader(now) {
    if (loaderDone) return;
    const t = (now - tStart) / 1000;
    const cx = lw / 2, cy = lh / 2;

    lctx.clearRect(0, 0, lw, lh);
    // Deep midnight backdrop + Neon Aurora ambient center glow
    lctx.fillStyle = '#060816';
    lctx.fillRect(0, 0, lw, lh);

    const glowR = Math.min(lw, lh) * (stage === 'assemble' ? 0.56 : 0.34);
    const amb = lctx.createRadialGradient(cx, cy, 10, cx, cy, glowR);
    amb.addColorStop(0, stage === 'assemble' ? 'rgba(123, 97, 255, 0.24)' : 'rgba(123, 97, 255, 0.16)');
    amb.addColorStop(0.5, stage === 'assemble' ? 'rgba(0, 245, 212, 0.11)' : 'rgba(0, 245, 212, 0.06)');
    amb.addColorStop(1, 'rgba(6, 8, 22, 0)');
    lctx.fillStyle = amb;
    lctx.fillRect(0, 0, lw, lh);

    // Stage 1: Dropping orb -> Squash bounce -> Exclamation "!" wind-up
    if (stage === 'orb') {
      const floorY = cy + 28;
      let ox = cx, oy = floorY, sx = 1, sy = 1, barH = 0, rot = 0;

      if (t < 0.62) {
        // Gravity drop from top
        const k = t / 0.62;
        oy = (cy - 180) + (floorY - (cy - 180)) * (k * k);
        sx = 1 - k * 0.14;
        sy = 1 + k * 0.24;
      } else if (t < 0.92) {
        // Squash impact & bounce
        const k = (t - 0.62) / 0.30;
        const s = Math.sin(k * Math.PI);
        if (k < 0.12 && ripples.length === 0) {
          ripples.push({ x: cx, y: floorY, r: 12, a: 0.9, c: '#00f5d4' });
          addSparks(cx, floorY, 18);
        }
        sx = 1 + s * 0.7;
        sy = 1 - s * 0.52;
        oy = floorY + s * 6;
      } else if (t < 1.35) {
        // Rebound and stretch into vertical "!"
        const k = (t - 0.92) / 0.43;
        const e = 1 - Math.pow(1 - k, 3);
        oy = floorY - Math.sin(e * Math.PI) * 28;
        barH = e * 58;
      } else {
        // Wind-up tilt backward (-42 deg) before kicking out ARMURI PRADEEP
        const k = Math.min(1, (t - 1.35) / 0.40);
        const e = k * k * (3 - 2 * k);
        barH = 58;
        rot = -e * 0.74;
        oy = floorY;
      }

      lctx.save();
      lctx.translate(ox, oy);
      lctx.rotate(rot);
      lctx.shadowColor = '#00f5d4';
      lctx.shadowBlur = 26;

      // Glowing bottom orb dot
      lctx.save();
      lctx.scale(sx, sy);
      const orbG = lctx.createRadialGradient(0, 0, 2, 0, 0, 14);
      orbG.addColorStop(0, '#ffffff');
      orbG.addColorStop(0.65, '#d8faff');
      orbG.addColorStop(1, '#00f5d4');
      lctx.fillStyle = orbG;
      lctx.beginPath(); lctx.arc(0, 0, 12, 0, Math.PI * 2); lctx.fill();
      lctx.restore();

      // Exclamation vertical bar growing above dot
      if (barH > 1) {
        const barG = lctx.createLinearGradient(0, -24 - barH, 0, -20);
        barG.addColorStop(0, '#ffffff');
        barG.addColorStop(0.55, '#00f5d4');
        barG.addColorStop(1, '#7b61ff');
        lctx.fillStyle = barG;
        lctx.beginPath();
        lctx.moveTo(-11, -22 - barH);
        lctx.lineTo(11, -22 - barH);
        lctx.lineTo(7, -22);
        lctx.lineTo(-7, -22);
        lctx.closePath();
        lctx.fill();
      }
      lctx.restore();
    } else if (stage === 'kick' && kickIdx >= 0) {
      // Glowing kicker orb & arc trailing behind each spawned letter
      const tx = kickX || cx;
      kickTilt = Math.sin(now * 0.018) * 0.45;
      lctx.save();
      lctx.translate(tx + 14, cy + 28);
      lctx.rotate(kickTilt);
      lctx.shadowColor = '#7b61ff';
      lctx.shadowBlur = 22;
      lctx.fillStyle = '#ffffff';
      lctx.beginPath(); lctx.arc(0, 0, 9.5, 0, Math.PI * 2); lctx.fill();
      lctx.fillStyle = '#00f5d4';
      lctx.beginPath(); lctx.roundRect(-5, -42, 10, 24, 5); lctx.fill();
      lctx.restore();
    }

    // Stage 5: Neon Aurora Stardust Particle Storm -> Portrait Assembly
    if ((stage === 'scatter' || stage === 'assemble') && starPts.length) {
      const fadeIn = Math.min(1, (now - scatterT0) / 600);
      const assembleSec = stage === 'assemble' ? (now - assembleT0) / 1000 : 0;

      for (let i = 0; i < starPts.length; i++) {
        const p = starPts[i];
        if (stage === 'scatter' || p.ambient) {
          p.x += p.vx; p.y += p.vy;
          if (p.x < 0) p.x = lw; if (p.x > lw) p.x = 0;
          if (p.y < 0) p.y = lh; if (p.y > lh) p.y = 0;
        } else if (assembleSec > p.delay) {
          const pull = Math.min(0.18, 0.045 + (assembleSec - p.delay) * 0.065);
          p.x += (p.tx - p.x) * pull;
          p.y += (p.ty - p.y) * pull;
        }
        const twinkle = 0.8 + 0.2 * Math.sin(now * 0.004 + i);
        lctx.globalAlpha = fadeIn * p.alpha * twinkle;
        lctx.fillStyle = p.c;
        lctx.beginPath();
        lctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        lctx.fill();
      }
      lctx.globalAlpha = 1;
    }

    // Expanding neon shockwave ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += 5.5; rp.a -= 0.025;
      if (rp.a <= 0) { ripples.splice(i, 1); continue; }
      lctx.strokeStyle = rp.c;
      lctx.globalAlpha = rp.a;
      lctx.lineWidth = 2.2;
      lctx.beginPath(); lctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2); lctx.stroke();
    }

    // Kick & morph sparks
    for (let i = microSparks.length - 1; i >= 0; i--) {
      const s = microSparks[i];
      s.x += s.vx; s.y += s.vy; s.vx *= 0.94; s.vy *= 0.94; s.a -= 0.03;
      if (s.a <= 0) { microSparks.splice(i, 1); continue; }
      lctx.fillStyle = s.c;
      lctx.globalAlpha = s.a;
      lctx.beginPath(); lctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); lctx.fill();
    }
    lctx.globalAlpha = 1;

    rafLoader = requestAnimationFrame(drawLoader);
  }
  rafLoader = requestAnimationFrame(drawLoader);

  // ================================================================ DATA + REAL-TIME LIVE SYNC
  let profile = {}, contentVersion = null;
  function loadContent(silent = false) {
    return fetch(`/api/content?t=${Date.now()}`, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((d) => {
        contentVersion = d.version || contentVersion;
        if (d?.profile?.photo && safeUrl(d.profile.photo)) portraitPhotoUrl = safeUrl(d.profile.photo);
        render(d);
      })
      .catch(() => { if (!silent) toast('Could not load content. Please refresh.'); })
      .finally(() => { dataReady = true; });
  }
  loadContent(false);

  // Auto-sync live whenever Admin updates details (tab focus + gentle 15s version check)
  async function checkLiveSync() {
    if (document.hidden || !contentVersion) return;
    try {
      const r = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return;
      const { version } = await r.json();
      if (version && String(version) !== String(contentVersion)) {
        await loadContent(true);
        toast('Portfolio updated live ✨');
      }
    } catch { /* ignore transient network blips */ }
  }
  setInterval(checkLiveSync, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkLiveSync(); });
  addEventListener('focus', checkLiveSync);

  function render(d) {
    profile = d.profile || {};
    const p = profile;
    const displayName = (p.name || 'ARMURI PRADEEP').trim();
    document.title = `${displayName} — ${p.headline || 'Portfolio'}`;
    $('#heroName').textContent = displayName;
    $('#footName').textContent = displayName;
    const capName = $('#portraitCapName');
    if (capName) capName.textContent = displayName;
    const navBrand = $('.logo-text');
    if (navBrand) navBrand.innerHTML = `${esc(displayName)}<i>.</i>`;
    $('#statusBadge').textContent = p.status_badge || 'Open to opportunities';
    $('#tagline').textContent = p.tagline || '';
    $('#year').textContent = new Date().getFullYear();
    const initials = (p.name || 'AP').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    const photo = safeUrl(p.photo);
    if (photo) {
      const img = new Image();
      img.alt = p.name || 'Profile photo';
      img.src = photo === '/certs/profile-cutout.png' ? '/certs/profile-cutout.png?v=4' : photo;
      img.decoding = 'async';
      img.draggable = false;
      $('#avatar').replaceChildren(img);
    } else {
      const sp = document.createElement('span');
      sp.id = 'avatarInitials';
      sp.textContent = initials;
      $('#avatar').replaceChildren(sp);
    }
    const customResume = safeUrl(p.resume_url);
    const resumePdfUrl = customResume || '/api/resume/pdf';
    const resumeDownloadUrl = customResume || '/api/resume/download';
    const dlBtn = $('#downloadResumeBtn');
    if (dlBtn) { dlBtn.href = resumeDownloadUrl; }
    const viewBtn = $('#viewResumeBtn');
    if (viewBtn && !viewBtn.dataset.bound) {
      viewBtn.dataset.bound = '1';
      viewBtn.addEventListener('click', () => {
        const curCustom = safeUrl(profile.resume_url);
        const curPdf = curCustom || '/api/resume/pdf';
        const curDl = curCustom || '/api/resume/download';
        const mobile = !finePointer || innerWidth < 768;
        if (mobile && !curCustom) { location.href = '/resume'; return; }
        openModal(curPdf, `${profile.name || 'ARMURI PRADEEP'} — Resume`, {
          isPdf: true,
          allowDownload: true,
          openUrl: curCustom || '/resume',
          openLabel: curCustom ? 'Open' : 'Full Page',
          downloadUrl: curDl,
        });
      });
    }

    // socials
    const socials = [
      ['github', p.github, 'GitHub'], ['linkedin', p.linkedin, 'LinkedIn'], ['instagram', p.instagram, 'Instagram'],
      ['leetcode', p.leetcode, 'LeetCode'],
      ['mail', p.email ? `mailto:${p.email}` : '', 'Email'],
      ['whatsapp', p.whatsapp ? `https://wa.me/${String(p.whatsapp).replace(/\D/g, '')}` : '', 'WhatsApp'],
    ].filter(([, u]) => safeUrl(u));
    $('#heroSocials').innerHTML = socials.map(([ic, u, label]) => `<a href="${esc(safeUrl(u))}" ${u.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''} aria-label="${label}" title="${label}">${ICON[ic]}</a>`).join('');

    // stats
    const stats = [
      [p.current_year || '—', 'Current Year'],
      [p.batch || '—', 'Batch'],
      [String(d.certifications.length), 'Certifications', true],
      [String(d.projects.length), 'Projects', true],
    ];
    $('#stats').innerHTML = stats.map(([v, l, count]) => `<div class="stat"><b ${count ? `data-count="${esc(v)}"` : ''}>${count ? '0' : esc(v)}</b><span>${esc(l)}</span></div>`).join('');

    // about
    $('#aboutText').innerHTML = paras(p.about);
    const info = [
      ['user', 'Name', p.name], ['cap', 'Studying', p.degree], ['award', 'College', p.college],
      ['cal', 'Batch', p.batch], ['pin', 'Location', p.location],
    ].filter((x) => x[2]);
    $('#infoCards').innerHTML = info.map(([ic, l, v], i) => `<div class="info-card reveal from-right" data-d="${i * 0.08}"><span class="ic">${ICON[ic]}</span><div><small>${esc(l)}</small><strong>${esc(v)}</strong></div></div>`).join('');

    // education
    $('#educationList').innerHTML = d.education.length ? d.education.map((e, i) => `
      <article class="tl-item glass reveal from-left" data-d="${i * 0.1}">
        <div class="tl-top"><h3>${esc(e.degree)}</h3>${e.start_year || e.end_year ? `<span class="tl-years">${esc(e.start_year)}${e.end_year ? ' – ' + esc(e.end_year) : ''}</span>` : ''}</div>
        ${e.institution ? `<div class="tl-inst">${esc(e.institution)}</div>` : ''}
        ${e.location ? `<div class="tl-meta"><span>${ICON.pin}${esc(e.location)}</span></div>` : ''}
        ${e.details ? `<p class="desc">${esc(e.details)}</p>` : ''}
        ${e.status ? `<span class="status-pill">${esc(e.status)}</span>` : ''}
      </article>`).join('') : '<p class="empty">Education details coming soon.</p>';

    // skills grouped by category
    const groups = {};
    d.skills.forEach((s) => { (groups[s.category || 'Skills'] ||= []).push(s); });
    $('#skillsList').innerHTML = Object.keys(groups).length ? Object.entries(groups).map(([cat, list], i) => `
      <div class="skill-cat glass reveal" data-d="${(i % 3) * 0.1}">
        <h3><span class="ic">${catIcon(cat)}</span>${esc(cat)}</h3>
        ${list.map((s) => `<div class="skill"><div class="skill-top"><span>${esc(s.name)}</span><span>${Number(s.level) || 0}%</span></div><div class="bar"><i data-w="${Math.max(0, Math.min(100, Number(s.level) || 0))}"></i></div></div>`).join('')}
      </div>`).join('') : '<p class="empty">Skills coming soon.</p>';

    // experience
    if (d.experience.length) {
      $('#experience').classList.remove('hidden');
      $('#experienceList').innerHTML = d.experience.map((e, i) => `
        <article class="tl-item glass reveal from-left" data-d="${i * 0.1}">
          <div class="tl-top"><h3>${esc(e.role)}</h3>${e.start_date ? `<span class="tl-years">${esc(e.start_date)}${e.end_date ? ' – ' + esc(e.end_date) : ''}</span>` : ''}</div>
          ${e.company ? `<div class="tl-inst">${esc(e.company)}</div>` : ''}
          ${e.details ? `<p class="desc">${esc(e.details)}</p>` : ''}
        </article>`).join('');
    }

    // projects (featured first is handled by sort_order; badge shown)
    $('#projectsList').innerHTML = d.projects.length ? d.projects.map((pr, i) => {
      const img = safeUrl(pr.image), gh = safeUrl(pr.github_url), live = safeUrl(pr.live_url);
      const tags = String(pr.tech || '').split(',').map((t) => t.trim()).filter(Boolean);
      const ph = (pr.title || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
      return `<article class="card glass tilt reveal zoom" data-d="${(i % 3) * 0.1}">
        ${pr.featured ? '<span class="featured">Featured</span>' : ''}
        <div class="card-media">${img ? `<img src="${esc(img)}" alt="${esc(pr.title)}" loading="lazy">` : `<div class="ph-grid"></div><span class="ph">${esc(ph)}</span>`}</div>
        <div class="card-body">
          <h3>${esc(pr.title)}</h3>
          ${pr.description ? `<p>${esc(pr.description)}</p>` : ''}
          ${tags.length ? `<div class="tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
          <div class="card-links">
            ${gh ? `<a class="btn btn-ghost sm" href="${esc(gh)}" target="_blank" rel="noopener noreferrer">${ICON.github}<span>Code</span></a>` : ''}
            ${live ? `<a class="btn btn-primary sm" href="${esc(live)}" target="_blank" rel="noopener noreferrer"><span>Live Demo</span>${ICON.ext}</a>` : ''}
          </div>
        </div><span class="shine"></span></article>`;
    }).join('') : '<p class="empty">Projects coming soon.</p>';

    // Helper: uniform HD certificate preview stage (100% uncropped image or sleek PDF preview)
    const certPreview = (img, file, title, sub, iconSvg, tag) => {
      const viewTarget = file || img;
      if (img) {
        return `<button type="button" class="cert-media clickable" data-view="${esc(viewTarget)}" data-title="${esc(title)}" aria-label="View ${esc(title)} in HD">
          <img src="${esc(img)}" alt="${esc(title)}" loading="lazy" decoding="async">
          <span class="cert-hd-pill">${ICON.eye} HD View</span>
        </button>`;
      }
      if (file) {
        return `<button type="button" class="cert-media clickable" data-view="${esc(file)}" data-title="${esc(title)}" aria-label="View ${esc(title)} PDF">
          <div class="cert-pdf-stage">
            <span class="cert-icon">${iconSvg}</span>
            <span class="cert-pdf-label">${esc(tag || 'Verified PDF Certificate')}</span>
            <span class="cert-pdf-sub">${esc(sub || title)}</span>
          </div>
          <span class="cert-hd-pill">${ICON.eye} View PDF</span>
        </button>`;
      }
      return `<div class="cert-media">
        <div class="cert-pdf-stage">
          <span class="cert-icon">${iconSvg}</span>
          <span class="cert-pdf-label">${esc(tag || 'Verified Credential')}</span>
          <span class="cert-pdf-sub">${esc(sub || title)}</span>
        </div>
      </div>`;
    };

    // certifications
    $('#certList').innerHTML = d.certifications.length ? d.certifications.map((c, i) => {
      const file = safeUrl(c.file_url), img = safeUrl(c.image), viewUrl = file || img;
      return `<article class="card glass tilt reveal" data-d="${(i % 3) * 0.1}">
        ${certPreview(img, file, c.title, c.issuer, ICON.award, c.badge ? `${c.badge} Certificate` : 'Official Certificate')}
        <div class="card-body">
          <div class="cert-head"><div>
            <h3>${esc(c.title)}</h3>${c.issuer ? `<div class="issuer">${esc(c.issuer)}</div>` : ''}</div></div>
          <div class="meta-row">${c.badge ? `<span class="cert-badge">${esc(c.badge)}</span>` : ''}${c.date ? `<span>${ICON.cal}${esc(c.date)}</span>` : ''}</div>
          ${c.details ? `<p>${esc(c.details)}</p>` : ''}
          ${c.credential_id ? `<div class="cred">ID: ${esc(c.credential_id)}</div>` : ''}
          ${viewUrl ? `<div class="card-links"><button type="button" class="btn btn-primary sm" data-view="${esc(viewUrl)}" data-title="${esc(c.title)}">${ICON.eye}<span>${img ? 'View HD Certificate' : 'View Certificate'}</span></button></div>` : ''}
        </div><span class="shine"></span></article>`;
    }).join('') : '<p class="empty">Certifications coming soon.</p>';

    // achievements
    $('#achList').innerHTML = d.achievements.length ? d.achievements.map((a, i) => {
      const file = safeUrl(a.file_url), img = safeUrl(a.image), viewUrl = file || img;
      return `<article class="card glass tilt reveal" data-d="${(i % 3) * 0.1}">
        ${certPreview(img, file, a.title, a.organizer, ICON.star, 'Official Certificate')}
        <div class="card-body">
          <div class="cert-head"><div>
            <h3>${esc(a.title)}</h3>${a.organizer ? `<div class="issuer">${esc(a.organizer)}</div>` : ''}</div></div>
          ${a.date ? `<div class="meta-row"><span>${ICON.cal}${esc(a.date)}</span></div>` : ''}
          ${a.details ? `<p>${esc(a.details)}</p>` : ''}
          ${viewUrl ? `<div class="card-links"><button type="button" class="btn btn-primary sm" data-view="${esc(viewUrl)}" data-title="${esc(a.title)}">${ICON.eye}<span>${img ? 'View HD Certificate' : 'View Certificate'}</span></button></div>` : ''}
        </div><span class="shine"></span></article>`;
    }).join('') : '<p class="empty">Achievements coming soon.</p>';

    // contact
    const contacts = [
      ['mail', 'Email', p.email, p.email ? `mailto:${p.email}` : '', true],
      ['phone', 'Phone', p.phone, p.phone ? `tel:${String(p.phone).replace(/[^\d+]/g, '')}` : ''],
      ['whatsapp', 'WhatsApp', p.whatsapp ? 'Chat with me' : '', p.whatsapp ? `https://wa.me/${String(p.whatsapp).replace(/\D/g, '')}` : ''],
      ['pin', 'Location', p.location, ''],
    ].filter((c) => c[2]);
    $('#contactInfo').innerHTML = `<p>Have an opportunity, project idea or just want to say hi? My inbox is always open — I'll get back to you as soon as possible.</p>` +
      contacts.map(([ic, l, v, href, copy], i) => {
        const h = safeUrl(href);
        const inner = `<span class="ic">${ICON[ic]}</span><div><small>${esc(l)}</small><strong>${esc(v)}</strong></div>`;
        return `<div class="info-card reveal from-left" data-d="${i * 0.08}">${h ? `<a href="${esc(h)}" ${h.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''} class="info-link">${inner}</a>` : inner}${copy ? `<button class="copy-btn" data-copy="${esc(v)}">Copy</button>` : ''}</div>`;
      }).join('');
    $$('.info-link').forEach((a) => { a.style.display = 'flex'; a.style.alignItems = 'center'; a.style.gap = '1rem'; a.style.minWidth = '0'; });

    // roles for typing
    roles = String(p.roles || p.headline || '').split(',').map((s) => s.trim()).filter(Boolean);

    initReveal();
    initTilt();
  }

  // ================================================================ TYPING
  let roles = [];
  function startTyping() {
    const el = $('#typed');
    if (!roles.length) return;
    if (reduceMotion) { el.textContent = roles[0]; return; }
    let r = 0, i = 0, del = false;
    (function step() {
      const word = roles[r];
      el.textContent = word.slice(0, i);
      if (!del && i < word.length) { i++; setTimeout(step, 65); }
      else if (!del) { del = true; setTimeout(step, 1700); }
      else if (i > 0) { i--; setTimeout(step, 32); }
      else { del = false; r = (r + 1) % roles.length; setTimeout(step, 350); }
    })();
  }

  // ================================================================ REVEAL + COUNTERS + BARS
  let io;
  function initReveal() {
    $$('[data-d]').forEach((el) => el.style.setProperty('--d', el.dataset.d + 's'));
    io ||= new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target;
        el.classList.add('in');
        $$('.bar i', el).forEach((b) => { b.style.width = b.dataset.w + '%'; });
        io.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    $$('.reveal:not(.in)').forEach((el) => io.observe(el));
    // counters in hero stats
    const counters = $$('[data-count]');
    const runCounters = () => counters.forEach((el) => {
      const to = parseInt(el.dataset.count, 10) || 0, t = performance.now(), dur = 1400;
      (function f(now) { const k = Math.min(1, (now - t) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t);
    });
    const wait = () => (document.body.classList.contains('ready') ? setTimeout(runCounters, 1100) : setTimeout(wait, 150));
    wait();
  }

  // ================================================================ 3D TILT
  function initTilt() {
    if (!finePointer || reduceMotion) return;
    $$('.tilt').forEach((el) => {
      if (el.dataset.tilt) return;
      el.dataset.tilt = '1';
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 8}deg) rotateY(${(x - 0.5) * 10}deg) translateY(-4px)`;
        el.style.setProperty('--mx', x * 100 + '%');
        el.style.setProperty('--my', y * 100 + '%');
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  // ================================================================ NEURAL NETWORK CANVAS
  (function network() {
    const cv = $('#net'), ctx = cv.getContext('2d');
    let w, h, dpr, pts = [], running = true, mouse = { x: -9999, y: -9999 };
    const colors = () => { const cs = getComputedStyle(document.documentElement); return [cs.getPropertyValue('--c1').trim(), cs.getPropertyValue('--c2').trim(), cs.getPropertyValue('--c3').trim()]; };
    let pal = colors();
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(110, Math.max(36, (w * h) / 16000)));
      pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.45, vy: (Math.random() - 0.5) * 0.45, r: Math.random() * 1.8 + 0.8, c: Math.floor(Math.random() * 3) }));
    }
    function hexA(hex, a) { const m = hex.replace('#', ''); const n = parseInt(m.length === 3 ? m.replace(/./g, '$&$&') : m, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }
    function frame() {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      const max = w < 600 ? 95 : 135;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (!reduceMotion) { p.x += p.vx; p.y += p.vy; }
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        const dmx = p.x - mouse.x, dmy = p.y - mouse.y, dm = Math.hypot(dmx, dmy);
        if (dm < 140) { p.x += dmx / dm * 1.2; p.y += dmy / dm * 1.2; }
        for (let j = i + 1; j < pts.length; j++) {
          const q = pts[j], dx = p.x - q.x, dy = p.y - q.y, d = dx * dx + dy * dy;
          if (d < max * max) { ctx.strokeStyle = hexA(pal[p.c], (1 - Math.sqrt(d) / max) * 0.35); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
        }
        ctx.fillStyle = hexA(pal[p.c], 0.9); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      if (!reduceMotion) requestAnimationFrame(frame);
    }
    size(); frame();
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); if (reduceMotion) frame(); }, 200); });
    $('.hero').addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    $('.hero').addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
    new IntersectionObserver(([en]) => { const was = running; running = en.isIntersecting && !document.hidden; if (running && !was && !reduceMotion) frame(); }).observe(cv);
    document.addEventListener('visibilitychange', () => { const was = running; running = !document.hidden; if (running && !was && !reduceMotion) frame(); });
    window.addEventListener('themechange', () => { pal = colors(); if (reduceMotion) frame(); });
  })();

  // ================================================================ NAV / SCROLL
  const nav = $('#nav'), prog = $('#scrollProgress');
  const onScroll = () => {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    nav.classList.toggle('scrolled', y > 20);
    prog.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const links = $$('.nav-links a');
  const secObs = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id)); });
  }, { rootMargin: '-45% 0px -50% 0px' });
  $$('main section[id]').forEach((s) => secObs.observe(s));

  const burger = $('#burger'), navLinks = $('#navLinks');
  const setMenu = (open) => { burger.classList.toggle('open', open); navLinks.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); document.body.style.overflow = open ? 'hidden' : ''; };
  burger.addEventListener('click', () => setMenu(!navLinks.classList.contains('open')));
  links.forEach((a) => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { setMenu(false); closeModal(); } });

  // Secret Owner Vault trigger: double-click / double-tap the AP logo to open /admin
  const logoLink = $('.logo');
  if (logoLink) {
    let lastTap = 0, clickTimer = null;
    const openVault = () => {
      clearTimeout(clickTimer);
      logoLink.classList.add('vault-trigger');
      setTimeout(() => { location.href = '/admin'; }, 340);
    };
    logoLink.addEventListener('click', (e) => {
      const now = Date.now();
      if (now - lastTap < 420) {
        e.preventDefault();
        lastTap = 0;
        openVault();
        return;
      }
      lastTap = now;
      e.preventDefault();
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => {
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      }, 280);
    });
    logoLink.addEventListener('dblclick', (e) => {
      e.preventDefault();
      openVault();
    });
  }

  // ================================================================ THEME
  $('#themeToggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('ap-theme', next); } catch { /* ignore */ }
    $('meta[name="theme-color"]').setAttribute('content', next === 'light' ? '#f4f5ff' : '#060816');
    dispatchEvent(new Event('themechange'));
  });

  // ================================================================ CURSOR GLOW + MAGNETIC
  if (finePointer && !reduceMotion) {
    const glow = $('#cursorGlow');
    let gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy;
    addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    (function g() { gx += (tx - gx) * 0.12; gy += (ty - gy) * 0.12; glow.style.transform = `translate(${gx - 210}px, ${gy - 210}px)`; requestAnimationFrame(g); })();
    document.addEventListener('pointermove', (e) => {
      const b = e.target.closest && e.target.closest('.magnetic');
      $$('.magnetic.mag-on').forEach((m) => { if (m !== b) { m.classList.remove('mag-on'); m.style.transform = ''; } });
      if (!b) return;
      const r = b.getBoundingClientRect();
      b.classList.add('mag-on');
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.2}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
    });
  }

  // ================================================================ MODAL (VIEW-ONLY CERTIFICATES; ONLY RESUME DOWNLOADABLE)
  const modal = $('#modal');
  const modalZoom = $('#modalZoom');
  const setZoom = (on) => {
    const body = $('#modalBody');
    body.classList.toggle('zoomed', on);
    if (modalZoom) modalZoom.textContent = on ? 'Fit Screen' : 'Zoom HD';
  };
  if (modalZoom) modalZoom.addEventListener('click', () => setZoom(!$('#modalBody').classList.contains('zoomed')));

  function openModal(url, title, opts = {}) {
    const isPdf = opts.isPdf ?? /\.pdf$/i.test(url);
    const allowDownload = Boolean(opts.allowDownload);
    const mobile = !finePointer || innerWidth < 768;
    if (isPdf && mobile && allowDownload) { window.open(opts.openUrl || url, '_blank', 'noopener'); return; }
    $('#modalTitle').textContent = title || 'Document';
    const openBtn = $('#modalOpen');
    const dlBtn = $('#modalDownload');
    // ONLY Resume gets Download / Open buttons; all certificates & images are strictly View-Only!
    if (allowDownload) {
      openBtn.href = opts.openUrl || url;
      openBtn.textContent = opts.openLabel || 'Open';
      openBtn.classList.remove('hidden');
      dlBtn.href = opts.downloadUrl || url;
      dlBtn.classList.remove('hidden');
    } else {
      openBtn.classList.add('hidden');
      dlBtn.classList.add('hidden');
    }
    const body = $('#modalBody');
    body.classList.remove('zoomed', 'has-iframe');
    if (isPdf) {
      modalZoom?.classList.add('hidden');
      body.classList.add('has-iframe');
      const f = document.createElement('iframe');
      f.src = allowDownload ? url : `${url}#toolbar=0&navpanes=0&view=FitH`;
      f.title = title || 'Document';
      body.replaceChildren(f);
    } else {
      modalZoom?.classList.remove('hidden');
      setZoom(false);
      const wrap = document.createElement('div');
      wrap.className = 'modal-view-wrap';
      const img = new Image();
      img.src = url;
      img.alt = title || 'Certificate HD';
      img.draggable = false;
      img.addEventListener('click', () => setZoom(!body.classList.contains('zoomed')));
      const wm = document.createElement('div');
      wm.className = 'modal-watermark';
      wm.innerHTML = '<span>ARMURI PRADEEP · VIEW ONLY</span>';
      wrap.append(img, wm);
      body.replaceChildren(wrap);
    }
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden';
    $('#modalClose').focus();
  }
  function closeModal() {
    if (!modal.classList.contains('open')) return;
    modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); document.body.style.overflow = '';
    setTimeout(() => $('#modalBody').replaceChildren(), 350);
  }
  $('#modalClose').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('click', (e) => {
    const v = e.target.closest('[data-view]');
    if (v) { const u = safeUrl(v.dataset.view); if (u) openModal(u, v.dataset.title, { allowDownload: false }); }
    const c = e.target.closest('[data-copy]');
    if (c) { navigator.clipboard?.writeText(c.dataset.copy).then(() => toast('Copied to clipboard ✓'), () => toast(c.dataset.copy)); }
  });

  // ================================================================ PRIVACY & ANTI-SCREENSHOT SHIELD
  const curtain = $('#privacyCurtain');
  let curtainTimer = null;
  function flashPrivacy(durationMs = 2200) {
    if (!curtain) return;
    document.body.classList.add('privacy-blur');
    curtain.classList.add('active');
    curtain.setAttribute('aria-hidden', 'false');
    clearTimeout(curtainTimer);
    curtainTimer = setTimeout(() => {
      curtain.classList.remove('active');
      curtain.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('privacy-blur');
    }, durationMs);
  }

  const isEditable = (el) => el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  document.addEventListener('contextmenu', (e) => {
    if (!isEditable(e.target)) { e.preventDefault(); toast('View-only protected — only Resume can be downloaded'); }
  });
  document.addEventListener('dragstart', (e) => {
    if (!isEditable(e.target)) e.preventDefault();
  });
  document.addEventListener('copy', (e) => {
    if (!isEditable(e.target)) { e.preventDefault(); toast('Copying is disabled on protected portfolio content'); }
  });
  document.addEventListener('keydown', (e) => {
    const key = (e.key || '').toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    if (key === 'printscreen' || e.keyCode === 44) {
      e.preventDefault();
      navigator.clipboard?.writeText('').catch(() => {});
      flashPrivacy(2600);
      return;
    }
    // Block Ctrl/Cmd+S (save), Ctrl/Cmd+P (print), Ctrl/Cmd+U (source), Shift+S / macOS 3/4/5 screenshot combos
    if ((mod && (key === 's' || key === 'p' || key === 'u')) || (mod && e.shiftKey && ['s', '3', '4', '5'].includes(key))) {
      e.preventDefault();
      flashPrivacy(2200);
    }
  });
  document.addEventListener('keyup', (e) => {
    if ((e.key || '').toLowerCase() === 'printscreen' || e.keyCode === 44) {
      navigator.clipboard?.writeText('').catch(() => {});
      flashPrivacy(2600);
    }
  });
  // Blur protected content when window loses focus (e.g. Snipping Tool / screen-capture app switch)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      document.body.classList.add('privacy-blur');
      curtain?.classList.add('active');
    } else {
      curtain?.classList.remove('active');
      document.body.classList.remove('privacy-blur');
    }
  });
  addEventListener('blur', () => {
    if (!document.activeElement || document.activeElement.tagName !== 'IFRAME') {
      document.body.classList.add('privacy-blur');
    }
  });
  addEventListener('focus', () => {
    document.body.classList.remove('privacy-blur');
    curtain?.classList.remove('active');
  });

  // ================================================================ CONTACT FORM
  const form = $('#contactForm'), status = $('#formStatus');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    status.className = 'form-status';
    if (!data.name.trim() || !/^\S+@\S+\.\S+$/.test(data.email) || data.message.trim().length < 5) {
      status.textContent = 'Please fill your name, a valid email and a message.'; status.classList.add('err'); return;
    }
    const btn = $('button[type="submit"]', form); btn.disabled = true; status.textContent = 'Sending…';
    try {
      const r = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' }, body: JSON.stringify(data) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Failed to send');
      form.reset(); status.textContent = 'Thank you! Your message has been delivered. ✨'; status.classList.add('ok');
    } catch (err) { status.textContent = err.message; status.classList.add('err'); }
    finally { btn.disabled = false; }
  });

  // ================================================================ TOAST
  let tt;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); }
})();
