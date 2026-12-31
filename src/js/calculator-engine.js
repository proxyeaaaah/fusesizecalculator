/*!
 * FuseSizeCalculator.com — calculator-engine.js
 * Pure ES module (browser + Node), zero dependencies.
 *
 * Exports: STANDARD_FUSES, AWG_TABLE, BLADE_COLORS, SUPPORTED_MODES, calculateFuse(params)
 *
 * Primary parameter convention (matches the page defaults in src/data):
 *   mode          'general' | 'dc' | 'marine' | 'blade' | 'wire' | 'solar' | 'motor' |
 *                 'three-phase' | 'transformer' | 'amplifier' | 'uk-plug'
 *   inputType     'watts' | 'amps' | 'kw' | 'hp' | 'kva'   (motor also accepts 'amps' = FLA)
 *   value         numeric value for inputType
 *   voltage       system / primary / supply voltage (V)
 *   phase         'dc' | 'single' | 'ac1' | 'ac3' | 1 | 3
 *   continuous    boolean (125% continuous-load factor; default true)
 *   powerFactor   AC power factor (default 1)
 *   efficiency    decimal efficiency (e.g. 0.9; default 1, amplifier default by class)
 *   wireLengthFt  one-way run length in feet (default 0)
 *   wireAwg       'auto' or an AWG label ('18' … '4/0')
 *   fuseFamily    'auto' | 'blade' | 'anl' | 'class-t' | 'time-delay'
 *
 * Direct API keys are also accepted (watts, amps, kw, hp, kVA, iscAmps, flaAmps,
 * maxSeriesFuse, secondaryVoltage, secondaryProtection, protectionType, ampClass,
 * wireLengthM, …). See aliases below.
 *
 * All electrical results are advisory estimates — verify against the applicable
 * code edition, equipment listings and manufacturer instructions.
 */

/* ================================================================== */
/* Constants                                                          */
/* ================================================================== */

/**
 * Standard fuse ratings (A) used for "next size up" selection:
 * full NEC 240.6(A) list plus the supplementary 1–6 A ratings.
 * Includes 45 A and 110 A (critical for NEC 450.3 transformer sizing).
 */
export const STANDARD_FUSES = [
  1, 2, 3, 5, 6, 7.5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100,
  110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600,
];

/**
 * Automotive / blade fuse ratings: ATO/ATC colors stop at 40 A, MAXI/ANL
 * continue above. There is no 45 A blade fuse (41–45 A targets round to 50 A),
 * and ratings above 120 A follow the standard NEC list.
 */
export const BLADE_FUSES = [
  1, 2, 3, 4, 5, 7.5, 10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 100, 120,
  125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600,
];

/**
 * NEC 240.4(D) small-conductor overcurrent caps (amperes, copper).
 * These apply to AC branch-circuit building wiring (14 AWG 15 A, 12 AWG 20 A,
 * 10 AWG 30 A, plus 16 AWG 10 A / 18 AWG 7 A) — NOT to DC, marine (ABYC E-11)
 * or automotive chassis wiring, which use their own ampacity tables.
 */
export const NEC_240_4_D_CAPS = {
  '18': 7,
  '16': 10,
  '14': 15,
  '12': 20,
  '10': 30,
};

/**
 * Copper conductor table, 18 AWG through 4/0 AWG.
 *  - mm2                 cross-sectional area (mm²)
 *  - ohmsPer1000ft       NEC Chapter 9 Table 8 DC resistance at 75 °C (Ω / 1,000 ft)
 *  - ampacityChassis75C  NEC 310.16 75 °C copper column (wiring method / raceway basis)
 *  - ampacityMarine105C  ABYC E-11 / 33 CFR 183.425 Table 5, 105 °C, single conductor,
 *                        outside engine spaces (dry)
 */
export const AWG_TABLE = [
  { awg: '18',  mm2: 0.823, ohmsPer1000ft: 7.77,  ampacityChassis75C: 10,  ampacityMarine105C: 20 },
  { awg: '16',  mm2: 1.31,  ohmsPer1000ft: 4.89,  ampacityChassis75C: 15,  ampacityMarine105C: 25 },
  { awg: '14',  mm2: 2.08,  ohmsPer1000ft: 3.07,  ampacityChassis75C: 20,  ampacityMarine105C: 35 },
  { awg: '12',  mm2: 3.31,  ohmsPer1000ft: 1.93,  ampacityChassis75C: 25,  ampacityMarine105C: 45 },
  { awg: '10',  mm2: 5.26,  ohmsPer1000ft: 1.21,  ampacityChassis75C: 35,  ampacityMarine105C: 60 },
  { awg: '8',   mm2: 8.37,  ohmsPer1000ft: 0.764, ampacityChassis75C: 50,  ampacityMarine105C: 80 },
  { awg: '6',   mm2: 13.3,  ohmsPer1000ft: 0.491, ampacityChassis75C: 65,  ampacityMarine105C: 120 },
  { awg: '4',   mm2: 21.2,  ohmsPer1000ft: 0.308, ampacityChassis75C: 85,  ampacityMarine105C: 160 },
  { awg: '2',   mm2: 33.6,  ohmsPer1000ft: 0.194, ampacityChassis75C: 115, ampacityMarine105C: 210 },
  { awg: '1',   mm2: 42.4,  ohmsPer1000ft: 0.154, ampacityChassis75C: 130, ampacityMarine105C: 245 },
  { awg: '1/0', mm2: 53.5,  ohmsPer1000ft: 0.122, ampacityChassis75C: 150, ampacityMarine105C: 285 },
  { awg: '2/0', mm2: 67.4,  ohmsPer1000ft: 0.0967, ampacityChassis75C: 175, ampacityMarine105C: 330 },
  { awg: '3/0', mm2: 85.0,  ohmsPer1000ft: 0.0766, ampacityChassis75C: 200, ampacityMarine105C: 385 },
  { awg: '4/0', mm2: 107.2, ohmsPer1000ft: 0.0608, ampacityChassis75C: 230, ampacityMarine105C: 445 },
];

/**
 * SAE J1284 / ISO 8820-3 ATO/ATC blade fuse color code.
 * (35 A Blue-Green and 40 A Orange are standard-blade-only ratings.)
 */
export const BLADE_COLORS = {
  1:   { color: 'Black',      hex: '#111827' },
  2:   { color: 'Gray',       hex: '#6b7280' },
  3:   { color: 'Violet',     hex: '#7c3aed' },
  4:   { color: 'Pink',       hex: '#db2777' },
  5:   { color: 'Tan',        hex: '#c9a27e' },
  7.5: { color: 'Brown',      hex: '#92400e' },
  10:  { color: 'Red',        hex: '#dc2626' },
  15:  { color: 'Blue',       hex: '#2563eb' },
  20:  { color: 'Yellow',     hex: '#eab308' },
  25:  { color: 'Clear',      hex: '#e2e8f0' },
  30:  { color: 'Green',      hex: '#16a34a' },
  35:  { color: 'Blue-Green', hex: '#0d9488' },
  40:  { color: 'Orange',     hex: '#f97316' },
};

export const SUPPORTED_MODES = [
  'general', 'dc', 'marine', 'blade', 'wire', 'solar', 'motor',
  'three-phase', 'transformer', 'amplifier', 'uk-plug',
];

const SQRT3 = Math.sqrt(3);
const HP_TO_WATTS = 745.7;
const VOLT_DROP_LIMIT = 3;   // % recommended limit
const VOLT_DROP_DANGER = 10; // % severe limit

const MODE_ALIASES = {
  general: 'general', main: 'general', standard: 'general', basic: 'general',
  dc: 'dc', '12v': 'dc', '24v': 'dc', '48v': 'dc', automotive: 'dc', auto: 'dc', vehicle: 'dc',
  marine: 'marine', boat: 'marine', abyc: 'marine',
  blade: 'blade', 'blade-fuse': 'blade', ato: 'blade', atc: 'blade',
  wire: 'wire', 'wire-size': 'wire', 'wire-sizing': 'wire', 'wire-gauge': 'wire', 'fuse-and-wire': 'wire',
  solar: 'solar', 'solar-pv': 'solar', pv: 'solar', mppt: 'solar', photovoltaic: 'solar',
  motor: 'motor', 'motor-circuit': 'motor', motors: 'motor',
  'three-phase': 'three-phase', '3-phase': 'three-phase', threephase: 'three-phase', '3phase': 'three-phase', ac3: 'three-phase',
  transformer: 'transformer', transformers: 'transformer',
  amplifier: 'amplifier', amp: 'amplifier', 'car-audio': 'amplifier', audio: 'amplifier',
  'uk-plug': 'uk-plug', uk: 'uk-plug', bs1362: 'uk-plug', 'bs-1362': 'uk-plug', 'uk-plug-fuse': 'uk-plug', plug: 'uk-plug',
};

/* Parameter aliases */
const VOLTAGE_KEYS = ['voltage', 'volts', 'v', 'systemVoltage', 'busVoltage', 'batteryVoltage', 'nominalVoltage', 'circuitVoltage'];
const EFF_KEYS = ['efficiency', 'eff', 'eta'];
const PF_KEYS = ['powerFactor', 'pf', 'power_factor'];
const AMPS_KEYS = ['amps', 'amperage', 'loadAmps', 'currentAmps'];
const WATTS_KEYS = ['watts', 'powerWatts', 'loadWatts', 'wattage', 'power'];
const KW_KEYS = ['kw', 'kW', 'kilowatts', 'powerKw', 'powerKW'];
const HP_KEYS = ['hp', 'horsepower', 'motorHp', 'powerHp'];
const ISC_KEYS = ['iscAmps', 'isc', 'shortCircuitAmps', 'shortCircuitCurrent', 'iscCurrent'];
const MAX_SERIES_KEYS = ['maxSeriesFuse', 'seriesFuseRating', 'maxFuseRating', 'maximumSeriesFuse', 'moduleMaxFuse', 'maxSeriesFuseRating'];
const FLA_KEYS = ['flaAmps', 'fla', 'flaCurrent', 'fullLoadAmps', 'fullLoadCurrent', 'nameplateFla', 'flcAmps', 'flc'];
const KVA_KEYS = ['kVA', 'kva', 'ratingKVA', 'transformerKVA', 'kvaRating', 'kilovoltAmps'];
const PRIMARY_V_KEYS = ['primaryVoltage', 'primaryV', 'vPrimary', 'hv', 'primary', 'voltage', 'volts', 'v'];
const SECONDARY_V_KEYS = ['secondaryVoltage', 'secondaryV', 'vSecondary', 'lv', 'loadVoltage', 'secondary'];
const AMP_WATTS_KEYS = ['rmsWatts', 'rmsPower', 'watts', 'amplifierWatts', 'outputWatts', 'power', 'ampWatts'];
const UK_WATTS_KEYS = ['watts', 'applianceWatts', 'power', 'powerWatts', 'loadWatts', 'wattage'];

