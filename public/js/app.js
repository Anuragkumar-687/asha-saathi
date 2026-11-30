// ASHA Saathi app controller: the guided voice loop and the screens.
import * as voice from './voice.js';
import { parseVisit, applyCorrection, missingRequired, implausibleFields, extractName, extractAges } from './core/parser.js';
import { checkDangerSigns, referralMessage } from './core/rules.js';
import { classifyIntent, readBack, todayPlan, planSentence } from './core/assistant.js';
import { VISIT_TYPES, symptomLabel, vaccineLabel } from './core/lexicon.js';
import * as store from './store.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const icon = (name, cls = '') => `<svg class="i ${cls}"><use href="#i-${name}"/></svg>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Sentences we show her to read aloud (with a roman version for non-Hindi readers). */
const EXAMPLES = [
  { hi: 'सुनीता देवी, सात महीने की गर्भवती, बीपी 130 बाय 90, पैरों में सूजन, टीटी का दूसरा टीका लग गया', roman: 'Sunita Devi, saat mahine ki garbhvati, BP 130 by 90, pairon mein sujan, TT ka doosra teeka lag gaya' },
  { hi: 'मीना देवी, आठ महीने की गर्भवती, बीपी 150 बाय 100, सूजन और सिर दर्द', roman: 'Meena Devi, aath mahine ki garbhvati, BP 150 by 100, sujan aur sir dard' },
  { hi: 'रानी देवी का बेटा, 3 महीने का, पेंटा का टीका लगा, वज़न 5 किलो', roman: 'Rani Devi ka beta, 3 mahine ka, penta ka teeka laga, vajan 5 kilo' },
];

const SAMPLES = [
  { tag: 'गर्भवती · खतरे का संकेत / Pregnancy · danger sign', text: 'सुनीता देवी सात महीने की गर्भवती बीपी 150 बाय 100 पैरों में सूजन सिर दर्द टीटी का दूसरा टीका लग गया' },
  { tag: 'बच्चा · टीका / Child · vaccine', text: 'रानी देवी का बेटा 3 महीने का पेंटा का टीका लगा वजन 5.6 किलो' },
  { tag: 'Hinglish', text: 'Kavita Devi, 6 mahine ki garbhvati, BP 120 by 80, vajan 52 kilo' },
  { tag: 'नवजात · तुरंत रेफ़रल / Newborn · urgent', text: 'पूजा कुमारी नवजात 6 दिन का बुखार है दूध नहीं पी रहा' },
];

const STATUS = {
  listening: 'सुन रही हूँ · Listening',
  thinking: 'समझ रही हूँ · Understanding',
  speaking: 'बोल रही हूँ · Speaking',
  waiting: 'आपका इंतज़ार · Waiting for you',
  done: 'हो गया · Done',
};

const state = {
  visits: store.loadVisits(),
  filter: 'all',
  query: '',
  flow: 0,          // incremented to cancel an ongoing voice flow
  micBlocked: false,
  listening: false,
  example: 0,
};

/* ---------------- Small UI helpers ---------------- */

function setStatus(kind, text) {
  const el = $('#status');
  el.className = `status ${kind}`;
  $('#statusText').textContent = text || STATUS[kind];
  $('#wave').classList.toggle('on', kind === 'listening');
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 3200);
}

function showBanner(html) {
  const b = $('#browserBanner');
  b.innerHTML = `${icon('alert')}<span>${html}</span>`;
  b.hidden = false;
}

function setLoop(step) {
  const order = ['listen', 'understand', 'readback', 'confirm', 'check'];
  const idx = order.indexOf(step);
  $$('#loop span').forEach((el, i) => {
    el.classList.toggle('is-active', i === idx);
    el.classList.toggle('is-done', idx > -1 && i < idx);
  });
}

