// ASHA Saathi app controller: the hands-free voice loop and the screens.
import * as voice from './voice.js';
import { parseVisit, applyCorrection, missingRequired, implausibleFields, extractName, extractAges } from './core/parser.js';
import { checkDangerSigns, referralMessage } from './core/rules.js';
import { classifyIntent, readBack, todayPlan, planSentence } from './core/assistant.js';
import { VISIT_TYPES, symptomLabel, vaccineLabel } from './core/lexicon.js';
import * as store from './store.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const T = {
  hi: {
    hello: 'नमस्ते दीदी', statVisits: 'इस महीने विज़िट', statReferrals: 'रेफ़रल बाकी', statDue: 'आज के घर',
    todayTitle: 'आज का प्लान', speakPlan: 'सुनाओ', planHint: 'बोलकर पूछें: “आज किसके घर जाना है?”',
    tryTitle: 'सैंपल विज़िट आज़माएँ', tryHint: 'माइक न हो तो इनमें से कोई चुनें। ऐप वैसे ही सुनकर भरेगा।',
    recordsTitle: 'रिकॉर्ड', filterAll: 'सभी', filterReferral: 'रेफ़रल ज़रूरी', tabToday: 'आज', tabRecords: 'रिकॉर्ड',
    send: 'भेजें', reviewTitle: 'क्या यह सही है?', confirm: 'सही है, सेव करें', correct: 'सुधारें', redo: 'दोबारा',
    reviewHint: 'बोलें “हाँ”, या सुधार, जैसे “नहीं, आठ महीने”', nextVisit: 'अगली विज़िट', done: 'हो गया',
    listening: 'सुन रही हूँ…', thinking: 'समझ रही हूँ…', typeHere: 'या यहाँ लिखें…',
    listenHint: 'बोलें: नाम, महीना, बीपी, लक्षण, टीका', noMic: 'इस ब्राउज़र में माइक नहीं चलता। नीचे लिखें या सैंपल चुनें।',
    notClear: 'आवाज़ साफ़ नहीं आई, कृपया दोबारा बोलें।', askName: 'मरीज़ का नाम क्या है?',
    askType: 'यह गर्भवती महिला है, नवजात है, या बच्चा?', notUnderstood: 'समझ नहीं आया। “हाँ” बोलें, या जो गलत है वह बोलें।',
    askFix: 'बोलिए, क्या बदलना है?',
    saved: 'सेव हो गया।', savedTitle: 'विज़िट सेव हो गई', noDanger: 'कोई खतरे का संकेत नहीं मिला।',
    dangerTitle: 'खतरे का संकेत', referralNeeded: 'रेफ़रल ज़रूरी', referralDone: 'रेफ़र कर दिया', markReferred: 'रेफ़र कर दिया ✓',
    empty: 'आज कोई घर बाकी नहीं है।', noRecords: 'कोई रिकॉर्ड नहीं मिला।', searchPh: 'नाम से खोजें',
    changedTo: 'ठीक है, बदल दिया।', reset: 'सैंपल डेटा फिर से लोड हुआ।', exported: 'CSV डाउनलोड हो गई।',
    checkQuestion: (f, v) => `${f} ${v} बताया, क्या यह सही है?`,
  },
  en: {
    hello: 'Namaste Didi', statVisits: 'Visits this month', statReferrals: 'Referrals open', statDue: 'Homes today',
    todayTitle: "Today's plan", speakPlan: 'Read out', planHint: 'Ask by voice: “Aaj kiske ghar jaana hai?”',
    tryTitle: 'Try a sample visit', tryHint: 'No mic? Pick one. The app processes it exactly like speech.',
    recordsTitle: 'Records', filterAll: 'All', filterReferral: 'Needs referral', tabToday: 'Today', tabRecords: 'Records',
    send: 'Send', reviewTitle: 'Is this correct?', confirm: 'Correct, save', correct: 'Correct it', redo: 'Redo',
    reviewHint: 'Say “haan”, or a fix like “nahin, aath mahine”', nextVisit: 'Next visit', done: 'Done',
    listening: 'Listening…', thinking: 'Understanding…', typeHere: 'or type here…',
    listenHint: 'Say: name, month, BP, symptoms, vaccine', noMic: 'Mic is not supported in this browser. Type below or pick a sample.',
    notClear: 'I could not hear clearly, please say it again.', askName: "What is the patient's name?",
    askType: 'Is this a pregnant woman, a newborn, or a child?', notUnderstood: 'I did not understand. Say “haan”, or say what is wrong.',
    askFix: 'Tell me what to change.',
    saved: 'Saved.', savedTitle: 'Visit saved', noDanger: 'No danger signs found.',
    dangerTitle: 'Danger sign', referralNeeded: 'Needs referral', referralDone: 'Referred', markReferred: 'Mark referred ✓',
    empty: 'No homes due today.', noRecords: 'No records found.', searchPh: 'Search by name',
    changedTo: 'Okay, updated.', reset: 'Sample data reloaded.', exported: 'CSV downloaded.',
    checkQuestion: (f, v) => `You said ${f} ${v}, is that right?`,
  },
};

