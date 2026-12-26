/* =====================================================================
   Interactive Resume renderer — live-synced with /api/content
   ===================================================================== */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
  const safeUrl = (u) => { u = String(u || '').trim(); return /^(https?:\/\/|\/uploads\/|\/certs\/|\/api\/resume\/|mailto:|tel:)/i.test(u) ? u : ''; };

  const IC = {
    phone: '<svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
    mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    link: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  };

  $('#printBtn').addEventListener('click', () => window.print());

  fetch('/api/content', { headers: { Accept: 'application/json' } })
    .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
    .then(render)
    .catch(() => { $('#sheetContent').innerHTML = '<p class="loading-msg">Could not load resume. Please refresh.</p>'; });

  function render(d) {
    const p = d.profile || {};
    document.title = `${p.name || 'Armuri Pradeep'} — Resume`;

    const customResume = safeUrl(p.resume_url);
    if (customResume) {
      $('#viewPdfLink').href = customResume;
      $('#downloadPdfLink').href = customResume;
    }

    const contacts = [];
    if (p.phone) contacts.push(`<a href="tel:${esc(String(p.phone).replace(/[^\d+]/g, ''))}">${IC.phone}<span>${esc(p.phone)}</span></a>`);
    if (p.email) contacts.push(`<a href="mailto:${esc(p.email)}">${IC.mail}<span>${esc(p.email)}</span></a>`);
    if (p.location) contacts.push(`<span>${IC.pin}<span>${esc(p.location)}</span></span>`);
    if (safeUrl(p.github)) contacts.push(`<a href="${esc(safeUrl(p.github))}" target="_blank" rel="noopener noreferrer">${IC.link}<span>GitHub</span></a>`);
    if (safeUrl(p.linkedin)) contacts.push(`<a href="${esc(safeUrl(p.linkedin))}" target="_blank" rel="noopener noreferrer">${IC.link}<span>LinkedIn</span></a>`);

    const summaryParas = String(p.about || p.tagline || '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);

    const skillGroups = {};
    (d.skills || []).forEach((s) => { (skillGroups[s.category || 'Core Skills'] ||= []).push(s.name); });

    const html = `
      <header class="r-head">
        <h1 class="r-name">${esc(p.name || 'Armuri Pradeep')}</h1>
        ${p.headline ? `<p class="r-role">${esc(p.headline)}</p>` : ''}
        <div class="r-contact">${contacts.join('')}</div>
      </header>

      ${summaryParas.length ? `
      <section class="r-sec r-summary">
        <h2>Profile Summary</h2>
        ${summaryParas.map((t) => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('')}
      </section>` : ''}

      ${d.education && d.education.length ? `
      <section class="r-sec">
        <h2>Education</h2>
        ${d.education.map((e) => `
          <div class="r-item">
            <div class="r-row">
              <h3>${esc(e.institution || e.degree)}</h3>
              <span class="r-date">${esc([e.start_year, e.end_year].filter(Boolean).join(' – '))}</span>
            </div>
            <div class="r-sub">${esc(e.degree)}${e.location ? ` · ${esc(e.location)}` : ''}${e.status ? ` · ${esc(e.status)}` : ''}</div>
            ${e.details ? `<p class="r-desc">${esc(e.details)}</p>` : ''}
          </div>`).join('')}
      </section>` : ''}

      ${Object.keys(skillGroups).length ? `
      <section class="r-sec">
        <h2>Technical Skills</h2>
        <div class="r-skills">
          ${Object.entries(skillGroups).map(([cat, items]) => `
            <div class="r-skill-row"><strong>${esc(cat)}:</strong> ${esc(items.join(', '))}</div>`).join('')}
        </div>
      </section>` : ''}

      ${d.experience && d.experience.length ? `
      <section class="r-sec">
        <h2>Experience</h2>
        ${d.experience.map((ex) => `
          <div class="r-item">
            <div class="r-row">
              <h3>${esc(ex.role)}${ex.company ? ` — ${esc(ex.company)}` : ''}</h3>
              <span class="r-date">${esc([ex.start_date, ex.end_date].filter(Boolean).join(' – '))}</span>
            </div>
            ${ex.details ? `<p class="r-desc">${esc(ex.details)}</p>` : ''}
          </div>`).join('')}
      </section>` : ''}

      ${d.projects && d.projects.length ? `
      <section class="r-sec">
        <h2>Projects</h2>
        ${d.projects.map((pr) => {
          const lines = String(pr.description || '').split(/\n+/).map((l) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
          return `
          <div class="r-item">
            <div class="r-row"><h3>${esc(pr.title)}</h3></div>
            ${pr.tech ? `<div class="r-tech">Technologies: ${esc(pr.tech)}</div>` : ''}
            ${lines.length ? `<ul class="r-bullets">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
          </div>`;
        }).join('')}
      </section>` : ''}

      ${d.certifications && d.certifications.length ? `
      <section class="r-sec">
        <h2>Certifications</h2>
        <ul class="r-cert-list">
          ${d.certifications.map((c) => {
            const f = safeUrl(c.file_url);
            return `<li>
              <div class="r-row">
                <div><strong>${esc(c.title)}</strong>${c.badge ? `<span class="r-badge">${esc(c.badge)}</span>` : ''}${c.issuer ? ` — ${esc(c.issuer)}` : ''}${f ? `<a class="r-cert-link no-print" href="${esc(f)}" target="_blank" rel="noopener">View PDF ↗</a>` : ''}</div>
                ${c.date ? `<span class="r-date">${esc(c.date)}</span>` : ''}
              </div>
              ${c.details || c.credential_id ? `<div class="r-cert-meta">${esc([c.details, c.credential_id ? `ID: ${c.credential_id}` : ''].filter(Boolean).join(' · '))}</div>` : ''}
            </li>`;
          }).join('')}
        </ul>
      </section>` : ''}

      ${d.achievements && d.achievements.length ? `
      <section class="r-sec">
        <h2>Achievements &amp; Seminars</h2>
        <ul class="r-cert-list">
          ${d.achievements.map((a) => {
            const f = safeUrl(a.file_url);
            return `<li>
              <div class="r-row">
                <div><strong>${esc(a.title)}</strong>${a.organizer ? ` — ${esc(a.organizer)}` : ''}${f ? `<a class="r-cert-link no-print" href="${esc(f)}" target="_blank" rel="noopener">View Certificate ↗</a>` : ''}</div>
                ${a.date ? `<span class="r-date">${esc(a.date)}</span>` : ''}
              </div>
              ${a.details ? `<div class="r-cert-meta">${esc(a.details)}</div>` : ''}
            </li>`;
          }).join('')}
        </ul>
      </section>` : ''}
    `;

    $('#sheetContent').innerHTML = html;
  }
})();
