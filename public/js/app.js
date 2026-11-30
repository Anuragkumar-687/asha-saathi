// ASHA Saathi app controller: the guided voice loop and the screens.
import * as voice from './voice.js';
import { parseVisit, applyCorrection, missingRequired, implausibleFields, extractName, extractAges, EMPTY_RECORD } from './core/parser.js';
import { nextQuestion, applyAnswer, QUESTIONS } from './core/interview.js';
import { checkDangerSigns, referralMessage } from './core/rules.js';
import { classifyIntent, readBack, todayPlan, planSentence } from './core/assistant.js';
import { VISIT_TYPES, symptomLabel, vaccineLabel } from './core/lexicon.js';
import { openReferrals, followupQuestion, classifyFollowup, applyFollowup, followupReply } from './core/followup.js';
import { patientSummary, patientVisits, summarySentence } from './core/timeline.js';
import * as store from './store.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const icon = (name, cls = '') => `<svg class="i ${cls}"><use href="#i-${name}"/></svg>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
  $('#orb').className = `orb ${kind}`;
  // Live mic level drives the orb on desktop; phones keep a CSS pulse, because a
  // second mic stream can stop speech recognition on Android.
  if (kind === 'listening' && USE_METER) voice.startLevel((l) => $('#orb').style.setProperty('--lvl', l.toFixed(3)));
  else { voice.stopLevel(); $('#orb').style.setProperty('--lvl', '0'); }
}

