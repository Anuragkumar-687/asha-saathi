// What the assistant understands (intents) and what it says (read-back, morning plan).

import { VISIT_TYPES, symptomLabel, vaccineLabel } from './lexicon.js';
import { normalize } from './parser.js';

const has = (t, re) => re.test(t);

/**
 * Classify a short spoken command. Returns null when the utterance is not a
 * command, which means it is a visit report (or a correction during review).
 */
export function classifyIntent(text) {
  const t = normalize(text);
  if (!t) return null;
  if (has(t, /(आज|aaj).*(घर|ghar|जाना|jaana|jana|plan|प्लान|काम|kaam)|किसके घर|kiske ghar/u)) return { type: 'today' };
  if (has(t, /^(दोबारा|dobara|dubara|फिर से|phir se|repeat)/u)) return { type: 'redo' };
  if (has(t, /^(रद्द|radd|cancel|रहने दो|rehne do|छोड़ो|chhodo)/u)) return { type: 'cancel' };
  if (has(t, /^(हाँ|हां|हा|haan|han|ha|yes|ok|okay|ओके)(\s|,|$)|^(सही|sahi|theek|ठीक)\s*(है|hai)?\s*$|सेव कर|save kar/u)) return { type: 'confirm' };
  if (has(t, /(रेफ़रल|रेफरल|referral).*(पूछ|puch|poochh|follow|फ़ॉलो|फॉलो)|follow\s?up|फ़ॉलो ?अप|फॉलो ?अप/u)) return { type: 'followup' };
  if (has(t, /(रेफ़रल|रेफरल|referral)\s*(दिखाओ|dikhao|list|सूची|बाकी|baki)/u)) return { type: 'referrals' };
  const search = t.match(/^(.+?)\s+(?:का|की|के|ka|ki|ke)\s+(?:रिकॉर्ड|रिकार्ड|record)/u);
  if (search) return { type: 'search', query: search[1] };
  return null;
}

/** Sentence read back after a record is captured. */
export function readBack(record, lang = 'hi') {
  const hi = lang === 'hi';
  const parts = [];
  if (record.patient_name) parts.push(record.patient_name);
  if (record.visit_type === 'pregnancy') {
    parts.push(record.pregnancy_month ? (hi ? `${record.pregnancy_month} महीने की गर्भवती` : `${record.pregnancy_month} months pregnant`) : VISIT_TYPES.pregnancy[lang]);
  } else if (record.visit_type === 'newborn') {
    parts.push(VISIT_TYPES.newborn[lang]);
  } else if (record.visit_type === 'child') {
    parts.push(record.child_age_months != null ? (hi ? `${record.child_age_months} महीने का बच्चा` : `child, ${record.child_age_months} months`) : VISIT_TYPES.child[lang]);
  }
  if (record.bp_systolic) parts.push(hi ? `बीपी ${record.bp_systolic} बटा ${record.bp_diastolic}` : `BP ${record.bp_systolic} over ${record.bp_diastolic}`);
  if (record.weight_kg) parts.push(hi ? `वज़न ${record.weight_kg} किलो` : `weight ${record.weight_kg} kg`);
  if (record.symptoms?.length) parts.push(record.symptoms.map((s) => symptomLabel(s, lang)).join(', '));
  if (record.vaccine_given) parts.push(hi ? `${vaccineLabel(record.vaccine_given, lang)} लगा` : `${vaccineLabel(record.vaccine_given, lang)} given`);
  return `${parts.join(', ')}। ${hi ? 'क्या यह सही है?' : 'Is this correct?'}`;
}

/** Simplified Universal Immunisation Programme schedule (weeks from birth). */
export const CHILD_SCHEDULE = [
  { weeks: 0, hi: 'जन्म के टीके (बीसीजी, पोलियो, हेप-बी)', en: 'Birth doses (BCG, OPV-0, Hep B)' },
  { weeks: 6, hi: 'पेंटा-1 और पोलियो-1', en: 'Penta-1 and OPV-1' },
  { weeks: 10, hi: 'पेंटा-2 और पोलियो-2', en: 'Penta-2 and OPV-2' },
  { weeks: 14, hi: 'पेंटा-3 और पोलियो-3', en: 'Penta-3 and OPV-3' },
  { weeks: 39, hi: 'खसरा-रूबेला (MR-1)', en: 'Measles-Rubella (MR-1)' },
];

const DAY = 86400000;
const daysBetween = (a, b) => Math.floor((new Date(b) - new Date(a)) / DAY);

function groupByPatient(visits) {
  const map = new Map();
  for (const v of visits) {
    const key = (v.patient_name || '').trim().toLowerCase();
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(v);
  }
  for (const list of map.values()) list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  return map;
}

/**
 * Who is due today: open referrals, pregnancy check-ups (monthly, fortnightly
 * from month 8) and child vaccines due within 7 days or overdue.
 */
export function todayPlan(visits, now = new Date()) {
  const items = [];
  for (const list of groupByPatient(visits).values()) {
    const last = list[list.length - 1];
    const name = last.patient_name;
    const since = daysBetween(last.created_at, now);

    if (last.referral && !last.referral_done) {
      const stuck = since >= 3;
      items.push({
        name, kind: 'referral', priority: 0, visit_id: last.id, days: since, escalate: stuck,
        hi: stuck ? `रेफ़रल ${since} दिन से बाकी, एएनएम को बताएँ` : 'रेफ़रल: पीएचसी पहुँचीं? पूछें',
        en: stuck ? `Referral open ${since} days, inform the ANM` : 'Referral: did she reach the PHC?',
      });
    }
    if (last.visit_type === 'pregnancy') {
      const gap = (last.pregnancy_month || 0) >= 8 ? 14 : 28;
      if (since >= gap) items.push({ name, kind: 'checkup', priority: 1, hi: 'जांच का समय', en: 'Check-up due' });
    }
    if (last.visit_type === 'newborn' || last.visit_type === 'child') {
      const dob = last.dob || new Date(new Date(last.created_at) - (last.child_age_months || 0) * 30.4 * DAY).toISOString();
      const dosesDone = list.filter((v) => v.vaccine_given).length + (last.doses_before || 0);
      const next = CHILD_SCHEDULE[dosesDone];
      if (next) {
        const dueIn = daysBetween(now, new Date(new Date(dob).getTime() + next.weeks * 7 * DAY));
        if (dueIn <= 7) {
          items.push({
            name, kind: 'vaccine', priority: 2, due_in_days: dueIn,
            hi: `टीका: ${next.hi}${dueIn < 0 ? ' (छूटा हुआ)' : ''}`,
            en: `Vaccine: ${next.en}${dueIn < 0 ? ' (overdue)' : ''}`,
          });
        }
      }
    }
  }
  return items.sort((a, b) => a.priority - b.priority);
}

/** The morning plan as one spoken sentence. */
export function planSentence(items, lang = 'hi') {
  const homes = new Set(items.map((i) => i.name)).size;
  if (!homes) return lang === 'hi' ? 'आज कोई घर बाकी नहीं है।' : 'No homes due today.';
  const list = items.map((i) => `${i.name}: ${i[lang]}`).join(lang === 'hi' ? '। ' : '. ');
  return lang === 'hi' ? `आज ${homes} घर। ${list}।` : `${homes} homes today. ${list}.`;
}
