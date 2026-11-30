import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseVisit, applyCorrection, missingRequired, implausibleFields } from '../public/js/core/parser.js';
import { checkDangerSigns, referralMessage } from '../public/js/core/rules.js';
import { classifyIntent, readBack, todayPlan, planSentence } from '../public/js/core/assistant.js';

test('parses a Devanagari pregnancy visit (as Chrome hi-IN returns it)', () => {
  const r = parseVisit('सुनीता देवी सात महीने की गर्भवती बीपी 130 बाय 90 पैरों में सूजन टीटी का दूसरा टीका लग गया');
  assert.equal(r.patient_name, 'सुनीता देवी');
  assert.equal(r.visit_type, 'pregnancy');
  assert.equal(r.pregnancy_month, 7);
  assert.equal(r.bp_systolic, 130);
  assert.equal(r.bp_diastolic, 90);
  assert.deepEqual(r.symptoms, ['swelling']);
  assert.equal(r.vaccine_given, 'TT2');
});

test('parses the same visit in Hinglish (Roman script)', () => {
  const r = parseVisit('Sunita Devi, saat mahine ki garbhvati, BP 130 by 90, pairon mein sujan, TT ka doosra teeka lag gaya');
  assert.equal(r.patient_name, 'Sunita Devi');
  assert.equal(r.pregnancy_month, 7);
  assert.equal(r.bp_systolic, 130);
  assert.equal(r.vaccine_given, 'TT2');
});

test('parses a child vaccine visit with weight', () => {
  const r = parseVisit('रानी देवी का बेटा 3 महीने का पेंटा का टीका लगा वजन 5.6 किलो');
  assert.equal(r.visit_type, 'child');
  assert.equal(r.child_age_months, 3);
  assert.equal(r.vaccine_given, 'PENTA');
  assert.equal(r.weight_kg, 5.6);
});

test('detects a newborn from age in days', () => {
  const r = parseVisit('पूजा कुमारी 6 दिन का बच्चा बुखार है दूध नहीं पी रहा');
  assert.equal(r.visit_type, 'newborn');
  assert.deepEqual(r.symptoms.sort(), ['fever', 'not_feeding']);
});

test('never guesses: unmentioned fields stay empty', () => {
  const r = parseVisit('पूजा देवी 6 महीने गर्भवती');
  assert.equal(r.bp_systolic, null);
  assert.equal(r.weight_kg, null);
  assert.equal(r.vaccine_given, null);
  assert.deepEqual(r.symptoms, []);
});

test('BP variants: upar, slash, बटा', () => {
  assert.equal(parseVisit('meena 8 mahine pregnant bp 140 upar 95').bp_diastolic, 95);
  assert.equal(parseVisit('meena 8 mahine pregnant bp 140/95').bp_systolic, 140);
  assert.equal(parseVisit('मीना गर्भवती बीपी 150 बटा 100').bp_systolic, 150);
});

test('a correction changes only the field it mentions', () => {
  const r = parseVisit('सुनीता देवी सात महीने की गर्भवती बीपी 130 बाय 90 पैरों में सूजन');
  const { record, changed } = applyCorrection(r, 'नहीं, आठ महीने');
  assert.equal(record.pregnancy_month, 8);
  assert.equal(record.bp_systolic, 130);
  assert.deepEqual(record.symptoms, ['swelling']);
  assert.deepEqual(changed, ['pregnancy_month']);
});

test('a correction can remove a symptom', () => {
  const r = parseVisit('सुनीता देवी गर्भवती सूजन सिर दर्द');
  const { record } = applyCorrection(r, 'सिर दर्द नहीं है');
  assert.deepEqual(record.symptoms, ['swelling']);
});

test('missing and implausible fields are reported', () => {
  assert.deepEqual(missingRequired(parseVisit('सात महीने बीपी 120 बाय 80')), ['patient_name']);
  assert.deepEqual(implausibleFields({ ...parseVisit('मीना गर्भवती'), bp_systolic: 310, bp_diastolic: 90 }), ['bp_systolic']);
});

test('danger rules: high BP with swelling and headache needs referral', () => {
  const r = parseVisit('मीना देवी आठ महीने गर्भवती बीपी 146 बाय 96 सूजन सिर दर्द');
  const hits = checkDangerSigns(r).map((h) => h.id);
  assert.ok(hits.includes('preg_high_bp'));
  assert.ok(hits.includes('preg_swelling_with_signs'));
  assert.match(referralMessage(checkDangerSigns(r)), /रेफ़र/);
});

test('danger rules: severe BP replaces high BP and is urgent', () => {
  const hits = checkDangerSigns({ visit_type: 'pregnancy', bp_systolic: 165, bp_diastolic: 112, symptoms: [] });
  assert.deepEqual(hits.map((h) => h.id), ['preg_severe_bp']);
  assert.equal(hits[0].level, 'urgent');
});

