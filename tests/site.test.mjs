/**
 * Automated QA suite for fusesizecalculator.com
 *  - Engineering math tests against src/js/calculator-engine.js
 *  - Built-site technical SEO tests against dist/
 *
 * Zero external dependencies: node:test + node:assert/strict + Node built-ins only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateFuse, nextStandardFuse, STANDARD_FUSES, BLADE_FUSES } from '../src/js/calculator-engine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const ORIGIN = 'https://fusesizecalculator.com';

/** The 21 indexed canonical page slugs ('' = homepage). */
const PAGES = [
  '',
  '12v-fuse-size-calculator',
  '3-phase-fuse-size-calculator',
  'fuse-and-wire-size-calculator',
  'fuse-size-chart',
  'solar-fuse-size-calculator',
  'wire-gauge-fuse-chart',
  '24v-fuse-size-calculator',
  '48v-fuse-size-calculator',
  'amplifier-fuse-size-calculator',
  'automotive-fuse-size-calculator',
  'blade-fuse-size-calculator',
  'dc-fuse-size-calculator',
  'how-to-calculate-fuse-size',
  'marine-fuse-size-calculator',
  'motor-fuse-size-calculator',
  'transformer-fuse-size-calculator',
  'uk-plug-fuse-calculator',
  'about',
  'disclaimer',
  'privacy',
];

/** Homepage + 17 calculator/chart/guide pages = 18 pages with WebApplication. */
const CALC_OR_GUIDE_PAGES = new Set(PAGES.slice(0, 18));
const SUBPAGES = new Set(['about', 'disclaimer', 'privacy']);

const canonicalFor = (slug) => (slug ? `${ORIGIN}/${slug}/` : `${ORIGIN}/`);
const htmlFileFor = (slug) => (slug ? path.join(DIST, slug, 'index.html') : path.join(DIST, 'index.html'));
const readPage = (slug) => fs.readFileSync(htmlFileFor(slug), 'utf8');

function collectJsonLdTypes(node, types, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdTypes(item, types, out);
    return;
  }
  if (typeof node['@type'] === 'string') types.add(node['@type']);
  else if (Array.isArray(node['@type'])) {
    for (const t of node['@type']) if (typeof t === 'string') types.add(t);
  }
  if (node['@type'] === 'FAQPage' && Array.isArray(node.mainEntity)) {
    out.faqQuestions += node.mainEntity.length;
  }
  for (const value of Object.values(node)) collectJsonLdTypes(value, types, out);
}

function parseJsonLd(html) {
  const blocks = [...html.matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(blocks.length > 0, 'at least one JSON-LD script block must be present');
  const types = new Set();
  const out = { faqQuestions: 0 };
  for (const [, raw] of blocks) {
    let parsed;
    assert.doesNotThrow(() => { parsed = JSON.parse(raw); }, 'JSON-LD must parse as valid JSON');
    collectJsonLdTypes(parsed, types, out);
  }
  return { types, faqQuestions: out.faqQuestions };
}

function collectJsonLdGraph(html) {
  const blocks = [...html.matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  const nodes = [];
  for (const [, raw] of blocks) {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed['@graph'])) nodes.push(...parsed['@graph']);
    else nodes.push(parsed);
  }
  return nodes;
}

function collectIdRefs(value, refs, defined) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) collectIdRefs(item, refs, defined);
    return;
  }
  const keys = Object.keys(value);
  if (typeof value['@id'] === 'string') {
    if (keys.length === 1) refs.add(value['@id']);
    else defined.add(value['@id']);
  }
  for (const v of Object.values(value)) collectIdRefs(v, refs, defined);
}