function showHood({ transcript, record, ms, engine, rules }) {
  if (transcript !== undefined) $('#hoodTranscript').textContent = `“${transcript}”`;
  if (record) {
    $('#hoodJson').innerHTML = JSON.stringify(record, null, 2)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/"(\w+)":/g, '<span class="k">"$1"</span>:')
      .replace(/: (null|\[\])/g, ': <span class="n">$1</span>')
      .replace(/: ("[^"]*"|\d+(?:\.\d+)?|true|false)/g, ': <span class="v">$1</span>');
  }
  if (engine) $('#hoodMs').textContent = `· ${engine === 'claude' ? 'LLM' : 'on-device rules'}${ms != null ? ` · ${ms} ms` : ''}`;
  if (rules) $('#hoodRules').textContent = rules.length ? rules.map((r) => `${r.en} (${r.level})`).join(', ') : 'No danger signs. No referral needed.';
}

/* ---------------- Rendering ---------------- */

function renderAll() {
  renderToday();
  renderRecords();
}

function renderToday() {
  const plan = todayPlan(state.visits);
  const icons = { referral: 'flag', checkup: 'heart', vaccine: 'syringe' };
  $('#planList').innerHTML = plan.length
    ? plan.map((i) => `<li class="plan-item ${i.kind}"><div class="plan-ic">${icon(icons[i.kind])}</div><div><b>${esc(i.name)}</b><span>${esc(i.hi)}</span><em>${esc(i.en)}</em></div></li>`).join('')
    : '<li class="empty">आज कोई घर बाकी नहीं · No homes due today</li>';
  const month = new Date().getMonth();
  $('#statVisits').textContent = state.visits.filter((v) => new Date(v.created_at).getMonth() === month).length;
  $('#statReferrals').textContent = state.visits.filter((v) => v.referral && !v.referral_done).length;
  $('#statDue').textContent = new Set(plan.map((i) => i.name)).size;
}

function summary(v) {
  const bits = [];
  if (v.visit_type) {
    const age = v.pregnancy_month ? ` · ${v.pregnancy_month} महीने` : v.child_age_months ? ` · ${v.child_age_months} महीने` : '';
    bits.push(VISIT_TYPES[v.visit_type].hi + age);
  }
  if (v.bp_systolic) bits.push(`BP ${v.bp_systolic}/${v.bp_diastolic}`);
  if (v.weight_kg) bits.push(`${v.weight_kg} kg`);
  if (v.symptoms?.length) bits.push(v.symptoms.map((s) => symptomLabel(s)).join(', '));
  if (v.vaccine_given) bits.push(vaccineLabel(v.vaccine_given));
  return bits.join(' · ');
}

function renderRecords() {
  const q = state.query.trim().toLowerCase();
  const list = [...state.visits]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .filter((v) => (state.filter === 'referral' ? v.referral && !v.referral_done : true))
    .filter((v) => (q ? (v.patient_name || '').toLowerCase().includes(q) : true));
  $('#recordList').innerHTML = list.length ? list.map((v) => {
    const open = v.referral && !v.referral_done;
    const when = new Date(v.created_at).toLocaleDateString('hi-IN', { day: 'numeric', month: 'short' });
    return `<li class="record ${open ? 'is-referral' : ''}">
      <div class="record-top"><b>${esc(v.patient_name || '—')}</b><time>${when}</time></div>
      <p>${esc(summary(v))}</p>
      ${open ? `<div class="rec-actions"><span class="tag-pill red">${icon('flag')}रेफ़रल ज़रूरी · Needs referral</span><button class="link-btn" data-referred="${v.id}">रेफ़र कर दिया · Mark referred</button></div>` : ''}
      ${v.referral && v.referral_done ? `<div class="rec-actions"><span class="tag-pill green">${icon('check')}रेफ़र हो गया · Referred</span></div>` : ''}
    </li>`;
  }).join('') : '<li class="empty">कोई रिकॉर्ड नहीं मिला · No records found</li>';
}

function renderSamples() {
  $('#samples').innerHTML = SAMPLES.map((s, i) => `<button class="sample" data-sample="${i}">
      <span class="play">${icon('chevron')}</span>
      <span><span class="tag">${esc(s.tag)}</span><br>“${esc(s.text)}”</span>
    </button>`).join('');
}

