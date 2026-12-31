#!/usr/bin/env node
/**
 * FuseSizeCalculator.com — static site generator (zero dependencies).
 *
 *   node build.mjs            -> writes ./dist
 *
 * Pipeline: load page data -> validate -> render every page -> copy assets ->
 * emit sitemap.xml, robots.txt, llms.txt, manifest.webmanifest, favicon.svg,
 * og-image.svg, _headers and 404.html.
 *
 * Optional environment overrides (used for local fixtures/testing):
 *   FUSE_PAGES_CORE, FUSE_PAGES_EXTENDED, FUSE_DIST
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { SITE, HEADER_NAV, FOOTER_GROUPS, canonicalUrl } from './src/data/site-config.mjs';
import { renderPage, renderNotFound } from './src/templates/layout.mjs';
import { calculateFuse, SUPPORTED_MODES } from './src/js/calculator-engine.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(ROOT, process.env.FUSE_DIST || 'dist');
const CORE_PATH = path.resolve(ROOT, process.env.FUSE_PAGES_CORE || 'src/data/pages-core.mjs');
const EXTENDED_PATH = path.resolve(ROOT, process.env.FUSE_PAGES_EXTENDED || 'src/data/pages-extended.mjs');

const started = Date.now();
const errors = [];
const warnings = [];

/* ------------------------------------------------------------------ */
/* Load page data                                                     */
/* ------------------------------------------------------------------ */

async function loadPages(file, exportName) {
  try {
    const mod = await import(pathToFileURL(file).href + `?t=${Date.now()}`);
    const pages = mod[exportName];
    if (!Array.isArray(pages)) throw new Error(`export ${exportName} is not an array`);
    return pages;
  } catch (err) {
    console.error(`\n✖ Could not load ${path.relative(ROOT, file)} (${exportName}): ${err.message}\n`);
    process.exit(1);
  }
}

const corePages = await loadPages(CORE_PATH, 'CORE_PAGES');
const extendedPages = await loadPages(EXTENDED_PATH, 'EXTENDED_PAGES');
const pages = [...corePages, ...extendedPages];

/* ------------------------------------------------------------------ */
/* Validation                                                         */
/* ------------------------------------------------------------------ */

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slugSet = new Set();

for (const page of pages) {
  const id = page && typeof page.slug === 'string' ? (page.slug || '(home)') : '(missing slug)';
  if (!page || typeof page !== 'object') { errors.push('Page entry is not an object.'); continue; }
  if (typeof page.slug !== 'string' || (page.slug !== '' && !SLUG_RE.test(page.slug))) {
    errors.push(`${id}: invalid slug "${page.slug}" (lowercase letters, digits and single hyphens only; homepage is "").`);
  }
  if (slugSet.has(page.slug)) errors.push(`${id}: duplicate slug.`);
  slugSet.add(page.slug);
}