const USE_METER = window.matchMedia?.('(pointer: fine)').matches ?? false;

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
    ? plan.map((i) => `<li class="plan-item ${i.kind} ${i.escalate ? 'escalate' : ''}">
        <button class="plan-main" data-patient="${esc(i.name)}" aria-label="${esc(i.name)}: history">
          <span class="plan-ic">${icon(icons[i.kind])}</span>
          <span class="plan-txt"><b>${esc(i.name)}</b><span>${esc(i.hi)}</span><em>${esc(i.en)}</em></span>
        </button>
        ${i.kind === 'referral' ? `<button class="plan-ask" data-followup="${esc(i.visit_id)}">${icon('mic')}पूछें<em>Ask</em></button>` : ''}
      </li>`).join('')
    : '<li class="empty">आज कोई घर बाकी नहीं · No homes due today</li>';
  const open = openReferrals(state.visits);
  $('#followupBtn').hidden = open.length === 0;
  $('#followupCount').textContent = open.length;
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
      <div class="record-top"><button class="name-btn" data-patient="${esc(v.patient_name || '')}">${esc(v.patient_name || '—')}${icon('chevron')}</button><time>${when}</time></div>
      <p>${esc(summary(v))}</p>
      ${open ? `<div class="rec-actions"><span class="tag-pill red">${icon('flag')}रेफ़रल बाकी · Referral open</span><button class="link-btn" data-followup="${v.id}">${icon('mic')}पहुँचीं? पूछें · Follow up</button></div>` : ''}
      ${v.referral && v.referral_done ? `<div class="rec-actions"><span class="tag-pill green">${icon('check')}पीएचसी पहुँचीं · Reached PHC</span></div>` : ''}
    </li>`;
  }).join('') : '<li class="empty">कोई रिकॉर्ड नहीं मिला · No records found</li>';
}

function renderSamples() {
  $('#samples').innerHTML = SAMPLES.map((s, i) => `<button class="sample" data-sample="${i}">
      <span class="play">${icon('chevron')}</span>
      <span><span class="tag">${esc(s.tag)}</span><br>“${esc(s.text)}”</span>
    </button>`).join('');
}

/** Chips with what the interview has filled so far. */
function renderFilled(record) {
  const plain = new Set(['patient_name', 'visit_type', 'symptoms', 'vaccine_given']);
  const chips = FIELDS
    .map(([k, ic, hi]) => [k, ic, hi, fieldValue(record, k)])
    .filter(([, , , v]) => v != null)
    .map(([k, ic, hi, v]) => `<span class="chk on">${icon(ic)}${plain.has(k) ? '' : `${hi} `}${esc(String(v))}</span>`);
  $('#checklist').innerHTML = chips.join('');
  $('#filledBox').hidden = chips.length === 0;
}

const isBlank = (v) => v == null || (Array.isArray(v) && v.length === 0);

function showQuestion(q, n, first, total = 0) {
  state.currentQ = q;
  $('#qBar').style.width = total ? `${Math.max(6, Math.round(((n - 1) / total) * 100))}%` : '0%';
  $('#qBar').parentElement.hidden = !total;
  $('#qStep').textContent = n ? `सवाल ${n} · Question ${n}` : 'पूछिए · Ask';
  $('#qText').textContent = q.hi;
  $('#qEn').textContent = q.en;
  $('#qHint').textContent = q.hint || '';
  $('#qHint').hidden = !q.hint;
  $('#qTip').hidden = !first;
  $('#btnSkip').hidden = !n || q.id === 'patient_name';
  $('#liveTranscript').innerHTML = '<span class="faint">…</span>';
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
  voice.stopLevel();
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
async function hear(flow, { silenceMs = 2200, finalSilenceMs, maxMs = 30000, retryOnSilence = true, label } = {}) {
  if (flow !== state.flow) return null; // a cancelled flow must never take the next answer
  if (queued) {
    const text = queued;
    queued = null;
    if (text !== '__retry__') return { text, source: 'typed' };
  }
  let retried = false;
  for (;;) {
    if (state.micBlocked || !voice.canListen || !navigator.onLine) {
      setStatus('waiting', navigator.onLine
        ? 'नीचे लिखें या बटन दबाएँ · Type below or use the buttons'
        : 'ऑफ़लाइन: नीचे लिखें · Offline: type below');
      $('#btnDone').hidden = true;
      const m = await waitManual();
      return flow === state.flow && m.text ? m : null;
    }
    setStatus('listening', label);
    $('#btnDone').hidden = $('#phase-listen').hidden;
    $('#btnDone').innerHTML = `${icon('check')}बोल दिया · Done`;
    state.listening = true;
    const r = await voice.listen({
      silenceMs, maxMs, finalSilenceMs: finalSilenceMs ?? Math.min(silenceMs, 800),
      onInterim: (fin, int) => {
        $('#liveTranscript').innerHTML = `${esc(fin)} <span class="interim">${esc(int)}</span>`;
        if ($('#phase-listen').hidden) $('#statusText').textContent = `“${`${fin} ${int}`.trim()}”`;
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
      state.micBlockReason = 'network';
      showBanner('<b>इंटरनेट चाहिए · Speech needs internet.</b> Chrome speech recognition works online. You can type meanwhile; records still save on this phone.');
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
    await new Promise((r) => setTimeout(r, 20));
  }
  el.textContent = text;
}

/* ---------------- The voice loop ---------------- */

/** Ask "aaj kiske ghar jaana hai?" style commands. */
async function commandFlow() {
  const flow = ++state.flow;
  queued = null;
  voice.stopSpeaking();
  openSheet('listen');
  $('#filledBox').hidden = true;
  showQuestion({ hi: 'पूछिए: “आज किसके घर जाना है?”', en: "Ask: whose homes are due today?", hint: 'या: “मीना देवी का रिकॉर्ड दिखाओ”' }, 0, false);
  const ans = await hear(flow, { silenceMs: 1600, maxMs: 12000 });
  if (!ans) return;
  const intent = classifyIntent(ans.text);
  if (intent && intent.type !== 'confirm') return handleCommand(intent);
  closeSheet();
  toast('समझ नहीं आया · Not understood. Try “आज किसके घर जाना है?”');
}

/** The visit interview: one question at a time, skipping what she already said. */
async function visitFlow({ sample = null } = {}) {
  const flow = ++state.flow;
  queued = null;
  voice.stopSpeaking();
  openSheet('listen');
  setLoop('listen');
  $('#hoodRules').textContent = 'Run after she confirms.';

  let record = { ...EMPTY_RECORD, symptoms: [] };
  const asked = new Set();
  const retried = new Set();
  let first = true;
  renderFilled(record);

  // A long first answer (or a sample) is a whole visit: use the full parser.
  const takeWholeVisit = async (text) => {
    setLoop('understand');
    setStatus('thinking');
    showHood({ transcript: text });
    const { record: parsed, engine, ms } = await understand(text);
    const merged = { ...record };
    for (const [k, v] of Object.entries(parsed)) if (v != null && !(Array.isArray(v) && !v.length)) merged[k] = v;
    merged.symptoms = merged.symptoms || [];
    showHood({ record: merged, engine, ms });
    return merged;
  };

  if (sample) {
    showQuestion(nextQuestion(record, asked), 1, true);
    setStatus('listening', 'सैंपल · Sample visit');
    await typewriter(sample, flow);
    if (flow !== state.flow) return;
    record = await takeWholeVisit(sample);
    if (flow !== state.flow) return;
    renderFilled(record);
    first = false;
  }

  for (let guard = 0; guard < 20; guard++) {
    const q = nextQuestion(record, asked);
    if (!q) break;
    // Number = questions already settled (asked, or filled by an earlier long answer) + 1.
    const applicable = record.visit_type ? QUESTIONS.filter((x) => x.applies(record)) : QUESTIONS.filter((x) => x.applies({ visit_type: 'pregnancy' }));
    const settled = applicable.filter((x) => x.id !== q.id && (asked.has(x.id) || !isBlank(record[x.field]))).length;
    showQuestion(q, settled + 1, first, applicable.length);
    setLoop('listen');
    await say(q.hi, flow);
    const ans = await hear(flow, { silenceMs: first ? 2600 : 1800, finalSilenceMs: first ? 1800 : 800, maxMs: first ? 30000 : 15000, label: 'सुन रही हूँ, बोलिए · Listening, please answer' });
    if (!ans) return;
    if (ans.text === '__replay__' || ans.text === '__retry__') continue;
    if (ans.text === '__skip__') { asked.add(q.id); continue; }

    if (first) {
      const intent = classifyIntent(ans.text);
      if (intent && intent.type !== 'confirm') return handleCommand(intent);
    }

    let filled;
    if (first && ans.text.trim().split(/\s+/).length > 4) {
      record = await takeWholeVisit(ans.text);
      if (flow !== state.flow) return;
      const v = record[q.field];
      filled = Array.isArray(v) ? v.length > 0 : v != null;
    } else {
      showHood({ transcript: ans.text });
      const res = applyAnswer(record, q.id, ans.text);
      record = res.record;
      filled = res.filled || res.skipped;
      showHood({ record });
    }
    first = false;
    renderFilled(record);

    if (filled || retried.has(q.id)) asked.add(q.id);
    else {
      retried.add(q.id);
      await say('समझ नहीं आया, कृपया फिर से बताइए।', flow);
    }
  }
  if (flow !== state.flow) return;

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
  // Compare with her earlier visits: a rising BP is worth saying even below the referral line.
  const history = patientSummary(state.visits, record.patient_name);
  const rising = history && history.visits.length > 1 && history.trend === 'rising' && record.bp_systolic;
  const firstBp = rising ? history.bp[Math.max(0, history.bp.length - 3)] : null;
  const trendHi = rising ? `पिछली विज़िट से बीपी बढ़ रहा है: ${firstBp.sys}/${firstBp.dia} से ${record.bp_systolic}/${record.bp_diastolic}।` : '';
  $('#resultBox').innerHTML = `
    <div class="result"><div class="big">${icon('check')}</div><h3>विज़िट सेव हो गई</h3><p>Visit saved · ${esc(record.patient_name || '')}</p></div>
    ${rising ? `<button class="trend-note" data-patient="${esc(record.patient_name)}">${icon('pulse')}<span><b>${esc(trendHi)}</b><em>BP rising since earlier visits. Tap to see her history.</em></span></button>` : ''}
    ${hits.length
      ? `<div class="alert ${urgent ? 'urgent' : ''}" role="alert"><h3>${icon('alert')}खतरे का संकेत · Danger sign</h3>
          <ul>${hits.map((h) => `<li>${esc(h.hi)} · ${esc(h.en)}</li>`).join('')}</ul>
          <p><b>${esc(instruction(msg))}</b><br>${esc(instruction(msgEn))}</p></div>`
      : `<p class="ok-note">${icon('check')}कोई खतरे का संकेत नहीं · No danger signs</p>`}`;
  setStatus('done');
  await say(`${hits.length ? `सेव हो गया। ${msg}` : 'सेव हो गया। कोई खतरे का संकेत नहीं मिला।'} ${trendHi}`.trim(), flow);
  if (flow === state.flow) setStatus('done');
}

/**
 * Referral follow-up by voice: "Meena Devi ko 2 din pehle refer kiya tha. Kya ve PHC pahunchin?"
 * "haan" closes the referral, "nahi" logs the attempt; after 3 days she is told to inform the ANM.
 */
async function followupFlow(onlyId = null) {
  const flow = ++state.flow;
  queued = null;
  voice.stopSpeaking();
  closePatient();
  let items = openReferrals(state.visits);
  if (onlyId) {
    const v = state.visits.find((x) => x.id === onlyId);
    items = items.filter((i) => i.id === onlyId || (v && i.name === v.patient_name));
  }
  if (!items.length) { toast('कोई रेफ़रल बाकी नहीं · No open referrals'); return; }
  openSheet('listen');
  setLoop(null);
  $('#filledBox').hidden = true;
  let closed = 0;
  let answered = 0;
  for (let n = 0; n < items.length; n++) {
    const item = items[n];
    const q = { id: 'followup', hi: followupQuestion(item, 'hi'), en: followupQuestion(item, 'en'), hint: 'जैसे: “हाँ, पहुँच गई” या “नहीं, अभी नहीं गई”' };
    let outcome = null;
    for (let attempt = 0; attempt < 2 && !outcome; attempt++) {
      showQuestion(q, n + 1, false, items.length);
      $('#qStep').textContent = `रेफ़रल फ़ॉलो-अप ${n + 1}/${items.length} · Referral follow-up`;
      await say(attempt ? 'समझ नहीं आया। “हाँ” या “नहीं” बोलें।' : q.hi, flow);
      const ans = await hear(flow, { silenceMs: 1600, maxMs: 12000, label: 'बोलें “हाँ” या “नहीं” · Say haan or nahi' });
      if (!ans) return;
      if (ans.text === '__skip__') break;
      if (ans.text === '__replay__' || ans.text === '__retry__') { attempt--; continue; }
      outcome = ans.text === '__confirm__' ? 'reached' : classifyFollowup(ans.text);
    }
    if (flow !== state.flow) return;
    if (!outcome) continue;
    const visit = state.visits.find((v) => v.id === item.id);
    state.visits = store.updateVisit(state.visits, item.id, applyFollowup(visit, outcome));
    answered++;
    if (outcome === 'reached') closed++;
    renderAll();
    $('#liveTranscript').innerHTML = `<b>${esc(followupReply(outcome, item))}</b><br><span class="faint">${esc(followupReply(outcome, item, 'en'))}</span>`;
    await say(followupReply(outcome, item), flow);
  }
  if (flow !== state.flow) return;
  closeSheet();
  if (answered) toast(`${closed} रेफ़रल पूरे, ${answered - closed} बाकी · ${closed} closed, ${answered - closed} still open`);
}

/* ---------------- Patient history ---------------- */

function bpChart(points) {
  if (points.length < 2) return '';
  const W = 320, H = 150, L = 52, R = 32, T = 18, B = 28;
  const vals = points.flatMap((p) => [p.sys, p.dia]);
  const lo = Math.min(...vals, 70) - 5;
  const hi = Math.max(...vals, 150) + 5;
  const x = (i) => L + (i * (W - L - R)) / (points.length - 1);
  const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const line = (k) => points.map((p, i) => `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(' ');
  const day = (iso) => new Date(iso).toLocaleDateString('hi-IN', { day: 'numeric', month: 'short' });
  return `<svg class="bp-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="BP over visits: ${points.map((p) => `${p.sys}/${p.dia}`).join(', ')}">
    <line class="limit" x1="${L}" x2="${W - R}" y1="${y(140)}" y2="${y(140)}"/><text class="limit-t" x="${L - 6}" y="${y(140) + 4}" text-anchor="end">140</text>
    <line class="limit" x1="${L}" x2="${W - R}" y1="${y(90)}" y2="${y(90)}"/><text class="limit-t" x="${L - 6}" y="${y(90) + 4}" text-anchor="end">90</text>
    <polyline class="sys" points="${line('sys')}"/><polyline class="dia" points="${line('dia')}"/>
    ${points.map((p, i) => `<circle class="sys-d ${p.sys >= 140 ? 'hot' : ''}" cx="${x(i)}" cy="${y(p.sys)}" r="4.5"/><text class="val" x="${x(i)}" y="${y(p.sys) - 9}" text-anchor="middle">${p.sys}/${p.dia}</text>
      <circle class="dia-d" cx="${x(i)}" cy="${y(p.dia)}" r="3.5"/><text class="day" x="${x(i)}" y="${H - 8}" text-anchor="middle">${day(p.at)}</text>`).join('')}
  </svg>`;
}