/** NEC Tables 430.248 (single-phase) and 430.250 (three-phase) full-load currents (A). */
const MOTOR_FLC = {
  1: {
    115: { 0.1667: 4.4, 0.25: 5.8, 0.3333: 7.2, 0.5: 9.8, 0.75: 13.8, 1: 16, 1.5: 20, 2: 24, 3: 34, 5: 56, 7.5: 80, 10: 100 },
    230: { 0.1667: 2.2, 0.25: 2.9, 0.3333: 3.6, 0.5: 4.9, 0.75: 6.9, 1: 8, 1.5: 10, 2: 12, 3: 17, 5: 28, 7.5: 40, 10: 50 },
  },
  3: {
    200: { 0.5: 2.5, 0.75: 3.7, 1: 4.8, 1.5: 6.9, 2: 7.8, 3: 11, 5: 17.5, 7.5: 25.3, 10: 32.2, 15: 48.3, 20: 62.1, 25: 78.2, 30: 92, 40: 120, 50: 150, 60: 177, 75: 221, 100: 285, 125: 359, 150: 414, 200: 552 },
    208: { 0.5: 2.4, 0.75: 3.5, 1: 4.6, 1.5: 6.6, 2: 7.5, 3: 10.6, 5: 16.7, 7.5: 24.2, 10: 30.8, 15: 46.2, 20: 59.4, 25: 74.8, 30: 88, 40: 114, 50: 143, 60: 169, 75: 211, 100: 273, 125: 343, 150: 396, 200: 528 },
    230: { 0.5: 2.2, 0.75: 3.2, 1: 4.2, 1.5: 6.0, 2: 6.8, 3: 9.6, 5: 15.2, 7.5: 22, 10: 28, 15: 42, 20: 54, 25: 68, 30: 80, 40: 104, 50: 130, 60: 154, 75: 192, 100: 248, 125: 312, 150: 360, 200: 480 },
    460: { 0.5: 1.1, 0.75: 1.6, 1: 2.1, 1.5: 3.0, 2: 3.4, 3: 4.8, 5: 7.6, 7.5: 11, 10: 14, 15: 21, 20: 27, 25: 34, 30: 40, 40: 52, 50: 65, 60: 77, 75: 96, 100: 124, 125: 156, 150: 180, 200: 240 },
    575: { 0.5: 0.9, 0.75: 1.3, 1: 1.7, 1.5: 2.4, 2: 2.7, 3: 3.9, 5: 6.1, 7.5: 9, 10: 11, 15: 17, 20: 22, 25: 27, 30: 32, 40: 41, 50: 52, 60: 62, 75: 77, 100: 99, 125: 125, 150: 144, 200: 192 },
  },
};

/* ================================================================== */
/* Small numeric / parsing helpers                                    */
/* ================================================================== */

function round(n, dp = 2) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  const f = 10 ** dp;
  return Math.round((n + Number.EPSILON) * f) / f;
}

/** Compact number formatting for formulas: 1500 -> "1500", 92.5926 -> "92.59". */
function nf(n, dp = 2) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  const v = round(n, dp);
  return String(v);
}

function toNum(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return NaN;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const s = String(v).trim().replace(/,/g, '').replace(/%$/, '');
  if (s === '') return NaN;
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac && Number(frac[2]) !== 0) return Number(frac[1]) / Number(frac[2]);
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function firstPositive(obj, keys) {
  for (const k of keys) {
    const n = toNum(obj[k]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return NaN;
}

/**
 * Resolve an explicit voltage input.
 *  - missing / empty keys -> { value: NaN, invalid: false } (caller may use its default)
 *  - positive numeric value -> { value: n, invalid: false }
 *  - explicit zero, negative or non-numeric value with no positive alias ->
 *    { value: NaN, invalid: true } (caller must return valid:false — never silently default)
 */
function readVoltage(obj, keys) {
  let sawBad = false;
  for (const k of keys) {
    if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
    const raw = obj[k];
    if (raw === undefined || raw === null || raw === '') continue;
    const n = toNum(raw);
    if (Number.isFinite(n)) {
      if (n > 0) return { value: n, invalid: false };
      sawBad = true;
    } else {
      sawBad = true;
    }
  }
  return { value: NaN, invalid: sawBad };
}

/** NEC 240.4(D) cap for a small copper conductor, or null if not a listed size. */
function necSmallConductorCap(awg) {
  return Object.prototype.hasOwnProperty.call(NEC_240_4_D_CAPS, awg) ? NEC_240_4_D_CAPS[awg] : null;
}

/** Ampacity usable for overcurrent-device sizing (applies NEC 240.4(D) on AC branch circuits). */
function effectiveAmpacity(row, standard, enforceNecCaps) {
  const ampacity = getAmpacity(row, standard);
  if (!enforceNecCaps) return ampacity;
  const cap = necSmallConductorCap(row.awg);
  return cap == null ? ampacity : Math.min(ampacity, cap);
}

/** Normalise a factor given as 0.9 or 90 -> 0.9; invalid -> NaN. */
function normFactor(v) {
  if (!Number.isFinite(v) || v <= 0) return NaN;
  let x = v;
  if (x > 1 && x <= 100) x /= 100;
  if (x <= 0 || x > 1) return NaN;
  return x;
}

function toBool(v, dflt) {
  if (v === undefined || v === null || v === '') return dflt;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  const s = String(v).trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'on', 'continuous'].includes(s)) return true;
  if (['false', '0', 'no', 'n', 'off', 'non-continuous', 'intermittent'].includes(s)) return false;
  return dflt;
}

function normInputType(v) {
  const s = String(v ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!s) return null;
  if (['watts', 'watt', 'w', 'power', 'powerwatts'].includes(s)) return 'watts';
  if (['amps', 'amp', 'a', 'current', 'fla', 'flc', 'flaamps', 'loadamps', 'amperage'].includes(s)) return 'amps';
  if (['kw', 'kilowatts', 'kilowatt'].includes(s)) return 'kw';
  if (['hp', 'horsepower', 'horse'].includes(s)) return 'hp';
  if (['kva', 'kilovoltamps', 'kilovoltampere'].includes(s)) return 'kva';
  if (['va', 'voltamps', 'voltampere'].includes(s)) return 'va';
  return null;
}

function resolveTypedValue(params, allowed) {
  const t = normInputType(params.inputType ?? params.input ?? params.entryType ?? params.loadType);
  const v = toNum(params.value ?? params.loadValue ?? params.inputValue ?? params.valueNum);
  if (t && Number.isFinite(v) && v > 0 && (!allowed || allowed.includes(t))) return { type: t, value: v };
  return { type: null, value: NaN };
}

/** phase / current type -> 'dc' | 'ac1' | 'ac3' | fallback */
function resolvePhase(params, fallback = null) {
  const raw = params.phase ?? params.phaseType ?? params.phases ?? params.phaseCount ?? params.acPhase
    ?? params.motorPhase ?? params.circuitType ?? params.systemType ?? params.currentType ?? params.system;
  if (raw === undefined || raw === null || raw === '') return fallback;
  const s = String(raw).trim().toLowerCase().replace(/\s+/g, '');
  if (s === 'dc' || s.includes('direct') || s === 'battery') return 'dc';
  if (['3', 'ac3', '3ph', '3p', 'three', 'threephase', '3phase', '3-phase', 'three-phase', 'tph', '3φ'].includes(s)
    || s.includes('three') || /(^|[^0-9])3-?ph/.test(s)) return 'ac3';
  if (['1', 'ac1', '1ph', '1p', 'single', 'singlephase', 'single-phase', '1phase', '1-phase', 'sph', '1φ'].includes(s)
    || s.includes('single')) return 'ac1';
  if (s === 'ac') return 'ac1';
  if (s.includes('3')) return 'ac3';
  if (s.includes('1')) return 'ac1';
  return fallback;
}

function resolveProtectionType(params) {
  const raw = params.protectionType ?? params.starterType ?? params.deviceType ?? params.motorType ?? params.motorProtection
    ?? params.motorProtectionType ?? params.fuseCharacteristic ?? params.timeDelay ?? params.protection;
  if (raw === undefined || raw === null || raw === '') return 'dual-element';
  const s = String(raw).trim().toLowerCase();
  if (s.includes('non') || s.includes('instant') || s.includes('ntd') || s.includes('no time') || s.includes('fast') || s === 'false' || s === '0') return 'non-time-delay';
  if (s.includes('dual') || s.includes('time') || s.includes('delay') || s.includes('td') || s === 'true' || s === '1') return 'dual-element';
  return 'dual-element';
}

function normalizeFuseFamily(v) {
  const s = String(v ?? 'auto').trim().toLowerCase();
  if (!s || s === 'auto' || s === 'recommended') return 'auto';
  if (s.includes('class') || s === 't' || s.includes('jlln') || s.includes('jlls')) return 'class-t';
  if (s.includes('gpv') || s === 'pv' || s.includes('solar')) return 'gpv';
  if (s.includes('blade') || s.includes('ato') || s.includes('atc') || s.includes('mini')) return 'blade';
  if (s.includes('anl') || s.includes('mega') || s.includes('midi') || s.includes('mrbf') || s.includes('ami')) return 'anl';
  if (s.includes('time') || s.includes('delay') || s.includes('dual') || s.includes('rk5') || s.includes('slow')) return 'time-delay';
  return 'auto';
}