const CHECKS = [
  ['name', 'user', 'नाम · Name', (r) => r.patient_name],
  ['type', 'calendar', 'महीना / उम्र · Month', (r) => r.pregnancy_month || r.child_age_months != null || r.visit_type],
  ['bp', 'pulse', 'बीपी · BP', (r) => r.bp_systolic],
  ['sym', 'thermo', 'लक्षण · Symptoms', (r) => r.symptoms?.length],
  ['vac', 'syringe', 'टीका · Vaccine', (r) => r.vaccine_given],
];

function renderChecklist(text = '') {
  const r = text ? parseVisit(text) : {};
  $('#checklist').innerHTML = CHECKS.map(([k, ic, label, has]) => `<span class="chk ${has(r) ? 'on' : ''}" data-k="${k}">${icon(has(r) ? 'check' : ic)}${label}</span>`).join('');
}

const FIELDS = [
  ['patient_name', 'user', 'नाम', 'Name'],
  ['visit_type', 'heart', 'विज़िट', 'Visit'],
  ['pregnancy_month', 'calendar', 'गर्भ का महीना', 'Pregnancy month'],
  ['child_age_months', 'calendar', 'उम्र (महीने)', 'Age (months)'],
  ['bp', 'pulse', 'बीपी', 'Blood pressure'],
  ['weight_kg', 'scale', 'वज़न', 'Weight'],
  ['symptoms', 'thermo', 'लक्षण', 'Symptoms'],
  ['vaccine_given', 'syringe', 'टीका', 'Vaccine'],
];

function fieldValue(r, key) {
  switch (key) {
    case 'visit_type': return r.visit_type ? `${VISIT_TYPES[r.visit_type].hi} · ${VISIT_TYPES[r.visit_type].en}` : null;
    case 'bp': return r.bp_systolic ? `${r.bp_systolic}/${r.bp_diastolic}` : null;
    case 'weight_kg': return r.weight_kg ? `${r.weight_kg} kg` : null;
    case 'symptoms': return r.symptoms?.length ? r.symptoms.map((s) => symptomLabel(s)).join(', ') : null;
    case 'vaccine_given': return r.vaccine_given ? vaccineLabel(r.vaccine_given) : null;
    default: return r[key] ?? null;
  }
}

function renderReview(record, changed = []) {
  const hide = (key) => (key === 'pregnancy_month' && record.visit_type && record.visit_type !== 'pregnancy')
    || (key === 'child_age_months' && record.visit_type === 'pregnancy');
  const highBp = record.bp_systolic >= 140 || record.bp_diastolic >= 90;
  $('#reviewCard').innerHTML = FIELDS.filter(([k]) => !hide(k)).map(([k, ic, hi, en]) => {
    const val = fieldValue(record, k);
    const cls = [val == null ? 'is-empty' : '', changed.includes(k) || (k === 'bp' && changed.includes('bp')) ? 'is-changed' : '', k === 'bp' && highBp ? 'is-alert' : ''].join(' ');
    return `<div class="field ${cls}">${icon(ic)}<dt>${hi}<em>${en}</em></dt><dd>${val == null ? '—' : esc(String(val))}</dd></div>`;
  }).join('');
}

/* ---------------- Sheet + input plumbing ---------------- */

function openSheet(phase) {
  $('#sheet').hidden = false;
  ['listen', 'review', 'result'].forEach((p) => { $(`#phase-${p}`).hidden = p !== phase; });
  $('#typeForm').hidden = phase === 'result';
  $('.sheet-body').scrollTop = 0;
}

function closeSheet() {
  state.flow++;
  queued = null;
  resolveManual({ text: '', source: 'none', error: 'aborted' });
  voice.cancel();
  voice.stopSpeaking();
  $('#sheet').hidden = true;
  setLoop(null);
}