const SAMPLES = [
  { tag: { hi: 'गर्भवती · खतरे का संकेत', en: 'Pregnancy · danger sign' }, text: 'सुनीता देवी सात महीने की गर्भवती बीपी 150 बाय 100 पैरों में सूजन सिर दर्द टीटी का दूसरा टीका लग गया' },
  { tag: { hi: 'बच्चा · टीका', en: 'Child · vaccine' }, text: 'रानी देवी का बेटा 3 महीने का पेंटा का टीका लगा वजन 5.6 किलो' },
  { tag: { hi: 'Hinglish', en: 'Hinglish' }, text: 'Kavita Devi, 6 mahine ki garbhvati, BP 120 by 80, vajan 52 kilo' },
  { tag: { hi: 'नवजात · तुरंत रेफ़रल', en: 'Newborn · urgent' }, text: 'पूजा कुमारी नवजात 6 दिन का बुखार है दूध नहीं पी रहा' },
];

const state = {
  lang: 'hi',
  visits: store.loadVisits(),
  engine: 'rules',
  filter: 'all',
  query: '',
  flow: 0, // incremented to cancel an ongoing voice flow
};

const t = (k) => T[state.lang][k];
const ttsLang = () => (state.lang === 'hi' ? 'hi-IN' : 'en-IN');

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------------- Rendering ---------------- */

function applyI18n() {
  document.documentElement.lang = state.lang;
  $$('[data-i18n]').forEach((el) => { const v = t(el.dataset.i18n); if (typeof v === 'string') el.textContent = v; });
  $('#langToggle').textContent = state.lang === 'hi' ? 'EN' : 'हिं';
  $('#typeInput').placeholder = t('typeHere');
  $('#searchInput').placeholder = t('searchPh');
  $('#today').textContent = new Date().toLocaleDateString(state.lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  renderAll();
}

function renderAll() {
  renderToday();
  renderRecords();
  renderSamples();
}

function renderToday() {
  const plan = todayPlan(state.visits);
  const icons = { referral: '🚩', checkup: '🤰', vaccine: '💉' };
  $('#planList').innerHTML = plan.length
    ? plan.map((i) => `<li class="plan-item ${i.kind}"><div class="plan-dot" aria-hidden="true">${icons[i.kind]}</div><div><b>${esc(i.name)}</b><span>${esc(i[state.lang])}</span></div></li>`).join('')
    : `<li class="empty">${t('empty')}</li>`;
  const month = new Date().getMonth();
  $('#statVisits').textContent = state.visits.filter((v) => new Date(v.created_at).getMonth() === month).length;
  $('#statReferrals').textContent = state.visits.filter((v) => v.referral && !v.referral_done).length;
  $('#statDue').textContent = new Set(plan.map((i) => i.name)).size;
}

function summary(v) {
  const L = state.lang;
  const months = L === 'hi' ? 'महीने' : 'months';
  const bits = [];
  if (v.visit_type) {
    const age = v.pregnancy_month ? ` · ${v.pregnancy_month} ${months}` : v.child_age_months ? ` · ${v.child_age_months} ${months}` : '';
    bits.push(VISIT_TYPES[v.visit_type][L] + age);
  }
  if (v.bp_systolic) bits.push(`BP ${v.bp_systolic}/${v.bp_diastolic}`);
  if (v.weight_kg) bits.push(`${v.weight_kg} kg`);
  if (v.symptoms?.length) bits.push(v.symptoms.map((s) => symptomLabel(s, L)).join(', '));
  if (v.vaccine_given) bits.push(vaccineLabel(v.vaccine_given, L));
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
    const when = new Date(v.created_at).toLocaleDateString(state.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' });
    return `<li class="record ${open ? 'is-referral' : ''}">
      <div class="record-top"><b>${esc(v.patient_name || '—')}</b><time>${when}</time></div>
      <p>${esc(summary(v))}</p>
      ${open ? `<span class="tag red">${t('referralNeeded')}</span><button class="link-btn" data-referred="${v.id}">${t('markReferred')}</button>` : ''}
      ${v.referral && v.referral_done ? `<span class="tag green">${t('referralDone')}</span>` : ''}
    </li>`;
  }).join('') : `<li class="empty">${t('noRecords')}</li>`;
}