/** Normalise an AWG selector -> table label ('18' … '4/0') or null for auto. */
function normalizeAwg(v) {
  if (v === undefined || v === null) return null;
  let s = String(v).trim().toLowerCase().replace(/\s+/g, '');
  if (!s || s === 'auto' || s === 'none' || s === 'default') return null;
  s = s.replace(/awg|gauge/g, '').replace(/["']/g, '').replace(/[–—]/g, '-');
  if (s === '0000' || s === '4/0' || s === '4-0') return '4/0';
  if (s === '000' || s === '3/0' || s === '3-0') return '3/0';
  if (s === '00' || s === '2/0' || s === '2-0') return '2/0';
  if (s === '0' || s === '1/0' || s === '1-0') return '1/0';
  const map = {
    '18': '18', '16': '16', '14': '14', '12': '12', '10': '10',
    '08': '8', '8': '8', '06': '6', '6': '6', '04': '4', '4': '4',
    '02': '2', '2': '2', '01': '1', '1': '1',
  };
  return map[s] || null;
}

/* ================================================================== */
/* Fuse / wire calculations                                           */
/* ================================================================== */

/**
 * Next standard fuse rating >= amps (next size up, with float tolerance).
 * Values above 600 A are rounded up to the next 50 A and flagged by the caller.
 */
export function nextStandardFuse(amps, ladder = STANDARD_FUSES) {
  const n = Number(amps);
  if (!Number.isFinite(n) || n <= 0) return null;
  const list = Array.isArray(ladder) && ladder.length ? ladder : STANDARD_FUSES;
  for (const f of list) {
    if (f + 1e-9 >= n) return f;
  }
  return Math.ceil((n - 1e-9) / 50) * 50;
}

/**
 * Blade/automotive circuits (12/24 V ATO/ATC/MAXI, or explicit blade preference)
 * pick from blade ratings so a 41–45 A target rounds to 50 A instead of a
 * nonexistent 45 A blade color. AC, transformer, motor, solar and general NEMA
 * sizing uses the full NEC 240.6(A) list.
 */
function usesBladeFuseLadder(mode, phase, voltage, preference) {
  if (mode === 'blade') return true;
  const pref = normalizeFuseFamily(preference);
  const lowVoltageDc = phase === 'dc' && Number.isFinite(voltage) && voltage <= 32.5;
  if (mode === 'dc' && lowVoltageDc && ['blade', 'auto', 'time-delay'].includes(pref)) return true;
  if (mode === 'marine' && lowVoltageDc && pref === 'blade') return true;
  return false;
}

/**
 * Largest standard fuse rating <= amps (fuse must not exceed a code ceiling,
 * e.g. NEC 450.3(B) 167% / 250% / 300% transformer limits). Falls back to the
 * next standard size up when amps is below the smallest standard fuse or the
 * ceiling would be below the load current.
 */
function standardFuseWithin(amps, minCurrent = 0) {
  const n = Number(amps);
  if (!Number.isFinite(n) || n <= 0) return null;
  let best = null;
  for (const f of STANDARD_FUSES) {
    if (f <= n + 1e-9) best = f;
    else break;
  }
  if (best == null || best + 1e-9 < minCurrent) return nextStandardFuse(n);
  return best;
}

/**
 * NEC 450.3(B) rounding: 125% values may round up to the next standard rating
 * (Note 1 / 240.6); 167%, 250% and 300% are maximum ceilings and must not be
 * exceeded, so the largest standard fuse at or below the limit is selected.
 */
function transformerFuse(current, multiplier) {
  const limit = current * multiplier;
  if (Math.abs(multiplier - 1.25) < 1e-9) return nextStandardFuse(limit);
  return standardFuseWithin(limit, current);
}

function getAmpacity(row, standard) {
  return standard === 'marine105' ? row.ampacityMarine105C : row.ampacityChassis75C;
}

/** Voltage drop for a one-way run. DC / 1φ: 2·I·R·L; 3φ: √3·I·R·L. */
function dropFor(row, current, lengthFt, voltage, isThreePhase) {
  const loop = isThreePhase ? SQRT3 : 2;
  const volts = loop * current * row.ohmsPer1000ft * (lengthFt / 1000);
  const pct = voltage > 0 ? (volts / voltage) * 100 : 0;
  return { volts, pct };
}

/**
 * Smallest AWG (thinnest first) whose ampacity >= fuse AND voltage drop <= limit.
 * Falls back to 4/0 AWG when no single conductor satisfies both.
 */
function pickAutoWire({ fuse, load, lengthFt, voltage, isThreePhase, standard, dropLimit = VOLT_DROP_LIMIT, enforceNecCaps = false }) {
  for (const row of AWG_TABLE) {
    const ampacity = getAmpacity(row, standard);
    const maxFuse = effectiveAmpacity(row, standard, enforceNecCaps);
    const d = dropFor(row, load, lengthFt, voltage, isThreePhase);
    if (maxFuse + 1e-9 >= fuse && d.pct <= dropLimit + 1e-9) {
      return { row, ampacity, maxFuse, volts: d.volts, pct: d.pct, meetsAmpacity: true, meetsDrop: true, fallback: false };
    }
  }
  const row = AWG_TABLE[AWG_TABLE.length - 1];
  const ampacity = getAmpacity(row, standard);
  const maxFuse = effectiveAmpacity(row, standard, enforceNecCaps);
  const d = dropFor(row, load, lengthFt, voltage, isThreePhase);
  return {
    row, ampacity, maxFuse, volts: d.volts, pct: d.pct,
    meetsAmpacity: maxFuse + 1e-9 >= fuse,
    meetsDrop: d.pct <= dropLimit + 1e-9,
    fallback: true,
  };
}

/**
 * NEC Tables 430.248 / 430.250 FLC lookup by phase, voltage and horsepower.
 * Non-standard voltages are scaled from the nearest table voltage; non-standard
 * horsepower values are linearly interpolated between table points.
 */
function lookupMotorFla(phaseCount, voltage, hp) {
  const table = phaseCount === 3 ? MOTOR_FLC[3] : MOTOR_FLC[1];
  const volts = Object.keys(table).map(Number);

  // Nearest table voltage by ratio; treat ±10 % as a nominal system voltage (e.g. 480 V -> 460 V column).
  let bestV = volts[0];
  for (const v of volts) {
    if (Math.abs(Math.log(voltage / v)) < Math.abs(Math.log(voltage / bestV))) bestV = v;
  }
  const ratio = voltage / bestV;
  const scale = ratio >= 0.9 && ratio <= 1.1 ? 1 : bestV / voltage;

  const points = Object.entries(table[bestV])
    .map(([k, v]) => ({ hp: Number(k), fla: v }))
    .sort((a, b) => a.hp - b.hp);

  let base = NaN;
  let interpolated = false;
  const exact = points.find((p) => Math.abs(p.hp - hp) <= Math.max(0.02, p.hp * 0.02));
  if (exact) {
    base = exact.fla;
  } else if (hp < points[0].hp) {
    base = points[0].fla * (hp / points[0].hp);
    interpolated = true;
  } else if (hp > points[points.length - 1].hp) {
    const last = points[points.length - 1];
    base = last.fla * (hp / last.hp);
    interpolated = true;
  } else {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      if (hp > a.hp && hp < b.hp) {
        base = a.fla + ((hp - a.hp) / (b.hp - a.hp)) * (b.fla - a.fla);
        interpolated = true;
        break;
      }
    }
  }

  const tableName = phaseCount === 3 ? 'NEC Table 430.250' : 'NEC Table 430.248';
  const sourceParts = [`${tableName} (${phaseCount === 3 ? '3-phase' : '1-phase'} ${bestV} V)`];
  if (interpolated) sourceParts.push('interpolated');
  if (scale !== 1) sourceParts.push(`scaled to ${nf(voltage, 0)} V`);
  return {
    fla: base * scale,
    source: sourceParts.join(', '),
    tableVoltage: bestV,
    scaled: scale !== 1,
    interpolated,
  };
}

/* ================================================================== */
/* Fuse family recommendation                                         */
/* ================================================================== */

function recommendFuseFamily(c) {
  const { mode, phase, fuse, voltage, preference, protectionType, ukFuse } = c;
  const pref = normalizeFuseFamily(preference);
  const mk = (family, description, colorName = null, colorHex = null, notes = []) => ({ family, description, colorName, colorHex, notes });
  const ac = phase === 'ac1' || phase === 'ac3';
  const marineNote = mode === 'marine'
    ? ['ABYC E-11: install the fuse within 7 in. (180 mm) of the power source (40 in. / 1 m if the conductor is sheathed) and use ignition-protected fuses and holders on gasoline boats.']
    : [];

  if (mode === 'uk-plug') {
    return mk(
      'BS 1362 UK Plug Fuse',
      'Fuse fitted inside a BS 1363 three-pin mains plug (230 V AC). It protects the flexible cord and plug, not the fixed wiring.',
      ukFuse?.color || null,
      ukFuse?.colorHex || null,
      ['Match the plug fuse to the appliance rating: 3 A (Red) up to 700 W, 5 A (Black) 701–1150 W, 13 A (Brown) 1151–3000 W (BS 1362 / UK ESF guidance). Manufacturer instructions override the rule of thumb.'],
    );
  }
  if (mode === 'solar') {
    return mk(
      'gPV Photovoltaic Fuse',
      'DC-rated photovoltaic fuse (typically 10×38 mm inline or DIN-rail) rated 1,000 V or 1,500 V DC — never a 32 V automotive fuse.',
      null, null,
      ['Use a gPV fuse rated at least 1.56 × Isc, at or below the module maximum series fuse rating, with a voltage rating above the string open-circuit voltage.'],
    );
  }
  if (mode === 'amplifier') {
    const audioNote = 'Install the fuse within 18 in. (45 cm) of the battery positive terminal; the sum of amplifier fuses should not exceed the main fuse rating.';
    if (fuse <= 60) return mk('AGU Glass Fuse / MINI-ANL', 'AGU glass fuse (up to ~60–80 A) or MINI-ANL bolt-down fuse for a car-audio main power feed.', null, null, [audioNote]);
    if (fuse <= 200) return mk('MINI-ANL / ANL Fuse', 'MINI-ANL or ANL bolt-down fuse for a car-audio amplifier power wire.', null, null, [audioNote]);
    if (fuse <= 400) return mk('ANL Fuse', 'ANL bolt-down fuse for a high-power car-audio main power wire.', null, null, [audioNote, 'Use OFC copper cable and verify the amplifier manual maximum.']);
    return mk('ANL Fuse (dual ANL / circuit breaker)', 'Very high current: use ANL fuse(s) or a high-current circuit breaker on the main power wire.', null, null, ['Install within 18 in. (45 cm) of the battery and verify alternator and cable ratings.']);
  }
  if (mode === 'motor') {
    const td = protectionType === 'dual-element';
    return mk(
      td ? 'UL Class J / RK5 Dual-Element Time-Delay Fuse' : 'UL Class J / CC Non-Time-Delay Fuse',
      td ? 'Dual-element time-delay fuse sized at 175% of motor FLA (NEC Table 430.52).' : 'Non-time-delay fuse sized at 300% of motor FLA (NEC Table 430.52).',
      null, null,
      ['Use a listed motor branch-circuit fuse holder rated for the circuit voltage; dual-element time-delay fuses ride through motor inrush best.'],
    );
  }
  if (mode === 'transformer') {
    return mk(
      pref === 'time-delay' ? 'UL Class J / RK5 Time-Delay Fuse' : 'UL Class J / CC Fuse',
      'Current-limiting branch-circuit fuse for transformer primary protection per NEC Table 450.3(B).',
      null, null,
      ['Choose a fuse voltage rating at least equal to the circuit voltage and an interrupting rating above the available fault current.'],
    );
  }
  if (ac) {
    const td = pref === 'time-delay' || protectionType === 'dual-element' || mode === 'three-phase' && pref === 'time-delay';
    return mk(
      td ? 'UL Class J / RK5 Time-Delay Fuse' : 'UL Class J / CC Fuse',
      'Branch-circuit fuse for AC loads (use DIN-rail gG/gL cylindrical fuses in IEC 400/415 V systems).',
      null, null,
      [td
        ? 'Time-delay (dual-element) fuses tolerate motor, transformer and capacitor inrush without nuisance opening.'
        : 'For motor or transformer loads choose a dual-element time-delay fuse; for general AC branch circuits UL Class J or Class CC fuses are typical.'],
    );
  }

  /* ---------------- DC systems ---------------- */
  const v = Number(voltage) || 0;

  if (v >= 42) {
    const extraNote = (pref === 'blade' || pref === 'anl')
      ? ['ATO blade and standard ANL/MEGA fuses are typically rated 32 V DC — they must not be used on a 48 V bank. Use Class-T or devices explicitly rated 58 V DC or higher.']
      : [];
    return mk(
      'Class-T Fuse',
      'Class-T (JLLN/JLLS) fuse with a 20 kA+ interrupt rating — the standard main protection for 48 V LiFePO4 battery banks.',
      null, null,
      [...extraNote, '48 V LiFePO4: use a Class-T fuse at the battery bank and 58 V-rated MIDI/MEGA fuses or breakers for branch circuits. ATO blade fuses are only rated 32 V DC.'],
    );
  }
  if (v > 32.5) {
    return mk('MIDI / MEGA Fuse (58 V DC rated)', 'Bolt-down fuse rated for 36–42 V DC systems — use only 58 V-rated MIDI/MEGA devices or a DC-rated breaker.', null, null,
      ['ATO/ATC blade fuses are typically rated 32 V DC and must not be used above 32 V.']);
  }

  if (pref === 'class-t') {
    return mk('Class-T Fuse', 'Class-T fuse with a high interrupt rating (20 kA+) — best choice for lithium banks that can deliver high fault current.', null, null, marineNote);
  }

  if (pref === 'blade' || pref === 'time-delay') {
    if (fuse <= 40) {
      const c2 = BLADE_COLORS[fuse];
      return mk('ATO/ATC Blade Fuse', 'Color-coded automotive blade fuse (SAE J1284 / ISO 8820-3), 32 V DC — time-delay characteristic.', c2?.color || null, c2?.hex || null, marineNote);
    }
    if (pref === 'blade' && fuse <= 80) {
      return mk('MAXI Blade Fuse', 'MAXI blade fuse (32 V DC) for 40–80 A circuits; ATO/ATC blade fuses end at 40 A.', null, null, marineNote);
    }
    if (pref === 'time-delay' && fuse <= 300 && mode === 'marine') {
      return mk('MRBF / ANL Marine Fuse', 'Ignition-protected marine-rated fuse — MRBF at the battery post or ANL in a holder — time-delay to ride through motor and inverter inrush.', null, null,
        marineNote.length ? marineNote : ['Install the fuse within 7 in. (180 mm) of the power source (40 in. / 1 m if the conductor is sheathed).']);
    }
    return mk('ANL / MEGA Fuse', 'Bolt-down high-current fuse (32 V DC typical) for main DC feeders and battery banks.', null, null, marineNote);
  }

  if (pref === 'anl') {
    return mk('ANL / MEGA Fuse', 'Bolt-down ANL or MEGA fuse (MIDI/AMI for compact holders) for high-current DC feeders and battery banks.', null, null, marineNote);
  }

  /* auto */
  const tableColor = BLADE_COLORS[fuse];
  if (tableColor) {
    const n = [...marineNote];
    if (v > 24) n.push('ATO/ATC blade fuses are rated 32 V DC — acceptable on 24 V systems while charging voltage stays at or below 32 V.');
    return mk('ATO/ATC Blade Fuse', 'Color-coded automotive blade fuse (SAE J1284 / ISO 8820-3) — exact replacement color shown.', tableColor.color, tableColor.hex, n);
  }
  if (fuse <= 80) return mk('MIDI (AMI) / MAXI Blade Fuse', 'Bolt-down MIDI (AMI) fuse or MAXI blade fuse for 35–80 A DC circuits; ATO/ATC blade fuses end at 40 A.', null, null, marineNote);
  if (fuse <= 200) return mk('ANL / MIDI (AMI) Fuse', 'Bolt-down ANL or MIDI (AMI) fuse for high-current DC feeders and battery banks.', null, null, marineNote);
  return mk('MEGA / ANL Fuse', 'High-current bolt-down fuse (MEGA or ANL) for main battery and feeder protection.', null, null,
    [...marineNote, 'For lithium (LiFePO4) battery banks, a Class-T fuse with a 20 kA+ interrupt rating is preferred over MEGA/ANL.']);
}

/* ================================================================== */
/* Main entry point                                                   */
/* ================================================================== */

/**
 * Calculate fuse size, wire gauge and voltage drop for every supported mode.
 * Never throws: invalid or empty input returns { valid: false, error, … }.
 */
export function calculateFuse(input = {}) {
  const params = input && typeof input === 'object' ? input : {};
  const rawMode = String(params.mode ?? params.calculatorMode ?? 'general').trim().toLowerCase().replace(/[\s_]+/g, '-');
  const mode = MODE_ALIASES[rawMode] || (SUPPORTED_MODES.includes(rawMode) ? rawMode : 'general');

  const warnings = [];
  const notes = [];

  let continuous = toBool(params.continuous ?? params.isContinuous ?? params.continuousLoad, true);
  let voltage = firstPositive(params, VOLTAGE_KEYS);
  let wireVoltage = NaN;
  let isThreePhase = false;
  let doWireCheck = true;
  let standardOverride = null;

  let loadAmps = NaN;
  let minFuseAmps = NaN;
  let safetyFactor = 1;
  let fuseOverride = null;
  let fuseSelectionLadder = null;
  let rule = '';
  let formula = '';
  let extra = {};
  let forceDanger = false;
  let forceCaution = false;
  let phaseOut = 'dc';
  let ukFuse = null;
  let invalidError = null;

  /* Ampacity column: ABYC 105 °C for marine, NEC 75 °C otherwise (overridable). */
  const stdPref = params.ampacityStandard ?? params.insulationRating ?? params.wireStandard ?? params.conductorStandard;
  if (mode === 'marine') standardOverride = 'marine105';
  else if (typeof stdPref === 'string') {
    const s = stdPref.toLowerCase();
    if (s.includes('marine') || s.includes('abyc') || s.includes('105')) standardOverride = 'marine105';
  }

  const phaseRaw = resolvePhase(params, null);
  const preference = params.fuseFamily ?? params.fusePreference ?? params.family ?? params.fuseType;

  /* ---------------------------------------------------------------- */
  /* General / DC / marine / blade / wire / three-phase               */
  /* ---------------------------------------------------------------- */
  if (['general', 'dc', 'marine', 'blade', 'wire', 'three-phase'].includes(mode)) {
    let ph;
    if (mode === 'three-phase') ph = 'ac3';
    else if (mode === 'dc' || mode === 'marine' || mode === 'blade') ph = 'dc';
    else {
      ph = phaseRaw;
      if (!ph) ph = Number.isFinite(voltage) && voltage >= 100 ? 'ac1' : 'dc';
    }
    phaseOut = ph;
    isThreePhase = ph === 'ac3';

    const vIn = readVoltage(params, VOLTAGE_KEYS);
    if (vIn.invalid) {
      invalidError = 'Enter a circuit voltage greater than 0 V (voltage must be a positive number).';
    } else if (Number.isFinite(vIn.value)) {
      voltage = vIn.value;
    } else if (!Number.isFinite(voltage)) {
      voltage = ph === 'ac3' ? 480 : ph === 'ac1' ? 120 : 12;
    }

    const pfRaw = normFactor(firstPositive(params, PF_KEYS));
    const effRaw = normFactor(firstPositive(params, EFF_KEYS));
    const pf = ph === 'dc' ? 1 : (Number.isFinite(pfRaw) ? pfRaw : 1);
    const eff = Number.isFinite(effRaw) ? effRaw : 1;
    const sf = continuous ? 1.25 : 1.0;

    if (!invalidError) wireVoltage = voltage;

    if (invalidError) {
      /* explicit invalid voltage — fall through to the structured invalid response */
    } else {
      const typed = resolveTypedValue(params, ['watts', 'amps', 'kw', 'hp']);
      let W = NaN;
      let givenAmps = NaN;
      let source = null;
      let sourceValue = NaN;

      if (typed.type === 'amps') { givenAmps = typed.value; source = 'amps'; sourceValue = typed.value; }
      else if (typed.type === 'watts') { W = typed.value; source = 'watts'; sourceValue = typed.value; }
      else if (typed.type === 'kw') { W = typed.value * 1000; source = 'kw'; sourceValue = typed.value; }
      else if (typed.type === 'hp') { W = typed.value * HP_TO_WATTS; source = 'hp'; sourceValue = typed.value; }
      else {
        givenAmps = firstPositive(params, AMPS_KEYS);
        if (Number.isFinite(givenAmps)) { source = 'amps'; sourceValue = givenAmps; }
        else {
          W = firstPositive(params, WATTS_KEYS);
          if (Number.isFinite(W)) { source = 'watts'; sourceValue = W; }
          else {
            const kwV = firstPositive(params, KW_KEYS);
            if (Number.isFinite(kwV)) { W = kwV * 1000; source = 'kw'; sourceValue = kwV; }
            else {
              const hpV = firstPositive(params, HP_KEYS);
              if (Number.isFinite(hpV)) { W = hpV * HP_TO_WATTS; source = 'hp'; sourceValue = hpV; }
            }
          }
        }
      }

      if (!Number.isFinite(givenAmps) && !Number.isFinite(W)) {
        invalidError = 'Enter a load value first — watts, amps, kW or horsepower.';
      } else {
        let wattsUsed;
        if (Number.isFinite(givenAmps)) {
          loadAmps = givenAmps;
          wattsUsed = ph === 'ac3' ? givenAmps * SQRT3 * voltage * pf * eff
            : ph === 'ac1' ? givenAmps * voltage * pf * eff
              : givenAmps * voltage * eff;
        } else if (ph === 'dc') {
          loadAmps = W / (voltage * eff);
          wattsUsed = W;
        } else if (ph === 'ac1') {
          loadAmps = W / (voltage * pf * eff);
          wattsUsed = W;
        } else {
          loadAmps = W / (SQRT3 * voltage * pf * eff);
          wattsUsed = W;
        }

        safetyFactor = sf;
        minFuseAmps = loadAmps * sf;
        fuseSelectionLadder = usesBladeFuseLadder(mode, ph, voltage, preference) ? BLADE_FUSES : STANDARD_FUSES;
        const fuse = nextStandardFuse(minFuseAmps, fuseSelectionLadder);

        const wText = source === 'hp' ? `${nf(W, 2)} W (${nf(sourceValue, 2)} hp × 745.7)`
          : source === 'kw' ? `${nf(W, 2)} W (${nf(sourceValue, 2)} kW)`
            : `${nf(W, 2)} W`;

        if (source === 'amps') {
          formula = `I = ${nf(givenAmps, 2)} A (given load current) → × ${sf} = ${nf(minFuseAmps, 2)} A → next standard fuse ${fuse} A`;
        } else if (ph === 'dc') {
          formula = `I = ${wText} ÷ (${nf(voltage, 2)} V × ${nf(eff, 3)}) = ${nf(loadAmps, 2)} A → × ${sf} = ${nf(minFuseAmps, 2)} A → next standard fuse ${fuse} A`;
        } else if (ph === 'ac1') {
          formula = `I = ${wText} ÷ (${nf(voltage, 2)} V × PF ${nf(pf, 2)} × η ${nf(eff, 3)}) = ${nf(loadAmps, 2)} A → × ${sf} = ${nf(minFuseAmps, 2)} A → next standard fuse ${fuse} A`;
        } else {
          formula = `I = ${wText} ÷ (√3 × ${nf(voltage, 2)} V × PF ${nf(pf, 2)} × η ${nf(eff, 3)}) = ${nf(loadAmps, 2)} A → × ${sf} = ${nf(minFuseAmps, 2)} A → next standard fuse ${fuse} A`;
        }

        const factorText = continuous ? '125% of continuous' : '100% of non-continuous';
        if (mode === 'marine') rule = `ABYC E-11 — ${factorText} load current; fuse ≤ 105 °C conductor ampacity`;
        else if (mode === 'blade') rule = `SAE J1284 / NEC 210.20 — ${factorText} load current`;
        else if (mode === 'wire') rule = `NEC 210.20 — ${factorText} load current; wire ampacity ≥ fuse and voltage drop ≤ 3%`;
        else if (ph === 'ac1') rule = `NEC 210.20(A) — ${factorText} single-phase AC load current`;
        else if (ph === 'ac3') rule = `NEC 210.20(A) / 430.22 — ${factorText} three-phase AC load current`;
        else rule = `NEC 210.20 / ABYC E-11 — ${factorText} DC load current`;

        if (!continuous) notes.push('Non-continuous load: the 100% factor was used. If the load can run for 3 hours or more, treat it as continuous and apply the 125% factor.');

        extra = {
          inputType: source === 'amps' ? 'amps' : source,
          sourceValue: round(sourceValue, 2),
          currentType: ph,
          phase: ph,
          voltage: round(voltage, 2),
          powerFactor: pf,
          efficiency: eff,
          continuous: !!continuous,
          loadWatts: round(wattsUsed, 2),
        };
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* Solar PV (NEC 690.8)                                              */
  /* ---------------------------------------------------------------- */
  else if (mode === 'solar') {
    phaseOut = 'dc';
    isThreePhase = false;
    const typed = resolveTypedValue(params, ['amps', 'watts', 'kw', 'hp']);
    let modeType = typed.type;
    let val = typed.value;
    if (!modeType) {
      const iscIn = firstPositive(params, ISC_KEYS);
      if (Number.isFinite(iscIn)) { modeType = 'amps'; val = iscIn; }
      else {
        const wIn = firstPositive(params, WATTS_KEYS);
        if (Number.isFinite(wIn)) { modeType = 'watts'; val = wIn; }
        else {
          const kwIn = firstPositive(params, KW_KEYS);
          if (Number.isFinite(kwIn)) { modeType = 'kw'; val = kwIn; }
          else {
            const hpIn = firstPositive(params, HP_KEYS);
            if (Number.isFinite(hpIn)) { modeType = 'hp'; val = hpIn; }
          }
        }
      }
    }
    const maxSeries = firstPositive(params, MAX_SERIES_KEYS);
    const maxSeriesOut = Number.isFinite(maxSeries) ? round(maxSeries, 2) : null;

    const solarV = readVoltage(params, VOLTAGE_KEYS);
    if (solarV.invalid) {
      invalidError = 'Enter a system / PV voltage greater than 0 V (voltage must be a positive number).';
    } else if (Number.isFinite(solarV.value)) {
      voltage = solarV.value;
    }

    if (invalidError) {
      /* explicit invalid voltage — fall through to the structured invalid response */
    } else if (modeType === 'amps') {
      /* PV source circuit: fuse = Isc × 1.25 × 1.25 = 1.56 × Isc */
      continuous = true;
      loadAmps = val;
      safetyFactor = 1.56;
      minFuseAmps = val * 1.56;
      const fuse = nextStandardFuse(minFuseAmps);
      if (!Number.isFinite(voltage)) voltage = 12;
      wireVoltage = voltage;
      let exceeds = false;
      if (Number.isFinite(maxSeries) && fuse > maxSeries + 1e-9) {
        exceeds = true;
        forceDanger = true;
        warnings.push(`DANGER: Recommended ${fuse} A fuse exceeds the module maximum series fuse rating (${nf(maxSeries, 2)} A) — reduce the number of parallel strings or use a smaller fuse.`);
      } else if (Number.isFinite(maxSeries)) {
        notes.push(`Recommended fuse is within the module maximum series fuse rating (${nf(maxSeries, 2)} A).`);
      }
      rule = 'NEC 690.8(A)(1) — Isc × 1.25 × 1.25 = 156% of PV short-circuit current';
      formula = `Isc ${nf(val, 2)} A × 1.25 × 1.25 = ${nf(minFuseAmps, 2)} A → next standard gPV fuse ${fuse} A`;
      notes.push('NEC 690.8: PV source-circuit current = Isc × 125% × 125% (156%). Use a gPV fuse rated at least the string open-circuit voltage (1,000 V or 1,500 V DC) and not above the module maximum series fuse rating.');
      extra = {
        inputType: 'amps', subMode: 'pv-source', iscAmps: round(val, 2), maxSeriesFuse: maxSeriesOut, exceedsMaxSeriesFuse: exceeds,
        currentType: 'dc', phase: 'dc', voltage: round(voltage, 2), continuous: true,
      };
    } else if (modeType) {
      /* MPPT-to-battery output circuit: fuse = 125% of continuous output current */
      if (!Number.isFinite(voltage)) voltage = 12;
      const effRaw = normFactor(firstPositive(params, EFF_KEYS));
      const eff = Number.isFinite(effRaw) ? effRaw : 1;
      const W = modeType === 'watts' ? val : modeType === 'kw' ? val * 1000 : val * HP_TO_WATTS;
      const sf = continuous ? 1.25 : 1.0;
      loadAmps = W / (voltage * eff);
      safetyFactor = sf;
      minFuseAmps = loadAmps * sf;
      const fuse = nextStandardFuse(minFuseAmps);
      wireVoltage = voltage;
      let exceeds = false;
      if (Number.isFinite(maxSeries) && fuse > maxSeries + 1e-9) {
        exceeds = true;
        forceDanger = true;
        warnings.push(`DANGER: Recommended ${fuse} A fuse exceeds the module maximum series fuse rating (${nf(maxSeries, 2)} A) — verify the controller output current limit and fuse rating.`);
      }
      rule = continuous
        ? 'NEC 690.8(B) — 125% of continuous MPPT-to-battery output current'
        : 'NEC 690.8(B) — 100% of non-continuous MPPT output current';
      formula = `I = ${nf(W, 2)} W ÷ (${nf(voltage, 2)} V × ${nf(eff, 3)}) = ${nf(loadAmps, 2)} A → × ${sf} = ${nf(minFuseAmps, 2)} A → next standard fuse ${fuse} A`;
      notes.push('MPPT-to-battery output circuit: size the fuse for at least 125% of the controller maximum continuous output current (NEC 690.8(B)); the controller manual may specify a lower maximum.');
      if (!continuous) notes.push('Non-continuous setting: 100% factor used; most MPPT output circuits are continuous-duty and require 125%.');
      extra = {
        inputType: modeType, subMode: 'mppt-output', iscAmps: null, maxSeriesFuse: maxSeriesOut, exceedsMaxSeriesFuse: exceeds,
        currentType: 'dc', phase: 'dc', voltage: round(voltage, 2), efficiency: eff, continuous: !!continuous, loadWatts: round(W, 2),
      };
    } else {
      invalidError = 'Enter a PV string Isc (amps) or an MPPT output power/current.';
    }
  }

  /* ---------------------------------------------------------------- */
  /* Motor branch circuit (NEC Table 430.52)                           */
  /* ---------------------------------------------------------------- */
  else if (mode === 'motor') {
    const typed = resolveTypedValue(params, ['hp', 'amps']);
    let hpVal = NaN;
    let flaVal = NaN;
    let source = null;
    if (typed.type === 'hp') { hpVal = typed.value; source = 'hp'; }
    else if (typed.type === 'amps') { flaVal = typed.value; source = 'fla'; }
    else {
      flaVal = firstPositive(params, FLA_KEYS);
      if (Number.isFinite(flaVal)) source = 'fla';
      else {
        hpVal = firstPositive(params, HP_KEYS);
        if (Number.isFinite(hpVal)) source = 'hp';
      }
    }

    let ph3;
    if (phaseRaw === 'ac3') ph3 = true;
    else if (phaseRaw === 'ac1') ph3 = false;
    else {
      const v0 = firstPositive(params, VOLTAGE_KEYS);
      ph3 = Number.isFinite(v0) && [200, 208, 460, 480, 575, 600].some((x) => Math.abs(v0 - x) <= x * 0.05);
    }
    isThreePhase = ph3;
    phaseOut = ph3 ? 'ac3' : 'ac1';
    const motorV = readVoltage(params, VOLTAGE_KEYS);
    if (motorV.invalid) {
      invalidError = 'Enter a motor voltage greater than 0 V (voltage must be a positive number).';
    } else if (Number.isFinite(motorV.value)) {
      voltage = motorV.value;
    } else if (!Number.isFinite(voltage)) {
      voltage = ph3 ? 460 : 230;
    }

    const prot = resolveProtectionType(params);
    const mult = prot === 'dual-element' ? 1.75 : 3.0;

    let fla = NaN;
    let flaSource = '';
    if (source === 'fla') { fla = flaVal; flaSource = 'Entered FLA (nameplate / measured)'; }
    else if (source === 'hp') {
      const r = lookupMotorFla(ph3 ? 3 : 1, voltage, hpVal);
      fla = r.fla;
      flaSource = r.source;
    }

    if (!invalidError && Number.isFinite(fla) && fla > 0 && voltage > 0) {
      loadAmps = fla;
      safetyFactor = mult;
      minFuseAmps = fla * mult;
      const fuse = nextStandardFuse(minFuseAmps);
      rule = `NEC Table 430.52 — ${nf(mult * 100, 0)}% of motor FLA for a ${prot === 'dual-element' ? 'dual-element (time-delay)' : 'non-time-delay'} fuse, next standard size up`;
      formula = `FLA ${nf(fla, 2)} A × ${mult.toFixed(2)} = ${nf(minFuseAmps, 2)} A → next standard fuse ${fuse} A`;
      const cap = prot === 'dual-element' ? 2.25 : 4.0;
      if (fuse > fla * cap + 1e-9) {
        notes.push(`Next standard size (${fuse} A) exceeds the NEC 430.52(C)(1) Exception 1 cap of ${nf(cap * 100, 0)}% of FLA (${nf(fla * cap, 2)} A); the next lower standard fuse or engineering supervision may be required.`);
      }
      notes.push('NEC 430.52(C)(1) permits rounding up to the next standard fuse size (Exception 1 caps: 225% dual-element, 400% non-time-delay). Motor overload protection is separate (NEC 430.32).');
      notes.push('Motor branch-circuit protection follows NEC 430.52 rather than the NEC 240.4(D) small-conductor caps; conductor ampacity is verified separately at 125% of FLA (NEC 430.22).');
      wireVoltage = voltage;
      extra = {
        inputType: source === 'hp' ? 'hp' : 'amps',
        hp: Number.isFinite(hpVal) ? round(hpVal, 3) : null,
        flaAmps: round(fla, 2),
        flaSource,
        phase: phaseOut,
        voltage: round(voltage, 2),
        protectionType: prot,
        multiplier: mult,
        currentType: 'ac',
        continuous: false,
      };
    } else if (!invalidError) {
      invalidError = 'Enter motor horsepower (HP) or full-load amps (FLA).';
    }
  }

  /* ---------------------------------------------------------------- */
  /* Transformer (NEC Table 450.3(B))                                  */
  /* ---------------------------------------------------------------- */
  else if (mode === 'transformer') {
    const typed = resolveTypedValue(params, ['kva', 'va']);
    let kva = NaN;
    if (typed.type === 'kva') kva = typed.value;
    else if (typed.type === 'va') kva = typed.value / 1000;
    if (!Number.isFinite(kva)) kva = firstPositive(params, KVA_KEYS);
    if (!Number.isFinite(kva)) {
      const loose = toNum(params.value);
      if (Number.isFinite(loose) && loose > 0) kva = loose;
    }

    let ph3;
    if (phaseRaw === 'ac3') ph3 = true;
    else if (phaseRaw === 'ac1') ph3 = false;
    else {
      const v0 = firstPositive(params, VOLTAGE_KEYS);
      ph3 = Number.isFinite(v0) && [200, 208, 460, 480, 575, 600].some((x) => Math.abs(v0 - x) <= x * 0.05);
    }
    isThreePhase = ph3;
    phaseOut = ph3 ? 'ac3' : 'ac1';

    const vpIn = readVoltage(params, PRIMARY_V_KEYS);
    let vp = vpIn.value;
    if (vpIn.invalid) vp = NaN;
    else if (!Number.isFinite(vp)) vp = ph3 ? 480 : 240;
    const vs = firstPositive(params, SECONDARY_V_KEYS);
    const hasVs = Number.isFinite(vs) && vs > 0;
    const wantSec = toBool(params.secondaryProtection ?? params.protectSecondary ?? params.hasSecondaryProtection ?? params.secondaryFuse, false);

    if (!(kva > 0)) invalidError = 'Enter the transformer kVA rating.';
    else if (vpIn.invalid) invalidError = 'Enter a transformer primary voltage greater than 0 V (voltage must be a positive number).';
    else if (!(vp > 0)) invalidError = 'Enter the transformer primary voltage.';
    else {
      const f3 = ph3 ? SQRT3 : 1;
      const ipri = (kva * 1000) / (f3 * vp);
      const isec = hasVs ? (kva * 1000) / (f3 * vs) : null;
      const withSec = wantSec && isec != null;
      if (wantSec && isec == null) {
        forceCaution = true;
        warnings.push('CAUTION: Secondary protection was selected but no secondary voltage was entered — primary-only protection (NEC 450.3(B)) is applied.');
      }
      const pm = withSec ? (ipri < 2 ? 3.0 : 2.5) : (ipri < 2 ? 3.0 : ipri < 9 ? 1.67 : 1.25);
      const sm = withSec ? (isec < 9 ? 1.67 : 1.25) : null;
      loadAmps = ipri;
      safetyFactor = pm;
      minFuseAmps = ipri * pm;
      const fuse = transformerFuse(ipri, pm);
      const secFuse = withSec ? transformerFuse(isec, sm) : null;
      fuseOverride = fuse;
      const band = ipri < 2 ? '<2 A' : ipri < 9 ? '2–9 A' : '≥9 A';

      rule = withSec
        ? `NEC Table 450.3(B) — primary + secondary protection: primary at ${nf(pm * 100, 0)}% (${band}), secondary at ${nf(sm * 100, 0)}%`
        : `NEC Table 450.3(B) — primary-only protection: ${nf(pm * 100, 0)}% of primary current (${band})`;
      formula = `Ipri = ${nf(kva, 2)} kVA × 1000 ÷ (${ph3 ? '√3 × ' : ''}${nf(vp, 0)} V) = ${nf(ipri, 2)} A → × ${nf(pm, 2)} = ${nf(ipri * pm, 2)} A → ${fuse} A primary fuse`
        + (withSec ? `; Isec = ${nf(isec, 2)} A → × ${nf(sm, 2)} = ${nf(isec * sm, 2)} A → ${secFuse} A secondary fuse` : '');
      notes.push('NEC Table 450.3(B): 125% values may round up to the next standard rating (Note 1 / 240.6(A)); 167%, 250% and 300% are maximum ceilings, so the largest standard fuse at or below the limit is used. Verify conductor protection per NEC 240.21(C) and 240.4(F).');
      wireVoltage = vp;
      extra = {
        inputType: 'kva', kVA: round(kva, 2), phase: phaseOut,
        primaryVoltage: round(vp, 2), secondaryVoltage: hasVs ? round(vs, 2) : null,
        primaryCurrent: round(ipri, 2), secondaryCurrent: isec != null ? round(isec, 2) : null,
        primaryMultiplier: pm, secondaryMultiplier: sm,
        primaryFuse: fuse, secondaryFuse: secFuse, secondaryProtection: withSec,
        secondaryLimitAmps: withSec ? round(isec * sm, 2) : null,
        currentType: 'ac', continuous: false,
      };
    }
  }

  /* ---------------------------------------------------------------- */
  /* Car audio amplifier                                               */
  /* ---------------------------------------------------------------- */
  else if (mode === 'amplifier') {
    phaseOut = 'dc';
    const typed = resolveTypedValue(params, ['watts', 'kw', 'amps']);
    let rmsW = NaN;
    let rmsI = NaN;
    let source = null;
    if (typed.type === 'watts') { rmsW = typed.value; source = 'watts'; }
    else if (typed.type === 'kw') { rmsW = typed.value * 1000; source = 'watts'; }
    else if (typed.type === 'amps') { rmsI = typed.value; source = 'amps'; }
    else {
      rmsW = firstPositive(params, AMP_WATTS_KEYS);
      if (Number.isFinite(rmsW)) source = 'watts';
      else {
        rmsI = firstPositive(params, AMPS_KEYS);
        if (Number.isFinite(rmsI)) source = 'amps';
      }
    }
    const ampV = readVoltage(params, VOLTAGE_KEYS);
    if (ampV.invalid) {
      invalidError = 'Enter a charging voltage greater than 0 V (13.8 V typical).';
    } else if (Number.isFinite(ampV.value)) {
      voltage = ampV.value;
    } else if (!Number.isFinite(voltage)) {
      voltage = 13.8;
    }

    const effRaw = normFactor(firstPositive(params, EFF_KEYS));
    const clsRaw = params.ampClass ?? params.amplifierClass ?? params.class ?? params.ampType;
    let ampClass;
    if (clsRaw !== undefined && clsRaw !== null && String(clsRaw).trim() !== '') {
      ampClass = /ab|a\/b|class\s*ab/i.test(String(clsRaw)) ? 'AB' : 'D';
    } else {
      ampClass = Number.isFinite(effRaw) && effRaw <= 0.65 ? 'AB' : 'D';
    }
    const eff = Number.isFinite(effRaw) ? effRaw : (ampClass === 'AB' ? 0.55 : 0.82);

    if (invalidError) {
      /* explicit invalid voltage — fall through to the structured invalid response */
    } else if (!(rmsW > 0) && !(rmsI > 0)) invalidError = 'Enter the amplifier RMS output power in watts.';
    else if (!(voltage > 0)) invalidError = 'Enter the charging voltage (13.8 V typical).';
    else {
      const I = Number.isFinite(rmsI) ? rmsI : (rmsW / eff) / voltage;
      if (!(rmsW > 0)) rmsW = I * voltage * eff;
      loadAmps = I;
      safetyFactor = 1.25;
      minFuseAmps = I * 1.25;
      const fuse = nextStandardFuse(minFuseAmps);
      const musicLow = nextStandardFuse(I * 0.5 * 1.25);
      const musicHigh = nextStandardFuse(I * 0.8 * 1.25);

      rule = 'Car-audio RMS current draw × 125% (continuous-rated fuse); music/peak range at 50–80% of RMS current × 125%';
      formula = `I = (${nf(rmsW, 0)} W ÷ ${nf(eff, 2)}) ÷ ${nf(voltage, 1)} V = ${nf(I, 2)} A → × 1.25 = ${nf(minFuseAmps, 2)} A → ${fuse} A continuous fuse; music/peak ${musicLow}–${musicHigh} A`;
      notes.push('Class D amplifiers run about 82–85% efficient; Class AB about 50–60%. The continuous fuse covers full-power sine or competition use; the lower music range suits normal program material. Never exceed the amplifier manufacturer\'s maximum fuse rating.');
      wireVoltage = voltage;
      extra = {
        inputType: source === 'amps' ? 'amps' : 'watts',
        rmsWatts: round(rmsW, 2), ampClass, efficiency: round(eff, 3), supplyVoltage: round(voltage, 2),
        continuousFuse: fuse,
        musicFuseRange: [musicLow, musicHigh], musicFuseLow: musicLow, musicFuseHigh: musicHigh,
        musicCurrentLow: round(I * 0.5, 2), musicCurrentHigh: round(I * 0.8, 2),
        loadWatts: round(rmsW, 2), currentType: 'dc', phase: 'dc', voltage: round(voltage, 2), continuous: true,
      };
    }
  }

  /* ---------------------------------------------------------------- */
  /* UK plug fuse (BS 1362)                                            */
  /* ---------------------------------------------------------------- */
  else if (mode === 'uk-plug') {
    phaseOut = 'ac1';
    doWireCheck = false;
    const typed = resolveTypedValue(params, ['watts', 'amps']);
    let wattsVal = NaN;
    let ampsVal = NaN;
    let source = null;
    if (typed.type === 'watts') { wattsVal = typed.value; source = 'watts'; }
    else if (typed.type === 'amps') { ampsVal = typed.value; source = 'amps'; }
    else {
      wattsVal = firstPositive(params, UK_WATTS_KEYS);
      if (Number.isFinite(wattsVal)) source = 'watts';
      else {
        ampsVal = firstPositive(params, AMPS_KEYS);
        if (Number.isFinite(ampsVal)) source = 'amps';
      }
    }
    if (Number.isFinite(wattsVal)) ampsVal = wattsVal / 230;
    else if (Number.isFinite(ampsVal)) wattsVal = ampsVal * 230;

    if (!(ampsVal > 0)) {
      invalidError = 'Enter the appliance power rating in watts (or its current in amps).';
    } else {
      loadAmps = ampsVal;
      continuous = false;
      safetyFactor = 1;

      let rating, color, hex, alternate = null;
      if (wattsVal <= 700 + 1e-9) { rating = 3; color = 'Red'; hex = '#dc2626'; }
      else if (wattsVal <= 1150 + 1e-9) {
        rating = 5; color = 'Black'; hex = '#111827';
        alternate = {
          rating: 13, color: 'Brown', colorHex: '#92400e',
          note: '13 A (Brown) is also acceptable under UK Electrical Safety First guidance for appliances over 700 W; use 5 A only where the manufacturer specifies it.',
        };
      } else { rating = 13; color = 'Brown'; hex = '#92400e'; }

      const exceeds = wattsVal > 3000 + 1e-9;
      if (exceeds) {
        forceDanger = true;
        warnings.push('DANGER: Exceeds 13A UK BS 1363 plug limit — requires dedicated spur/circuit!');
        notes.push(`${nf(wattsVal, 0)} W ÷ 230 V = ${nf(ampsVal, 2)} A exceeds the 13 A BS 1363 plug maximum. Hard-wire the appliance to a dedicated circuit protected by a suitably rated MCB/RCD.`);
      }

      fuseOverride = rating;
      minFuseAmps = rating;
      ukFuse = { rating, color, colorHex: hex, label: `${rating} A (${color})`, alternate };
      rule = 'BS 1362 / BS 1363 — 3 A (Red) ≤ 700 W; 5 A (Black) 701–1150 W; 13 A (Brown) 1151–3000 W';
      formula = `${nf(wattsVal, 0)} W ÷ 230 V = ${nf(ampsVal, 2)} A → BS 1362 fuse ${rating} A (${color})${alternate ? ' (or 13 A Brown per manufacturer / UK ESF)' : ''}`;
      notes.push('The plug fuse protects the flexible cord and plug, not the fixed wiring. Fit the fuse specified by the appliance manufacturer; the consumer-unit MCB protects the circuit.');
      extra = {
        inputType: source, applianceWatts: round(wattsVal, 2), voltage: 230, ukFuse, exceedsPlugLimit: exceeds,
        currentType: 'ac', phase: 'ac1', continuous: false, loadWatts: round(wattsVal, 2),
      };
    }
  }

  /* ---------------------------------------------------------------- */
  /* Invalid input -> structured, non-throwing response                */
  /* ---------------------------------------------------------------- */
  if (invalidError) {
    return {
      valid: false, error: invalidError, mode,
      loadAmps: 0, minFuseAmps: 0, safetyFactor: null, continuous: false,
      recommendedFuse: null, recommendedFuseLabel: null, isStandardSize: false,
      fuseFamily: null, fuseFamilyDescription: null, fuseType: null, fuseRecommendation: null,
      bladeColor: null, bladeColorHex: null, colorName: null, colorHex: null,
      rule: '', formula: '', warnings: [], notes: [],
      wireChecked: false, wireAuto: null, wireGauge: null, wireLabel: null, wireMm2: null,
      wireAmpacity: null, wireMaxFuse: null, wireAmpacityStandard: null, wireOhmsPer1000ft: null,
      recommendedWireAwg: null, recommendedWireGauge: null, recommendedWireLabel: null, minWireGauge: null,
      recommendedWireAmpacity: null, recommendedWireVoltageDropVolts: null, recommendedWireVoltageDropPct: null,
      wireLengthFt: null, wireLengthProvided: false, voltageDropVolts: null, voltageDropPct: null,
      voltageDropLimitPct: VOLT_DROP_LIMIT, selectedWireMeetsDrop: null, wireMeetsRequirements: null,
      safetyStatus: null, safetyMessage: invalidError,
    };
  }

  /* ---------------------------------------------------------------- */
  /* Finalise: fuse, family, wire check, safety status                  */
  /* ---------------------------------------------------------------- */
  const fuse = fuseOverride != null ? fuseOverride : nextStandardFuse(minFuseAmps, fuseSelectionLadder || STANDARD_FUSES);
  const isStandardSize = fuseOverride != null ? true : fuse <= 600;

  if (fuseOverride == null && fuse > 600) {
    forceCaution = true;
    warnings.push(`CAUTION: Required fuse (${nf(minFuseAmps, 2)} A) exceeds the largest standard size (600 A) — ${fuse} A is rounded up; use parallel listed devices or an engineered circuit breaker.`);
  }

  const family = recommendFuseFamily({
    mode, phase: phaseOut, fuse, voltage: wireVoltage, preference,
    protectionType: extra.protectionType, ukFuse,
  });
  let fuseType;
  if (mode === 'uk-plug' && ukFuse) fuseType = `BS 1362 UK Plug Fuse — ${ukFuse.rating} A (${ukFuse.color})`;
  else if (family.colorName) fuseType = `${family.family} — ${family.colorName}`;
  else fuseType = family.family;
  for (const n of family.notes) if (!notes.includes(n)) notes.push(n);

  /* NEC 240.4(D) applies only to AC branch-circuit building wiring. */
  const isAcBranchCircuit = ['general', 'wire', 'three-phase'].includes(mode)
    && (phaseOut === 'ac1' || phaseOut === 'ac3');
  if (isAcBranchCircuit) {
    notes.push('NEC 240.4(D) small-conductor limits enforced for AC branch circuits: 14 AWG copper max 15 A, 12 AWG max 20 A and 10 AWG max 30 A overcurrent protection (16 AWG 10 A / 18 AWG 7 A), even where the 75 °C ampacity column is higher.');
  } else if (['dc', 'marine', 'blade', 'amplifier', 'solar'].includes(mode)) {
    notes.push('DC, marine and automotive circuits use ABYC E-11 / chassis ampacity rules, not the NEC 240.4(D) AC branch-circuit small-conductor caps.');
  }

  let status = forceDanger ? 'danger' : forceCaution ? 'caution' : 'safe';
  let wireFields = {
    wireChecked: false, wireAuto: null, wireGauge: null, wireLabel: null, wireMm2: null,
    wireAmpacity: null, wireMaxFuse: null, wireAmpacityStandard: null, wireOhmsPer1000ft: null,
    recommendedWireAwg: null, recommendedWireGauge: null, recommendedWireLabel: null, minWireGauge: null,
    recommendedWireAmpacity: null, recommendedWireVoltageDropVolts: null, recommendedWireVoltageDropPct: null,
    wireLengthFt: null, wireLengthProvided: false, voltageDropVolts: null, voltageDropPct: null,
    voltageDropLimitPct: VOLT_DROP_LIMIT, selectedWireMeetsDrop: null, wireMeetsRequirements: null,
  };
  let sel = null;

  if (doWireCheck && wireVoltage > 0) {
    const std = standardOverride || 'chassis75';
    const standardLabel = std === 'marine105' ? 'ABYC E-11 105°C' : 'NEC 310.16 75°C';

    const rawLen = params.wireLengthFt ?? params.wireLength ?? params.lengthFt ?? params.lengthFeet
      ?? params.runLengthFt ?? params.cableLengthFt ?? params.wireRunFt ?? params.runLength ?? params.length;
    let lengthFt = toNum(rawLen);
    if (!Number.isFinite(lengthFt) || lengthFt < 0) {
      const m = toNum(params.wireLengthM ?? params.lengthM ?? params.runLengthM);
      lengthFt = Number.isFinite(m) && m > 0 ? m * 3.28084 : 0;
    }
    if (!Number.isFinite(lengthFt) || lengthFt < 0) lengthFt = 0;

    const rec = pickAutoWire({
      fuse, load: loadAmps, lengthFt, voltage: wireVoltage, isThreePhase, standard: std,
      enforceNecCaps: isAcBranchCircuit,
    });
    const rawAwg = params.wireAwg ?? params.wireGauge ?? params.awg ?? params.conductorAwg ?? params.wireSize;
    const selLabel = normalizeAwg(rawAwg);
    const isAuto = selLabel == null;
    const selRow = isAuto ? rec.row : AWG_TABLE.find((r) => r.awg === selLabel) || rec.row;
    const selAmp = getAmpacity(selRow, std);
    const selMaxFuse = effectiveAmpacity(selRow, std, isAcBranchCircuit);
    const sd = dropFor(selRow, loadAmps, lengthFt, wireVoltage, isThreePhase);
    sel = {
      row: selRow, ampacity: selAmp, maxFuse: selMaxFuse, volts: sd.volts, pct: sd.pct, lengthFt, auto: isAuto,
      meetsAmpacity: selMaxFuse + 1e-9 >= fuse,
      meetsDrop: sd.pct <= VOLT_DROP_LIMIT + 1e-9,
    };

    /* Safety warnings (most severe first) */
    if (!sel.meetsAmpacity) {
      status = 'danger';
      const cappedById = sel.maxFuse + 1e-9 < sel.ampacity;
      if (rec.meetsAmpacity) {
        if (cappedById) {
          warnings.unshift(`DANGER: Fuse (${fuse} A) exceeds the ${sel.row.awg} AWG NEC 240.4(D) small-conductor limit (${sel.maxFuse} A) — upgrade wire to at least ${rec.row.awg} AWG!`);
        } else {
          warnings.unshift(`DANGER: Fuse (${fuse} A) exceeds wire ampacity (${sel.ampacity} A for ${sel.row.awg} AWG) — upgrade wire to at least ${rec.row.awg} AWG!`);
        }
      } else {
        warnings.unshift(`DANGER: Fuse (${fuse} A) exceeds the ampacity of even 4/0 AWG (${sel.ampacity} A) — use parallel conductors, a listed breaker/busbar assembly, or a higher system voltage!`);
      }
    }
    const canUpsize = rec.row.awg !== sel.row.awg;
    if (sel.pct > VOLT_DROP_DANGER + 1e-9) {
      status = 'danger';
      warnings.push(`DANGER: Voltage drop ${nf(sel.pct, 2)}% (${nf(sel.volts, 2)} V) exceeds 10% — ${canUpsize ? `upsize the wire to ${rec.row.awg} AWG` : 'use parallel conductors, a higher system voltage, or shorten the run'}.`);
    } else if (sel.pct > VOLT_DROP_LIMIT + 1e-9) {
      if (status !== 'danger') status = 'caution';
      warnings.push(`CAUTION: Voltage drop ${nf(sel.pct, 2)}% (${nf(sel.volts, 2)} V) exceeds the 3% recommended limit — ${canUpsize ? `increase wire size to ${rec.row.awg} AWG` : 'use parallel conductors, a higher system voltage, or shorten the run'}.`);
    }

    wireFields = {
      wireChecked: true,
      wireAuto: isAuto,
      wireGauge: sel.row.awg,
      wireLabel: `${sel.row.awg} AWG (${sel.row.mm2} mm²)`,
      wireMm2: sel.row.mm2,
      wireAmpacity: sel.ampacity,
      wireMaxFuse: sel.maxFuse,
      wireAmpacityStandard: standardLabel,
      wireOhmsPer1000ft: sel.row.ohmsPer1000ft,
      recommendedWireAwg: rec.row.awg,
      recommendedWireGauge: `${rec.row.awg} AWG`,
      recommendedWireLabel: `${rec.row.awg} AWG (${rec.row.mm2} mm²)`,
      minWireGauge: `${rec.row.awg} AWG`,
      recommendedWireAmpacity: rec.ampacity,
      recommendedWireVoltageDropVolts: round(rec.volts, 2),
      recommendedWireVoltageDropPct: round(rec.pct, 2),
      wireLengthFt: round(lengthFt, 2),
      wireLengthProvided: lengthFt > 0,
      voltageDropVolts: round(sel.volts, 2),
      voltageDropPct: round(sel.pct, 2),
      voltageDropLimitPct: VOLT_DROP_LIMIT,
      selectedWireMeetsDrop: sel.meetsDrop,
      wireMeetsRequirements: sel.meetsAmpacity && sel.meetsDrop,
    };
  }

  /* Human-readable status line */
  const selCappedById = sel ? sel.maxFuse + 1e-9 < sel.ampacity : false;
  const selLimitLabel = sel
    ? (selCappedById ? `NEC 240.4(D) limit (${sel.maxFuse} A)` : `ampacity (${sel.ampacity} A)`)
    : '';
  let safetyMessage;
  if (status === 'danger') {
    if (sel && !sel.meetsAmpacity) {
      safetyMessage = selCappedById
        ? `Fuse (${fuse} A) exceeds ${sel.row.awg} AWG NEC 240.4(D) small-conductor limit (${sel.maxFuse} A).`
        : `Fuse (${fuse} A) exceeds ${sel.row.awg} AWG wire ampacity (${sel.ampacity} A).`;
    }
    else if (sel && sel.pct > VOLT_DROP_DANGER) safetyMessage = `Voltage drop ${nf(sel.pct, 2)}% exceeds 10%.`;
    else if (extra.exceedsMaxSeriesFuse) safetyMessage = `Fuse (${fuse} A) exceeds the module maximum series fuse (${nf(extra.maxSeriesFuse, 2)} A).`;
    else if (extra.exceedsPlugLimit) safetyMessage = 'Exceeds the 13 A UK BS 1363 plug limit — a dedicated circuit is required.';
    else safetyMessage = 'Danger — review the warnings below.';
  } else if (status === 'caution') {
    if (sel && sel.pct > VOLT_DROP_LIMIT) safetyMessage = `Voltage drop ${nf(sel.pct, 2)}% is above the 3% recommended limit.`;
    else safetyMessage = 'Caution — review the warnings below.';
  } else if (mode === 'uk-plug' && ukFuse) {
    safetyMessage = `${nf(extra.applianceWatts, 0)} W ÷ 230 V = ${nf(loadAmps, 2)} A — fit a ${ukFuse.rating} A (${ukFuse.color}) BS 1362 fuse.`;
  } else if (sel) {
    safetyMessage = sel.lengthFt > 0
      ? `Safe: ${fuse} A fuse ≤ ${sel.row.awg} AWG ${selLimitLabel} and voltage drop ${nf(sel.pct, 2)}% ≤ 3%.`
      : `Safe: ${fuse} A fuse ≤ ${sel.row.awg} AWG ${selLimitLabel}. Enter a run length to include voltage drop.`;
  } else {
    safetyMessage = 'Safe — within the rules applied.';
  }

  return {
    valid: true,
    mode,
    ...extra,
    loadAmps: round(loadAmps, 2),
    minFuseAmps: round(minFuseAmps, 2),
    safetyFactor: round(safetyFactor, 4),
    continuous: !!continuous,
    recommendedFuse: fuse,
    recommendedFuseLabel: `${fuse} A`,
    isStandardSize,
    fuseFamily: family.family,
    fuseFamilyDescription: family.description,
    fuseType,
    fuseRecommendation: family,
    bladeColor: family.colorName,
    bladeColorHex: family.colorHex,
    colorName: family.colorName,
    colorHex: family.colorHex,
    rule,
    formula,
    ...wireFields,
    warnings,
    notes,
    safetyStatus: status,
    safetyMessage,
  };
}

export default calculateFuse;