function openPatient(name) {
  const s = patientSummary(state.visits, name);
  if (!s) return;
  state.patient = s.name;
  const type = s.visit_type ? VISIT_TYPES[s.visit_type] : null;
  const trendText = {
    rising: ['बीपी बढ़ रहा है', 'BP rising', 'bad'],
    falling: ['बीपी कम हो रहा है', 'BP falling', 'good'],
    stable: ['बीपी स्थिर है', 'BP stable', 'good'],
  }[s.trend];
  const due = s.next ? new Date(s.next.date) : null;
  const dueDays = due ? Math.ceil((due - new Date()) / 86400000) : null;
  const dueWhen = due ? `${due.toLocaleDateString('hi-IN', { day: 'numeric', month: 'long' })}${dueDays < 0 ? ' · छूट गई / overdue' : dueDays === 0 ? ' · आज / today' : ''}` : '';
  const weight = s.weight.length >= 2 ? `${s.weight[0].kg} → ${s.weight[s.weight.length - 1].kg} kg` : s.weight[0] ? `${s.weight[0].kg} kg` : null;
  const openRef = openReferrals(state.visits).find((r) => r.name === s.name);

  $('#patientBody').innerHTML = `
    <div class="pt-head">
      <span class="pt-avatar">${icon('user')}</span>
      <div><h3>${esc(s.name)}</h3><p>${type ? `${esc(type.hi)} · ${esc(type.en)} · ` : ''}${s.visits.length} विज़िट / visits</p></div>
    </div>
    ${openRef ? `<div class="pt-alert">${icon('flag')}<span><b>${openRef.days === 0 ? 'आज रेफ़र किया, पीएचसी पहुँचना बाकी' : `रेफ़रल ${openRef.days} दिन से बाकी`}</b><em>${openRef.days === 0 ? 'Referred today, not yet at the PHC' : `Referral open ${openRef.days} days`}${openRef.attempts ? ` · asked ${openRef.attempts}×` : ''}</em></span><button class="pill-btn" data-followup="${esc(openRef.id)}">${icon('mic')}पूछें</button></div>` : ''}
    ${s.bp.length >= 2 ? `<div class="pt-card"><div class="pt-card-h">${icon('pulse')}<b>बीपी · Blood pressure</b>${trendText ? `<span class="trend ${trendText[2]}">${trendText[0]} · ${trendText[1]}</span>` : ''}</div>${bpChart(s.bp)}</div>` : ''}
    <div class="pt-facts">
      ${s.next ? `<div>${icon('calendar')}<span><b>${esc(s.next.hi)}</b><em>${esc(s.next.en)} · ${esc(dueWhen)}</em></span></div>` : ''}
      ${weight ? `<div>${icon('scale')}<span><b>वज़न · Weight</b><em>${esc(weight)}</em></span></div>` : ''}
    </div>
    <p class="live-label">सभी विज़िट · All visits</p>
    <ol class="pt-visits">${[...s.visits].reverse().map((v) => `<li><time>${new Date(v.created_at).toLocaleDateString('hi-IN', { day: 'numeric', month: 'short' })}</time><span>${esc(summary(v)) || '—'}${v.referral ? `<br><em class="${v.referral_done ? 'ok' : 'bad'}">${v.referral_done ? 'रेफ़रल पूरा · Reached PHC' : 'रेफ़रल बाकी · Referral open'}</em>` : ''}</span></li>`).join('')}</ol>`;
  $('#patientSheet').hidden = false;
  $('#patientSheet .sheet-body').scrollTop = 0;
}