test('danger rules: a normal visit raises nothing', () => {
  assert.deepEqual(checkDangerSigns(parseVisit('कविता देवी 6 महीने गर्भवती बीपी 120 बाय 80')), []);
});

test('the referral message never names a disease', () => {
  const msg = referralMessage(checkDangerSigns({ visit_type: 'pregnancy', bp_systolic: 150, bp_diastolic: 100, symptoms: ['swelling', 'headache'] }));
  assert.doesNotMatch(msg, /eclampsia|एक्लेम्पसिया/i);
});

test('intents: confirm, redo, today plan, search', () => {
  assert.equal(classifyIntent('हाँ')?.type, 'confirm');
  assert.equal(classifyIntent('haan ji')?.type, 'confirm');
  assert.equal(classifyIntent('सही है')?.type, 'confirm');
  assert.equal(classifyIntent('दोबारा')?.type, 'redo');
  assert.equal(classifyIntent('आज किसके घर जाना है')?.type, 'today');
  assert.equal(classifyIntent('Aaj kiske ghar jaana hai?')?.type, 'today');
  assert.deepEqual(classifyIntent('सुनीता देवी का रिकॉर्ड दिखाओ'), { type: 'search', query: 'सुनीता देवी' });
  assert.equal(classifyIntent('नहीं, आठ महीने'), null);
});

test('read-back sentence asks for confirmation', () => {
  const s = readBack(parseVisit('सुनीता देवी सात महीने की गर्भवती बीपी 130 बाय 90'));
  assert.match(s, /सुनीता देवी/);
  assert.match(s, /130 बटा 90/);
  assert.match(s, /क्या यह सही है\?$/);
});

test('morning plan: referral first, then check-up, then vaccine', () => {
  const now = new Date('2026-11-30T09:00:00Z');
  const day = 86400000;
  const iso = (d) => new Date(now - d * day).toISOString();
  const visits = [
    { patient_name: 'सुनीता देवी', visit_type: 'pregnancy', pregnancy_month: 6, created_at: iso(31) },
    { patient_name: 'मीना देवी', visit_type: 'pregnancy', pregnancy_month: 8, created_at: iso(2), referral: true, referral_done: false },
    { patient_name: 'रानी देवी', visit_type: 'child', child_age_months: 2, vaccine_given: 'PENTA', created_at: iso(26), dob: iso(68), doses_before: 1 },
    { patient_name: 'कविता देवी', visit_type: 'pregnancy', pregnancy_month: 5, created_at: iso(10) },
  ];
  const plan = todayPlan(visits, now);
  assert.deepEqual(plan.map((p) => [p.name, p.kind]), [['मीना देवी', 'referral'], ['सुनीता देवी', 'checkup'], ['रानी देवी', 'vaccine']]);
  assert.match(planSentence(plan), /^आज 3 घर/);
});

import { nextQuestion, applyAnswer, isSkip, extractNumber } from '../public/js/core/interview.js';
import { EMPTY_RECORD } from '../public/js/core/parser.js';

const blank = () => ({ ...EMPTY_RECORD, symptoms: [] });

function interview(answers) {
  let record = blank();
  const asked = new Set();
  const order = [];
  for (const a of answers) {
    const q = nextQuestion(record, asked);
    if (!q) break;
    order.push(q.id);
    ({ record } = applyAnswer(record, q.id, a));
    asked.add(q.id);
  }
  return { record, order, next: nextQuestion(record, asked) };
}

test('interview: one question at a time for a pregnancy visit', () => {
  const { record, order, next } = interview(['सुनीता देवी', 'गर्भवती', 'सात', '130 बाय 90', '54 किलो', 'पैरों में सूजन', 'टीटी का दूसरा']);
  assert.deepEqual(order, ['patient_name', 'visit_type', 'pregnancy_month', 'bp', 'weight_kg', 'symptoms', 'vaccine_given']);
  assert.equal(record.patient_name, 'सुनीता देवी');
  assert.equal(record.pregnancy_month, 7);
  assert.equal(record.bp_systolic, 130);
  assert.equal(record.weight_kg, 54);
  assert.deepEqual(record.symptoms, ['swelling']);
  assert.equal(record.vaccine_given, 'TT2');
  assert.equal(next, null);
});

test('interview: saying everything at once skips the filled questions', () => {
  const { order, record } = interview(['सुनीता देवी सात महीने की गर्भवती बीपी 130 बाय 90 पैरों में सूजन टीटी का दूसरा टीका', '54 किलो']);
  assert.deepEqual(order, ['patient_name', 'weight_kg']);
  assert.equal(record.bp_systolic, 130);
});

test('interview: "nahin" / "kuch nahi" skips a question and leaves it empty', () => {
  const { record, next } = interview(['रानी देवी', 'बच्चा', 'तीन', 'नहीं', 'कुछ नहीं', 'पेंटा']);
  assert.equal(record.visit_type, 'child');
  assert.equal(record.child_age_months, 3);
  assert.equal(record.weight_kg, null);
  assert.deepEqual(record.symptoms, []);
  assert.equal(record.vaccine_given, 'PENTA');
  assert.equal(next, null);
});