function renderSamples() {
  $('#samples').innerHTML = SAMPLES.map((s, i) => `<button class="sample" data-sample="${i}"><b>${esc(s.tag[state.lang])}</b>“${esc(s.text)}”</button>`).join('');
}

const FIELDS = [
  ['patient_name', { hi: 'नाम', en: 'Name' }],
  ['visit_type', { hi: 'विज़िट', en: 'Visit' }],
  ['pregnancy_month', { hi: 'गर्भ का महीना', en: 'Pregnancy month' }],
  ['child_age_months', { hi: 'उम्र (महीने)', en: 'Age (months)' }],
  ['bp', { hi: 'बीपी', en: 'BP' }],
  ['weight_kg', { hi: 'वज़न', en: 'Weight' }],
  ['symptoms', { hi: 'लक्षण', en: 'Symptoms' }],
  ['vaccine_given', { hi: 'टीका', en: 'Vaccine' }],
];

function fieldValue(r, key) {
  const L = state.lang;
  switch (key) {
    case 'visit_type': return r.visit_type ? VISIT_TYPES[r.visit_type][L] : null;
    case 'bp': return r.bp_systolic ? `${r.bp_systolic}/${r.bp_diastolic}` : null;
    case 'weight_kg': return r.weight_kg ? `${r.weight_kg} kg` : null;
    case 'symptoms': return r.symptoms?.length ? r.symptoms.map((s) => symptomLabel(s, L)).join(', ') : null;
    case 'vaccine_given': return r.vaccine_given ? vaccineLabel(r.vaccine_given, L) : null;
    default: return r[key] ?? null;
  }
}

function renderReview(record, changed = []) {
  const hide = (key) => (key === 'pregnancy_month' && record.visit_type && record.visit_type !== 'pregnancy')
    || (key === 'child_age_months' && record.visit_type === 'pregnancy');
  const highBp = record.bp_systolic >= 140 || record.bp_diastolic >= 90;
  $('#reviewCard').innerHTML = `<dl>${FIELDS.filter(([k]) => !hide(k)).map(([k, label]) => {
    const val = fieldValue(record, k);
    const cls = [val == null ? 'is-empty' : '', changed.includes(k) ? 'is-changed' : '', k === 'bp' && highBp ? 'is-alert' : ''].join(' ');
    return `<div class="field ${cls}"><dt>${label[state.lang]}</dt><dd>${val == null ? '—' : esc(String(val))}</dd></div>`;
  }).join('')}</dl>`;
}

/* ---------------- Under-the-hood panel ---------------- */

function setLoop(step) {
  const order = ['listen', 'understand', 'readback', 'confirm', 'check'];
  const idx = order.indexOf(step);
  $$('#loop li').forEach((li, i) => {
    li.classList.toggle('is-active', i === idx);
    li.classList.toggle('is-done', idx > -1 && i < idx);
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
  if (engine) $('#hoodMs').textContent = `· ${engine === 'claude' ? 'Claude' : 'on-device rules'}${ms != null ? ` · ${ms} ms` : ''}`;
  if (rules) $('#hoodRules').textContent = rules.length ? rules.map((r) => `${r.id} (${r.level})`).join(', ') : 'None. No referral needed.';
}

/* ---------------- Sheet + speech helpers ---------------- */

function openSheet(phase) {
  $('#sheet').hidden = false;
  ['listen', 'review', 'result'].forEach((p) => { $(`#phase-${p}`).hidden = p !== phase; });
  $('#typeForm').hidden = phase === 'result';
}

function closeSheet() {
  state.flow++;
  queuedInput = null;
  resolveManual({ text: '', source: 'none', error: 'aborted' });
  voice.stopListening();
  voice.cancelSpeech();
  $('#sheet').hidden = true;
  setLoop(null);
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 2600);
}

async function say(text, flow) {
  if (flow !== state.flow) return;
  $('#askLine').textContent = text;
  await voice.speak(text, ttsLang());
}

// Buttons and typed text resolve whichever wait is active: the mic or a manual wait.
// A tap that lands while the app is still speaking is queued for the next listen.
let pendingManual = null;
let queuedInput = null;
function resolveManual(value) {
  if (!pendingManual) return false;
  const r = pendingManual;
  pendingManual = null;
  r(value);
  return true;
}
function manualInput(text) {
  if (resolveManual({ text, confidence: 1, source: 'typed' })) return;
  if (!voice.submitTyped(text)) queuedInput = text;
}
const waitManual = () => new Promise((resolve) => { pendingManual = resolve; });

/** Listen once, showing the live transcript. Falls back to buttons/typing. */
async function hear(flow, { retries = 1 } = {}) {
  if (queuedInput) { const text = queuedInput; queuedInput = null; return { text, source: 'typed' }; }
  let useMic = voice.canListen;
  $('#liveTranscript').textContent = '';
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = useMic
      ? await voice.listen({ onInterim: (fin, int) => { $('#liveTranscript').innerHTML = `${esc(fin)}<span class="interim">${esc(int)}</span>`; } })
      : await waitManual();
    if (flow !== state.flow) return null;
    if (res.text) return res;
    if (res.error === 'aborted') return null;
    if (['not-allowed', 'service-not-allowed', 'start-failed', 'audio-capture'].includes(res.error)) {
      toast(t('noMic'));
      useMic = false;
      attempt--;
      continue;
    }
    if (attempt < retries) await say(t('notClear'), flow);
  }
  const res = await waitManual();
  return flow === state.flow && res.text ? res : null;
}