for (const page of pages) {
  const id = page.slug || '(home)';
  for (const key of ['title', 'description', 'h1', 'subtitle', 'navLabel']) {
    if (typeof page[key] !== 'string' || !page[key].trim()) errors.push(`${id}: missing required "${key}".`);
  }
  if (page.calculatorMode !== null && page.calculatorMode !== undefined) {
    if (!SUPPORTED_MODES.includes(page.calculatorMode)) {
      errors.push(`${id}: unsupported calculatorMode "${page.calculatorMode}". Supported: ${SUPPORTED_MODES.join(', ')}.`);
    } else {
      const initial = calculateFuse({ ...(page.defaults || {}), mode: page.calculatorMode });
      if (!initial.valid) errors.push(`${id}: default inputs produce an invalid calculation — ${initial.error}`);
    }
  }
  if (!Array.isArray(page.relatedSlugs)) {
    errors.push(`${id}: relatedSlugs must be an array.`);
  } else {
    for (const rel of page.relatedSlugs) {
      if (rel === page.slug) { warnings.push(`${id}: relatedSlugs links to itself.`); continue; }
      if (!slugSet.has(rel)) errors.push(`${id}: broken relatedSlug "${rel}" — no page with that slug exists.`);
    }
  }
  if (page.referenceTable) {
    const rt = page.referenceTable;
    if (!Array.isArray(rt.headers) || !Array.isArray(rt.rows)) errors.push(`${id}: referenceTable needs headers[] and rows[].`);
    else {
      for (const [ri, row] of rt.rows.entries()) {
        if (!Array.isArray(row) || row.length !== rt.headers.length) {
          warnings.push(`${id}: referenceTable row ${ri + 1} has ${Array.isArray(row) ? row.length : 0} cells vs ${rt.headers.length} headers.`);
        }
      }
    }
  }
  if (!Array.isArray(page.sections)) warnings.push(`${id}: missing sections[].`);
  if (page.faqs !== undefined && !Array.isArray(page.faqs)) errors.push(`${id}: faqs must be an array.`);
  if (page.workedExamples !== undefined && !Array.isArray(page.workedExamples)) errors.push(`${id}: workedExamples must be an array.`);

  /* Anchor ids should be unique within a page */
  const anchors = new Map();
  const reserved = ['calculator', 'quick-answer', 'worked-examples', 'reference-table', 'faq', 'related'];
  const consider = (anchor, label) => {
    if (!anchor) return;
    if (anchors.has(anchor)) warnings.push(`${id}: duplicate anchor id "${anchor}" (${anchors.get(anchor)} and ${label}).`);
    anchors.set(anchor, label);
  };
  if (page.calculatorMode) consider('calculator', 'calculator');
  if (page.quickAnswer) consider('quick-answer', 'quick answer');
  if (page.workedExamples?.length) consider('worked-examples', 'worked examples');
  if (page.referenceTable) consider('reference-table', 'reference table');
  for (const s of page.sections || []) {
    if (!s || typeof s.id !== 'string' || !s.id.trim()) warnings.push(`${id}: section "${s?.heading || '(untitled)'}" has no id.`);
    else consider(s.id, `section "${s.heading || s.id}"`);
  }
  if (page.faqs?.length) consider('faq', 'FAQ');
  if (page.relatedSlugs?.length) consider('related', 'related cards');
  void reserved;

  if (typeof page.title === 'string' && page.title.length > 70) warnings.push(`${id}: title is ${page.title.length} chars (>70 may be truncated in SERPs).`);
  if (typeof page.description === 'string' && page.description.length > 170) warnings.push(`${id}: meta description is ${page.description.length} chars (>170 may be truncated).`);
}

/* Site-wide navigation links must resolve to a page */
const navLinks = [
  ...HEADER_NAV.map((l) => ({ ...l, where: 'HEADER_NAV' })),
  ...FOOTER_GROUPS.flatMap((g) => g.links.map((l) => ({ ...l, where: `FOOTER_GROUPS "${g.title}"` }))),
];
for (const link of navLinks) {
  if (!slugSet.has(link.slug)) errors.push(`${link.where}: link "${link.label}" points to missing slug "${link.slug}".`);
}

