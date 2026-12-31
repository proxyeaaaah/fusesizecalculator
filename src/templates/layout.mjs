/**
 * FuseSizeCalculator.com — HTML layout, JSON-LD SEO templates and calculator markup.
 * Used by build.mjs at build time. The client-side counterpart for live updates lives in src/js/app.js.
 */

import {
  SITE, HEADER_NAV, FOOTER_GROUPS, canonicalUrl, relativeHref,
} from '../data/site-config.mjs';
import {
  calculateFuse, AWG_TABLE,
} from '../js/calculator-engine.js';

/* ================================================================== */
/* Escaping & formatting                                              */
/* ================================================================== */

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function plain(value) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function fx(n, dp = 2) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  const f = 10 ** dp;
  return String(Math.round((v + Number.EPSILON) * f) / f);
}

const CATEGORY_LABELS = {
  dc: 'DC & Battery Power',
  auto: 'Automotive & 12V Accessories',
  ac: 'AC, Motor & Industrial',
  reference: 'Charts & Guides',
  legal: 'About & Legal',
};

export function categoryLabel(category) {
  return CATEGORY_LABELS[category] || 'Fuse & Wire Calculators';
}

/* ================================================================== */
/* Small client-mirrored helpers (form schema)                        */
/* ================================================================== */

const AWG_LABELS = AWG_TABLE.map((r) => r.awg);