test('interview: a symptom answer never overwrites the name', () => {
  const { record } = interview(['मीना देवी', 'गर्भवती', 'आठ', '150 बाय 100', 'नहीं', 'पैरों में सूजन और सिर दर्द']);
  assert.equal(record.patient_name, 'मीना देवी');
  assert.deepEqual(record.symptoms.sort(), ['headache', 'swelling']);
});

test('skip words and numbers', () => {
  assert.ok(isSkip('कुछ नहीं'));
  assert.ok(isSkip('nahi liya'));
  assert.ok(!isSkip('नाज़िया'));
  assert.equal(extractNumber('सात'), 7);
  assert.equal(extractNumber('saat mahine'), 7);
  assert.equal(extractNumber('52.5 किलो'), 52.5);
});

import { openReferrals, classifyFollowup, applyFollowup, followupQuestion, followupReply } from '../public/js/core/followup.js';
import { patientSummary, bpTrend, summarySentence } from '../public/js/core/timeline.js';
import { seedVisits } from '../public/js/store.js';

test('referral follow-up: yes/no answers in Hindi and Hinglish', () => {
  assert.equal(classifyFollowup('हाँ, पहुँच गई'), 'reached');
  assert.equal(classifyFollowup('haan pahunch gayi'), 'reached');
  assert.equal(classifyFollowup('भर्ती हो गई'), 'reached');
  assert.equal(classifyFollowup('नहीं, अभी नहीं गई'), 'not_reached');
  assert.equal(classifyFollowup('nahi gayi abhi tak'), 'not_reached');
  assert.equal(classifyFollowup('परिवार ने मना कर दिया'), 'not_reached');
  assert.equal(classifyFollowup('पता नहीं'), 'not_reached');
  assert.equal(classifyFollowup('कल बारिश थी'), null);
});

test('referral follow-up: open list, closing and escalation after 3 days', () => {
  const now = new Date('2026-11-30T09:00:00Z');
  const iso = (d) => new Date(now - d * 86400000).toISOString();
  const visits = [
    { id: 'a', patient_name: 'मीना देवी', referral: true, referral_done: false, created_at: iso(2) },
    { id: 'b', patient_name: 'गीता देवी', referral: true, referral_done: false, created_at: iso(4), followups: [{ at: iso(1), reached: false }] },
    { id: 'c', patient_name: 'कविता देवी', referral: true, referral_done: true, created_at: iso(5) },
  ];
  const open = openReferrals(visits, now);
  assert.deepEqual(open.map((o) => [o.id, o.days, o.escalate, o.attempts]), [['b', 4, true, 1], ['a', 2, false, 0]]);
  assert.match(followupQuestion(open[1]), /^मीना देवी को 2 दिन पहले रेफ़र किया था।/);
  assert.match(followupReply('not_reached', open[0]), /एएनएम/);

  const closed = applyFollowup(visits[0], 'reached', now);
  assert.equal(closed.referral_done, true);
  assert.equal(closed.followups.length, 1);
  const pending = applyFollowup(visits[1], 'not_reached', now);
  assert.equal(pending.referral_done, undefined);
  assert.equal(pending.followups.length, 2);
  assert.equal(openReferrals([{ ...visits[0], ...closed }], now).length, 0);
});

test('patient timeline: rising BP, visits in order, next check-up', () => {
  const now = new Date('2026-11-30T09:00:00Z');
  const s = patientSummary(seedVisits(now), 'मीना देवी');
  assert.equal(s.visits.length, 3);
  assert.deepEqual(s.bp.map((b) => b.sys), [128, 136, 146]);
  assert.equal(s.trend, 'rising');
  assert.equal(s.open_referral, true);
  assert.equal(s.next.kind, 'checkup');
  assert.equal(Math.round((s.next.date - now) / 86400000), 12); // month 8: every 14 days, last visit 2 days ago
  assert.match(summarySentence(s), /बीपी बढ़ रहा है, 128 से 146/);
});

test('patient timeline: small changes are stable, one reading has no trend', () => {
  assert.equal(bpTrend([{ bp_systolic: 120 }, { bp_systolic: 124 }]), 'stable');
  assert.equal(bpTrend([{ bp_systolic: 150 }, { bp_systolic: 132 }]), 'falling');
  assert.equal(bpTrend([{ bp_systolic: 120 }]), null);
});

test('intents: referral follow-up by voice', () => {
  assert.equal(classifyIntent('रेफ़रल के बारे में पूछो')?.type, 'followup');
  assert.equal(classifyIntent('referral follow up')?.type, 'followup');
  assert.equal(classifyIntent('रेफ़रल दिखाओ')?.type, 'referrals');
});