async function typewriter(text, flow) {
  const el = $('#liveTranscript');
  for (let i = 0; i <= text.length; i += 2) {
    if (flow !== state.flow) return;
    el.textContent = text.slice(0, i);
    await new Promise((r) => setTimeout(r, 22));
  }
  el.textContent = text;
}

async function understand(text) {
  const started = performance.now();
  try {
    const res = await fetch('/api/parse', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch {
    return { record: parseVisit(text), engine: 'rules', ms: Math.round(performance.now() - started), offline: true };
  }
}

/* ---------------- The voice loop ---------------- */

async function visitFlow(sampleText = null) {
  const flow = ++state.flow;
  voice.cancelSpeech();
  openSheet('listen');
  setLoop('listen');
  $('#listenTitle').textContent = t('listening');
  $('#orb').className = 'orb';
  $('#listenHint').textContent = voice.canListen ? t('listenHint') : t('noMic');
  $('#askLine').textContent = '';

  let heard;
  if (sampleText) {
    await typewriter(sampleText, flow);
    heard = { text: sampleText, source: 'typed' };
  } else {
    heard = await hear(flow, { retries: 1 });
  }
  if (!heard || flow !== state.flow) return;

  // Commands work from the main mic too ("aaj kiske ghar jaana hai?").
  const intent = classifyIntent(heard.text);
  if (intent && intent.type !== 'confirm') return handleCommand(intent);

  setLoop('understand');
  $('#listenTitle').textContent = t('thinking');
  $('#orb').className = 'orb is-thinking';
  showHood({ transcript: heard.text });
  const { record: parsed, engine, ms } = await understand(heard.text);
  if (flow !== state.flow) return;
  let record = { ...parsed, symptoms: parsed.symptoms || [] };
  showHood({ record, engine, ms });
  $('#hoodRules').textContent = 'Runs after she confirms';

  openSheet('review');
  renderReview(record);

  // Ask only for what is missing.
  for (const field of missingRequired(record)) {
    setLoop('readback');
    await say(field === 'patient_name' ? t('askName') : t('askType'), flow);
    setLoop('confirm');
    const ans = await hear(flow, { retries: 1 });
    if (!ans) return;
    if (field === 'patient_name') record.patient_name = extractName(`naam ${ans.text}`) || ans.text.trim();
    else Object.assign(record, extractAges(ans.text));
    renderReview(record, [field]);
    showHood({ record });
  }

  // Question values that are not realistic.
  for (const f of implausibleFields(record)) {
    const isBp = f.startsWith('bp');
    const label = isBp ? 'BP' : f === 'weight_kg' ? (state.lang === 'hi' ? 'वज़न' : 'weight') : (state.lang === 'hi' ? 'महीना' : 'month');
    const val = isBp ? `${record.bp_systolic}/${record.bp_diastolic}` : record[f];
    renderReview(record, [isBp ? 'bp' : f]);
    await say(t('checkQuestion')(label, val), flow);
    const ans = await hear(flow, { retries: 0 });
    if (!ans) return;
    if (classifyIntent(ans.text)?.type !== 'confirm' && ans.text !== '__confirm__') record = applyCorrection(record, ans.text).record;
    if (isBp) break; // one question covers both BP numbers
  }

  // Read back and confirm, as many rounds as needed.
  let changed = [];
  let speakFirst = true;
  for (let round = 0; round < 8; round++) {
    renderReview(record, changed);
    showHood({ record });
    if (speakFirst) {
      setLoop('readback');
      await say(round === 0 ? readBack(record, state.lang) : `${t('changedTo')} ${readBack(record, state.lang)}`, flow);
    }
    speakFirst = true;
    setLoop('confirm');
    const ans = await hear(flow, { retries: 0 });
    if (!ans) return;
    const cmd = classifyIntent(ans.text);
    if (ans.text === '__confirm__' || cmd?.type === 'confirm') return save(record, flow);
    if (ans.text === '__redo__' || cmd?.type === 'redo') return visitFlow();
    if (cmd?.type === 'cancel') return closeSheet();
    if (ans.text === '__correct__') {
      await say(t('askFix'), flow);
      speakFirst = false;
      changed = [];
      continue;
    }
    const fix = applyCorrection(record, ans.text);
    showHood({ transcript: ans.text });
    if (!fix.changed.length) { await say(t('notUnderstood'), flow); speakFirst = false; changed = []; continue; }
    record = fix.record;
    changed = fix.changed;
  }
}

async function save(record, flow) {
  setLoop('check');
  const hits = checkDangerSigns(record);
  const toSave = { ...record, referral: hits.length > 0, referral_done: false };
  state.visits = store.addVisit(state.visits, toSave);
  showHood({ rules: hits });
  renderAll();

  openSheet('result');
  const msg = referralMessage(hits, state.lang);
  const urgent = hits.some((h) => h.level === 'urgent');
  const instruction = msg ? msg.split(/[।.]\s*/).slice(1).join(' ').trim() : '';
  $('#resultBox').innerHTML = `
    <div class="result ok"><div class="big" aria-hidden="true">✓</div><h3>${t('savedTitle')}</h3><p>${esc(record.patient_name || '')}</p></div>
    ${hits.length
      ? `<div class="alert ${urgent ? 'urgent' : ''}" role="alert"><h3>🚩 ${t('dangerTitle')}</h3><ul>${hits.map((h) => `<li>${esc(h[state.lang])}</li>`).join('')}</ul><p>${esc(instruction)}</p></div>`
      : `<p class="hint">${t('noDanger')}</p>`}`;
  await say(hits.length ? `${t('saved')} ${msg}` : `${t('saved')} ${t('noDanger')}`, flow);
}

async function handleCommand(intent) {
  closeSheet();
  if (intent.type === 'today') {
    switchScreen('today');
    await voice.speak(planSentence(todayPlan(state.visits), state.lang), ttsLang());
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

/* ---------------- Wiring ---------------- */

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
  toast(t('exported'));
}

function wire() {
  $('#micFab').addEventListener('click', () => visitFlow());
  $('#sheetClose').addEventListener('click', closeSheet);
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

  $('#typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#typeInput').value.trim();
    if (!v) return;
    $('#typeInput').value = '';
    $('#liveTranscript').textContent = v;
    voice.cancelSpeech();
    manualInput(v);
  });

  $('#btnConfirm').addEventListener('click', () => { voice.cancelSpeech(); manualInput('__confirm__'); });
  $('#btnRedo').addEventListener('click', () => { voice.cancelSpeech(); manualInput('__redo__'); });
  $('#btnCorrect').addEventListener('click', () => { voice.cancelSpeech(); manualInput('__correct__'); });
  $('#btnNext').addEventListener('click', () => visitFlow());
  $('#btnDone').addEventListener('click', closeSheet);

  $('#samples').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sample]');
    if (b) visitFlow(SAMPLES[Number(b.dataset.sample)].text);
  });

  $$('.tab').forEach((b) => b.addEventListener('click', () => switchScreen(b.dataset.screen)));
  $$('.filter').forEach((b) => b.addEventListener('click', () => setFilter(b.dataset.filter)));
  $('#searchInput').addEventListener('input', (e) => { state.query = e.target.value; renderRecords(); });
  $('#searchMic').addEventListener('click', async () => {
    if (!voice.canListen) return toast(t('noMic'));
    toast(t('listening'));
    const res = await voice.listen({});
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
  $('#speakPlan').addEventListener('click', () => voice.speak(planSentence(todayPlan(state.visits), state.lang), ttsLang()));
  $('#langToggle').addEventListener('click', () => { state.lang = state.lang === 'hi' ? 'en' : 'hi'; applyI18n(); });
  $('#resetDemo').addEventListener('click', () => { state.visits = store.resetDemo(); renderAll(); toast(t('reset')); });
}

async function init() {
  wire();
  applyI18n();
  try {
    const h = await (await fetch('/api/health')).json();
    state.engine = h.engine;
  } catch { state.engine = 'rules'; }
  $('#engineBadge').textContent = state.engine === 'claude' ? 'Parser: Claude, rules fallback' : 'Parser: on-device rules (no key)';
}

init();
