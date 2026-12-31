/*!
 * FuseSizeCalculator.com — app.js
 * Browser ES module: live calculator hydration, URL state, presets, table search,
 * copy / share / print actions. Imports the pure engine; no dependencies.
 */

import { calculateFuse } from './calculator-engine.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ================================================================== */
/* Formatting helpers                                                 */
/* ================================================================== */

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fx(n, dp = 2) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  const f = 10 ** dp;
  return String(Math.round((v + Number.EPSILON) * f) / f);
}

/* ================================================================== */
/* Result rendering (mirrors resultMarkup in src/templates/layout.mjs) */
/* ================================================================== */

function metricList(r) {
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

function resultMarkup(r) {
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
  const metrics = metricList(r)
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

function syncMobileSummary(el, r) {
  if (!el) return;
  const valid = !!(r && r.valid);
  const status = valid ? (r.safetyStatus || 'safe') : 'empty';
  const statusLabel = status === 'danger' ? 'Danger' : status === 'caution' ? 'Caution' : status === 'safe' ? 'Safe' : 'Check inputs';
  el.dataset.status = status;
  const fuseEl = el.querySelector('[data-summary-fuse]');
  const wireEl = el.querySelector('[data-summary-wire]');
  const badge = el.querySelector('[data-summary-status]');
  const labelEl = el.querySelector('[data-summary-status-label]');
  if (fuseEl) fuseEl.textContent = valid ? `${r.recommendedFuse} A` : '—';
  if (wireEl) wireEl.textContent = valid && r.wireChecked && r.recommendedWireGauge ? r.recommendedWireGauge : '—';
  if (badge) badge.className = `status-badge status-badge-${status}`;
  if (labelEl) labelEl.textContent = statusLabel;
}

/* ================================================================== */
/* Copy / share helpers                                               */
/* ================================================================== */

function summaryText(r) {
  if (!r || !r.valid) return 'FuseSizeCalculator.com — enter valid inputs to calculate.';
  const lines = [];
  lines.push(`FuseSizeCalculator.com — ${r.recommendedFuse} A Recommended Fuse`);
  lines.push(`Fuse type: ${r.fuseType}`);
  lines.push(`Load current: ${fx(r.loadAmps, 2)} A → minimum fuse ${fx(r.minFuseAmps, 2)} A (×${fx(r.safetyFactor, 2)})`);
  if (r.wireChecked) {
    lines.push(`Wire: ${r.wireAuto ? 'auto-selected ' : ''}${r.wireGauge} AWG (${fx(r.wireAmpacity, 0)} A, ${r.wireAmpacityStandard}) · voltage drop ${fx(r.voltageDropPct, 2)}% (${fx(r.voltageDropVolts, 2)} V${r.wireLengthProvided ? ` over ${fx(r.wireLengthFt, 1)} ft one-way` : ''}) · minimum required: ${r.recommendedWireGauge}`);
  }
  if (r.mode === 'amplifier') lines.push(`Music/peak fuse range: ${r.musicFuseLow}–${r.musicFuseHigh} A (continuous ${r.continuousFuse} A)`);
  if (r.mode === 'transformer') {
    lines.push(`NEC 450.3(B) primary limit: ${fx(r.minFuseAmps, 2)} A → ${r.recommendedFuse} A fuse${r.secondaryFuse != null ? `; secondary fuse: ${r.secondaryFuse} A` : ''}`);
  }
  if (r.mode === 'uk-plug' && r.ukFuse?.alternate) {
    lines.push(`Alternative: ${r.ukFuse.alternate.rating} A (${r.ukFuse.alternate.color}) where the manufacturer specifies`);
  }
  lines.push(`Safety: ${String(r.safetyStatus || '').toUpperCase()} — ${r.safetyMessage}`);
  if (r.warnings && r.warnings.length) {
    lines.push('Warnings:');
    for (const w of r.warnings) lines.push(`- ${w}`);
  }
  lines.push(`Rule: ${r.rule}`);
  lines.push(`Math: ${r.formula}`);
  lines.push('Educational estimate — verify with local code and manufacturer instructions.');
  return lines.join('\n');
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to legacy path */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function flash(btn, message) {
  if (!btn) return;
  if (!btn.dataset.originalLabel) btn.dataset.originalLabel = btn.textContent;
  btn.textContent = message;
  btn.classList.add('is-flash');
  window.clearTimeout(btn._flashTimer);
  btn._flashTimer = window.setTimeout(() => {
    btn.textContent = btn.dataset.originalLabel;
    btn.classList.remove('is-flash');
  }, 1800);
}

/* ================================================================== */
/* Calculator                                                         */
/* ================================================================== */

function normalizeSelectValue(el, value) {
  const vals = Array.from(el.options).map((o) => o.value);
  let s = value === undefined || value === null ? '' : String(value);
  if (vals.includes(s)) return s;
  const low = s.trim().toLowerCase();
  let alt = null;
  if (['ac1', 'single', '1', '1ph', 'single-phase', '1-phase'].includes(low)) {
    alt = vals.includes('single') ? 'single' : vals.includes('ac1') ? 'ac1' : null;
  } else if (['ac3', 'three', '3', '3ph', 'three-phase', '3-phase'].includes(low)) {
    alt = vals.includes('ac3') ? 'ac3' : null;
  } else if (low === 'dc') {
    alt = vals.includes('dc') ? 'dc' : null;
  } else if (low.includes('class') || low === 't') {
    alt = vals.includes('class-t') ? 'class-t' : null;
  } else if (low.includes('time') || low.includes('delay') || low.includes('dual')) {
    alt = vals.includes('time-delay') ? 'time-delay' : null;
  } else if (low.includes('anl') || low.includes('mega') || low.includes('midi') || low.includes('mrbf')) {
    alt = vals.includes('anl') ? 'anl' : null;
  } else if (low.includes('blade') || low.includes('ato') || low.includes('atc')) {
    alt = vals.includes('blade') ? 'blade' : null;
  } else if (low === 'auto') {
    alt = vals.includes('auto') ? 'auto' : null;
  }
  return alt !== null ? alt : '';
}

function initCalculator() {
  const form = $('#fuse-form');
  const resultBody = $('#result-body');
  if (!form || !resultBody) return;

  const mode = form.dataset.mode || 'general';
  const card = form.closest('.calc-card') || document;
  const mobileSummary = $('[data-mobile-summary]', card);

  let metaMap = {};
  try { metaMap = JSON.parse(form.dataset.valueMeta || '{}'); } catch { /* ignore */ }

  const fields = Array.from(form.elements).filter((el) => el.name && !el.disabled && (
    el.tagName === 'SELECT' || el.type === 'number' || el.type === 'checkbox' || el.type === 'hidden'
  ));
  const byName = new Map(fields.map((el) => [el.name, el]));
  const initial = new Map(fields.map((el) => [el.name, el.type === 'checkbox' ? el.checked : el.value]));

  let lastResult = null;
  let lastParams = null;

  /* ---------- read / write form state ---------- */

  function readParams() {
    const params = { mode };
    for (const el of fields) {
      if (el.type !== 'hidden' && el.closest('[hidden]')) continue;
      if (el.type === 'checkbox') { params[el.name] = el.checked; continue; }
      if (el.type === 'hidden') {
        if (el.name === 'continuous') params[el.name] = el.value === 'true' || el.value === '1';
        else params[el.name] = el.value;
        continue;
      }
      if (el.tagName === 'SELECT') {
        if (el.value !== '') params[el.name] = el.value;
        continue;
      }
      const raw = String(el.value).trim();
      if (raw === '') continue;
      const n = Number(raw);
      if (Number.isFinite(n)) params[el.name] = n;
    }
    return params;
  }

  function updateUrl() {
    try {
      const url = new URL(window.location.href);
      const sp = new URLSearchParams();
      for (const el of fields) {
        if (el.type === 'hidden') continue;
        if (el.closest('[hidden]')) continue;
        const cur = el.type === 'checkbox' ? el.checked : el.value;
        const init = initial.get(el.name);
        const same = el.type === 'checkbox' ? cur === !!init : String(cur) === String(init);
        if (same) continue;
        if (el.type === 'number') {
          const raw = String(cur).trim();
          if (raw !== '') sp.set(el.name, raw);
        } else if (el.type === 'checkbox') {
          sp.set(el.name, cur ? '1' : '0');
        } else if (String(cur) !== '') {
          sp.set(el.name, cur);
        }
      }
      const qs = sp.toString();
      const next = url.pathname + (qs ? `?${qs}` : '') + url.hash;
      window.history.replaceState(null, '', next);
    } catch { /* history may be unavailable (file://, sandboxed) */ }
  }

  /* ---------- UI syncing ---------- */

  function applyVisibility() {
    for (const el of $$('[data-show-if]', form)) {
      const expr = el.dataset.showIf || '';
      const idx = expr.indexOf(':');
      if (idx < 0) continue;
      const dep = byName.get(expr.slice(0, idx)) || form.elements[expr.slice(0, idx)];
      const allowed = expr.slice(idx + 1).split(/\s+/);
      const val = dep ? String(dep.value) : '';
      el.hidden = !allowed.includes(val);
    }
  }

  function applyValueMeta() {
    const it = byName.get('inputType');
    if (!it) return;
    const meta = metaMap[it.value];
    if (!meta) return;
    const field = form.querySelector('.field-value');
    if (!field) return;
    const labelEl = field.querySelector('[data-value-label]');
    const unitEl = field.querySelector('[data-value-unit]');
    const input = field.querySelector('[data-value-input]');
    if (labelEl) labelEl.textContent = meta.label || 'Value';
    if (unitEl) unitEl.textContent = meta.unit || '';
    if (input) {
      input.placeholder = meta.placeholder || '';
      if (meta.step) input.step = meta.step;
    }
  }

  function syncUi() {
    applyValueMeta();
    applyVisibility();
  }

  function clearActivePresets() {
    for (const chip of $$('.chip[data-preset].is-active', form)) chip.classList.remove('is-active');
  }

  function setFieldValue(el, value) {
    if (el.type === 'checkbox') {
      el.checked = value === true || value === 'true' || value === 1 || value === '1' || value === 'yes' || value === 'on';
    } else if (el.tagName === 'SELECT') {
      el.value = normalizeSelectValue(el, value);
    } else {
      el.value = value === undefined || value === null ? '' : String(value);
    }
  }

  function resetToInitial() {
    for (const el of fields) {
      const v = initial.get(el.name);
      if (el.type === 'checkbox') el.checked = !!v;
      else el.value = v;
    }
  }

  function applyPreset(patch) {
    resetToInitial();
    for (const [k, v] of Object.entries(patch)) {
      const el = byName.get(k);
      if (!el || el.type === 'hidden') continue;
      setFieldValue(el, v);
    }
    syncUi();
    update();
  }

  function applyQueryParams() {
    let sp;
    try { sp = new URLSearchParams(window.location.search); } catch { return; }
    if (![...sp.keys()].length) return;
    /* Apply inputType & phase first so dependent fields resolve predictably */
    const ordered = ['inputType', 'phase'];
    const entries = [...sp.entries()].sort((a, b) => {
      const ai = ordered.indexOf(a[0]);
      const bi = ordered.indexOf(b[0]);
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
    });
    for (const [k, v] of entries) {
      const el = byName.get(k);
      if (!el || el.type === 'hidden') continue;
      if (el.type === 'checkbox') el.checked = v === '1' || v === 'true' || v === 'on';
      else if (el.tagName === 'SELECT') el.value = normalizeSelectValue(el, v);
      else if (el.type === 'number') {
        const n = Number(v);
        if (Number.isFinite(n) && n >= 0) el.value = String(n);
      } else {
        el.value = v;
      }
    }
  }

  /* ---------- calculate & render ---------- */

  function update() {
    const params = readParams();
    let result;
    try {
      result = calculateFuse(params);
    } catch (err) {
      console.error('[fuse-calculator] calculation failed', err);
      return;
    }
    lastParams = params;
    lastResult = result;
    resultBody.innerHTML = resultMarkup(result);
    if (card) card.dataset.status = result.valid ? result.safetyStatus : 'empty';
    syncMobileSummary(mobileSummary, result);
    updateUrl();
  }

  /* ---------- events ---------- */

  const onFormChange = (e) => {
    const t = e.target;
    if (t && t.name === 'inputType') applyValueMeta();
    applyVisibility();
    if (t && !t.closest('.presets')) clearActivePresets();
    update();
  };
  form.addEventListener('input', onFormChange);
  form.addEventListener('change', onFormChange);
  form.addEventListener('submit', (e) => e.preventDefault());

  form.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip[data-preset]');
    if (!chip) return;
    e.preventDefault();
    let patch = {};
    try { patch = JSON.parse(chip.dataset.preset || '{}'); } catch { patch = {}; }
    applyPreset(patch);
    for (const c of $$('.chip[data-preset]', form)) c.classList.toggle('is-active', c === chip);
  });

  /* ---------- action buttons ---------- */

  const copyBtn = $('#btn-copy-result');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(summaryText(lastResult));
      flash(copyBtn, ok ? 'Copied!' : 'Copy failed');
    });
  }

  const shareBtn = $('#btn-share-result');
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      updateUrl();
      const url = window.location.href;
      const ok = await copyText(url);
      if (ok) {
        flash(shareBtn, 'Link copied!');
      } else {
        window.prompt('Copy this shareable link:', url);
      }
    });
  }

  const printBtn = $('#btn-print-result');
  if (printBtn) {
    printBtn.addEventListener('click', () => {
      document.body.classList.add('print-result-only');
      window.print();
      window.setTimeout(() => document.body.classList.remove('print-result-only'), 1500);
    });
  }

  /* ---------- boot ---------- */

  applyQueryParams();
  syncUi();
  update();
}