if (errors.length) {
  console.error('\n✖ Build failed — validation errors:\n');
  for (const e of errors) console.error(`  • ${e}`);
  if (warnings.length) {
    console.error('\nWarnings:');
    for (const w of warnings) console.error(`  ! ${w}`);
  }
  console.error('');
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* Read source assets & compute cache-busting version                 */
/* ------------------------------------------------------------------ */

const [css, engineJs, appJs, ogPng, applePng] = await Promise.all([
  readFile(path.join(ROOT, 'src/css/styles.css'), 'utf8'),
  readFile(path.join(ROOT, 'src/js/calculator-engine.js'), 'utf8'),
  readFile(path.join(ROOT, 'src/js/app.js'), 'utf8'),
  readFile(path.join(ROOT, 'src/assets/og-image.png')),
  readFile(path.join(ROOT, 'src/assets/apple-touch-icon.png')),
]);
const assetVersion = createHash('sha1').update(css).update(engineJs).update(appJs).digest('hex').slice(0, 8);

/* Cache-bust the engine import inside the emitted app.js too, so an immutable
 * /assets/* response can never pin app.js to a stale calculator-engine.js. */
const emittedAppJs = appJs.replace(/(['"])\.\/calculator-engine\.js\1/g, (_m, quote) => `${quote}./calculator-engine.js?v=${assetVersion}${quote}`);
if (emittedAppJs === appJs) errors.push('src/js/app.js must import ./calculator-engine.js (could not cache-bust the engine import).');

function assertPng(buf, label, width, height) {
  const magic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(magic)) {
    errors.push(`${label} is not a valid PNG (bad magic bytes).`);
    return;
  }
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (w !== width || h !== height) errors.push(`${label} must be ${width}x${height}, got ${w}x${h}.`);
}
assertPng(ogPng, 'src/assets/og-image.png', 1200, 630);
assertPng(applePng, 'src/assets/apple-touch-icon.png', 180, 180);
if (errors.length) {
  console.error('\n✖ Build failed — asset validation errors:\n');
  for (const e of errors) console.error(`  • ${e}`);
  console.error('');
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* Clean output directory                                             */
/* ------------------------------------------------------------------ */

await rm(DIST, { recursive: true, force: true });
await mkdir(path.join(DIST, 'assets'), { recursive: true });

const pagesBySlug = new Map(pages.map((p) => [p.slug, p]));
const ctx = { pagesBySlug, pages, assetVersion };

/* ------------------------------------------------------------------ */
/* Static assets                                                      */
/* ------------------------------------------------------------------ */

await Promise.all([
  writeFile(path.join(DIST, 'assets/styles.css'), css, 'utf8'),
  writeFile(path.join(DIST, 'assets/calculator-engine.js'), engineJs, 'utf8'),
  writeFile(path.join(DIST, 'assets/app.js'), emittedAppJs, 'utf8'),
  writeFile(path.join(DIST, 'og-image.png'), ogPng),
  writeFile(path.join(DIST, 'apple-touch-icon.png'), applePng),
]);

/* ------------------------------------------------------------------ */
/* Generated files                                                    */
/* ------------------------------------------------------------------ */

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="FuseSizeCalculator.com">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1e293b"/>
      <stop offset="1" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#bg)"/>
  <rect x="4.5" y="4.5" width="55" height="55" rx="11" fill="none" stroke="#2563eb" stroke-opacity=".65" stroke-width="2.5"/>
  <path d="M36.2 8.5 16.5 37h11.4L24.6 55.5 46.2 26.2H34.1z" fill="#fbbf24"/>
  <path d="M36.2 8.5 16.5 37h11.4" fill="none" stroke="#f59e0b" stroke-width="1.5" stroke-linejoin="round" opacity=".8"/>
</svg>
`;

const OG_IMAGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="FuseSizeCalculator.com — Fuse and wire size calculators">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b1220"/>
      <stop offset="0.55" stop-color="#0f172a"/>
      <stop offset="1" stop-color="#172554"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2563eb"/>
      <stop offset="0.5" stop-color="#38bdf8"/>
      <stop offset="1" stop-color="#f59e0b"/>
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="#1e293b" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#grid)" opacity="0.55"/>
  <rect x="0" y="0" width="1200" height="10" fill="url(#accent)"/>

  <!-- Brand mark -->
  <g transform="translate(72 64)">
    <rect width="64" height="64" rx="15" fill="#2563eb"/>
    <path d="M36.5 8.5 16 38.5h11.8L24 56 46 26H33.8z" fill="#fbbf24"/>
  </g>
  <text x="152" y="94" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="28" font-weight="700" fill="#e2e8f0">FuseSizeCalculator<tspan fill="#93c5fd">.com</tspan></text>
  <text x="152" y="122" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="17" font-weight="600" letter-spacing="2.4" fill="#94a3b8">NEC · ABYC E-11 · BS 1362</text>

  <!-- Headline -->
  <text x="72" y="246" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="68" font-weight="800" letter-spacing="-2.5" fill="#ffffff">Fuse Size Calculator</text>
  <text x="72" y="298" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="27" font-weight="600" fill="#cbd5e1">Fuse + wire gauge + voltage drop in one step.</text>

  <!-- Formula strip -->
  <rect x="72" y="336" width="640" height="62" rx="14" fill="#0b1220" stroke="#334155" stroke-width="2"/>
  <text x="94" y="374" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="23" font-weight="600" fill="#e2e8f0">I = P ÷ (V × PF × η)  →  × 1.25  →  next fuse</text>

  <!-- Feature chips -->
  <g font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="18" font-weight="600" fill="#dbeafe">
    <rect x="72" y="428" width="152" height="40" rx="20" fill="#1e3a8a" stroke="#3b82f6" stroke-width="1.5"/>
    <text x="148" y="454" text-anchor="middle">12V · 24V · 48V</text>
    <rect x="234" y="428" width="112" height="40" rx="20" fill="#1e3a8a" stroke="#3b82f6" stroke-width="1.5"/>
    <text x="290" y="454" text-anchor="middle">Solar gPV</text>
    <rect x="356" y="428" width="148" height="40" rx="20" fill="#1e3a8a" stroke="#3b82f6" stroke-width="1.5"/>
    <text x="430" y="454" text-anchor="middle">Motor · 3-phase</text>
    <rect x="514" y="428" width="160" height="40" rx="20" fill="#78350f" stroke="#f59e0b" stroke-width="1.5"/>
    <text x="594" y="454" text-anchor="middle" fill="#fde68a">UK Plug BS 1362</text>
  </g>

  <text x="72" y="556" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="24" font-weight="700" fill="#93c5fd">fusesizecalculator.com</text>
  <text x="72" y="586" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="17" font-weight="500" fill="#94a3b8">Free · instant · printable result card</text>

  <!-- Result mock card -->
  <g transform="translate(800 168)">
    <rect width="330" height="304" rx="22" fill="#ffffff"/>
    <rect x="0" y="0" width="330" height="140" rx="22" fill="#0f172a"/>
    <rect x="0" y="116" width="330" height="24" fill="#0f172a"/>
    <text x="24" y="40" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="1.8" fill="#cbd5e1">RECOMMENDED FUSE</text>
    <rect x="224" y="22" width="84" height="25" rx="12.5" fill="#064e3b" stroke="#34d399" stroke-width="1.5"/>
    <text x="266" y="39" text-anchor="middle" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.4" fill="#a7f3d0">SAFE</text>
    <text x="24" y="106" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="66" font-weight="800" letter-spacing="-3" fill="#ffffff">20<tspan font-size="28" font-weight="700" fill="#93c5fd"> A</tspan></text>
    <circle cx="31" cy="126" r="6.5" fill="#2563eb" stroke="#ffffff" stroke-width="2.5"/>
    <text x="46" y="131" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="16" font-weight="600" fill="#e2e8f0">ATO/ATC Blade — Blue</text>

    <!-- Mini metrics -->
    <text x="24" y="182" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1.4" fill="#64748b">LOAD CURRENT</text>
    <text x="24" y="210" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="24" font-weight="800" fill="#0f172a">13.89 A</text>
    <text x="182" y="182" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1.4" fill="#64748b">MIN WIRE GAUGE</text>
    <text x="182" y="210" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" font-size="24" font-weight="800" fill="#0f172a">14 AWG</text>

    <!-- Safety bars -->
    <rect x="24" y="238" width="282" height="8" rx="4" fill="#e2e8f0"/>
    <rect x="24" y="238" width="194" height="8" rx="4" fill="#2563eb"/>
    <rect x="24" y="259" width="282" height="8" rx="4" fill="#e2e8f0"/>
    <rect x="24" y="259" width="238" height="8" rx="4" fill="#059669"/>
    <rect x="24" y="280" width="282" height="8" rx="4" fill="#e2e8f0"/>
    <rect x="24" y="280" width="274" height="8" rx="4" fill="#475569"/>
  </g>
</svg>
`;

const HEADERS_FILE = `# Security & caching headers — FuseSizeCalculator.com
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Cross-Origin-Opener-Policy: same-origin
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/*.html
  Cache-Control: public, max-age=0, must-revalidate

/
  Cache-Control: public, max-age=0, must-revalidate

/sitemap.xml
  Cache-Control: public, max-age=3600
  Content-Type: application/xml; charset=utf-8

/robots.txt
  Cache-Control: public, max-age=3600
  Content-Type: text/plain; charset=utf-8

/llms.txt
  Cache-Control: public, max-age=3600
  Content-Type: text/plain; charset=utf-8

/og-image.png
  Cache-Control: public, max-age=86400

/apple-touch-icon.png
  Cache-Control: public, max-age=86400
`;

const robotsTxt = `# robots.txt — FuseSizeCalculator.com
User-agent: *
Allow: /

Sitemap: ${SITE.domain}/sitemap.xml
`;

const manifest = {
  name: `${SITE.name} — Fuse & Wire Size Calculators`,
  short_name: SITE.shortName,
  description: SITE.tagline,
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#f8fafc',
  theme_color: '#0f172a',
  lang: 'en',
  categories: ['utilities', 'productivity'],
  icons: [
    { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'maskable' },
  ],
};

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function priorityOf(page) {
  const n = Number(page.priority);
  if (Number.isFinite(n)) return Math.min(1, Math.max(0.1, n)).toFixed(2);
  if (page.slug === '') return '1.00';
  return page.calculatorMode ? '0.80' : '0.40';
}

function sitemapXml(list) {
  const sorted = [...list].sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0) || a.slug.localeCompare(b.slug));
  const rows = sorted.map((p) => {
    const prio = Number(priorityOf(p));
    const changefreq = p.slug === '' || prio >= 0.9 ? 'weekly' : 'monthly';
    return `  <url>\n    <loc>${xmlEscape(canonicalUrl(p.slug))}</loc>\n    <lastmod>${SITE.lastUpdated}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priorityOf(p)}</priority>\n  </url>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}

function llmsTxt(list) {
  const home = list.find((p) => p.slug === '');
  const calculators = list.filter((p) => p.slug !== '' && p.calculatorMode && p.category !== 'reference');
  const guides = list.filter((p) => p.slug !== '' && p.category === 'reference');
  const legal = list.filter((p) => p.category === 'legal');
  const line = (p) => `- [${p.navLabel || p.h1}](${canonicalUrl(p.slug)}): ${p.description}`;
  const lines = [];
  lines.push(`# ${SITE.name}`);
  lines.push('');
  lines.push(`> ${SITE.tagline}. ${SITE.name} is a free, no-signup engineering calculator suite that returns a recommended fuse size, fuse family and color, minimum copper wire gauge, voltage drop percentage and the exact NEC / ABYC / BS 1362 rule applied.`);
  lines.push('');
  lines.push('Every calculator page is plain static HTML with pre-rendered default results, works without tracking or cookies, and includes a printable result card. Outputs are educational estimates: verify against the applicable code edition, equipment listings and manufacturer instructions.');
  lines.push('');
  if (home) {
    lines.push('## Main calculator');
    lines.push(line(home));
    lines.push('');
  }
  lines.push('## Calculators');
  for (const p of calculators) lines.push(line(p));
  lines.push('');
  lines.push('## Charts & Guides');
  for (const p of guides) lines.push(line(p));
  lines.push('');
  if (legal.length) {
    lines.push('## About & Legal');
    for (const p of legal) lines.push(line(p));
    lines.push('');
  }
  lines.push('## Key formulas used');
  lines.push('- DC load current: I = P ÷ (V × η)');
  lines.push('- Single-phase AC load current: I = P ÷ (V × PF × η)');
  lines.push('- Three-phase AC line current: I = P ÷ (√3 × V_LL × PF × η)');
  lines.push('- Continuous-load fuse target: I × 1.25 (NEC 210.20 / ABYC E-11); non-continuous: I × 1.00; round up to the next standard fuse rating.');
  lines.push('- Solar PV source circuit (NEC 690.8): Isc × 1.25 × 1.25 = Isc × 1.56, not above the module maximum series fuse rating; MPPT output: 125% of continuous output current.');
  lines.push('- Motor branch circuit (NEC Table 430.52): dual-element time-delay fuse 175% of FLA; non-time-delay fuse 300% of FLA; FLA from NEC Tables 430.248 / 430.250.');
  lines.push('- Transformer (NEC Table 450.3(B)): primary-only protection 300% (<2 A), 167% (2–9 A), 125% (≥9 A); with secondary protection 250% primary (125% secondary at ≥9 A, 167% below 9 A).');
  lines.push('- UK plug fuse (BS 1362, 230 V): ≤700 W → 3 A (Red); 701–1150 W → 5 A (Black); 1151–3000 W → 13 A (Brown); above 3000 W requires a dedicated circuit.');
  lines.push('- Voltage drop: Vd = 2 × L × I × R ÷ 1000 (DC / single-phase) or √3 × L × I × R ÷ 1000 (three-phase); recommended limit 3%.');
  lines.push('');
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Render pages                                                       */
/* ------------------------------------------------------------------ */

const written = [];
async function emit(relPath, contents) {
  const out = path.join(DIST, relPath);
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, contents, 'utf8');
  written.push({ path: relPath, bytes: Buffer.byteLength(contents, 'utf8') });
}

for (const page of pages) {
  const html = renderPage(page, ctx);
  const rel = page.slug ? `${page.slug}/index.html` : 'index.html';
  await emit(rel, html);
}

await emit('404.html', renderNotFound(ctx));
await emit('sitemap.xml', sitemapXml(pages));
await emit('robots.txt', robotsTxt);
await emit('llms.txt', llmsTxt(pages));
await emit('manifest.webmanifest', JSON.stringify(manifest, null, 2) + '\n');
await emit('favicon.svg', FAVICON_SVG);
await emit('og-image.svg', OG_IMAGE_SVG);
await emit('og-image.png', ogPng);
await emit('apple-touch-icon.png', applePng);
await emit('_headers', HEADERS_FILE);

/* ------------------------------------------------------------------ */
/* Summary                                                            */
/* ------------------------------------------------------------------ */

const assetBytes = Buffer.byteLength(css) + Buffer.byteLength(engineJs) + Buffer.byteLength(appJs);
const htmlFiles = written.filter((f) => f.path.endsWith('.html'));
const htmlBytes = htmlFiles.reduce((n, f) => n + f.bytes, 0);
const elapsed = Date.now() - started;

console.log(`\n✔ Built ${pages.length} pages → ${path.relative(ROOT, DIST) || '.'}`);
console.log(`  HTML: ${htmlFiles.length} files, ${(htmlBytes / 1024).toFixed(1)} KB total (avg ${(htmlBytes / htmlFiles.length / 1024).toFixed(1)} KB)`);
console.log(`  Assets: styles.css ${(Buffer.byteLength(css) / 1024).toFixed(1)} KB · calculator-engine.js ${(Buffer.byteLength(engineJs) / 1024).toFixed(1)} KB · app.js ${(Buffer.byteLength(emittedAppJs) / 1024).toFixed(1)} KB · version ${assetVersion}`);
console.log(`  Generated: sitemap.xml (${pages.length} URLs), robots.txt, llms.txt, manifest.webmanifest, favicon.svg, og-image.svg, og-image.png (1200x630), apple-touch-icon.png (180x180), _headers, 404.html`);
if (warnings.length) {
  console.log(`\n  ${warnings.length} warning(s):`);
  for (const w of warnings) console.log(`   ! ${w}`);
}
console.log(`  Done in ${elapsed} ms\n`);