function normalizeAwgValue(v) {
  if (v === undefined || v === null) return 'auto';
  let s = String(v).trim().toLowerCase().replace(/\s+/g, '');
  if (!s || s === 'auto' || s === 'none' || s === 'default') return 'auto';
  s = s.replace(/awg|gauge/g, '').replace(/["']/g, '');
  const slash = { '0000': '4/0', '4/0': '4/0', '000': '3/0', '3/0': '3/0', '00': '2/0', '2/0': '2/0', '0': '1/0', '1/0': '1/0' };
  if (slash[s]) return slash[s];
  const num = s.replace(/^0+(?=\d)/, '');
  return AWG_LABELS.includes(num) ? num : 'auto';
}

function inputTypeOptions(mode) {
  switch (mode) {
    case 'solar':
      return [
        { value: 'amps', label: 'PV string Isc (A)' },
        { value: 'watts', label: 'MPPT output (W)' },
        { value: 'kw', label: 'MPPT output (kW)' },
        { value: 'hp', label: 'MPPT output (hp)' },
      ];
    case 'motor':
      return [
        { value: 'hp', label: 'Horsepower (hp)' },
        { value: 'amps', label: 'FLA / FLC (amps)' },
      ];
    case 'transformer':
      return [{ value: 'kva', label: 'kVA rating' }];
    case 'amplifier':
      return [{ value: 'watts', label: 'Watts (RMS output)' }];
    case 'uk-plug':
      return [
        { value: 'watts', label: 'Watts (W)' },
        { value: 'amps', label: 'Amps (A)' },
      ];
    case 'three-phase':
      return [
        { value: 'kw', label: 'Kilowatts (kW)' },
        { value: 'watts', label: 'Watts (W)' },
        { value: 'amps', label: 'Amps (A)' },
        { value: 'hp', label: 'Horsepower (hp)' },
      ];
    default:
      return [
        { value: 'watts', label: 'Watts (W)' },
        { value: 'amps', label: 'Amps (A)' },
        { value: 'kw', label: 'Kilowatts (kW)' },
        { value: 'hp', label: 'Horsepower (hp)' },
      ];
  }
}

/** Label / unit / placeholder for the `value` input, per mode & inputType. */
function valueMeta(mode, inputType) {
  const t = inputType || 'watts';
  const base = {
    watts: { label: 'Power', unit: 'W', placeholder: 'e.g. 1500', step: 'any' },
    amps: { label: 'Current', unit: 'A', placeholder: 'e.g. 20', step: 'any' },
    kw: { label: 'Power', unit: 'kW', placeholder: 'e.g. 15', step: 'any' },
    hp: { label: 'Horsepower', unit: 'hp', placeholder: 'e.g. 5', step: '0.25' },
    kva: { label: 'Transformer rating', unit: 'kVA', placeholder: 'e.g. 15', step: 'any' },
  }[t] || { label: 'Value', unit: '', placeholder: '', step: 'any' };

  if (mode === 'solar') {
    if (t === 'amps') return { label: 'PV string Isc', unit: 'A', placeholder: 'e.g. 13', step: 'any' };
    return { ...base, label: 'MPPT output power' };
  }
  if (mode === 'motor') {
    if (t === 'hp') return { label: 'Motor horsepower', unit: 'hp', placeholder: 'e.g. 5', step: '0.25' };
    if (t === 'amps') return { label: 'Full-load current (FLA)', unit: 'A', placeholder: 'e.g. 28', step: 'any' };
  }
  if (mode === 'amplifier') {
    if (t === 'amps') return { label: 'RMS current draw', unit: 'A', placeholder: 'e.g. 85', step: 'any' };
    return { label: 'RMS output power', unit: 'W', placeholder: 'e.g. 1000', step: 'any' };
  }
  if (mode === 'uk-plug') {
    if (t === 'amps') return { label: 'Appliance current', unit: 'A', placeholder: 'e.g. 9.5', step: 'any' };
    return { label: 'Appliance power', unit: 'W', placeholder: 'e.g. 2200', step: 'any' };
  }
  if (mode === 'three-phase' && t === 'kw') return { label: 'Load power', unit: 'kW', placeholder: 'e.g. 15', step: 'any' };
  return base;
}

const PHASE_EQUIV = {
  dc: ['dc', 'battery', 'direct'],
  ac1: ['ac1', 'single', '1', '1ph', 'single-phase'],
  ac3: ['ac3', 'three', '3', '3ph', 'three-phase'],
};

function normPhaseTo(raw, options) {
  const allowed = options.map((o) => o.value);
  const s = String(raw ?? '').trim().toLowerCase();
  let group = null;
  if (!s) group = null;
  else if (s.includes('dc')) group = 'dc';
  else if (s === '3' || s.includes('3') || s.includes('three')) group = 'ac3';
  else if (s.includes('single') || s.includes('1')) group = 'ac1';
  if (!group) return allowed[0];
  const hit = (PHASE_EQUIV[group] || []).find((x) => allowed.includes(x));
  return hit || allowed[0];
}

function normProtection(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return 'dual-element';
  if (s.includes('non') || s.includes('ntd') || s.includes('instant') || s.includes('fast')) return 'non-time-delay';
  return 'dual-element';
}

function normFuseFamily(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s || s === 'auto' || s === 'recommended') return 'auto';
  if (s.includes('class') || s.includes('jlln')) return 'class-t';
  if (s.includes('gpv') || s === 'pv') return 'gpv';
  if (s.includes('blade') || s.includes('ato') || s.includes('atc') || s.includes('mini')) return 'blade';
  if (s.includes('anl') || s.includes('mega') || s.includes('midi') || s.includes('mrbf') || s.includes('ami')) return 'anl';
  if (s.includes('time') || s.includes('delay') || s.includes('dual') || s.includes('rk5') || s.includes('slow')) return 'time-delay';
  return 'auto';
}

function normInputType(raw, options) {
  const allowed = options.map((o) => o.value);
  let s = String(raw ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (s === 'watt' || s === 'w' || s === 'power') s = 'watts';
  if (s === 'amp' || s === 'a' || s === 'current' || s === 'fla' || s === 'flc') s = 'amps';
  if (s === 'kilowatts') s = 'kw';
  if (s === 'horsepower') s = 'hp';
  if (s === 'va') s = 'kva';
  return allowed.includes(s) ? s : allowed[0];
}

/* Field construction */
function numField(key, label, unit, opts = {}) {
  return { kind: 'number', key, aliases: [key], label, unit, step: 'any', min: '0', ...opts };
}
function selField(key, label, options, opts = {}) {
  return { kind: 'select', key, aliases: [key], label, options, ...opts };
}
function chkField(key, label, opts = {}) {
  return { kind: 'checkbox', key, aliases: [key], label, ...opts };
}
function hidField(key, value, opts = {}) {
  return { kind: 'hidden', key, aliases: [key], value, ...opts };
}

const WIRE_FIELDS = [
  selField('wireAwg', 'Wire gauge (AWG)', [
    { value: 'auto', label: 'Auto — size wire' },
    ...AWG_TABLE.map((r) => ({ value: r.awg, label: `${r.awg} AWG · ${r.mm2} mm²` })),
  ], { aliases: ['wireAwg', 'wireGauge', 'awg'], hint: '' }),
  numField('wireLengthFt', 'One-way wire length', 'ft', {
    aliases: ['wireLengthFt', 'wireLength', 'lengthFt', 'runLengthFt'], placeholder: 'e.g. 10', step: 'any',
  }),
];

const FUSE_FAMILY_OPTIONS = [
  { value: 'auto', label: 'Auto (best fit)' },
  { value: 'blade', label: 'Blade (ATO/ATC)' },
  { value: 'anl', label: 'ANL / MEGA' },
  { value: 'class-t', label: 'Class-T (48 V)' },
  { value: 'time-delay', label: 'Time-delay' },
];

/**
 * Raw form schema per calculator mode. Fields use canonical `key`s and aliases so the
 * generated inputs match whatever key names a page's defaults use.
 */
function schemaFor(mode) {
  const isDc = mode === 'dc' || mode === 'marine' || mode === 'blade';
  const isGeneral = mode === 'general' || mode === 'wire';

  if (isGeneral) {
    return [
      {
        title: 'Load',
        fields: [
          selField('inputType', 'Load input', inputTypeOptions(mode)),
          numField('value', 'Power', 'W', { metaKey: true }),
          numField('voltage', 'System voltage', 'V', { fallback: '120', placeholder: 'e.g. 120' }),
        ],
      },
      {
        title: 'Circuit & safety factor',
        fields: [
          selField('phase', 'Current type', [
            { value: 'dc', label: 'DC' },
            { value: 'single', label: 'AC single-phase' },
            { value: 'ac3', label: 'AC three-phase' },
          ], { fallback: 'dc' }),
          numField('powerFactor', 'Power factor (PF)', '', {
            aliases: ['powerFactor', 'pf'], fallback: '1', step: '0.01', min: '0.1', max: '1', placeholder: '1.0',
            showIf: 'phase:single ac3', title: '1.0 for resistive heaters; 0.8–0.95 for motors and electronics',
          }),
          numField('efficiency', 'Efficiency (η)', '', {
            aliases: ['efficiency', 'eff', 'eta'], fallback: '1', step: '0.01', min: '0.05', max: '1', placeholder: '1.0 = 100%',
            title: 'Use 1.0 for watts already measured at the load; 0.85–0.9 for inverters and motors',
          }),
          chkField('continuous', 'Continuous load (3+ hours) — apply 125%', { fallback: true }),
          selField('fuseFamily', 'Fuse family preference', FUSE_FAMILY_OPTIONS, { aliases: ['fuseFamily', 'family', 'fusePreference'], fallback: 'auto' }),
        ],
      },
      { title: 'Wire gauge & voltage drop', fields: WIRE_FIELDS },
    ];
  }

  if (isDc) {
    return [
      {
        title: 'Load',
        fields: [
          selField('inputType', 'Load input', inputTypeOptions(mode)),
          numField('value', 'Power', 'W', { metaKey: true }),
          numField('voltage', 'System voltage', 'V', { fallback: '12', placeholder: 'e.g. 12' }),
        ],
      },
      {
        title: 'Circuit & safety factor',
        fields: [
          hidField('phase', 'dc'),
          numField('efficiency', 'Efficiency (η)', '', {
            aliases: ['efficiency', 'eff', 'eta'], fallback: '1', step: '0.01', min: '0.05', max: '1', placeholder: '1.0 = 100%',
            title: 'Applies to watts / kW / hp inputs (e.g. 0.85–0.9 for an inverter). Ignored for direct amps.',
          }),
          chkField('continuous', 'Continuous load (3+ hours) — apply 125%', { fallback: true }),
          selField('fuseFamily', 'Fuse family preference', FUSE_FAMILY_OPTIONS, {
            aliases: ['fuseFamily', 'family', 'fusePreference'], fallback: mode === 'blade' ? 'blade' : 'auto',
          }),
        ],
      },
      { title: 'Wire gauge & voltage drop', fields: WIRE_FIELDS },
    ];
  }

  if (mode === 'three-phase') {
    return [
      {
        title: 'Load',
        fields: [
          selField('inputType', 'Load input', inputTypeOptions(mode)),
          numField('value', 'Load power', 'kW', { metaKey: true }),
          numField('voltage', 'Line-to-line voltage', 'V', { fallback: '480', placeholder: 'e.g. 480' }),
        ],
      },
      {
        title: 'Circuit & safety factor',
        fields: [
          hidField('phase', 'ac3'),
          numField('powerFactor', 'Power factor (PF)', '', {
            aliases: ['powerFactor', 'pf'], fallback: '0.85', step: '0.01', min: '0.1', max: '1', placeholder: 'e.g. 0.85',
            title: 'Typical: 0.85 for motors, 0.95–1.0 for resistive / VFD loads',
          }),
          numField('efficiency', 'Efficiency (η)', '', {
            aliases: ['efficiency', 'eff', 'eta'], fallback: '0.92', step: '0.01', min: '0.05', max: '1', placeholder: 'e.g. 0.92',
            title: 'Use 1.0 when kW already represents electrical input power',
          }),
          chkField('continuous', 'Continuous load (3+ hours) — apply 125%', { fallback: true }),
          hidField('fuseFamily', 'auto'),
        ],
      },
      { title: 'Wire gauge & voltage drop', fields: WIRE_FIELDS },
    ];
  }

  if (mode === 'solar') {
    return [
      {
        title: 'PV source or MPPT output',
        fields: [
          selField('inputType', 'Sizing input', inputTypeOptions(mode)),
          numField('value', 'PV string Isc', 'A', { metaKey: true }),
          numField('voltage', 'Voltage (string Vmp / battery)', 'V', { fallback: '12', placeholder: 'e.g. 400' }),
          numField('maxSeriesFuse', 'Module max series fuse (optional)', 'A', {
            aliases: ['maxSeriesFuse', 'seriesFuseRating', 'maxFuseRating'], placeholder: 'e.g. 20 (optional)',
            title: 'From the module datasheet — the recommended fuse must not exceed it',
          }),
        ],
      },
      {
        title: 'Circuit & safety factor',
        fields: [
          hidField('phase', 'dc'),
          numField('efficiency', 'Efficiency (η)', '', {
            aliases: ['efficiency', 'eff', 'eta'], fallback: '1', step: '0.01', min: '0.05', max: '1', placeholder: '1.0 = 100%',
            showIf: 'inputType:watts kw hp', title: 'Applies to MPPT output power only',
          }),
          chkField('continuous', 'Continuous load (3+ hours) — apply 125%', { fallback: true, showIf: 'inputType:watts kw hp' }),
          hidField('fuseFamily', 'gpv'),
        ],
      },
      { title: 'Wire gauge & voltage drop', fields: WIRE_FIELDS },
    ];
  }

  if (mode === 'motor') {
    return [
      {
        title: 'Motor',
        fields: [
          selField('inputType', 'Motor input', inputTypeOptions(mode)),
          numField('value', 'Motor horsepower', 'hp', { metaKey: true }),
          numField('voltage', 'Motor voltage', 'V', { fallback: '230', placeholder: 'e.g. 230' }),
          selField('phase', 'Motor phase', [
            { value: 'ac1', label: 'Single-phase (1φ)' },
            { value: 'ac3', label: 'Three-phase (3φ)' },
          ], { fallback: 'ac1' }),
        ],
      },
      {
        title: 'Circuit & protection',
        fields: [
          selField('protectionType', 'Fuse type (NEC 430.52)', [
            { value: 'dual-element', label: 'Dual-element (175%)' },
            { value: 'non-time-delay', label: 'Non-time-delay (300%)' },
          ], {
            aliases: ['protectionType', 'starterType', 'deviceType', 'motorProtection', 'fuseCharacteristic'], fallback: 'dual-element',
            hint: 'FLA comes from NEC Tables 430.248 / 430.250 when horsepower is entered.',
          }),
          hidField('fuseFamily', 'time-delay'),
          hidField('continuous', true),
        ],
      },
      { title: 'Wire gauge & voltage drop', fields: WIRE_FIELDS },
    ];
  }

  if (mode === 'transformer') {
    return [
      {
        title: 'Transformer',
        fields: [
          hidField('inputType', 'kva'),
          numField('value', 'Transformer rating', 'kVA', { metaKey: true }),
          numField('voltage', 'Primary voltage', 'V', {
            aliases: ['voltage', 'primaryVoltage', 'primaryV'], fallback: '480', placeholder: 'e.g. 480',
          }),
          selField('phase', 'Phase', [
            { value: 'ac1', label: 'Single-phase (1φ)' },
            { value: 'ac3', label: 'Three-phase (3φ)' },
          ], { fallback: 'ac1' }),
        ],
      },
      {
        title: 'Protection (NEC 450.3(B))',
        fields: [
          numField('secondaryVoltage', 'Secondary voltage (optional)', 'V', {
            aliases: ['secondaryVoltage', 'secondaryV', 'secondary'], placeholder: 'e.g. 208 — enables secondary fuse',
          }),
          chkField('secondaryProtection', 'Add secondary fuse — primary + secondary protection (250% / 125–167%)', {
            aliases: ['secondaryProtection', 'protectSecondary', 'secondaryFuse', 'hasSecondaryProtection'], fallback: false,
          }),
          hidField('fuseFamily', 'time-delay'),
          hidField('continuous', true),
        ],
      },
      { title: 'Wire gauge & voltage drop (primary side)', fields: WIRE_FIELDS },
    ];
  }

  if (mode === 'amplifier') {
    return [
      {
        title: 'Amplifier',
        fields: [
          hidField('inputType', 'watts'),
          numField('value', 'RMS output power', 'W', { metaKey: true }),
          numField('voltage', 'Charging voltage', 'V', {
            aliases: ['voltage', 'supplyVoltage', 'systemVoltage'], fallback: '13.8', placeholder: '13.8', step: 'any',
            hint: '13.8 V typical running alternator voltage; use 12.6 V for engine-off testing.',
          }),
          numField('efficiency', 'Amplifier efficiency', '', {
            aliases: ['efficiency', 'eff', 'eta'], fallback: '0.85', step: '0.01', min: '0.05', max: '1', placeholder: '0.85',
            hint: 'Class D ≈ 0.82–0.85 · Class AB ≈ 0.55 (decimals, not percent).',
          }),
        ],
      },
      {
        title: 'Circuit',
        fields: [
          hidField('fuseFamily', 'anl'),
          hidField('phase', 'dc'),
          hidField('continuous', false),
        ],
      },
      { title: 'Wire gauge & voltage drop', fields: WIRE_FIELDS },
    ];
  }

  /* uk-plug */
  return [
    {
      title: 'Appliance (230 V AC)',
      fields: [
        selField('inputType', 'Rating given as', inputTypeOptions(mode)),
        numField('value', 'Appliance power', 'W', { metaKey: true }),
        hidField('fuseFamily', 'auto'),
      ],
    },
    {
      title: 'BS 1362 plug fuse rule',
      fields: [
        hidField('phase', 'ac1'),
        chkField('_uk_note', '≤ 700 W → 3 A (Red) · 701–1150 W → 5 A (Black) · 1151–3000 W → 13 A (Brown)', {
          readOnly: true, checked: true, static: true,
        }),
      ],
    },
  ];
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** Build resolved fields (name, value) for a page. */
function resolveFields(mode, defaults) {
  const groups = schemaFor(mode);
  const resolvedGroups = [];
  const resolvedByKey = {};

  for (const group of groups) {
    const fields = [];
    for (const raw of group.fields) {
      const aliases = raw.aliases && raw.aliases.length ? raw.aliases : [raw.key];
      let name = raw.key;
      for (const a of aliases) {
        if (hasOwn(defaults, a) && defaults[a] !== undefined) { name = a; break; }
      }
      let rawValue;
      for (const a of aliases) {
        if (hasOwn(defaults, a) && defaults[a] !== undefined && defaults[a] !== null && defaults[a] !== '') {
          rawValue = defaults[a];
          break;
        }
      }
      let value;
      if (raw.kind === 'hidden') {
        /* Preserve a page-level fuse-family preference for hidden fields; other hidden inputs are fixed. */
        value = raw.key === 'fuseFamily' && rawValue !== undefined ? rawValue : raw.value;
      } else if (raw.kind === 'checkbox') {
        if (raw.static) value = raw.checked ?? true;
        else value = rawValue === undefined ? raw.fallback ?? false : !(rawValue === false || rawValue === 'false' || rawValue === 0 || rawValue === '0');
      } else if (raw.kind === 'select') {
        value = rawValue === undefined ? raw.fallback ?? raw.options[0].value : rawValue;
      } else {
        value = rawValue === undefined ? raw.fallback ?? '' : rawValue;
      }

      const field = { ...raw, name, value };
      fields.push(field);
      if (raw.key !== '_uk_note') resolvedByKey[raw.key] = field;
    }
    resolvedGroups.push({ title: group.title, fields });
  }

  /* Normalise select / preference values now that all fields are known */
  for (const f of Object.values(resolvedByKey)) {
    if (f.key === 'fuseFamily') { f.value = normFuseFamily(f.value); continue; }
    if (f.kind !== 'select') continue;
    if (f.key === 'inputType') f.value = normInputType(f.value, f.options);
    else if (f.key === 'phase') f.value = normPhaseTo(f.value, f.options);
    else if (f.key === 'protectionType') f.value = normProtection(f.value);
    else if (f.key === 'wireAwg') f.value = normalizeAwgValue(f.value);
  }
  return { resolvedGroups, resolvedByKey };
}

/** Resolve `key:value1 value2` visibility expressions to actual input names. */
function resolveShowIf(expr, resolvedByKey) {
  if (!expr) return '';
  const idx = expr.indexOf(':');
  if (idx < 0) return '';
  const key = expr.slice(0, idx);
  const vals = expr.slice(idx + 1);
  const target = resolvedByKey[key];
  if (!target) return '';
  return `${target.name}:${vals}`;
}

function showIfMatches(resolvedExpr, valuesByInputName) {
  if (!resolvedExpr) return true;
  const idx = resolvedExpr.indexOf(':');
  const name = resolvedExpr.slice(0, idx);
  const allowed = resolvedExpr.slice(idx + 1).split(/\s+/);
  return allowed.includes(String(valuesByInputName[name]));
}

function fieldToHtml(f, resolvedByKey, values) {
  if (f.kind === 'hidden') {
    return `<input type="hidden" name="${esc(f.name)}" value="${esc(f.value)}" data-type="string">`;
  }
  const showIf = resolveShowIf(f.showIf, resolvedByKey);
  const hidden = showIf && !showIfMatches(showIf, values) ? ' hidden' : '';
  const showAttr = showIf ? ` data-show-if="${esc(showIf)}"` : '';
  const hint = f.hint ? `<span class="field-hint">${esc(f.hint)}</span>` : '';
  const title = f.title ? ` title="${esc(f.title)}"` : '';

  if (f.kind === 'checkbox') {
    if (f.static) {
      return `<div class="field field-check field-static"${showAttr}${hidden}><span class="static-note">${esc(f.label)}</span></div>`;
    }
    return `<label class="field field-check"${showAttr}${hidden}${title}>
      <input type="checkbox" name="${esc(f.name)}" data-type="boolean"${f.value ? ' checked' : ''}>
      <span class="check-text">${esc(f.label)}</span>${hint}
    </label>`;
  }

  if (f.kind === 'select') {
    const opts = f.options.map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(f.value) ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
    return `<label class="field"${showAttr}${hidden}${title}>
      <span class="field-label">${esc(f.label)}</span>
      <span class="select-wrap"><select name="${esc(f.name)}" data-type="string">${opts}</select></span>${hint}
    </label>`;
  }

  /* number */
  const meta = f.metaKey ? `<span class="unit" data-value-unit>${esc(f.unit)}</span>` : (f.unit !== '' ? `<span class="unit">${esc(f.unit)}</span>` : '');
  const attrs = [
    `type="number"`,
    `name="${esc(f.name)}"`,
    `data-type="number"`,
    `inputmode="decimal"`,
    `value="${esc(f.value)}"`,
    f.step ? `step="${esc(f.step)}"` : '',
    f.min !== undefined ? `min="${esc(f.min)}"` : '',
    f.max !== undefined ? `max="${esc(f.max)}"` : '',
    f.placeholder ? `placeholder="${esc(f.placeholder)}"` : '',
    f.metaKey ? 'data-value-input' : '',
    'autocomplete="off"',
  ].filter(Boolean).join(' ');
  return `<label class="field${f.metaKey ? ' field-value' : ''}"${showAttr}${hidden}${title}>
    <span class="field-label"${f.metaKey ? ' data-value-label' : ''}>${esc(f.label)}</span>
    <span class="input-wrap"><input ${attrs}>${meta}</span>${hint}
  </label>`;
}

/** Normalise page presets of either shape: { label, description, params } or flat { label, ...params }. */
export function normalizePresets(page) {
  const out = [];
  for (const pr of page.presets || []) {
    if (!pr || typeof pr !== 'object') continue;
    const label = pr.label ?? pr.name ?? pr.title ?? 'Preset';
    const description = pr.description ?? pr.desc ?? '';
    let patch;
    if (pr.params && typeof pr.params === 'object') {
      patch = { ...pr.params };
    } else {
      patch = {};
      for (const [k, v] of Object.entries(pr)) {
        if (['label', 'name', 'title', 'description', 'desc', 'params', 'values', 'defaults'].includes(k)) continue;
        patch[k] = v;
      }
    }
    if (!Object.keys(patch).length) continue;
    out.push({ label, description, patch });
  }
  return out;
}

/* ================================================================== */
/* Calculator card                                                    */
/* ================================================================== */

function renderResultMetricList(r) {
  const items = [];
  if (r.mode === 'uk-plug') {
    items.push({ label: 'Appliance Load', value: `${fx(r.applianceWatts, 0)} W`, sub: '230 V AC nominal' });
    items.push({ label: 'Load Current', value: `${fx(r.loadAmps, 2)} A`, sub: 'I = P ÷ 230 V' });
    items.push({ label: 'Plug Fuse', value: `${r.recommendedFuse} A`, sub: `BS 1362 · ${r.colorName || ''}` });
    if (r.ukFuse?.alternate) {
      items.push({ label: 'Also Permitted', value: `${r.ukFuse.alternate.rating} A`, sub: `${r.ukFuse.alternate.color} · where the manufacturer specifies` });
    }
    return items;
  }
  if (r.mode === 'transformer') {
    items.push({ label: 'Primary Current', value: `${fx(r.primaryCurrent, 2)} A`, sub: `${fx(r.primaryVoltage, 0)} V · ${r.phase === 'ac3' ? '3-phase' : '1-phase'}` });
    items.push({ label: '450.3(B) Limit', value: `${fx(r.minFuseAmps, 2)} A`, sub: `${fx(r.primaryMultiplier * 100, 0)}% of primary current` });
    items.push({ label: 'Secondary Current', value: r.secondaryCurrent != null ? `${fx(r.secondaryCurrent, 2)} A` : '—', sub: r.secondaryVoltage ? `${fx(r.secondaryVoltage, 0)} V` : 'enter voltage to add' });
    items.push({ label: 'Secondary Fuse', value: r.secondaryFuse != null ? `${r.secondaryFuse} A` : '—', sub: r.secondaryProtection ? `${fx(r.secondaryMultiplier * 100, 0)}% limit` : 'primary-only protection' });
  } else if (r.mode === 'amplifier') {
    items.push({ label: 'RMS Current Draw', value: `${fx(r.loadAmps, 2)} A`, sub: `${fx(r.rmsWatts, 0)} W · Class ${r.ampClass} · η ${fx(r.efficiency * 100, 0)}%` });
    items.push({ label: 'Continuous Fuse', value: `${r.continuousFuse} A`, sub: 'RMS × 1.25' });
    items.push({ label: 'Music / Peak Fuse', value: `${r.musicFuseLow}–${r.musicFuseHigh} A`, sub: '50–80% of RMS × 1.25' });
  } else if (r.mode === 'motor') {
    items.push({ label: 'Motor FLA', value: `${fx(r.loadAmps, 2)} A`, sub: r.flaSource || '' });
    items.push({ label: 'Min Fuse Target', value: `${fx(r.minFuseAmps, 2)} A`, sub: `FLA × ${fx(r.multiplier, 2)} (${r.protectionType === 'dual-element' ? '175% dual-element' : '300% non-time-delay'})` });
  } else if (r.mode === 'solar') {
    if (r.subMode === 'pv-source') {
      items.push({ label: 'Array Isc', value: `${fx(r.iscAmps, 2)} A`, sub: 'PV source short-circuit current' });
      items.push({ label: 'Min Fuse Target', value: `${fx(r.minFuseAmps, 2)} A`, sub: 'Isc × 1.56 (125% × 125%)' });
      if (r.maxSeriesFuse != null) items.push({ label: 'Module Max Series Fuse', value: `${fx(r.maxSeriesFuse, 2)} A`, sub: r.exceedsMaxSeriesFuse ? 'exceeded — reconfigure string' : 'within limit' });
    } else {
      items.push({ label: 'MPPT Output Current', value: `${fx(r.loadAmps, 2)} A`, sub: `${fx(r.loadWatts, 0)} W at ${fx(r.voltage, 0)} V · η ${fx(r.efficiency ?? 1, 2)}` });
      items.push({ label: 'Min Fuse Target', value: `${fx(r.minFuseAmps, 2)} A`, sub: `× ${r.continuous ? '1.25 continuous' : '1.00 non-continuous'}` });
    }
  } else {
    const ct = r.currentType === 'ac3' ? '3-phase AC' : r.currentType === 'ac1' ? 'Single-phase AC' : 'DC';
    items.push({ label: 'Load Current', value: `${fx(r.loadAmps, 2)} A`, sub: `${fx(r.loadWatts, 0)} W · ${ct} · ${fx(r.voltage, 0)} V` });
    items.push({ label: 'Min Fuse Target', value: `${fx(r.minFuseAmps, 2)} A`, sub: `× ${fx(r.safetyFactor, 2)} ${r.continuous ? 'continuous' : 'non-continuous'}` });
  }

  if (r.wireChecked) {
    const selNote = r.wireAuto
      ? 'Auto-selected: ampacity ≥ fuse & drop ≤ 3%'
      : r.wireGauge === r.recommendedWireAwg
        ? `Selected ${r.wireGauge} AWG meets minimum`
        : r.wireMeetsRequirements
          ? `Selected ${r.wireGauge} AWG · thicker than minimum`
          : `Selected ${r.wireGauge} AWG — below minimum ${r.recommendedWireAwg} AWG`;
    items.push({ label: 'Min Wire Gauge', value: r.recommendedWireGauge || '—', sub: selNote });
    items.push({
      label: 'Voltage Drop',
      value: r.voltageDropPct != null ? `${fx(r.voltageDropPct, 2)}%` : '—',
      sub: r.wireLengthProvided ? `${fx(r.voltageDropVolts, 2)} V over ${fx(r.wireLengthFt, 1)} ft one-way` : 'add a run length to include drop',
    });
    const capNote = r.wireMaxFuse != null && Math.abs(r.wireMaxFuse - r.wireAmpacity) > 1e-9
      ? ` · max fuse ${fx(r.wireMaxFuse, 0)} A (NEC 240.4(D))`
      : '';
    items.push({ label: 'Wire Ampacity', value: `${fx(r.wireAmpacity, 0)} A`, sub: `${r.wireGauge} AWG · ${r.wireAmpacityStandard}${capNote}` });
  }
  return items;
}

function barsMarkup(r) {
  if (!r.wireChecked) return '';
  const fuse = r.recommendedFuse;
  const load = r.loadAmps;
  const amp = r.wireAmpacity;
  const scale = Math.max(fuse, load, amp || 0, 1) * 1.08;
  const width = (v) => `${Math.max(1.5, Math.min(100, (v / scale) * 100)).toFixed(1)}%`;
  const loadLabel = { solar: 'Isc', transformer: 'Primary', motor: 'FLA', amplifier: 'RMS draw' }[r.mode] || 'Load';
  const over = fuse > amp;
  return `<div class="safety" role="group" aria-label="Load current versus fuse rating versus wire ampacity">
    <div class="bar-row"><span class="bar-label">${loadLabel}</span><div class="bar-track"><span class="bar-fill bar-load" style="width:${width(load)}"></span></div><span class="bar-val">${fx(load, 2)} A</span></div>
    <div class="bar-row"><span class="bar-label">Fuse</span><div class="bar-track"><span class="bar-fill bar-fuse bar-fuse-${r.safetyStatus}" style="width:${width(fuse)}"></span></div><span class="bar-val">${fuse} A</span></div>
    <div class="bar-row"><span class="bar-label">Wire</span><div class="bar-track"><span class="bar-fill ${over ? 'bar-wire-over' : 'bar-wire'}" style="width:${width(amp)}"></span></div><span class="bar-val">${fx(amp, 0)} A</span></div>
  </div>`;
}

/** Full result panel markup (mirrored in app.js for live updates). */
export function resultMarkup(r) {
  if (!r || !r.valid) {
    return `<div class="result result-empty">
      <div class="result-hero result-hero-empty">
        <span class="result-kicker">Recommended Fuse</span>
        <div class="result-big"><span class="result-num">—</span></div>
        <p class="result-type">${esc((r && r.error) || 'Enter valid inputs to calculate.')}</p>
      </div>
      <p class="result-help">Fill in the load and circuit fields — the fuse rating, minimum wire gauge and voltage drop appear here as you type.</p>
    </div>`;
  }
  const status = r.safetyStatus || 'safe';
  const statusLabel = status === 'danger' ? 'Danger' : status === 'caution' ? 'Caution' : 'Safe';
  const chip = r.colorHex ? `<span class="color-chip" style="--chip:${esc(r.colorHex)}" aria-hidden="true"></span>` : '';
  const metrics = renderResultMetricList(r)
    .map((m) => `<div class="metric"><span class="metric-label">${esc(m.label)}</span><span class="metric-value">${esc(m.value)}</span>${m.sub ? `<span class="metric-sub">${esc(m.sub)}</span>` : ''}</div>`)
    .join('');
  const warns = r.warnings && r.warnings.length
    ? `<ul class="warn-list" role="list">${r.warnings.map((w) => {
      const lvl = /^DANGER/i.test(w) ? 'danger' : /^CAUTION/i.test(w) ? 'caution' : 'info';
      return `<li class="warn-item warn-${lvl}">${esc(w)}</li>`;
    }).join('')}</ul>`
    : '';
  const notes = r.notes && r.notes.length
    ? `<details class="notes-details"${status === 'safe' ? '' : ' open'}><summary>Assumptions &amp; notes (${r.notes.length})</summary><ul class="note-list" role="list">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>`
    : '';
  return `<div class="result result-${status}">
    <div class="result-hero status-${status}">
      <div class="result-hero-top">
        <span class="result-kicker">Recommended Fuse</span>
        <span class="status-badge status-badge-${status}"><span class="status-dot" aria-hidden="true"></span>${statusLabel}</span>
      </div>
      <div class="result-big"><span class="result-num">${esc(String(r.recommendedFuse))}</span><span class="result-unit">A</span></div>
      <div class="result-type">${chip}<span>${esc(r.fuseType || '')}</span></div>
    </div>
    <div class="metrics">${metrics}</div>
    ${barsMarkup(r)}
    <p class="safety-msg safety-msg-${status}">${esc(r.safetyMessage || '')}</p>
    ${warns}
    ${notes}
    <div class="rule-box">
      <p class="rule-line"><span class="rule-tag">Rule applied</span>${esc(r.rule || '')}</p>
      <p class="formula-line"><span class="rule-tag">Math</span><code>${esc(r.formula || '')}</code></p>
    </div>
  </div>`;
}

function mobileSummaryHtml(r) {
  const valid = !!(r && r.valid);
  const status = valid ? (r.safetyStatus || 'safe') : 'empty';
  const statusLabel = status === 'danger' ? 'Danger' : status === 'caution' ? 'Caution' : status === 'safe' ? 'Safe' : 'Check inputs';
  const fuseText = valid ? `${r.recommendedFuse} A` : '—';
  const wireText = valid && r.wireChecked && r.recommendedWireGauge ? r.recommendedWireGauge : '—';
  return `<div class="mobile-summary no-print" data-mobile-summary data-status="${status}" role="group" aria-label="Live result summary">
    <div class="mobile-summary-figures">
      <span class="mobile-summary-figure"><span class="mobile-summary-label">Fuse</span><strong data-summary-fuse>${esc(fuseText)}</strong></span>
      <span class="mobile-summary-figure"><span class="mobile-summary-label">Min wire</span><strong data-summary-wire>${esc(wireText)}</strong></span>
    </div>
    <span class="status-badge status-badge-${status}" data-summary-status><span class="status-dot" aria-hidden="true"></span><span data-summary-status-label>${esc(statusLabel)}</span></span>
    <a class="mobile-summary-jump" href="#calc-result">Jump to Details</a>
  </div>`;
}

export function renderCalculator(page) {
  const mode = page.calculatorMode;
  if (!mode) return '';
  const defaults = page.defaults || {};
  const { resolvedGroups, resolvedByKey } = resolveFields(mode, defaults);

  /* Values map for show-if evaluation (input names + canonical keys) */
  const values = {};
  for (const [key, f] of Object.entries(resolvedByKey)) {
    values[f.name] = f.value;
    values[key] = f.value;
  }

  /* value-field metadata */
  const metaMap = {};
  for (const o of inputTypeOptions(mode)) metaMap[o.value] = valueMeta(mode, o.value);
  const currentType = resolvedByKey.inputType ? resolvedByKey.inputType.value : inputTypeOptions(mode)[0].value;
  const currentMeta = metaMap[currentType] || valueMeta(mode, currentType);
  if (resolvedByKey.value) {
    resolvedByKey.value.label = currentMeta.label;
    resolvedByKey.value.unit = currentMeta.unit;
    resolvedByKey.value.placeholder = currentMeta.placeholder;
    resolvedByKey.value.step = currentMeta.step;
  }

  const groupsHtml = resolvedGroups.map((g) => {
    const visible = g.fields.filter((f) => f.kind !== 'hidden').length;
    const fieldsHtml = g.fields.map((f) => fieldToHtml(f, resolvedByKey, values)).join('\n');
    if (!visible) return fieldsHtml; // hidden-only group
    return `<div class="field-group" role="group" aria-label="${esc(g.title)}">
      <p class="group-title">${esc(g.title)}</p>
      <div class="field-grid">${fieldsHtml}</div>
    </div>`;
  }).join('\n');

  const presets = normalizePresets(page);
  const presetsHtml = presets.length
    ? `<div class="presets" role="group" aria-label="Quick presets">
        <span class="presets-label">Quick presets</span>
        <div class="preset-chips">${presets.map((p) => `<button type="button" class="chip" data-preset="${esc(JSON.stringify(p.patch))}"${p.description ? ` title="${esc(p.description)}"` : ''}>${esc(p.label)}</button>`).join('')}</div>
      </div>`
    : '';

  const initial = calculateFuse({ ...defaults, mode });
  const isHome = page.slug === '';
  const h2 = isHome ? 'Fuse + Wire Size Calculator' : `${page.navLabel || 'Fuse Size Calculator'} — Live Calculator`;
  const tagByMode = {
    marine: 'ABYC E-11', solar: 'NEC 690.8', motor: 'NEC 430.52', transformer: 'NEC 450.3',
    amplifier: 'RMS × 1.25', 'uk-plug': 'BS 1362', 'three-phase': 'NEC 210.20', wire: 'NEC 210.20', general: 'NEC 210.20',
    dc: 'NEC 210.20 / ABYC', blade: 'SAE J1284',
  };
  const modeTag = tagByMode[mode] || 'NEC 240.6';
  const standardNote = mode === 'marine'
    ? 'Marine pages use ABYC E-11 105 °C single-conductor ampacity (outside engine spaces).'
    : 'Wire ampacity uses the NEC 310.16 75 °C copper column.';
  const necCapNote = ['general', 'wire', 'three-phase'].includes(mode)
    ? ' On AC branch circuits NEC 240.4(D) caps small copper conductors at 15 A (14 AWG), 20 A (12 AWG) and 30 A (10 AWG) regardless of the 75 °C ampacity column.'
    : '';
  const wireNote = mode === 'uk-plug'
    ? 'The BS 1362 plug fuse protects the flexible cord; fixed wiring is protected by the consumer-unit breaker.'
    : `Auto wire selection picks the smallest copper AWG with ampacity ≥ the recommended fuse and voltage drop ≤ 3% at the stated voltage. ${standardNote}${necCapNote}`;

  return `<section id="calculator" class="calc-card" aria-labelledby="calc-heading" data-mode="${esc(mode)}">
  <div class="calc-head">
    <div>
      <h2 id="calc-heading">${esc(h2)}</h2>
      <p>Change any value — results update instantly. No sign-up, no page reload.</p>
    </div>
    <span class="calc-tag">${esc(modeTag)}</span>
  </div>
  ${mobileSummaryHtml(initial)}
  <div class="calc-body">
    <form id="fuse-form" class="calc-form" data-mode="${esc(mode)}" data-value-meta="${esc(JSON.stringify(metaMap))}" novalidate autocomplete="off">
      ${presetsHtml}
      ${groupsHtml}
    </form>
    <div class="calc-result" id="calc-result">
      <div class="print-only print-head">
        <span class="print-head-title"><strong>${esc(SITE.name)}</strong> — ${esc(page.h1)}</span>
        <span class="print-head-meta">Prepared ${esc(SITE.lastUpdated)} · fusesizecalculator.com</span>
      </div>
      <div id="result-body" aria-live="polite" aria-atomic="true">${resultMarkup(initial)}</div>
      <div class="calc-actions no-print">
        <button type="button" class="btn btn-primary" id="btn-copy-result">Copy Result</button>
        <button type="button" class="btn btn-ghost" id="btn-share-result">Share Link</button>
        <button type="button" class="btn btn-ghost" id="btn-print-result">Print Result Card</button>
      </div>
    </div>
  </div>
  <p class="calc-footnote">${esc(wireNote)} Results are educational estimates — verify against the applicable code edition, equipment listings and manufacturer instructions.</p>
</section>`;
}

/* ================================================================== */
/* SEO: pre-rendered summary sentence                                 */
/* ================================================================== */

function calcInputClause(r) {
  switch (r.mode) {
    case 'uk-plug': return `${fx(r.applianceWatts, 0)} W appliance at 230 V AC`;
    case 'motor': return `${r.hp ? `${fx(r.hp, 2)} hp` : `FLA ${fx(r.flaAmps, 2)} A`} motor at ${fx(r.voltage, 0)} V ${r.phase === 'ac3' ? '3-phase' : 'single-phase'}`;
    case 'transformer': return `${fx(r.kVA, 2)} kVA transformer at ${fx(r.primaryVoltage, 0)} V ${r.phase === 'ac3' ? '3-phase' : 'single-phase'}`;
    case 'amplifier': return `${fx(r.rmsWatts, 0)} W RMS Class ${r.ampClass} amplifier at ${fx(r.supplyVoltage, 1)} V (${fx(r.efficiency * 100, 0)}% efficient)`;
    case 'solar': return r.subMode === 'pv-source' ? `PV string with Isc ${fx(r.iscAmps, 2)} A` : `${fx(r.loadWatts, 0)} W MPPT output at ${fx(r.voltage, 0)} V`;
    default: {
      const sys = r.currentType === 'ac3' ? '3-phase AC' : r.currentType === 'ac1' ? 'single-phase AC' : 'DC';
      const extras = [];
      if (r.currentType !== 'dc' && r.powerFactor !== 1) extras.push(`PF ${fx(r.powerFactor, 2)}`);
      if (r.efficiency !== 1) extras.push(`${fx(r.efficiency * 100, 0)}% efficiency`);
      if (r.currentType !== 'dc') extras.push(r.continuous ? 'continuous' : 'non-continuous');
      return `${fx(r.loadWatts, 0)} W at ${fx(r.voltage, 0)} V ${sys}${extras.length ? ` (${extras.join(', ')})` : ''}`;
    }
  }
}

export function calcSummaryLine(r) {
  if (!r || !r.valid) return '';
  const fuseText = r.mode === 'uk-plug'
    ? `${r.ukFuse.rating} A (${r.ukFuse.color}) BS 1362 plug fuse`
    : `${r.recommendedFuse} A fuse (${r.fuseType})`;
  const parts = [`${calcInputClause(r)} → ${fx(r.loadAmps, 2)} A load current`];
  if (r.mode === 'uk-plug') {
    if (r.ukFuse.alternate) parts.push(`${fuseText} (or ${r.ukFuse.alternate.rating} A ${r.ukFuse.alternate.color} where the manufacturer specifies)`);
    else parts.push(fuseText);
  } else if (r.mode === 'transformer') {
    parts.push(`${fx(r.minFuseAmps, 2)} A NEC 450.3(B) limit → ${fuseText}`);
    if (r.secondaryFuse != null) parts.push(`${r.secondaryFuse} A secondary fuse (limit ${fx(r.secondaryLimitAmps, 2)} A)`);
  } else {
    parts.push(`${fx(r.minFuseAmps, 2)} A fuse target → ${fuseText}`);
  }
  if (r.wireChecked) {
    let wireText = r.wireLengthProvided
      ? `${r.recommendedWireLabel || r.recommendedWireGauge} minimum wire with ${fx(r.recommendedWireVoltageDropPct, 2)}% voltage drop over a ${fx(r.wireLengthFt, 1)} ft one-way run (${fx(r.recommendedWireAmpacity, 0)} A ampacity)`
      : `${r.recommendedWireGauge || r.recommendedWireLabel} minimum wire (${fx(r.recommendedWireAmpacity, 0)} A ampacity)`;
    if (!r.wireAuto && r.wireGauge !== r.recommendedWireAwg) {
      wireText += `; the selected ${r.wireGauge} AWG gives ${fx(r.voltageDropPct, 2)}% drop (${r.safetyStatus})`;
    }
    parts.push(wireText);
  }
  return `${parts.join('; ')}.`;
}

/* ================================================================== */
/* JSON-LD                                                            */
/* ================================================================== */

function stepParts(step, i) {
  if (typeof step === 'string') return { name: `Step ${i + 1}`, text: step };
  return { name: step?.name || `Step ${i + 1}`, text: step?.text || '' };
}

export function jsonLd(page, ctx) {
  const url = canonicalUrl(page.slug);
  const home = `${SITE.domain}/`;
  const orgId = `${SITE.domain}/#organization`;
  const siteId = `${SITE.domain}/#website`;
  const isHome = page.slug === '';
  const graph = [];

  /* Site-wide nodes: defined on EVERY page so WebPage/WebApplication @id
   * references never dangle, including on subpages and the 404 shell. */
  graph.push({
    '@type': 'WebSite',
    '@id': siteId,
    url: home,
    name: SITE.name,
    alternateName: SITE.shortName,
    description: SITE.tagline,
    inLanguage: 'en',
    publisher: { '@id': orgId },
  });
  graph.push({
    '@type': 'Organization',
    '@id': orgId,
    name: SITE.name,
    alternateName: SITE.shortName,
    url: home,
    logo: { '@type': 'ImageObject', url: `${SITE.domain}/apple-touch-icon.png`, width: 180, height: 180 },
    email: SITE.email,
    description: SITE.tagline,
  });

  graph.push({
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name: page.title,
    description: page.description,
    isPartOf: { '@id': siteId },
    inLanguage: 'en',
    dateModified: SITE.lastUpdated,
    ...(isHome ? {} : { breadcrumb: { '@id': `${url}#breadcrumb` } }),
  });

  if (page.calculatorMode) {
    const appLabel = String(page.navLabel || page.h1 || 'Fuse Size Calculator').trim();
    const appName = /fuse\s*size\s*calculator/i.test(appLabel) ? appLabel : `${appLabel} — Fuse Size Calculator`;
    graph.push({
      '@type': 'WebApplication',
      '@id': `${url}#calculator`,
      name: appName,
      url,
      description: page.description,
      applicationCategory: 'UtilitiesApplication',
      applicationSubCategory: 'Engineering Calculator',
      operatingSystem: 'Any (web browser)',
      browserRequirements: 'JavaScript enabled for live updates; default results are pre-rendered in HTML.',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      isPartOf: { '@id': siteId },
      publisher: { '@id': orgId },
      featureList: [
        'Fuse size calculation using NEC 210.20 and ABYC E-11 125% continuous-load rule',
        'Next standard fuse rating lookup (NEC 240.6 / SAE sizes)',
        'AWG copper wire gauge, ampacity and voltage drop safety check',
        'Fuse family, blade color and NEC / ABYC / BS 1362 rule identification',
        'Copy result, shareable link and printable result card',
      ],
    });
  }

  if (!isHome) {
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: home },
        { '@type': 'ListItem', position: 2, name: page.navLabel || page.h1, item: url },
      ],
    });
  }

  if (Array.isArray(page.faqs) && page.faqs.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      mainEntity: page.faqs.map((f) => ({
        '@type': 'Question',
        name: plain(f.question),
        acceptedAnswer: { '@type': 'Answer', text: plain(f.answer) },
      })),
    });
  }

  if (Array.isArray(page.howToSteps) && page.howToSteps.length) {
    graph.push({
      '@type': 'HowTo',
      '@id': `${url}#howto`,
      name: page.h1,
      description: page.description,
      step: page.howToSteps.map((s, i) => {
        const p = stepParts(s, i);
        return { '@type': 'HowToStep', position: i + 1, name: plain(p.name), text: plain(p.text) };
      }),
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

function jsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

/* ================================================================== */
/* Page chrome: head, header, footer                                  */
/* ================================================================== */

const LOGO_SVG = `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#2563eb"/><path d="M18.6 4.6 8.9 17.4h5.6l-1.5 10 9.9-13.4h-5.9z" fill="#fbbf24"/></svg>`;
const SEARCH_SVG = `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m13 13 4.2 4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

function headTags(page, ctx, { noindex = false } = {}) {
  const url = canonicalUrl(page.slug);
  const ogImage = `${SITE.domain}/og-image.png`;
  const kw = Array.isArray(page.keywords) ? page.keywords.join(', ') : (page.keywords || '');
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
<meta name="robots" content="${noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large'}">
${noindex ? '' : `<link rel="canonical" href="${esc(url)}">`}
${kw ? `<meta name="keywords" content="${esc(kw)}">` : ''}
<meta name="author" content="${esc(SITE.name)}">
<meta name="theme-color" content="#0f172a">
<meta name="color-scheme" content="light">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
${noindex ? '' : `<meta property="og:url" content="${esc(url)}">`}
<meta property="og:image" content="${ogImage}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(SITE.name)} — ${esc(SITE.tagline)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(page.title)}">
<meta name="twitter:description" content="${esc(page.description)}">
<meta name="twitter:image" content="${ogImage}">
<meta name="twitter:image:alt" content="${esc(SITE.name)} — ${esc(SITE.tagline)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="/assets/styles.css?v=${esc(ctx.assetVersion)}">
${noindex ? '' : `<script type="application/ld+json">${jsonForScript(jsonLd(page, ctx))}</script>`}`;
}

function siteHeader(page) {
  const links = HEADER_NAV.map((n) => {
    const active = n.slug === page.slug;
    return `<a href="${relativeHref(n.slug)}"${active ? ' class="is-active" aria-current="page"' : ''}>${esc(n.label)}</a>`;
  }).join('');
  return `<a class="skip-link" href="#main">Skip to main content</a>
<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="/" aria-label="${esc(SITE.name)} — home">
      <span class="brand-mark">${LOGO_SVG}</span>
      <span class="brand-text">FuseSize<span class="brand-accent">Calculator</span><small>.com</small></span>
    </a>
    <nav class="site-nav" aria-label="Primary">${links}</nav>
  </div>
</header>`;
}

function siteFooter() {
  const cols = FOOTER_GROUPS.map((g) => `<div class="footer-col">
      <h3>${esc(g.title)}</h3>
      <ul>${g.links.map((l) => `<li><a href="${relativeHref(l.slug)}">${esc(l.label)}</a></li>`).join('')}</ul>
    </div>`).join('');
  return `<footer class="site-footer">
  <div class="container footer-grid">
    <div class="footer-brand">
      <a class="brand brand-footer" href="/" aria-label="${esc(SITE.name)} — home">
        <span class="brand-mark">${LOGO_SVG}</span>
        <span class="brand-text">FuseSize<span class="brand-accent">Calculator</span><small>.com</small></span>
      </a>
      <p>${esc(SITE.tagline)}. Fuse size, wire gauge, ampacity and voltage drop in one instant calculation — free, private and printable.</p>
      <p class="footer-contact">Questions or corrections: <a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a></p>
    </div>
    ${cols}
  </div>
  <div class="footer-bottom">
    <div class="container footer-bottom-inner">
      <p>© ${SITE.year} ${esc(SITE.name)}. All rights reserved.</p>
      <p>Last updated ${esc(SITE.lastUpdated)} · Educational estimates only — verify with the applicable code and a licensed professional. <a href="/disclaimer/">Safety disclaimer</a></p>
    </div>
  </div>
</footer>`;
}

/* ================================================================== */
/* Section renderers                                                  */
/* ================================================================== */

function breadcrumbs(page) {
  if (!page.slug) return '';
  return `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>
    <li><a href="/">Home</a></li>
    <li aria-hidden="true" class="crumb-sep">/</li>
    <li aria-current="page">${esc(page.navLabel || page.h1)}</li>
  </ol></nav>`;
}

function hero(page) {
  const hasCalc = !!page.calculatorMode;
  const eyebrow = !page.slug && hasCalc ? 'Free engineering calculator · NEC · ABYC · BS 1362' : categoryLabel(page.category);
  const badges = hasCalc
    ? ['NEC &amp; ABYC E-11 rules', 'Fuse + wire gauge in one step', 'Copy · Share · Print results', 'No sign-up · No tracking']
    : ['Plain-language guidance', `Updated ${esc(SITE.lastUpdated)}`, 'Free · No sign-up'];
  return `<section class="hero">
    <div class="hero-copy">
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h1>${esc(page.h1)}</h1>
      <p class="subtitle">${esc(page.subtitle)}</p>
      <ul class="hero-badges" role="list">${badges.map((b) => `<li>${b}</li>`).join('')}</ul>
    </div>
  </section>`;
}

function tocHtml(page, related) {
  const items = [];
  if (page.calculatorMode) items.push({ id: 'calculator', label: 'Calculator' });
  if (page.quickAnswer) items.push({ id: 'quick-answer', label: 'Quick Answer' });
  if (page.workedExamples?.length) items.push({ id: 'worked-examples', label: 'Worked Examples' });
  if (page.referenceTable) items.push({ id: 'reference-table', label: page.slug === 'fuse-size-chart' || page.slug === 'wire-gauge-fuse-chart' ? 'Fuse & Wire Charts' : 'Reference Table' });
  for (const s of page.sections || []) if (s && s.id) items.push({ id: s.id, label: s.heading || s.id });
  if (page.faqs?.length) items.push({ id: 'faq', label: 'FAQs' });
  if (related.length) items.push({ id: 'related', label: 'Related Calculators' });
  if (!items.length) return '';
  return `<nav class="toc" aria-label="On this page">
    <span class="toc-label">On this page</span>
    <div class="toc-links">${items.map((i) => `<a href="#${esc(i.id)}">${esc(i.label)}</a>`).join('')}</div>
  </nav>`;
}

function quickAnswerHtml(page, initialResult) {
  const qa = page.quickAnswer;
  if (!qa) return '';
  const summary = calcSummaryLine(initialResult);
  return `<section id="quick-answer" class="quick-answer" aria-labelledby="quick-answer-heading">
    <p class="qa-eyebrow">Quick Answer</p>
    <h2 id="quick-answer-heading">${esc(qa.heading || 'Quick Answer')}</h2>
    ${qa.formula ? `<div class="formula"><span class="formula-tag">Formula</span><code>${esc(qa.formula)}</code></div>` : ''}
    ${qa.summary ? `<p class="qa-summary">${esc(qa.summary)}</p>` : ''}
    ${summary ? `<div class="qa-example">
      <span class="qa-example-tag">Calculated example (default inputs)</span>
      <p>${esc(summary)}</p>
    </div>` : ''}
  </section>`;
}

function exampleSteps(steps) {
  if (!steps) return '';
  if (Array.isArray(steps)) {
    if (!steps.length) return '';
    return `<ol class="example-steps">${steps.map((s) => `<li>${esc(typeof s === 'string' ? s : s?.text || '')}</li>`).join('')}</ol>`;
  }
  return `<p class="example-steps-text">${esc(String(steps))}</p>`;
}

function workedExamplesHtml(page) {
  const list = page.workedExamples || [];
  if (!list.length) return '';
  return `<section id="worked-examples" class="section" aria-labelledby="worked-examples-heading">
    <div class="section-head">
      <h2 id="worked-examples-heading">Worked Examples</h2>
      <p class="section-sub">Real-world calculations shown step by step — substitute your own numbers or use the calculator above.</p>
    </div>
    <div class="examples-grid">
      ${list.map((ex, i) => `<article class="example-card">
        <div class="example-head"><span class="example-num" aria-hidden="true">${i + 1}</span><h3>${esc(ex.title || `Example ${i + 1}`)}</h3></div>
        ${ex.scenario ? `<p class="example-scenario"><span class="mini-tag">Scenario</span> ${esc(ex.scenario)}</p>` : ''}
        ${exampleSteps(ex.steps)}
        ${ex.result ? `<div class="example-result"><span class="mini-tag mini-tag-result">Result</span><p>${esc(ex.result)}</p></div>` : ''}
      </article>`).join('')}
    </div>
  </section>`;
}

function referenceTableHtml(page) {
  const rt = page.referenceTable;
  if (!rt) return '';
  const headers = Array.isArray(rt.headers) ? rt.headers : [];
  const rows = Array.isArray(rt.rows) ? rt.rows : [];
  const isChart = page.slug === 'fuse-size-chart' || page.slug === 'wire-gauge-fuse-chart';
  const colCount = Math.max(headers.length, rows[0]?.length || 0, 1);
  const headHtml = headers.map((h) => `<th scope="col">${esc(h)}</th>`).join('');
  const bodyHtml = rows.map((row) => `<tr>${row.map((cell, ci) => (ci === 0 ? `<th scope="row">${esc(cell)}</th>` : `<td>${esc(cell)}</td>`)).join('')}</tr>`).join('\n');
  return `<section id="reference-table" class="section" aria-labelledby="reference-table-heading">
    <div class="section-head">
      <h2 id="reference-table-heading">${esc(rt.heading || 'Reference Table')}</h2>
      ${rt.caption ? `<p class="section-sub">${esc(rt.caption)}</p>` : ''}
    </div>
    <div class="table-card" data-table-card>
      <div class="table-tools no-print">
        <label class="search-box">
          <span class="sr-only">Filter table rows</span>
          ${SEARCH_SVG}
          <input type="search" data-table-search placeholder="Filter ${rows.length} rows — try &quot;12V&quot;, &quot;Blue&quot;, &quot;30&quot;" aria-label="Filter reference table rows" autocomplete="off" spellcheck="false">
        </label>
        <div class="table-actions">
          <span class="table-count" data-table-count aria-live="polite">${rows.length} rows</span>
          <button type="button" class="btn btn-ghost btn-sm" data-print-chart>Print Chart</button>
        </div>
      </div>
      <div class="table-wrap" tabindex="0" role="region" aria-label="${esc(rt.heading || 'Reference table')} (scrollable)">
        <table class="data-table"${isChart ? ' data-print-chart-table' : ''}>
          <caption class="sr-only">${esc(rt.heading || rt.caption || 'Reference table')}</caption>
          <thead><tr>${headHtml}</tr></thead>
          <tbody>
${bodyHtml}
            <tr class="no-results" data-table-empty hidden><td colspan="${colCount}">No rows match “<span data-table-query></span>”. Try a different filter or clear the search.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>`;
}

function sectionsHtml(page) {
  const sections = page.sections || [];
  if (!sections.length) return '';
  return sections.map((s, i) => `<section id="${esc(s.id || `section-${i + 1}`)}" class="section prose" aria-labelledby="${esc(s.id || `section-${i + 1}`)}-heading">
    <h2 id="${esc(s.id || `section-${i + 1}`)}-heading">${esc(s.heading || '')}</h2>
    ${s.html || ''}
  </section>`).join('\n');
}

function faqHtml(page) {
  const faqs = page.faqs || [];
  if (!faqs.length) return '';
  return `<section id="faq" class="section" aria-labelledby="faq-heading">
    <div class="section-head">
      <h2 id="faq-heading">Frequently Asked Questions</h2>
      <p class="section-sub">Straight answers to the questions engineers, installers and DIYers ask most about this calculation.</p>
    </div>
    <div class="faq-list">
      ${faqs.map((f) => `<details class="faq-item">
        <summary>${esc(f.question)}</summary>
        <div class="faq-answer"><p>${esc(f.answer)}</p></div>
      </details>`).join('')}
    </div>
  </section>`;
}

function relatedHtml(related) {
  if (!related.length) return '';
  return `<section id="related" class="section" aria-labelledby="related-heading">
    <div class="section-head">
      <h2 id="related-heading">Related Calculators &amp; Guides</h2>
      <p class="section-sub">Continue with the calculator that matches your system voltage, load type or fuse family.</p>
    </div>
    <div class="related-grid">
      ${related.map((p) => {
        const label = p.navLabel || p.h1;
        const action = p.calculatorMode ? 'Open calculator' : 'Read guide';
        return `<article class="related-card">
        <span class="related-cat">${esc(categoryLabel(p.category))}</span>
        <a class="related-link" href="${relativeHref(p.slug)}">${esc(label)}</a>
        <span class="related-desc">${esc(p.description)}</span>
        <span class="related-action" aria-hidden="true">${action} <span aria-hidden="true">→</span></span>
      </article>`;
      }).join('')}
    </div>
  </section>`;
}

/* ================================================================== */
/* Page assembly                                                      */
/* ================================================================== */

export function renderPage(page, ctx, options = {}) {
  const { noindex = false } = options;
  const pagesBySlug = ctx.pagesBySlug;
  const related = (page.relatedSlugs || []).map((slug) => pagesBySlug.get(slug)).filter(Boolean);
  const calculator = page.calculatorMode ? renderCalculator(page) : '';
  const initialResult = page.calculatorMode ? calculateFuse({ ...(page.defaults || {}), mode: page.calculatorMode }) : null;

  return `<!DOCTYPE html>
<html lang="en">
<head>
${headTags(page, ctx, { noindex })}
</head>
<body>
${siteHeader(page)}
<main id="main">
  <div class="container">
    ${breadcrumbs(page)}
    ${hero(page)}
    ${calculator}
    ${tocHtml(page, related)}
    ${quickAnswerHtml(page, initialResult)}
    ${workedExamplesHtml(page)}
    ${referenceTableHtml(page)}
    ${sectionsHtml(page)}
    ${faqHtml(page)}
    ${relatedHtml(related)}
  </div>
</main>
${siteFooter()}
<script type="module" src="/assets/app.js?v=${esc(ctx.assetVersion)}"></script>
</body>
</html>
`;
}

/** Branded 404 page (noindex, no canonical). */
export function renderNotFound(ctx) {
  const topSlugs = ['', '12v-fuse-size-calculator', 'solar-fuse-size-calculator', 'marine-fuse-size-calculator', '3-phase-fuse-size-calculator', 'fuse-and-wire-size-calculator', 'fuse-size-chart', 'wire-gauge-fuse-chart'];
  const related = topSlugs.map((s) => ctx.pagesBySlug.get(s)).filter(Boolean);
  const page = {
    slug: '404',
    title: 'Page Not Found (404) — FuseSizeCalculator.com',
    description: 'The page you requested could not be found. Use the fuse size calculator or browse the fuse and wire gauge charts.',
    keywords: [],
  };
  return `<!DOCTYPE html>
<html lang="en">
<head>
${headTags(page, ctx, { noindex: true })}
</head>
<body>
${siteHeader(page)}
<main id="main">
  <div class="container">
    <section class="hero not-found">
      <div class="hero-copy">
        <p class="eyebrow">Error 404</p>
        <h1>Page not found</h1>
        <p class="subtitle">The page you requested moved or never existed. Pick a calculator below, or start from the main fuse size calculator.</p>
        <p class="not-found-actions"><a class="btn btn-primary" href="/">Open the Fuse Size Calculator</a> <a class="btn btn-ghost" href="/fuse-size-chart/">Browse the Fuse Size Chart</a></p>
      </div>
    </section>
    ${relatedHtml(related)}
  </div>
</main>
${siteFooter()}
<script type="module" src="/assets/app.js?v=${esc(ctx.assetVersion)}"></script>
</body>
</html>
`;
}