/* ================================================================== */
/* Reference table search                                             */
/* ================================================================== */

function initTableSearch() {
  for (const input of $$('[data-table-search]')) {
    const card = input.closest('[data-table-card]') || document;
    const table = card.querySelector('table');
    if (!table || !table.tBodies.length) continue;
    const tbody = table.tBodies[0];
    const countEl = card.querySelector('[data-table-count]');
    const emptyRow = card.querySelector('[data-table-empty]');
    const queryEl = card.querySelector('[data-table-query]');
    const rows = Array.from(tbody.rows).filter((r) => r !== emptyRow);
    const total = rows.length;
    if (!total) continue;

    const apply = () => {
      const q = input.value.trim().toLowerCase();
      const terms = q.split(/\s+/).filter(Boolean);
      let shown = 0;
      for (const row of rows) {
        const text = (row.textContent || '').toLowerCase();
        const match = terms.every((t) => text.includes(t));
        row.hidden = !match;
        if (match) shown++;
      }
      const noMatch = terms.length > 0 && shown === 0;
      if (emptyRow) {
        emptyRow.hidden = !noMatch;
        if (queryEl) queryEl.textContent = input.value.trim();
      }
      if (countEl) countEl.textContent = terms.length ? `Showing ${shown} of ${total} rows` : `${total} rows`;
    };

    input.addEventListener('input', apply);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { input.value = ''; apply(); }
    });
    apply();
  }
}

/* ================================================================== */
/* Print handling                                                     */
/* ================================================================== */

function initPrint() {
  let opened = [];

  const openDetails = () => {
    opened = $$('details:not([open])');
    for (const d of opened) { d.open = true; d.dataset.autoOpened = '1'; }
  };
  const cleanup = () => {
    document.body.classList.remove('print-result-only');
    for (const d of $$('details[data-auto-opened]')) { d.open = false; delete d.dataset.autoOpened; }
    opened = [];
  };

  window.addEventListener('beforeprint', openDetails);
  window.addEventListener('afterprint', cleanup);

  for (const btn of $$('[data-print-chart]')) {
    btn.addEventListener('click', () => {
      document.body.classList.remove('print-result-only');
      /* Print the complete chart even if a filter is active */
      for (const input of $$('[data-table-search]')) {
        if (input.value) {
          input.value = '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      window.print();
    });
  }
}

/* ================================================================== */
/* Boot                                                               */
/* ================================================================== */

function boot() {
  initCalculator();
  initTableSearch();
  initPrint();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