// Buttons and typed text go to whichever wait is active: the mic or a manual wait.
let manual = null;
let queued = null;
function resolveManual(v) { if (!manual) return false; const r = manual; manual = null; r(v); return true; }
const waitManual = () => new Promise((resolve) => { manual = resolve; });
function deliver(text) {
  if (voice.submitTyped(text)) return;
  if (resolveManual({ text, source: 'typed' })) return;
  queued = text;
}

async function say(text, flow) {
  if (flow !== state.flow) return;
  setStatus('speaking');
  await voice.speak(text, 'hi-IN');
}

/**
 * Get one answer: by voice when possible, otherwise by buttons/typing.
 * Never dead-ends: on silence or a blocked mic it waits for the user.
 */
async function hear(flow, { silenceMs = 2200, maxMs = 30000, retryOnSilence = true, label } = {}) {
  if (queued) {
    const text = queued;
    queued = null;
    if (text !== '__retry__') return { text, source: 'typed' };
  }
  let retried = false;
  for (;;) {
    if (state.micBlocked || !voice.canListen) {
      setStatus('waiting', 'नीचे लिखें या बटन दबाएँ · Type below or use the buttons');
      $('#btnDone').hidden = true;
      const m = await waitManual();
      return flow === state.flow && m.text ? m : null;
    }
    setStatus('listening', label);
    $('#btnDone').hidden = $('#phase-listen').hidden;
    $('#btnDone').innerHTML = `${icon('check')}बोल दिया · Done`;
    state.listening = true;
    const r = await voice.listen({
      silenceMs, maxMs,
      onInterim: (fin, int) => {
        $('#liveTranscript').innerHTML = `${esc(fin)} <span class="interim">${esc(int)}</span>`;
        if (!$('#phase-listen').hidden) renderChecklist(`${fin} ${int}`);
        else $('#statusText').textContent = `“${`${fin} ${int}`.trim()}”`;
      },
    });
    state.listening = false;
    if (flow !== state.flow) return null;
    if (r.text) return r;
    if (r.error === 'aborted') return null;
    if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(r.error)) {
      state.micBlocked = true;
      showBanner('<b>माइक बंद है · Microphone blocked.</b> Address bar में ताले (lock) पर क्लिक करके Microphone को Allow करें, फिर पेज रीलोड करें। Until then you can type.');
      continue;
    }
    if (r.error === 'network') {
      state.micBlocked = true;
      showBanner('<b>इंटरनेट चाहिए · Speech needs internet.</b> Chrome speech recognition works online. You can type meanwhile.');
      continue;
    }
    if (retryOnSilence && !retried) {
      retried = true;
      await say('कुछ सुनाई नहीं दिया, कृपया दोबारा बोलें।', flow);
      continue;
    }
    setStatus('waiting', 'कुछ सुनाई नहीं दिया · Nothing heard');
    if (!$('#phase-listen').hidden) {
      $('#btnDone').hidden = false;
      $('#btnDone').innerHTML = `${icon('mic')}फिर से सुनें · Listen again`;
    }
    const m = await waitManual();
    if (flow !== state.flow) return null;
    if (m.text === '__retry__') { retried = true; continue; }
    return m.text ? m : null;
  }
}

