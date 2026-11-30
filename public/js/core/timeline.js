// One patient's story across visits: BP trend, weight, what is due next.
// Separate visits become a running health record.

import { CHILD_SCHEDULE } from './assistant.js';

const DAY = 86400000;
const key = (name) => String(name || '').trim().toLowerCase();

/** All visits of one patient, oldest first. */
export function patientVisits(visits, name) {
  const k = key(name);
  return visits
    .filter((v) => key(v.patient_name) === k)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
}

/**
 * Direction of the systolic BP over the last three readings.
 * 'rising' / 'falling' only for a change of 10 or more, so normal variation stays 'stable'.
 */
export function bpTrend(list) {
  const bp = list.filter((v) => v.bp_systolic).slice(-3);
  if (bp.length < 2) return null;
  const d = bp[bp.length - 1].bp_systolic - bp[0].bp_systolic;
  return d >= 10 ? 'rising' : d <= -10 ? 'falling' : 'stable';
}

/** The next thing due for this patient: a pregnancy check-up or the next child vaccine. */
export function nextDue(list) {
  const last = list[list.length - 1];
  if (!last) return null;
  if (last.visit_type === 'pregnancy') {
    const gap = (last.pregnancy_month || 0) >= 8 ? 14 : 28;
    return { kind: 'checkup', date: new Date(new Date(last.created_at).getTime() + gap * DAY), hi: 'अगली जांच', en: 'Next check-up' };
  }
  if (last.visit_type === 'newborn' || last.visit_type === 'child') {
    const dob = last.dob || new Date(new Date(last.created_at) - (last.child_age_months || 0) * 30.4 * DAY).toISOString();
    const done = list.filter((v) => v.vaccine_given).length + (last.doses_before || 0);
    const dose = CHILD_SCHEDULE[done];
    if (!dose) return null;
    return { kind: 'vaccine', date: new Date(new Date(dob).getTime() + dose.weeks * 7 * DAY), hi: `अगला टीका: ${dose.hi}`, en: `Next vaccine: ${dose.en}` };
  }
  return null;
}

/** Everything the patient screen shows. */
export function patientSummary(visits, name) {
  const list = patientVisits(visits, name);
  if (!list.length) return null;
  const last = list[list.length - 1];
  return {
    name: last.patient_name,
    visit_type: last.visit_type,
    visits: list,
    bp: list.filter((v) => v.bp_systolic).map((v) => ({ at: v.created_at, sys: v.bp_systolic, dia: v.bp_diastolic })),
    weight: list.filter((v) => v.weight_kg).map((v) => ({ at: v.created_at, kg: v.weight_kg })),
    trend: bpTrend(list),
    next: nextDue(list),
    open_referral: list.some((v) => v.referral && !v.referral_done),
  };
}

const fmt = (d) => new Date(d).toLocaleDateString('hi-IN', { day: 'numeric', month: 'long' });

/** A short spoken summary of the patient's history. */
export function summarySentence(s) {
  const parts = [`${s.name}: ${s.visits.length} विज़िट`];
  if (s.bp.length >= 2) {
    const first = s.bp[Math.max(0, s.bp.length - 3)].sys;
    const last = s.bp[s.bp.length - 1].sys;
    if (s.trend === 'rising') parts.push(`बीपी बढ़ रहा है, ${first} से ${last}`);
    else if (s.trend === 'falling') parts.push(`बीपी कम हो रहा है, ${first} से ${last}`);
    else parts.push(`बीपी लगभग एक जैसा, ${last}`);
  }
  if (s.open_referral) parts.push('रेफ़रल अभी बाकी है');
  if (s.next) parts.push(`${s.next.hi} ${fmt(s.next.date)} को`);
  return `${parts.join('। ')}।`;
}
