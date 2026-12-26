'use strict';
/**
 * Live ATS-friendly Resume PDF generator powered by PDFKit.
 * Reads directly from the SQLite database so any edit in /admin
 * immediately reflects in both View Resume and Download Resume.
 */
let _PDFDocument = null;
async function getPDFDocument() {
  if (!_PDFDocument) {
    const mod = await import('pdfkit');
    _PDFDocument = mod.default || mod;
  }
  return _PDFDocument;
}

const COLORS = {
  ink: '#0f172a',
  muted: '#475569',
  accent: '#4f46e5',
  teal: '#0d9488',
  line: '#cbd5e1',
  pillBg: '#eef2ff',
};

function sanitize(str) {
  return String(str ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[–—]/g, '-')
    .replace(/[•·]/g, '•')
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
}

async function streamResumePdf(res, data, { download = false } = {}) {
  const PDFDocument = await getPDFDocument();
  const p = data.profile || {};
  const safeName = (p.name || 'Armuri Pradeep').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const filename = `${safeName}_Resume.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-cache');

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 40, bottom: 40, left: 46, right: 46 },
    info: {
      Title: `${p.name || 'Armuri Pradeep'} — Resume`,
      Author: p.name || 'Armuri Pradeep',
      Subject: p.headline || 'B.Tech CSE (Artificial Intelligence) Resume',
    },
  });

  doc.pipe(res);

  const pageW = doc.page.width;
  const contentW = pageW - doc.page.margins.left - doc.page.margins.right;
  const left = doc.page.margins.left;

  // Top accent ribbon
  doc.save();
  doc.rect(0, 0, pageW, 7).fill(COLORS.accent);
  doc.rect(pageW * 0.65, 0, pageW * 0.35, 7).fill(COLORS.teal);
  doc.restore();

  // Header
  doc.y = 26;
  doc.font('Helvetica-Bold').fontSize(22).fillColor(COLORS.ink)
    .text(sanitize(p.name || 'ARMURI PRADEEP').toUpperCase(), left, doc.y, { width: contentW });

  if (p.headline) {
    doc.moveDown(0.15);
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLORS.accent)
      .text(sanitize(p.headline), { width: contentW });
  }

  // Contact bar
  const contactParts = [
    p.phone && sanitize(p.phone),
    p.email && sanitize(p.email),
    p.location && sanitize(p.location),
    p.github && sanitize(p.github).replace(/^https?:\/\//i, ''),
    p.linkedin && sanitize(p.linkedin).replace(/^https?:\/\//i, ''),
  ].filter(Boolean);

  if (contactParts.length) {
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(9).fillColor(COLORS.muted)
      .text(contactParts.join('   |   '), { width: contentW });
  }

  // Horizontal divider
  doc.moveDown(0.5);
  doc.moveTo(left, doc.y).lineTo(left + contentW, doc.y).lineWidth(1).strokeColor(COLORS.line).stroke();
  doc.moveDown(0.55);

  function ensureSpace(minH = 60) {
    if (doc.y + minH > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
    }
  }

  function sectionTitle(title) {
    ensureSpace(48);
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLORS.accent)
      .text(title.toUpperCase(), left, doc.y, { characterSpacing: 1.1 });
    const y = doc.y + 2;
    doc.moveTo(left, y).lineTo(left + contentW, y).lineWidth(0.75).strokeColor(COLORS.line).stroke();
    doc.y = y + 6;
  }

  // Summary / Objective
  const summaryText = sanitize(p.about || p.tagline || '');
  if (summaryText) {
    sectionTitle('Profile Summary');
    const paras = summaryText.split(/\n{2,}/).map((x) => x.replace(/\n/g, ' ').trim()).filter(Boolean);
    doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.ink);
    paras.forEach((para, idx) => {
      doc.text(para, left, doc.y, { width: contentW, lineGap: 2 });
      if (idx < paras.length - 1) doc.moveDown(0.35);
    });
    doc.moveDown(0.6);
  }

  // Education
  if (data.education && data.education.length) {
    sectionTitle('Education');
    data.education.forEach((ed) => {
      ensureSpace(46);
      const years = [ed.start_year, ed.end_year].filter(Boolean).join(' - ');
      const yTop = doc.y;
      doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.ink)
        .text(sanitize(ed.institution || ed.degree), left, yTop, { width: contentW - 95 });
      if (years) {
        doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.teal)
          .text(sanitize(years), left + contentW - 95, yTop, { width: 95, align: 'right' });
      }
      doc.y = Math.max(doc.y, yTop + 13);

      const subLeft = sanitize(ed.degree);
      const subRight = sanitize([ed.location, ed.status].filter(Boolean).join(' • '));
      if (subLeft) {
        doc.font('Helvetica-Oblique').fontSize(9.2).fillColor(COLORS.muted)
          .text(subLeft + (subRight ? `  —  ${subRight}` : ''), left, doc.y, { width: contentW });
      }
      if (ed.details) {
        doc.moveDown(0.15);
        doc.font('Helvetica').fontSize(9).fillColor(COLORS.ink)
          .text(sanitize(ed.details), left, doc.y, { width: contentW, lineGap: 1.5 });
      }
      doc.moveDown(0.5);
    });
  }

  // Technical Skills (grouped by category)
  if (data.skills && data.skills.length) {
    sectionTitle('Technical Skills');
    const groups = {};
    data.skills.forEach((s) => {
      const cat = sanitize(s.category || 'Core Skills');
      (groups[cat] ||= []).push(sanitize(s.name));
    });
    Object.entries(groups).forEach(([cat, list]) => {
      ensureSpace(20);
      doc.font('Helvetica-Bold').fontSize(9.2).fillColor(COLORS.ink)
        .text(`${cat}: `, left, doc.y, { continued: true, width: contentW });
      doc.font('Helvetica').fontSize(9.2).fillColor(COLORS.muted)
        .text(list.join(', '), { lineGap: 1.5 });
      doc.moveDown(0.2);
    });
    doc.moveDown(0.45);
  }

  // Experience (if any)
  if (data.experience && data.experience.length) {
    sectionTitle('Experience');
    data.experience.forEach((ex) => {
      ensureSpace(44);
      const dates = [ex.start_date, ex.end_date].filter(Boolean).join(' - ');
      const yTop = doc.y;
      doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.ink)
        .text(`${sanitize(ex.role)}${ex.company ? ` — ${sanitize(ex.company)}` : ''}`, left, yTop, { width: contentW - 105 });
      if (dates) {
        doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.teal)
          .text(sanitize(dates), left + contentW - 105, yTop, { width: 105, align: 'right' });
      }
      doc.y = Math.max(doc.y, yTop + 13);
      if (ex.details) {
        doc.font('Helvetica').fontSize(9.2).fillColor(COLORS.ink)
          .text(sanitize(ex.details), left, doc.y, { width: contentW, lineGap: 1.5 });
      }
      doc.moveDown(0.45);
    });
  }

  // Projects
  if (data.projects && data.projects.length) {
    sectionTitle('Projects');
    data.projects.forEach((pr) => {
      ensureSpace(48);
      doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.ink)
        .text(sanitize(pr.title), left, doc.y, { width: contentW });
      if (pr.tech) {
        doc.font('Helvetica-Oblique').fontSize(8.6).fillColor(COLORS.teal)
          .text(`Technologies: ${sanitize(pr.tech)}`, left, doc.y, { width: contentW });
      }
      if (pr.description) {
        doc.moveDown(0.12);
        const lines = sanitize(pr.description).split(/\n+/).map((l) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
        doc.font('Helvetica').fontSize(9.1).fillColor(COLORS.ink);
        lines.forEach((line) => {
          doc.text(`•  ${line}`, left + 6, doc.y, { width: contentW - 6, lineGap: 1.5 });
        });
      }
      doc.moveDown(0.45);
    });
  }

  // Certifications
  if (data.certifications && data.certifications.length) {
    sectionTitle('Certifications');
    data.certifications.forEach((c) => {
      ensureSpace(32);
      const titleLine = [
        sanitize(c.title),
        c.badge ? `[${sanitize(c.badge)}]` : '',
        c.issuer ? `— ${sanitize(c.issuer)}` : '',
      ].filter(Boolean).join(' ');
      const yTop = doc.y;
      doc.font('Helvetica-Bold').fontSize(9.4).fillColor(COLORS.ink)
        .text(`•  ${titleLine}`, left, yTop, { width: contentW - 90 });
      if (c.date) {
        doc.font('Helvetica').fontSize(8.6).fillColor(COLORS.muted)
          .text(sanitize(c.date), left + contentW - 90, yTop, { width: 90, align: 'right' });
      }
      doc.y = Math.max(doc.y, yTop + 12);
      const extra = [c.details && sanitize(c.details), c.credential_id && `Credential ID: ${sanitize(c.credential_id)}`].filter(Boolean).join('  |  ');
      if (extra) {
        doc.font('Helvetica').fontSize(8.6).fillColor(COLORS.muted)
          .text(extra, left + 12, doc.y, { width: contentW - 12, lineGap: 1.2 });
      }
      doc.moveDown(0.32);
    });
    doc.moveDown(0.2);
  }

  // Achievements & Seminars
  if (data.achievements && data.achievements.length) {
    sectionTitle('Achievements & Participation');
    data.achievements.forEach((a) => {
      ensureSpace(30);
      const yTop = doc.y;
      doc.font('Helvetica-Bold').fontSize(9.4).fillColor(COLORS.ink)
        .text(`•  ${sanitize(a.title)}`, left, yTop, { width: contentW - 90 });
      if (a.date) {
        doc.font('Helvetica').fontSize(8.6).fillColor(COLORS.muted)
          .text(sanitize(a.date), left + contentW - 90, yTop, { width: 90, align: 'right' });
      }
      doc.y = Math.max(doc.y, yTop + 12);
      const sub = [a.organizer && sanitize(a.organizer), a.details && sanitize(a.details)].filter(Boolean).join(' — ');
      if (sub) {
        doc.font('Helvetica').fontSize(8.6).fillColor(COLORS.muted)
          .text(sub, left + 12, doc.y, { width: contentW - 12, lineGap: 1.2 });
      }
      doc.moveDown(0.3);
    });
  }

  doc.end();
}

module.exports = { streamResumePdf };
