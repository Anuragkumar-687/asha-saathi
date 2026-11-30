// The visit interview: the app asks one question at a time, like the
// register's columns, and skips anything she has already said.
// If she says the whole visit in her first answer, most questions are skipped.

import { NUMBER_WORDS } from './lexicon.js';
import {
  normalize, parseVisit, extractName, extractAges, extractBP, extractWeight, extractSymptoms, extractVaccine,
} from './parser.js';

const SKIP = /^(कुछ नहीं|कोई नहीं|नहीं|नही|ना|पता नहीं|नहीं लिया|नहीं लगा|छोड़ो|छोड़ दो|आगे|skip|kuch nahi|kuchh nahi|koi nahi|nahi|nahin|na|pata nahi|nahi liya|nahi laga|chhodo|aage|no|none|nothing)(\s|[।.,!]|$)/u;

/** "Nothing / skip / don't know" answers. */
export function isSkip(text) {
  return text === '__skip__' || SKIP.test(normalize(text));
}

/** First number in an answer, as digits or a Hindi number word ("सात", "saat", "7.5"). */
export function extractNumber(text) {
  const t = normalize(text);
  const digits = t.match(/\d{1,3}(?:\.\d)?/);
  if (digits) return Number(digits[0]);
  for (const w of t.split(/[\s,।]+/)) if (w in NUMBER_WORDS) return NUMBER_WORDS[w];
  return null;
}

export const QUESTIONS = [
  {
    id: 'patient_name', field: 'patient_name',
    hi: 'मरीज़ का नाम बताइए।', en: "What is the patient's name?",
    hint: 'जैसे: सुनीता देवी · e.g. Sunita Devi',
    applies: () => true,
  },
  {
    id: 'visit_type', field: 'visit_type',
    hi: 'गर्भवती महिला हैं, नवजात शिशु है, या बच्चा?', en: 'Pregnant woman, newborn, or child?',
    hint: 'बोलें: गर्भवती / नवजात / बच्चा',
    applies: () => true,
  },
  {
    id: 'pregnancy_month', field: 'pregnancy_month',
    hi: 'कौन सा महीना चल रहा है?', en: 'Which month of pregnancy?',
    hint: 'जैसे: सात महीने · e.g. 7 months',
    applies: (r) => r.visit_type === 'pregnancy',
  },
  {
    id: 'child_age_months', field: 'child_age_months',
    hi: 'बच्चा कितने महीने का है?', en: 'How many months old is the child?',
    hint: 'जैसे: तीन महीने · e.g. 3 months',
    applies: (r) => r.visit_type === 'child',
  },
  {
    id: 'bp', field: 'bp_systolic',
    hi: 'बीपी कितना है? नहीं लिया तो “नहीं” बोलें।', en: 'What is the BP? Say “nahin” if not taken.',
    hint: 'जैसे: 130 बाय 90 · e.g. 130 by 90',
    applies: (r) => r.visit_type === 'pregnancy',
  },
  {
    id: 'weight_kg', field: 'weight_kg',
    hi: 'वज़न कितना है, किलो में?', en: 'Weight in kilos?',
    hint: 'जैसे: 52 किलो · say “nahin” to skip',
    applies: (r) => Boolean(r.visit_type),
  },
  {
    id: 'symptoms', field: 'symptoms',
    hi: 'कोई तकलीफ़ या लक्षण? नहीं तो “कुछ नहीं” बोलें।', en: 'Any problem or symptom? Say “kuch nahi” if none.',
    hint: 'जैसे: सूजन, सिर दर्द, बुखार, खून आना, दूध नहीं पी रहा',
    applies: (r) => Boolean(r.visit_type),
  },
  {
    id: 'vaccine_given', field: 'vaccine_given',
    hi: 'आज कोई टीका लगा? नहीं तो “नहीं” बोलें।', en: 'Any vaccine given today? Say “nahin” if not.',
    hint: 'जैसे: टीटी का दूसरा, पेंटा, बीसीजी, पोलियो',
    applies: (r) => Boolean(r.visit_type),
  },
];

const isEmpty = (v) => v == null || (Array.isArray(v) && v.length === 0);

/** The next question to ask, or null when the interview is complete. */
export function nextQuestion(record, asked = new Set()) {
  return QUESTIONS.find((q) => q.applies(record) && !asked.has(q.id) && isEmpty(record[q.field])) || null;
}

/** Fill only the fields that are still empty. */
function fillEmpty(record, found) {
  const next = { ...record, symptoms: [...(record.symptoms || [])] };
  for (const [k, v] of Object.entries(found)) {
    if (k === 'notes') continue;
    if (isEmpty(next[k]) && !isEmpty(v)) next[k] = Array.isArray(v) ? [...v] : v;
  }
  return next;
}

/**
 * Apply her answer to the question that was asked.
 * Anything else she mentioned in the same answer also fills empty fields.
 * Returns { record, filled, skipped }.
 */
export function applyAnswer(record, questionId, text) {
  let next = { ...record, symptoms: [...(record.symptoms || [])] };
  if (isSkip(text)) return { record: next, filled: false, skipped: true };
  const t = normalize(text);

  switch (questionId) {
    case 'patient_name': {
      const name = extractName(text) || extractName(`naam ${text}`);
      if (name) next.patient_name = name;
      break;
    }
    case 'visit_type': {
      const ages = extractAges(text);
      if (ages.visit_type) {
        next.visit_type = ages.visit_type;
        if (ages.pregnancy_month != null) next.pregnancy_month = ages.pregnancy_month;
        if (ages.child_age_months != null) next.child_age_months = ages.child_age_months;
      }
      break;
    }
    case 'pregnancy_month': {
      const n = extractNumber(text);
      if (n != null && n >= 1 && n <= 10) next.pregnancy_month = n;
      break;
    }
    case 'child_age_months': {
      const n = extractNumber(text);
      if (n != null && n <= 72) next.child_age_months = n;
      break;
    }
    case 'bp': {
      const bp = extractBP(text);
      if (bp.bp_systolic) Object.assign(next, bp);
      break;
    }
    case 'weight_kg': {
      const w = extractWeight(text) ?? extractNumber(text);
      if (w != null && w > 0) next.weight_kg = w;
      break;
    }
    case 'symptoms': {
      const s = extractSymptoms(text);
      if (s.length) next.symptoms = [...new Set([...next.symptoms, ...s])];
      break;
    }
    case 'vaccine_given': {
      let v = extractVaccine(text);
      // After the vaccine question, "दूसरा" alone means the second TT dose for a pregnant woman.
      if (!v && next.visit_type === 'pregnancy') {
        if (/(दूसरा|दूसरी|doosra|dusra|second)/u.test(t)) v = 'TT2';
        else if (/(पहला|पहली|pehla|pahla|first)/u.test(t)) v = 'TT1';
        else if (/(बूस्टर|booster)/u.test(t)) v = 'TT_BOOSTER';
      }
      if (v) next.vaccine_given = v;
      break;
    }
    default: break;
  }

  // She may have said more than was asked ("सुनीता देवी सात महीने की गर्भवती…").
  // Names come only from the name question, so "पैरों में सूजन" never becomes a name.
  const extra = parseVisit(text);
  if (questionId !== 'patient_name') extra.patient_name = null;
  next = fillEmpty(next, extra);

  const q = QUESTIONS.find((x) => x.id === questionId);
  return { record: next, filled: q ? !isEmpty(next[q.field]) : false, skipped: false };
}