function closePatient() {
  if ($('#patientSheet').hidden) return;
  $('#patientSheet').hidden = true;
  voice.stopSpeaking();
}

async function handleCommand(intent) {
  closeSheet();
  if (intent.type === 'followup') return followupFlow();
  if (intent.type === 'today') {
    switchScreen('today');
    toast('आज का प्लान सुना रही हूँ · Reading today\'s plan');
    await voice.speak(planSentence(todayPlan(state.visits)), 'hi-IN');
  } else if (intent.type === 'search') {
    switchScreen('records');
    state.query = intent.query;
    $('#searchInput').value = intent.query;
    renderRecords();
    if (patientVisits(state.visits, intent.query).length) openPatient(intent.query);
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
  $('#askPlan').addEventListener('click', () => commandFlow());
  $('#btnSkip').addEventListener('click', () => { voice.stopSpeaking(); deliver('__skip__'); });
  $('#qReplay').addEventListener('click', () => { voice.stopSpeaking(); deliver('__replay__'); });
  $('#sheetClose').addEventListener('click', closeSheet);
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#guideOverlay').hidden) showGuide(false);
      else if (!$('#sheet').hidden) closeSheet();
      else closePatient();
    }
  });

  $('#orb').addEventListener('click', () => { if (state.listening) voice.finishListening(); });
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
  // Any name opens her history; any "Ask" button starts the referral follow-up.
  document.addEventListener('click', (e) => {
    const f = e.target.closest('[data-followup]');
    if (f) { followupFlow(f.dataset.followup); return; }
    const p = e.target.closest('[data-patient]');
    if (p?.dataset.patient) { if (!$('#sheet').hidden) closeSheet(); openPatient(p.dataset.patient); }
  });
  $('#followupBtn').addEventListener('click', () => followupFlow());
  $('#patientClose').addEventListener('click', closePatient);
  $('#patientSheet').addEventListener('click', (e) => { if (e.target.id === 'patientSheet') closePatient(); });
  $('#patientSpeak').addEventListener('click', () => {
    const s = patientSummary(state.visits, state.patient);
    if (s) voice.speak(summarySentence(s), 'hi-IN');
  });
  $('#installBtn').addEventListener('click', async () => {
    if (!state.installPrompt) return;
    state.installPrompt.prompt();
    await state.installPrompt.userChoice.catch(() => null);
    state.installPrompt = null;
    $('#installBtn').hidden = true;
  });
  $('#exportCsv').addEventListener('click', exportCsv);
  $('#speakPlan').addEventListener('click', () => voice.speak(planSentence(todayPlan(state.visits)), 'hi-IN'));
  $('#resetDemo').addEventListener('click', () => { state.visits = store.resetDemo(); renderAll(); toast('सैंपल डेटा फिर से लोड · Sample data reset'); });
  $('#helpBtn').addEventListener('click', () => showGuide(true));
  $('#guideStart').addEventListener('click', () => showGuide(false));
}

/* ---------------- Installable + offline ---------------- */

function setupPwa() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* app still works online */ });
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.installPrompt = e;
    $('#installBtn').hidden = false;
  });
  window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; toast('ऐप इंस्टॉल हो गया · App installed'); });
  const net = () => {
    const off = !navigator.onLine;
    $('#netPill').hidden = !off;
    if (!off && state.micBlockReason === 'network') {
      state.micBlocked = false;
      state.micBlockReason = null;
      $('#browserBanner').hidden = true;
    }
  };
  window.addEventListener('online', () => { net(); toast('ऑनलाइन · Back online'); });
  window.addEventListener('offline', () => { net(); toast('ऑफ़लाइन: रिकॉर्ड इसी फ़ोन में सेव होंगे · Offline: records save on this phone'); });
  net();
}

async function init() {
  wire();
  setupPwa();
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