function pngInfo(rel) {
  const buf = fs.readFileSync(path.join(DIST, rel));
  assert.ok(buf.length > 24, `dist/${rel} must be a non-trivial PNG`);
  assert.deepEqual(
    [...buf.subarray(0, 8)],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    `dist/${rel} must start with PNG magic bytes`,
  );
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function visibleHtml(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
}

/* ==================================================================== */
/* 1. Engineering Math Suite — src/js/calculator-engine.js               */
/* ==================================================================== */

test('Engineering math — calculator-engine.js', async (t) => {
  await t.test('12V DC 300 W continuous: 25 A × 1.25 = 31.25 A → 35 A fuse', () => {
    const r = calculateFuse({
      mode: 'dc', inputType: 'watts', value: 300, voltage: 12, continuous: true,
    });
    assert.equal(r.valid, true);
    assert.equal(r.loadAmps, 25);
    assert.equal(r.safetyFactor, 1.25);
    assert.equal(r.minFuseAmps, 31.25);
    assert.equal(r.recommendedFuse, 35);
    assert.equal(r.recommendedFuseLabel, '35 A');
    assert.equal(r.continuous, true);
    assert.match(r.rule, /125%/);
    assert.match(r.formula, /31\.25 A/);
    assert.match(r.formula, /35 A/);
    assert.equal(r.safetyStatus, 'safe');
  });

  await t.test('12V DC 300 W intermittent / non-continuous: 25 A → 25 A fuse', () => {
    const r = calculateFuse({
      mode: 'dc', inputType: 'watts', value: 300, voltage: 12, continuous: false,
    });
    assert.equal(r.valid, true);
    assert.equal(r.loadAmps, 25);
    assert.equal(r.safetyFactor, 1);
    assert.equal(r.minFuseAmps, 25);
    assert.equal(r.recommendedFuse, 25);
    assert.equal(r.continuous, false);
    assert.match(r.rule, /100% of non-continuous/);
    assert.ok(r.notes.some((n) => /Non-continuous load/i.test(n)));
  });

  await t.test('48V LiFePO4 3000 W inverter: 62.5 A × 1.25 = 78.125 A → 80 A Class-T fuse', () => {
    const r = calculateFuse({
      mode: 'dc', inputType: 'watts', value: 3000, voltage: 48, continuous: true,
    });
    assert.equal(r.valid, true);
    assert.equal(r.loadAmps, 62.5);
    assert.equal(r.safetyFactor, 1.25);
    assert.ok(Math.abs(r.minFuseAmps - 78.125) <= 0.01);
    assert.equal(r.recommendedFuse, 80);
    assert.equal(r.fuseFamily, 'Class-T Fuse');
    assert.match(r.fuseFamilyDescription, /48 V LiFePO4 battery banks/i);
    assert.ok(r.notes.some((n) => /Class-T/i.test(n)));
  });

  await t.test('Solar PV NEC 690.8: Isc 10 A → 15.6 A → 20 A gPV fuse', () => {
    const r = calculateFuse({
      mode: 'solar', inputType: 'amps', value: 10, iscAmps: 10,
    });
    assert.equal(r.valid, true);
    assert.equal(r.safetyFactor, 1.56);
    assert.equal(r.minFuseAmps, 15.6);
    assert.equal(r.recommendedFuse, 20);
    assert.equal(r.fuseFamily, 'gPV Photovoltaic Fuse');
    assert.equal(r.exceedsMaxSeriesFuse, false);
    assert.match(r.rule, /NEC 690\.8/);
    assert.match(r.formula, /1\.25 × 1\.25 = 15\.6 A/);
  });

  await t.test('Solar PV danger warning when maxSeriesFuse (15 A) < recommended 20 A fuse', () => {
    const r = calculateFuse({
      mode: 'solar', inputType: 'amps', value: 10, iscAmps: 10, maxSeriesFuse: 15,
    });
    assert.equal(r.valid, true);
    assert.equal(r.recommendedFuse, 20);
    assert.equal(r.exceedsMaxSeriesFuse, true);
    assert.equal(r.safetyStatus, 'danger');
    assert.ok(r.warnings.some((w) => /DANGER: Recommended 20 A fuse exceeds the module maximum series fuse rating \(15 A\)/.test(w)));
    assert.match(r.safetyMessage, /exceeds the module maximum series fuse/i);
  });

  await t.test('Motor NEC 430.52: dual-element 175% vs non-time-delay 300%', () => {
    const base = { mode: 'motor', inputType: 'amps', value: 28, voltage: 230, phase: 'single' };
    const dual = calculateFuse({ ...base, protectionType: 'dual-element' });
    const nonTd = calculateFuse({ ...base, protectionType: 'non-time-delay' });

    assert.equal(dual.valid, true);
    assert.equal(dual.loadAmps, 28);
    assert.equal(dual.safetyFactor, 1.75);
    assert.equal(dual.minFuseAmps, 49);
    assert.equal(dual.recommendedFuse, 50);
    assert.match(dual.rule, /175%/);
    assert.match(dual.fuseFamily, /Dual-Element Time-Delay/i);

    assert.equal(nonTd.valid, true);
    assert.equal(nonTd.safetyFactor, 3);
    assert.equal(nonTd.minFuseAmps, 84);
    assert.equal(nonTd.recommendedFuse, 90);
    assert.match(nonTd.rule, /300%/);
    assert.match(nonTd.fuseFamily, /Non-Time-Delay/i);
    assert.ok(nonTd.recommendedFuse > dual.recommendedFuse);

    // NEC Table 430.248 lookup: 5 HP, 230 V single-phase = 28 A FLA.
    const byHp = calculateFuse({ mode: 'motor', inputType: 'hp', value: 5, voltage: 230, phase: 'single', protectionType: 'dual-element' });
    assert.equal(byHp.loadAmps, 28);
    assert.match(byHp.flaSource, /NEC Table 430\.248/);
    assert.equal(byHp.recommendedFuse, 50);
  });

  await t.test('3-Phase AC: √3 formula for 15 kW, 480 V, PF 0.85, eff 0.92 + 125% sizing', () => {
    const r = calculateFuse({
      mode: 'three-phase', inputType: 'kw', value: 15, voltage: 480,
      powerFactor: 0.85, efficiency: 0.92, continuous: true,
    });
    const expectedAmps = 15000 / (Math.sqrt(3) * 480 * 0.85 * 0.92);
    assert.equal(r.valid, true);
    assert.equal(r.phase, 'ac3');
    assert.equal(r.powerFactor, 0.85);
    assert.equal(r.efficiency, 0.92);
    assert.ok(Math.abs(r.loadAmps - expectedAmps) <= 0.02, `loadAmps ${r.loadAmps} should be ~${expectedAmps}`);
    assert.equal(r.loadAmps, 23.07);
    assert.equal(r.safetyFactor, 1.25);
    assert.equal(r.minFuseAmps, 28.84);
    assert.equal(r.recommendedFuse, 30);
    assert.match(r.formula, /√3 × 480 V × PF 0\.85 × η 0\.92/);
    assert.match(r.rule, /three-phase AC/);
  });

  await t.test('Transformer NEC 450.3(B): <2 A 300%, 2–9 A 167%, ≥9 A 125% primary-only vs 250% with secondary', () => {
    const under2 = calculateFuse({ mode: 'transformer', inputType: 'kva', value: 0.25, primaryVoltage: 240 });
    assert.equal(under2.valid, true);
    assert.equal(under2.primaryCurrent, 1.04);
    assert.equal(under2.primaryMultiplier, 3);
    assert.equal(under2.primaryFuse, 3);
    assert.equal(under2.recommendedFuse, 3);
    assert.equal(under2.secondaryFuse, null);
    assert.match(under2.rule, /300%.*<2 A/);

    const mid = calculateFuse({ mode: 'transformer', inputType: 'kva', value: 1, primaryVoltage: 240 });
    assert.equal(mid.valid, true);
    assert.equal(mid.primaryCurrent, 4.17);
    assert.equal(mid.primaryMultiplier, 1.67);
    // 4.17 A × 1.67 = 6.96 A ceiling → largest NEC 240.6(A) standard fuse at or below = 6 A.
    assert.equal(mid.primaryFuse, 6);
    assert.match(mid.rule, /167%.*2–9 A/);

    const primaryOnly = calculateFuse({ mode: 'transformer', inputType: 'kva', value: 5, primaryVoltage: 240 });
    assert.equal(primaryOnly.valid, true);
    assert.equal(primaryOnly.primaryMultiplier, 1.25);
    assert.equal(primaryOnly.primaryFuse, 30);
    assert.equal(primaryOnly.secondaryFuse, null);
    assert.match(primaryOnly.rule, /125%.*≥9 A/);

    const withSecondary = calculateFuse({
      mode: 'transformer', inputType: 'kva', value: 5,
      primaryVoltage: 240, secondaryVoltage: 120, secondaryProtection: true,
    });
    assert.equal(withSecondary.valid, true);
    assert.equal(withSecondary.secondaryProtection, true);
    assert.equal(withSecondary.primaryMultiplier, 2.5);
    assert.equal(withSecondary.primaryFuse, 50);
    assert.equal(withSecondary.secondaryMultiplier, 1.25);
    assert.equal(withSecondary.secondaryFuse, 60);
    assert.match(withSecondary.rule, /primary at 250%.*secondary at 125%/);

    // 3-phase transformer primary current uses √3 as well.
    const threePhase = calculateFuse({ mode: 'transformer', inputType: 'kva', value: 30, voltage: 480, phase: 'ac3' });
    assert.equal(threePhase.phase, 'ac3');
    assert.ok(Math.abs(threePhase.primaryCurrent - 30000 / (Math.sqrt(3) * 480)) <= 0.02);
    assert.equal(threePhase.primaryFuse, 50);
  });

  await t.test('Car audio amplifier: Class D vs Class AB efficiency at 13.8 V', () => {
    const base = { mode: 'amplifier', inputType: 'watts', value: 1000, voltage: 13.8 };
    const classD = calculateFuse({ ...base, ampClass: 'D' });
    const classAB = calculateFuse({ ...base, ampClass: 'AB' });

    assert.equal(classD.valid, true);
    assert.equal(classD.ampClass, 'D');
    assert.equal(classD.efficiency, 0.82);
    assert.equal(classD.loadAmps, 88.37);
    assert.equal(classD.minFuseAmps, 110.46);
    assert.equal(classD.recommendedFuse, 125);
    assert.deepEqual(classD.musicFuseRange, [60, 90]);
    assert.match(classD.formula, /1000 W ÷ 0\.82\) ÷ 13\.8 V/);

    assert.equal(classAB.valid, true);
    assert.equal(classAB.ampClass, 'AB');
    assert.equal(classAB.efficiency, 0.55);
    assert.equal(classAB.loadAmps, 131.75);
    assert.equal(classAB.minFuseAmps, 164.69);
    assert.equal(classAB.recommendedFuse, 175);
    assert.deepEqual(classAB.musicFuseRange, [90, 150]);
    assert.match(classAB.formula, /1000 W ÷ 0\.55\) ÷ 13\.8 V/);
    assert.ok(classAB.recommendedFuse > classD.recommendedFuse);
  });

  await t.test('UK BS 1362 plug: 650 W → 3 A, 1000 W → 5 A/13 A, 2400 W → 13 A, 3200 W → danger', () => {
    const plug = (w) => calculateFuse({ mode: 'uk-plug', inputType: 'watts', value: w });

    const w650 = plug(650);
    assert.equal(w650.valid, true);
    assert.equal(w650.recommendedFuse, 3);
    assert.equal(w650.ukFuse.rating, 3);
    assert.equal(w650.ukFuse.color, 'Red');
    assert.equal(w650.safetyStatus, 'safe');

    const w1000 = plug(1000);
    assert.equal(w1000.recommendedFuse, 5);
    assert.equal(w1000.ukFuse.rating, 5);
    assert.equal(w1000.ukFuse.color, 'Black');
    assert.equal(w1000.ukFuse.alternate.rating, 13);
    assert.equal(w1000.ukFuse.alternate.color, 'Brown');
    assert.equal(w1000.safetyStatus, 'safe');

    const w2400 = plug(2400);
    assert.equal(w2400.recommendedFuse, 13);
    assert.equal(w2400.ukFuse.rating, 13);
    assert.equal(w2400.ukFuse.color, 'Brown');
    assert.equal(w2400.exceedsPlugLimit, false);
    assert.equal(w2400.safetyStatus, 'safe');

    const w3200 = plug(3200);
    assert.equal(w3200.ukFuse.rating, 13);
    assert.equal(w3200.exceedsPlugLimit, true);
    assert.equal(w3200.safetyStatus, 'danger');
    assert.ok(w3200.warnings.some((w) => /DANGER: Exceeds 13A UK BS 1363 plug limit/.test(w)));
  });

  await t.test('Wire safety check: 16 AWG on 50 A load returns danger + upgrade AWG warning; auto sizing keeps voltage drop ≤3%', () => {
    const undersized = calculateFuse({
      mode: 'dc', inputType: 'amps', value: 50, voltage: 12,
      wireAwg: '16', wireLengthFt: 10,
    });
    assert.equal(undersized.valid, true);
    assert.equal(undersized.recommendedFuse, 70);
    assert.equal(undersized.wireGauge, '16');
    assert.equal(undersized.wireAmpacity, 15);
    assert.equal(undersized.safetyStatus, 'danger');
    assert.equal(undersized.wireMeetsRequirements, false);
    assert.equal(undersized.recommendedWireAwg, '4');
    assert.ok(undersized.warnings.some((w) => /DANGER: Fuse \(70 A\) exceeds wire ampacity/.test(w) && /upgrade wire to at least 4 AWG/i.test(w)));
    assert.match(undersized.safetyMessage, /16 AWG/);

    const auto = calculateFuse({
      mode: 'dc', inputType: 'amps', value: 50, voltage: 12,
      wireAwg: 'auto', wireLengthFt: 20,
    });
    assert.equal(auto.valid, true);
    assert.equal(auto.wireAuto, true);
    assert.equal(auto.safetyStatus, 'safe');
    assert.equal(auto.wireMeetsRequirements, true);
    assert.equal(auto.selectedWireMeetsDrop, true);
    assert.ok(auto.wireAmpacity >= auto.recommendedFuse);
    assert.ok(auto.voltageDropPct <= 3);
    assert.equal(auto.recommendedWireVoltageDropPct, 2.57);

    // A longer run must still select a wire meeting ampacity and the 3% drop limit.
    const longer = calculateFuse({
      mode: 'dc', inputType: 'amps', value: 30, voltage: 24,
      wireAwg: 'auto', wireLengthFt: 40,
    });
    assert.equal(longer.safetyStatus, 'safe');
    assert.ok(longer.voltageDropPct <= 3);
    assert.ok(longer.wireAmpacity >= longer.recommendedFuse);
  });

  await t.test('Invalid, zero, negative and malformed inputs never throw uncaught exceptions', () => {
    const badInputs = [
      undefined,
      null,
      0,
      'not-an-object',
      {},
      { mode: 'dc', inputType: 'watts', value: 0, voltage: 12 },
      { mode: 'dc', inputType: 'watts', value: -300, voltage: 12 },
      { mode: 'dc', inputType: 'watts', value: 300, voltage: 0 },
      { mode: 'dc', inputType: 'watts', value: 300, voltage: -12 },
      { mode: 'three-phase', inputType: 'kw', value: NaN, voltage: NaN },
      { mode: 'dc', inputType: 'amps', value: Infinity, voltage: Infinity },
      { mode: 'solar', inputType: 'amps', value: 'abc', iscAmps: 'nope', maxSeriesFuse: 'x' },
      { mode: 'motor', inputType: 'hp', value: -2, voltage: 0 },
      { mode: 'transformer', inputType: 'kva', value: -5, primaryVoltage: 0 },
      { mode: 'amplifier', inputType: 'watts', value: 0, voltage: -13.8 },
      { mode: 'uk-plug', inputType: 'watts', value: 0 },
      { mode: 'general', value: {}, voltage: [], wireAwg: {}, wireLengthFt: 'NaN', continuous: 'maybe', fuseFamily: {} },
      ...['general', 'dc', 'marine', 'blade', 'wire', 'solar', 'motor',
        'three-phase', 'transformer', 'amplifier', 'uk-plug'].map((mode) => ({ mode, value: -1, voltage: 0 })),
    ];

    for (const input of badInputs) {
      let result;
      assert.doesNotThrow(() => { result = calculateFuse(input); }, `calculateFuse must not throw for ${JSON.stringify(input)}`);
      assert.ok(result && typeof result === 'object');
      assert.ok(Array.isArray(result.warnings));
      if (result.valid === false) {
        assert.equal(result.recommendedFuse, null);
        assert.equal(result.safetyStatus, null);
        assert.equal(typeof result.error, 'string');
        assert.ok(result.error.length > 0);
      } else {
        // Inputs that remain sizeable (e.g. an omitted voltage uses the mode default) must be finite & sane.
        assert.ok(Number.isFinite(result.recommendedFuse) && result.recommendedFuse > 0);
        assert.ok(Number.isFinite(result.loadAmps) && result.loadAmps > 0);
        assert.ok(['safe', 'caution', 'danger'].includes(result.safetyStatus));
      }
    }

    // Standard fuse rounding helper must also handle non-finite / non-positive values.
    assert.equal(nextStandardFuse(0), null);
    assert.equal(nextStandardFuse(-10), null);
    assert.equal(nextStandardFuse(NaN), null);
    assert.equal(nextStandardFuse(31.25), 35);
  });

  await t.test('NEC 240.4(D): 14 AWG capped at 15 A AC; 20 A AC auto-selects 12 AWG; 35 A AC skips 10 AWG', () => {
    const ac20 = calculateFuse({
      mode: 'general', inputType: 'amps', value: 16, voltage: 120, phase: 'single', continuous: true,
    });
    assert.equal(ac20.valid, true);
    assert.equal(ac20.recommendedFuse, 20);
    assert.equal(ac20.recommendedWireAwg, '12', '20 A AC branch circuit must not auto-select 14 AWG');
    assert.notEqual(ac20.recommendedWireAwg, '14');
    assert.equal(ac20.wireMaxFuse, 20);
    assert.equal(ac20.safetyStatus, 'safe');
    assert.ok(ac20.notes.some((n) => /NEC 240\.4\(D\)/.test(n)));

    const sel14 = calculateFuse({
      mode: 'general', inputType: 'amps', value: 16, voltage: 120, phase: 'single', continuous: true, wireAwg: '14',
    });
    assert.equal(sel14.valid, true);
    assert.equal(sel14.recommendedFuse, 20);
    assert.equal(sel14.wireGauge, '14');
    assert.equal(sel14.wireAmpacity, 20);
    assert.equal(sel14.wireMaxFuse, 15, '14 AWG AC branch-circuit overcurrent protection is capped at 15 A');
    assert.equal(sel14.wireMeetsRequirements, false);
    assert.equal(sel14.safetyStatus, 'danger');
    assert.ok(sel14.warnings.some((w) => /NEC 240\.4\(D\)/.test(w) && /15 A/.test(w)));
    assert.match(sel14.safetyMessage, /NEC 240\.4\(D\)/);

    const ac15 = calculateFuse({
      mode: 'wire', inputType: 'amps', value: 15, voltage: 120, phase: 'ac1', continuous: false,
    });
    assert.equal(ac15.recommendedFuse, 15);
    assert.equal(ac15.recommendedWireAwg, '14', '15 A AC branch circuit may use 14 AWG');
    assert.equal(ac15.wireMaxFuse, 15);
    assert.equal(ac15.safetyStatus, 'safe');

    const wire20 = calculateFuse({
      mode: 'wire', inputType: 'amps', value: 16, voltage: 120, phase: 'ac1', continuous: true,
    });
    assert.equal(wire20.recommendedFuse, 20);
    assert.equal(wire20.recommendedWireAwg, '12', 'wire mode AC 20 A must auto-select 12 AWG');

    const threePhase30 = calculateFuse({
      mode: 'three-phase', inputType: 'kw', value: 15, voltage: 480, powerFactor: 0.85, efficiency: 0.92, continuous: true,
    });
    assert.equal(threePhase30.recommendedFuse, 30);
    assert.equal(threePhase30.recommendedWireAwg, '10');
    assert.equal(threePhase30.wireMaxFuse, 30);

    const threePhase35 = calculateFuse({
      mode: 'three-phase', inputType: 'amps', value: 31, voltage: 480, continuous: false, powerFactor: 1,
    });
    assert.equal(threePhase35.recommendedFuse, 35);
    assert.equal(threePhase35.recommendedWireAwg, '8', '35 A AC branch circuit must not auto-select 10 AWG (30 A cap)');

    // DC/marine/automotive chassis rules are NOT subject to the NEC 240.4(D) AC caps.
    const dc20 = calculateFuse({
      mode: 'dc', inputType: 'amps', value: 16, voltage: 12, continuous: true, wireAwg: '14',
    });
    assert.equal(dc20.recommendedFuse, 20);
    assert.equal(dc20.wireMaxFuse, 20);
    assert.equal(dc20.safetyStatus, 'safe');
    assert.ok(dc20.notes.some((n) => /not the NEC 240\.4\(D\)/i.test(n)));
  });

  await t.test('NEC 240.6(A) ratings include 45 A / 110 A; 15 kVA 480→208 V transformer with secondary returns 45 A', () => {
    assert.ok(STANDARD_FUSES.includes(45));
    assert.ok(STANDARD_FUSES.includes(110));
    assert.equal(nextStandardFuse(44), 45);
    assert.equal(nextStandardFuse(101), 110);
    assert.ok(!BLADE_FUSES.includes(45), 'no 45 A blade fuse exists (41–45 A targets round to 50 A)');

    const txf = calculateFuse({
      mode: 'transformer', inputType: 'kva', value: 15, voltage: 480, phase: 'ac3',
      secondaryVoltage: 208, secondaryProtection: true,
    });
    assert.equal(txf.valid, true);
    assert.equal(txf.primaryCurrent, 18.04);
    assert.equal(txf.primaryMultiplier, 2.5);
    assert.equal(txf.primaryFuse, 45);
    assert.equal(txf.recommendedFuse, 45);
    assert.equal(txf.secondaryCurrent, 41.64);
    assert.equal(txf.secondaryMultiplier, 1.25);
    assert.equal(txf.secondaryFuse, 60);

    const blade42 = calculateFuse({
      mode: 'dc', inputType: 'amps', value: 42, voltage: 12, continuous: false, fuseFamily: 'blade',
    });
    assert.equal(blade42.recommendedFuse, 50, 'blade family must pick standard blade sizes, not 45 A');
    assert.equal(blade42.fuseFamily, 'MAXI Blade Fuse');
    assert.equal(blade42.colorName, null);
  });

  await t.test('Explicit voltage <= 0 returns valid:false with a clear message (never silently defaults)', () => {
    const cases = [
      { mode: 'general', inputType: 'amps', value: 10, voltage: 0, phase: 'single' },
      { mode: 'dc', inputType: 'amps', value: 10, voltage: 0 },
      { mode: 'marine', inputType: 'amps', value: 10, voltage: 0 },
      { mode: 'blade', inputType: 'amps', value: 10, voltage: 0 },
      { mode: 'wire', inputType: 'amps', value: 10, voltage: 0, phase: 'ac1' },
      { mode: 'three-phase', inputType: 'kw', value: 15, voltage: 0 },
      { mode: 'solar', inputType: 'amps', value: 10, voltage: 0 },
      { mode: 'motor', inputType: 'hp', value: 5, voltage: 0, phase: 'single' },
      { mode: 'transformer', inputType: 'kva', value: 15, voltage: 0, phase: 'ac3' },
      { mode: 'amplifier', inputType: 'watts', value: 1000, voltage: 0 },
      { mode: 'dc', inputType: 'amps', value: 10, voltage: -12 },
    ];
    for (const input of cases) {
      const r = calculateFuse(input);
      assert.equal(r.valid, false, `${input.mode} with voltage ${input.voltage} must be invalid`);
      assert.equal(r.recommendedFuse, null);
      assert.match(r.error, /voltage/i);
      assert.match(r.error, /greater than 0 V/i);
    }
    // Missing voltage (not explicitly provided) still falls back to the mode default.
    const fallback = calculateFuse({ mode: 'dc', inputType: 'amps', value: 10 });
    assert.equal(fallback.valid, true);
    assert.equal(fallback.voltage, 12);
  });
});