async function understand(text) {
  const started = performance.now();
  try {
    const res = await fetch('/api/parse', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch {
    return { record: parseVisit(text), engine: 'rules', ms: Math.round(performance.now() - started) };
  }
}

async function typewriter(text, flow) {
  const el = $('#liveTranscript');
  for (let i = 0; i <= text.length; i += 2) {
    if (flow !== state.flow) return;
    el.textContent = text.slice(0, i);
    renderChecklist(text.slice(0, i));
    await new Promise((r) => setTimeout(r, 20));
  }
  el.textContent = text;
  renderChecklist(text);
}

/* ---------------- The voice loop ---------------- */

async function visitFlow({ sample = null, prompt = null } = {}) {
  const flow = ++state.flow;
  queued = null;
  voice.stopSpeaking();
  openSheet('listen');
  setLoop('listen');

  const ex = prompt || EXAMPLES[state.example++ % EXAMPLES.length];
  $('#sayText').innerHTML = `${esc(ex.hi)}${ex.roman ? `<br><span class="faint" style="font-size:14px;font-weight:500">${esc(ex.roman)}</span>` : ''}`;
  $('#listenTitle').innerHTML = prompt ? 'पूछिए <span>Ask now</span>' : 'बोलिए <span>Speak now: read the sentence below, or your own visit</span>';
  $('#liveTranscript').innerHTML = '<span class="faint">…</span>';
  renderChecklist('');
  $('#sayCard').hidden = false;
  $('#checklist').hidden = Boolean(prompt);

  let heard;
  if (sample) {
    setStatus('listening', 'सैंपल · Sample visit');
    await typewriter(sample, flow);
    heard = { text: sample, source: 'typed' };
  } else {
    heard = await hear(flow);
  }
  if (!heard || flow !== state.flow) return;
  $('#btnDone').hidden = true;

  // Commands work from the main mic too ("aaj kiske ghar jaana hai?").
  const intent = classifyIntent(heard.text);
  if (intent && intent.type !== 'confirm') return handleCommand(intent);

  setLoop('understand');
  setStatus('thinking');
  showHood({ transcript: heard.text });
  const { record: parsed, engine, ms } = await understand(heard.text);
  if (flow !== state.flow) return;
  let record = { ...parsed, symptoms: parsed.symptoms || [] };
  showHood({ record, engine, ms });
  $('#hoodRules').textContent = 'Run after she confirms.';

  openSheet('review');
  renderReview(record);

  // Ask only for what is missing.
  for (const field of missingRequired(record)) {
    setLoop('readback');
    await say(field === 'patient_name' ? 'मरीज़ का नाम क्या है?' : 'यह गर्भवती महिला है, नवजात है, या बच्चा?', flow);
    setLoop('confirm');
    const ans = await hear(flow, { silenceMs: 1800, maxMs: 15000, label: field === 'patient_name' ? 'नाम बोलें · Say the name' : 'बताएँ · Say pregnant / newborn / child' });
    if (!ans) return;
    if (field === 'patient_name') record.patient_name = extractName(`naam ${ans.text}`) || ans.text.trim();
    else Object.assign(record, extractAges(ans.text));
    renderReview(record, [field]);
    showHood({ record });
  }

  // Question values that are not realistic.
  for (const f of implausibleFields(record)) {
    const isBp = f.startsWith('bp');
    const val = isBp ? `${record.bp_systolic}/${record.bp_diastolic}` : record[f];
    renderReview(record, [isBp ? 'bp' : f]);
    await say(`${isBp ? 'बीपी' : f === 'weight_kg' ? 'वज़न' : 'महीना'} ${val} बताया, क्या यह सही है?`, flow);
    const ans = await hear(flow, { silenceMs: 1500, maxMs: 10000, retryOnSilence: false, label: 'हाँ या सही नंबर बोलें · Say haan or the right number' });
    if (!ans) return;
    if (ans.text !== '__confirm__' && classifyIntent(ans.text)?.type !== 'confirm') record = applyCorrection(record, ans.text).record;
    if (isBp) break;
  }

  // Read back and confirm, as many rounds as needed.
  let changed = [];
  let speakFirst = true;
  for (let round = 0; round < 10; round++) {
    renderReview(record, changed);
    showHood({ record });
    if (speakFirst) {
      setLoop('readback');
      await say(round === 0 ? readBack(record) : `ठीक है, बदल दिया। ${readBack(record)}`, flow);
    }
    speakFirst = true;
    setLoop('confirm');
    const ans = await hear(flow, { silenceMs: 1600, maxMs: 12000, retryOnSilence: false, label: 'बोलें “हाँ” या सुधार · Say “haan” or a correction' });
    if (!ans) return;
    const cmd = classifyIntent(ans.text);
    if (ans.text === '__confirm__' || cmd?.type === 'confirm') return save(record, flow);
    if (ans.text === '__redo__' || cmd?.type === 'redo') return visitFlow();
    if (cmd?.type === 'cancel') return closeSheet();
    if (ans.text === '__correct__') {
      await say('बोलिए, क्या बदलना है?', flow);
      speakFirst = false;
      changed = [];
      continue;
    }
    showHood({ transcript: ans.text });
    const fix = applyCorrection(record, ans.text);
    if (!fix.changed.length) {
      await say('समझ नहीं आया। सही है तो “हाँ” बोलें, या जो गलत है वह बोलें।', flow);
      speakFirst = false;
      changed = [];
      continue;
    }
    record = fix.record;
    changed = fix.changed;
  }
}

async function save(record, flow) {
  setLoop('check');
  const hits = checkDangerSigns(record);
  state.visits = store.addVisit(state.visits, { ...record, referral: hits.length > 0, referral_done: false });
  showHood({ rules: hits });
  renderAll();

  openSheet('result');
  const msg = referralMessage(hits, 'hi');
  const msgEn = referralMessage(hits, 'en');
  const urgent = hits.some((h) => h.level === 'urgent');
  const instruction = (m) => (m ? m.split(/[।.]\s*/).slice(1).join(' ').trim() : '');
  $('#resultBox').innerHTML = `
    <div class="result"><div class="big">${icon('check')}</div><h3>विज़िट सेव हो गई</h3><p>Visit saved · ${esc(record.patient_name || '')}</p></div>
    ${hits.length
      ? `<div class="alert ${urgent ? 'urgent' : ''}" role="alert"><h3>${icon('alert')}खतरे का संकेत · Danger sign</h3>
          <ul>${hits.map((h) => `<li>${esc(h.hi)} · ${esc(h.en)}</li>`).join('')}</ul>
          <p><b>${esc(instruction(msg))}</b><br>${esc(instruction(msgEn))}</p></div>`
      : `<p class="ok-note">${icon('check')}कोई खतरे का संकेत नहीं · No danger signs</p>`}`;
  setStatus('done');
  await say(hits.length ? `सेव हो गया। ${msg}` : 'सेव हो गया। कोई खतरे का संकेत नहीं मिला।', flow);
  if (flow === state.flow) setStatus('done');
}

async function handleCommand(intent) {
  closeSheet();
  if (intent.type === 'today') {
    switchScreen('today');
    toast('आज का प्लान सुना रही हूँ · Reading today\'s plan');
    await voice.speak(planSentence(todayPlan(state.visits)), 'hi-IN');
  } else if (intent.type === 'search') {
    switchScreen('records');
    state.query = intent.query;
    $('#searchInput').value = intent.query;
    renderRecords();
  } else if (intent.type === 'referrals') {
    switchScreen('records');
    setFilter('referral');
  }
}

/* ---------------- Navigation + misc ---------------- */

function switchScreen(name) {
  $$('.screen').forEach((s) => s.classList.toggle('is-active', s.id === `screen-${name}`));
  $$('.tab').forEach((b) => b.classList.toggle('is-active', b.dataset.screen === name));
}

function setFilter(f) {
  state.filter = f;
  $$('.filter').forEach((b) => b.classList.toggle('is-on', b.dataset.filter === f));
  renderRecords();
}

function exportCsv() {
  const cols = ['created_at', 'patient_name', 'visit_type', 'pregnancy_month', 'child_age_months', 'bp_systolic', 'bp_diastolic', 'weight_kg', 'symptoms', 'vaccine_given', 'referral', 'referral_done', 'notes'];
  const cell = (v) => `"${String(Array.isArray(v) ? v.join('; ') : v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.join(','), ...state.visits.map((v) => cols.map((c) => cell(v[c])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `asha-saathi-visits-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(url);
  toast('CSV डाउनलोड हो गई · CSV downloaded');
}

function showGuide(show) {
  $('#guideOverlay').hidden = !show;
  if (!show) { try { localStorage.setItem('asha-saathi:guided', '1'); } catch { /* ignore */ } }
}

function wire() {
  const startVisit = () => visitFlow();
  $('#micFab').addEventListener('click', startVisit);
  $('#heroMic').addEventListener('click', startVisit);
  $('#askPlan').addEventListener('click', () => visitFlow({ prompt: { hi: 'आज किसके घर जाना है?', roman: 'Aaj kiske ghar jaana hai?' } }));
  $('#sheetClose').addEventListener('click', closeSheet);
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!$('#guideOverlay').hidden) showGuide(false); else if (!$('#sheet').hidden) closeSheet(); }
  });

  $('#btnDone').addEventListener('click', () => {
    if (state.listening) voice.finishListening();
    else deliver('__retry__');
  });
  $('#typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#typeInput').value.trim();
    if (!v) return;
    $('#typeInput').value = '';
    $('#liveTranscript').textContent = v;
    voice.stopSpeaking();
    deliver(v);
  });
  $('#btnConfirm').addEventListener('click', () => { voice.stopSpeaking(); deliver('__confirm__'); });
  $('#btnRedo').addEventListener('click', () => { voice.stopSpeaking(); deliver('__redo__'); });
  $('#btnCorrect').addEventListener('click', () => { voice.stopSpeaking(); deliver('__correct__'); });
  $('#btnNext').addEventListener('click', () => visitFlow());
  $('#btnDoneAll').addEventListener('click', closeSheet);

  $('#samples').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sample]');
    if (b) visitFlow({ sample: SAMPLES[Number(b.dataset.sample)].text });
  });

  $$('.tab').forEach((b) => b.addEventListener('click', () => switchScreen(b.dataset.screen)));
  $$('.filter').forEach((b) => b.addEventListener('click', () => setFilter(b.dataset.filter)));
  $('#searchInput').addEventListener('input', (e) => { state.query = e.target.value; renderRecords(); });
  $('#searchMic').addEventListener('click', async () => {
    if (!voice.canListen || state.micBlocked) return toast('माइक उपलब्ध नहीं · Mic not available, please type');
    toast('नाम बोलें · Say a name');
    const res = await voice.listen({ silenceMs: 1400, maxMs: 8000 });
    if (res.text) {
      const intent = classifyIntent(res.text);
      const q = intent?.type === 'search' ? intent.query : res.text.replace(/[।.]$/, '');
      state.query = q;
      $('#searchInput').value = q;
      renderRecords();
    }
  });
  $('#recordList').addEventListener('click', (e) => {
    const id = e.target.closest('[data-referred]')?.dataset.referred;
    if (id) { state.visits = store.updateVisit(state.visits, id, { referral_done: true }); renderAll(); }
  });
  $('#exportCsv').addEventListener('click', exportCsv);
  $('#speakPlan').addEventListener('click', () => voice.speak(planSentence(todayPlan(state.visits)), 'hi-IN'));
  $('#resetDemo').addEventListener('click', () => { state.visits = store.resetDemo(); renderAll(); toast('सैंपल डेटा फिर से लोड · Sample data reset'); });
  $('#helpBtn').addEventListener('click', () => showGuide(true));
  $('#guideStart').addEventListener('click', () => showGuide(false));
}

async function init() {
  wire();
  $('#today').textContent = new Date().toLocaleDateString('hi-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  renderAll();
  renderSamples();
  if (!voice.canListen) {
    showBanner('<b>आवाज़ के लिए Chrome या Edge खोलें · Voice needs Chrome or Edge.</b> You can still type or try a sample visit.');
  }
  let guided = false;
  try { guided = localStorage.getItem('asha-saathi:guided') === '1'; } catch { /* ignore */ }
  showGuide(!guided);
  try {
    const h = await (await fetch('/api/health')).json();
    $('#engineBadge').textContent = h.engine === 'claude' ? 'Parser: LLM + rules fallback' : 'Parser: on-device rules';
  } catch {
    $('#engineBadge').textContent = 'Parser: on-device rules';
  }
  const v = await voice.voiceName('hi-IN');
  if (v) $('#engineBadge').textContent += ` · Voice: ${v}`;
}

init();
