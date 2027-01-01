#!/usr/bin/env node
/**
 * Pure Node/Bun exporter (zero external npm packages):
 * Converts docs/GROCEMART_ERP_PRD_MASTER.md into:
 *   1. artifacts/GroceMart-ERP-PRD-Master.html  (A4 print-ready executive layout)
 *   2. artifacts/GroceMart-ERP-PRD-Master.pdf   (rendered via local headless engine if available)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const INPUT_MD = path.resolve(ROOT, 'docs/GROCEMART_ERP_PRD_MASTER.md');
const OUT_DIR = path.resolve(ROOT, 'artifacts');
const OUT_HTML = path.resolve(OUT_DIR, 'GroceMart-ERP-PRD-Master.html');
const OUT_PDF = path.resolve(OUT_DIR, 'GroceMart-ERP-PRD-Master.pdf');

if (!fs.existsSync(INPUT_MD)) {
  console.error(`ERROR: Input file not found: ${INPUT_MD}`);
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function renderInline(raw) {
  let s = escapeHtml(raw);
  // Inline code first (protect content inside backticks)
  const codeTokens = [];
  s = s.replace(/`([^`]+)`/g, (_m, code) => {
    const idx = codeTokens.push(`<code>${code}</code>`) - 1;
    return `@@CODE_${idx}@@`;
  });
  // Links [label](url)
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  // Bold **text**
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Italic *text*
  s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');
  // Restore code tokens
  s = s.replace(/@@CODE_(\d+)@@/g, (_m, idx) => codeTokens[Number(idx)] || '');
  return s;
}

function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip top H1 title if rendered on cover page
    if (i === 0 && line.startsWith('# ')) {
      i++;
      continue;
    }

    // Fenced code blocks
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      if (lang === 'mermaid') {
        out.push(
          `<div class="arch-box"><div class="arch-label">System Architecture Diagram (Mermaid Source)</div><pre class="code-block"><code>${escapeHtml(
            buf.join('\n')
          )}</code></pre></div>`
        );
      } else {
        out.push(`<pre class="code-block"><code>${escapeHtml(buf.join('\n'))}</code></pre>`);
      }
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      out.push('<hr />');
      i++;
      continue;
    }

    // Headings
    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const text = hMatch[2].trim();
      const id = slugify(text);
      const cls = level === 2 ? ' class="section-heading"' : '';
      out.push(`<h${level} id="${id}"${cls}>${renderInline(text)}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith('> ')) {
      const bq = [];
      while (i < lines.length && lines[i].startsWith('> ')) {
        bq.push(lines[i].slice(2));
        i++;
      }
      out.push(`<blockquote class="callout">${bq.map((l) => `<p>${renderInline(l)}</p>`).join('')}</blockquote>`);
      continue;
    }

    // Markdown table
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/.test(lines[i + 1])) {
      const parseRow = (rowLine) =>
        rowLine
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(line);
      i += 2; // skip header + separator
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseRow(lines[i]));
        i++;
      }
      out.push('<div class="table-wrap"><table><thead><tr>');
      headers.forEach((h) => out.push(`<th>${renderInline(h)}</th>`));
      out.push('</tr></thead><tbody>');
      rows.forEach((r) => {
        out.push('<tr>');
        headers.forEach((_, idx) => out.push(`<td>${renderInline(r[idx] ?? '')}</td>`));
        out.push('</tr>');
      });
      out.push('</tbody></table></div>');
      continue;
    }

    // Unordered / Checklist list
    if (/^\s*[-*]\s+/.test(line)) {
      out.push('<ul>');
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*[-*]\s+/, '');
        if (/^\[ \]\s+/.test(itemText)) {
          out.push(`<li class="chk"><span class="box">&#9744;</span> ${renderInline(itemText.slice(4))}</li>`);
        } else if (/^\[x\]\s+/i.test(itemText)) {
          out.push(`<li class="chk"><span class="box done">&#9745;</span> ${renderInline(itemText.slice(4))}</li>`);
        } else {
          out.push(`<li>${renderInline(itemText)}</li>`);
        }
        i++;
      }
      out.push('</ul>');
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      out.push('<ol>');
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*\d+\.\s+/, '');
        out.push(`<li>${renderInline(itemText)}</li>`);
        i++;
      }
      out.push('</ol>');
      continue;
    }

    // Blank line
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Paragraph
    const para = [line.trim()];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('> ') &&
      !lines[i].trim().startsWith('```') &&
      !/^---+$/.test(lines[i].trim()) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i++;
    }
    out.push(`<p>${renderInline(para.join(' '))}</p>`);
  }

  return out.join('\n');
}

const rawMd = fs.readFileSync(INPUT_MD, 'utf8');
const commitMatch = rawMd.match(/Verified Commit:\*\*\s*`([^`]+)`/);
const verifiedCommit = commitMatch ? commitMatch[1] : 'unknown';
const bodyHtml = markdownToHtml(rawMd);

const fullHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>GroceMart ERP — Master PRD & Technical Dossier</title>
  <style>
    @page {
      size: A4;
      margin: 18mm 16mm;
    }
    :root {
      --navy: #0f172a;
      --slate: #334155;
      --muted: #64748b;
      --emerald: #047857;
      --emerald-soft: #ecfdf5;
      --border: #e2e8f0;
      --bg-soft: #f8fafc;
    }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 9.5pt;
      line-height: 1.5;
      color: var(--navy);
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .cover {
      min-height: 245mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 28mm 18mm 20mm 18mm;
      background: linear-gradient(155deg, #0f172a 0%, #0f2e28 65%, #047857 100%);
      color: #ffffff;
      page-break-after: always;
      border-radius: 6px;
    }
    .cover-badge {
      display: inline-block;
      padding: 6px 14px;
      border: 1px solid rgba(255,255,255,0.35);
      border-radius: 999px;
      font-size: 8.5pt;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #a7f3d0;
    }
    .cover h1 {
      font-size: 32pt;
      line-height: 1.12;
      margin: 16px 0 10px 0;
      letter-spacing: -0.02em;
    }
    .cover-sub {
      font-size: 13pt;
      color: #cbd5e1;
      max-width: 145mm;
      line-height: 1.45;
    }
    .cover-meta {
      border-top: 1px solid rgba(255,255,255,0.25);
      padding-top: 14px;
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px 24px;
      font-size: 9pt;
    }
    .cover-meta span {
      display: block;
      color: #94a3b8;
      font-size: 7.5pt;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .cover-meta strong { color: #f8fafc; }
    .content { padding: 0; }
    h2.section-heading {
      font-size: 14pt;
      color: var(--navy);
      border-bottom: 2px solid var(--emerald);
      padding-bottom: 5px;
      margin: 22px 0 10px 0;
      page-break-after: avoid;
    }
    h3 {
      font-size: 10.8pt;
      color: var(--emerald);
      margin: 14px 0 6px 0;
      page-break-after: avoid;
    }
    p { margin: 5px 0 8px 0; color: var(--slate); }
    ul, ol { margin: 5px 0 10px 0; padding-left: 18px; color: var(--slate); }
    li { margin: 3px 0; }
    li.chk { list-style: none; margin-left: -16px; }
    li.chk .box { font-size: 11pt; margin-right: 4px; color: var(--emerald); }
    a { color: var(--emerald); text-decoration: none; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 8.2pt;
      background: #f1f5f9;
      color: #0f172a;
      padding: 1px 4px;
      border-radius: 3px;
      word-break: break-word;
    }
    pre.code-block {
      background: #0f172a;
      color: #e2e8f0;
      padding: 10px 12px;
      border-radius: 6px;
      font-size: 7.8pt;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
      break-inside: avoid;
      margin: 8px 0 12px 0;
    }
    pre.code-block code {
      background: transparent;
      color: inherit;
      padding: 0;
      font-size: inherit;
    }
    .arch-box {
      border: 1px solid var(--border);
      border-left: 4px solid var(--emerald);
      border-radius: 6px;
      background: var(--bg-soft);
      padding: 8px 10px;
      margin: 10px 0 14px 0;
      break-inside: avoid;
    }
    .arch-label {
      font-size: 7.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--emerald);
      margin-bottom: 4px;
    }
    blockquote.callout {
      margin: 8px 0 12px 0;
      padding: 8px 12px;
      background: var(--emerald-soft);
      border-left: 4px solid var(--emerald);
      border-radius: 4px;
      break-inside: avoid;
    }
    blockquote.callout p { margin: 2px 0; font-size: 8.8pt; color: #064e3b; }
    .table-wrap { margin: 8px 0 12px 0; break-inside: avoid; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.1pt;
      table-layout: auto;
    }
    th {
      background: var(--navy);
      color: #ffffff;
      text-align: left;
      padding: 6px 8px;
      font-weight: 600;
      border: 1px solid var(--navy);
    }
    td {
      padding: 5px 8px;
      border: 1px solid var(--border);
      vertical-align: top;
      color: var(--slate);
      word-break: break-word;
    }
    tbody tr:nth-child(even) td { background: var(--bg-soft); }
    hr { border: none; border-top: 1px solid var(--border); margin: 16px 0; }
    @media print {
      .cover { border-radius: 0; min-height: 255mm; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <section class="cover">
    <div>
      <div class="cover-badge">Code-Verified Technical Dossier &bull; v1.0.0-rc1</div>
      <h1>GroceMart ERP<br />Master PRD</h1>
      <p class="cover-sub">
        Dokumentasi arsitektur, katalog modul end-to-end, kontrak REST API, matriks keamanan RBAC,
        rekonsiliasi akuntansi &amp; pajak Indonesia, serta bukti verifikasi pasca PR #5–#10.
      </p>
    </div>
    <div class="cover-meta">
      <div><span>Repository</span><strong>noersuhasbi-cloud/My-Resource</strong></div>
      <div><span>Verified Commit</span><strong>${escapeHtml(verifiedCommit)} (origin/main)</strong></div>
      <div><span>Release Status</span><strong>CONDITIONAL GO (Post PR #5–#10)</strong></div>
      <div><span>Security Classification</span><strong>Internal &bull; ZERO SECRETS</strong></div>
    </div>
  </section>
  <main class="content">
    ${bodyHtml}
  </main>
</body>
</html>`;

fs.writeFileSync(OUT_HTML, fullHtml, 'utf8');
console.log(`HTML_GENERATED: ${OUT_HTML} (${fs.statSync(OUT_HTML).size} bytes)`);

function findExecutable(names) {
  for (const name of names) {
    try {
      const p = execFileSync('which', [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (p) return { name, path: p };
    } catch {
      // not found
    }
  }
  return null;
}

const engine = findExecutable([
  'google-chrome',
  'chromium',
  'chromium-browser',
  'weasyprint',
  'wkhtmltopdf',
  'pandoc',
]);

if (!engine) {
  console.log('PDF_SKIPPED_NO_ENGINE: No local headless PDF engine found.');
  console.log(`Render locally via Chrome: google-chrome --headless --disable-gpu --no-pdf-header-footer --print-to-pdf="${OUT_PDF}" "file://${OUT_HTML}"`);
  process.exit(0);
}

try {
  if (engine.name === 'google-chrome' || engine.name === 'chromium' || engine.name === 'chromium-browser') {
    execFileSync(
      engine.path,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--no-pdf-header-footer',
        `--print-to-pdf=${OUT_PDF}`,
        `file://${OUT_HTML}`,
      ],
      { stdio: 'pipe', timeout: 60000 }
    );
  } else if (engine.name === 'weasyprint') {
    execFileSync(engine.path, [OUT_HTML, OUT_PDF], { stdio: 'pipe', timeout: 60000 });
  } else if (engine.name === 'wkhtmltopdf') {
    execFileSync(engine.path, [OUT_HTML, OUT_PDF], { stdio: 'pipe', timeout: 60000 });
  } else if (engine.name === 'pandoc') {
    execFileSync(engine.path, [INPUT_MD, '-o', OUT_PDF], { stdio: 'pipe', timeout: 60000 });
  }
  if (fs.existsSync(OUT_PDF) && fs.statSync(OUT_PDF).size > 0) {
    console.log(`PDF_GENERATED: ${OUT_PDF} (${fs.statSync(OUT_PDF).size} bytes) via ${engine.name}`);
  } else {
    console.log(`PDF_WARNING: ${engine.name} exited without producing a non-empty PDF.`);
  }
} catch (err) {
  console.log(`PDF_FAILED: ${engine.name} failed (${err?.message || err}). HTML output is still ready at ${OUT_HTML}`);
}