/* ==================================================================== */
/* 2. Built Site Technical SEO Suite — dist/                            */
/* ==================================================================== */

test('Built site technical SEO — dist/', async (t) => {
  await t.test('all required build artifacts exist', () => {
    const required = [
      ...PAGES.map((slug) => (slug ? `${slug}/index.html` : 'index.html')),
      '404.html',
      'sitemap.xml',
      'robots.txt',
      'llms.txt',
      'manifest.webmanifest',
      'favicon.svg',
      'og-image.svg',
      'og-image.png',
      'apple-touch-icon.png',
      '_headers',
    ];
    for (const rel of required) {
      assert.ok(fs.existsSync(path.join(DIST, rel)), `dist/${rel} must exist`);
      assert.ok(fs.statSync(path.join(DIST, rel)).size > 0, `dist/${rel} must not be empty`);
    }

    // Exactly the 21 expected index.html pages exist in dist/.
    const found = [];
    const walk = (dir, prefix = '') => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
        else if (entry.name === 'index.html') found.push(prefix);
      }
    };
    walk(DIST);
    assert.deepEqual(found.sort(), [...PAGES].sort(), 'dist/ must contain exactly the 21 indexed pages');
  });

  await t.test('Raster og-image.png (1200x630) and apple-touch-icon.png (180x180) are valid PNGs in dist/', () => {
    assert.deepEqual(pngInfo('og-image.png'), { width: 1200, height: 630 });
    assert.deepEqual(pngInfo('apple-touch-icon.png'), { width: 180, height: 180 });
    for (const rel of ['src/assets/og-image.png', 'src/assets/apple-touch-icon.png']) {
      assert.ok(fs.existsSync(path.join(ROOT, rel)), `${rel} must exist`);
      assert.ok(fs.statSync(path.join(ROOT, rel)).size > 0, `${rel} must not be empty`);
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
    assert.ok(
      manifest.icons.some((i) => i.src === '/apple-touch-icon.png' && i.sizes === '180x180' && i.type === 'image/png'),
      'manifest.webmanifest must reference /apple-touch-icon.png (180x180 PNG)',
    );
  });

  await t.test('Pages reference raster og-image.png and apple-touch-icon.png with correct metadata', () => {
    for (const slug of ['', '12v-fuse-size-calculator', 'about']) {
      const html = readPage(slug);
      const label = canonicalFor(slug);
      assert.match(html, /<meta property="og:image" content="https:\/\/fusesizecalculator\.com\/og-image\.png">/, `${label}: og:image must be og-image.png`);
      assert.match(html, /<meta property="og:image:type" content="image\/png">/, `${label}: og:image:type must be image/png`);
      assert.match(html, /<meta property="og:image:width" content="1200">/, `${label}: og:image:width must be 1200`);
      assert.match(html, /<meta property="og:image:height" content="630">/, `${label}: og:image:height must be 630`);
      assert.match(html, /<meta name="twitter:image" content="https:\/\/fusesizecalculator\.com\/og-image\.png">/, `${label}: twitter:image must be og-image.png`);
      assert.match(html, /<link rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon\.png">/, `${label}: apple-touch-icon link missing`);
      assert.ok(!/<meta property="og:image" content="[^"]*\.svg">/.test(html), `${label}: og:image must not point to SVG`);
    }
  });

  await t.test('dist/assets/app.js imports cache-busted calculator-engine.js matching the page asset version', () => {
    const app = fs.readFileSync(path.join(DIST, 'assets/app.js'), 'utf8');
    const m = app.match(/from\s+['"]\.\/calculator-engine\.js\?v=([a-f0-9]+)['"]/);
    assert.ok(m, 'dist/assets/app.js must import ./calculator-engine.js?v=<hash>');
    assert.ok(!/from\s+['"]\.\/calculator-engine\.js['"]/.test(app), 'unversioned engine import must not remain');
    for (const slug of ['', '12v-fuse-size-calculator']) {
      assert.match(readPage(slug), new RegExp(`/assets/app\\.js\\?v=${m[1]}`), `${canonicalFor(slug)}: HTML asset version must match the engine import version`);
    }
  });

  await t.test('JSON-LD defines #website and #organization on every page; no dangling @id or duplicated WebApplication name', () => {
    for (const slug of PAGES) {
      const html = readPage(slug);
      const label = canonicalFor(slug);
      assert.ok(!html.includes('Fuse Size Calculator — Fuse Size Calculator'), `${label}: duplicated "Fuse Size Calculator — Fuse Size Calculator"`);
      const nodes = collectJsonLdGraph(html);
      const defined = new Set();
      const refs = new Set();
      for (const n of nodes) collectIdRefs(n, refs, defined);
      assert.ok(defined.has(`${ORIGIN}/#website`), `${label}: #website node must be defined`);
      assert.ok(defined.has(`${ORIGIN}/#organization`), `${label}: #organization node must be defined`);
      for (const ref of refs) {
        if (ref.startsWith(ORIGIN) || ref.startsWith('#')) {
          assert.ok(defined.has(ref), `${label}: dangling JSON-LD @id reference ${ref}`);
        }
      }
      if (slug === '') {
        const app = nodes.find((n) => n['@type'] === 'WebApplication');
        assert.ok(app, 'homepage must include WebApplication');
        assert.equal(app.name, 'Fuse Size Calculator');
      }
    }
  });

  await t.test('Related calculator cards use a stretched clean keyword anchor (no category/description inside <a>)', () => {
    let checkedCards = 0;
    for (const slug of PAGES) {
      const html = readPage(slug);
      const label = canonicalFor(slug);
      const sectionMatch = html.match(/<section id="related"[\s\S]*?<\/section>/);
      if (!sectionMatch) continue;
      const section = sectionMatch[0];
      assert.ok(!/<a class="related-card"/.test(section), `${label}: card must not be an anchor wrapping category + description`);
      assert.ok(/<article class="related-card">/.test(section), `${label}: related cards must be <article class="related-card">`);
      const links = [...section.matchAll(/<a class="related-link" href="([^"]+)">([^<]+)<\/a>/g)];
      assert.ok(links.length > 0, `${label}: related cards must expose <a class="related-link">`);
      for (const [, href, text] of links) {
        checkedCards++;
        assert.ok(href.startsWith('/'), `${label}: related link must be root-relative`);
        assert.ok(text.trim().length > 0, `${label}: related anchor text must not be empty`);
        assert.ok(text.length <= 70, `${label}: related anchor text must be the concise keyword label, got "${text}"`);
        assert.ok(!/Open calculator|Read guide|→/.test(text), `${label}: related anchor must contain only the target keyword label`);
      }
      assert.ok(/class="related-action"/.test(section), `${label}: CTA hint must be outside the anchor`);
    }
    assert.ok(checkedCards > 0, 'expected at least one related calculator card across the site');
  });

  await t.test('Mobile result summary bar markup, styles and live sync are present', () => {
    const html = readPage('12v-fuse-size-calculator');
    assert.match(html, /data-mobile-summary/);
    assert.match(html, /data-summary-fuse/);
    assert.match(html, /data-summary-wire/);
    assert.match(html, /data-summary-status/);
    assert.match(html, /class="mobile-summary-jump" href="#calc-result">Jump to Details<\/a>/);
    const css = fs.readFileSync(path.join(DIST, 'assets/styles.css'), 'utf8');
    assert.match(css, /@media \(max-width: 860px\)/);
    assert.match(css, /\.mobile-summary\s*\{/);
    const app = fs.readFileSync(path.join(DIST, 'assets/app.js'), 'utf8');
    assert.match(app, /syncMobileSummary/);
  });

  await t.test('sitemap.xml lists all 21 exact canonical URLs', () => {
    const xml = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    const expected = PAGES.map(canonicalFor);
    assert.equal(locs.length, expected.length, 'sitemap URL count must be 21');
    assert.equal(new Set(locs).size, expected.length, 'sitemap URLs must be unique');
    assert.deepEqual([...locs].sort(), [...expected].sort());
  });

  await t.test('robots.txt points to https://fusesizecalculator.com/sitemap.xml', () => {
    const robots = fs.readFileSync(path.join(DIST, 'robots.txt'), 'utf8');
    assert.match(robots, /^Sitemap:\s*https:\/\/fusesizecalculator\.com\/sitemap\.xml\s*$/m);
    assert.match(robots, /^User-agent:\s*\*\s*$/m);
  });

  await t.test('titles and descriptions are unique and within SEO length bounds across all 21 pages', () => {
    const titles = new Map();
    const descriptions = new Map();
    for (const slug of PAGES) {
      const html = readPage(slug);
      const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
      const desc = (html.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1];
      const label = canonicalFor(slug);

      assert.ok(title, `${label}: <title> must be present`);
      assert.ok(desc, `${label}: <meta name="description"> must be present`);
      assert.ok(title.length >= 40 && title.length <= 68, `${label}: title length ${title.length} must be 40–68 chars`);
      assert.ok(desc.length >= 120 && desc.length <= 165, `${label}: description length ${desc.length} must be 120–165 chars`);
      assert.ok(!titles.has(title), `${label}: duplicate <title> with ${titles.get(title)}`);
      assert.ok(!descriptions.has(desc), `${label}: duplicate description with ${descriptions.get(desc)}`);
      titles.set(title, label);
      descriptions.set(desc, label);
    }
    assert.equal(titles.size, 21);
    assert.equal(descriptions.size, 21);
  });

  for (const slug of PAGES) {
    const canonical = canonicalFor(slug);
    await t.test(`per-page SEO: ${canonical}`, () => {
      const html = readPage(slug);
      const label = canonical;

      // Exactly one <h1>
      const h1Count = (html.match(/<h1\b/gi) || []).length;
      assert.equal(h1Count, 1, `${label}: expected exactly ONE <h1>, found ${h1Count}`);
      assert.match(html, /<h1\b[^>]*>[\s\S]*?<\/h1>/i);

      // Canonical matches exact canonical URL
      const canonicals = [...html.matchAll(/<link\b[^>]*\brel="canonical"[^>]*\bhref="([^"]*)"/gi)].map((m) => m[1]);
      assert.equal(canonicals.length, 1, `${label}: expected exactly one canonical link`);
      assert.equal(canonicals[0], canonical, `${label}: canonical must match exact URL`);

      // Valid JSON-LD + required schema types
      const { types, faqQuestions } = parseJsonLd(html);
      if (slug === '') {
        assert.ok(types.has('WebSite'), `${label}: JSON-LD must include WebSite`);
        assert.ok(types.has('Organization'), `${label}: JSON-LD must include Organization`);
      }
      if (CALC_OR_GUIDE_PAGES.has(slug)) {
        assert.ok(types.has('WebApplication'), `${label}: JSON-LD must include WebApplication`);
      }
      if (slug !== '') {
        assert.ok(types.has('BreadcrumbList'), `${label}: JSON-LD must include BreadcrumbList`);
      }
      if (SUBPAGES.has(slug)) {
        assert.ok(types.has('BreadcrumbList'), `${label}: subpage must include BreadcrumbList`);
      }
      if (slug === 'how-to-calculate-fuse-size') {
        assert.ok(types.has('HowTo'), `${label}: JSON-LD must include HowTo`);
      }
      const faqItems = (html.match(/<details\b[^>]*\bclass="[^"]*\bfaq-item\b[^"]*"[^>]*>/gi) || []).length;
      if (faqItems > 0) {
        assert.ok(types.has('FAQPage'), `${label}: pages with FAQs must include FAQPage`);
        assert.equal(faqQuestions, faqItems, `${label}: FAQPage question count must match rendered FAQ items`);
      }

      // Zero broken internal links (every root-relative href resolves to a real built file)
      const hrefs = [...html.matchAll(/\bhref="(\/[^"]*)"/gi)].map((m) => m[1]);
      for (const href of hrefs) {
        const target = href.split('#')[0].split('?')[0];
        const resolved = target === '' || target === '/'
          ? path.join(DIST, 'index.html')
          : path.join(DIST, target);
        const exists = fs.existsSync(resolved) || fs.existsSync(path.join(resolved, 'index.html'));
        assert.ok(exists, `${label}: broken internal link "${href}" (resolved ${resolved})`);
      }

      // Zero undefined / NaN / [object Object] strings in visible HTML
      const visible = visibleHtml(html);
      for (const forbidden of ['undefined', 'NaN', '[object Object]']) {
        assert.ok(!visible.includes(forbidden), `${label}: visible HTML must not contain "${forbidden}"`);
      }
    });
  }
});
