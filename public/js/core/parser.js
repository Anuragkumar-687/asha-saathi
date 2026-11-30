// Rule-based extractor: turns one spoken visit report into a structured record.
// Runs in the browser and on the server, needs no network and no API key.
// When an LLM key is configured the server uses Claude instead and falls back here.

import { NUMBER_WORDS, NAME_STOPWORDS, SYMPTOMS, VACCINES } from './lexicon.js';

export const EMPTY_RECORD = Object.freeze({
  patient_name: null,
  visit_type: null,
  pregnancy_month: null,
  child_age_months: null,
  bp_systolic: null,
  bp_diastolic: null,
  weight_kg: null,
  symptoms: [],
  vaccine_given: null,
  notes: null,
});

const NUM_ALT = Object.keys(NUMBER_WORDS)
  .sort((a, b) => b.length - a.length)
  .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');
// Unicode-aware word boundary: Devanagari letters are not \w in JS regex.
const B = '(?<![\\p{L}\\p{M}\\d])';
const E = '(?![\\p{L}\\p{M}])';
const NUM = `${B}(\\d{1,3}(?:\\.\\d)?|${NUM_ALT})${E}`;

const MONTH_WORDS = '(?:महीने|महीना|माह|मास|mahine|mahina|months?)';
const PREGNANT_WORDS = /(गर्भवती|गर्भ|प्रेग्नेंट|पेट से|garbhvati|garbhwati|garbh|pregnant|pregnancy)/u;
const NEWBORN_WORDS = /(नवजात|शिशु|newborn|navjat|nav jaat)/u;
const CHILD_WORDS = /(बच्चा|बच्चे|बच्ची|बेटा|बेटी|baccha|bachcha|bachche|bachchi|bacche|beta|beti|child)/u;
const BP_SEP = '(?:\\/|by|bye|बाय|बाई|upar|ऊपर|over|बटा|bata|batta|बट्टा|बटे)';

function toNumber(token) {
  if (token == null) return null;
  const t = String(token).trim().toLowerCase();
  if (t in NUMBER_WORDS) return NUMBER_WORDS[t];
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function normalize(text) {
  return String(text || '')
    .replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)))
    .replace(/[।|]/g, ',')
    .replace(/\bbee\s*pee\b|\bb\s?p\b|बी पी|बी\.पी\.|बीपी/gi, ' bp ')
    .replace(/टी टी|टीटी|\bt\s?t\b/gi, ' tt ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
}

function titleCase(name) {
  return name.replace(/(^|\s)([a-z])/g, (m, s, c) => s + c.toUpperCase());
}

export function extractName(text) {
  const t = normalize(text);
  const named = t.match(/(?:naam|नाम)\s+(?:hai\s+|है\s+)?([^\d,]+?)(?=,|\s(?:hai|है|ki|की|ka|का)(?![\p{L}\p{M}])|$)/u);
  let candidate = named ? named[1] : null;

  if (!candidate) {
    const firstSegment = t.split(',')[0].trim();
    const picked = [];
    for (const w of firstSegment.split(' ')) {
      if (/\d/.test(w) || NAME_STOPWORDS.has(w)) break;
      picked.push(w);
      if (picked.length === 4) break;
    }
    candidate = picked.join(' ');
  }
  candidate = (candidate || '').replace(/\s+(ji|जी)$/u, '').trim();
  if (!candidate || candidate.length < 2) return null;
  return /[a-z]/.test(candidate) ? titleCase(candidate) : candidate;
}

export function extractBP(text) {
  const t = normalize(text);
  const m = t.match(new RegExp(`(\\d{2,3})\\s*${BP_SEP}\\s*(\\d{2,3})`, 'u'));
  if (!m) return { bp_systolic: null, bp_diastolic: null };
  let [sys, dia] = [Number(m[1]), Number(m[2])];
  if (dia > sys) [sys, dia] = [dia, sys];
  return { bp_systolic: sys, bp_diastolic: dia };
}

export function extractWeight(text) {
  const t = normalize(text);
  const m = t.match(new RegExp(`${NUM}\\s*(?:किलो|किग्रा|केजी|kilo|kilogram|kgs?)`, 'u'))
    || t.match(new RegExp(`(?:वजन|वज़न|vajan|wajan|weight)\\s*(?:hai|है)?\\s*${NUM}`, 'u'));
  return m ? toNumber(m[1]) : null;
}

export function extractSymptoms(text) {
  const t = normalize(text);
  return SYMPTOMS.filter((s) => s.patterns.some((p) => t.includes(p))).map((s) => s.code);
}

export function extractVaccine(text) {
  const t = normalize(text);
  const hit = VACCINES.find((v) => v.patterns.some((p) => p.test(t)));
  if (hit) return hit.code;
  if (/\btt\b/.test(t) && /(teeka|tika|टीका|injection|इंजेक्शन|लग|lag)/u.test(t)) return 'TT';
  return null;
}

export function extractAges(text) {
  const t = normalize(text);
  const monthMatch = t.match(new RegExp(`${NUM}\\s*${MONTH_WORDS}`, 'u'));
  const months = monthMatch ? toNumber(monthMatch[1]) : null;
  const dayMatch = t.match(new RegExp(`${NUM}\\s*(?:दिन|din|days?)`, 'u'));
  const days = dayMatch ? toNumber(dayMatch[1]) : null;

  if (PREGNANT_WORDS.test(t)) {
    return { visit_type: 'pregnancy', pregnancy_month: months && months <= 10 ? months : null, child_age_months: null };
  }
  if (NEWBORN_WORDS.test(t) || (days !== null && days <= 42)) {
    return { visit_type: 'newborn', pregnancy_month: null, child_age_months: months ?? 0 };
  }
  if (CHILD_WORDS.test(t) || months !== null) {
    return { visit_type: 'child', pregnancy_month: null, child_age_months: months };
  }
  return { visit_type: null, pregnancy_month: null, child_age_months: null };
}

/** Parse a full spoken visit report into a record. */
export function parseVisit(text) {
  return {
    ...EMPTY_RECORD,
    patient_name: extractName(text),
    ...extractAges(text),
    ...extractBP(text),
    weight_kg: extractWeight(text),
    symptoms: extractSymptoms(text),
    vaccine_given: extractVaccine(text),
    notes: null,
  };
}

/**
 * Apply a spoken correction ("nahin, aath mahine") to an existing record.
 * Only fields the correction mentions change; everything else is kept.
 */
export function applyCorrection(record, text) {
  const t = normalize(text);
  const next = { ...record, symptoms: [...(record.symptoms || [])] };
  const changed = [];

  const bp = extractBP(t);
  if (bp.bp_systolic) { Object.assign(next, bp); changed.push('bp'); }

  const w = extractWeight(t);
  if (w !== null) { next.weight_kg = w; changed.push('weight_kg'); }

  const monthMatch = t.match(new RegExp(`${NUM}\\s*${MONTH_WORDS}`, 'u'));
  if (monthMatch) {
    const m = toNumber(monthMatch[1]);
    if (next.visit_type === 'pregnancy' || PREGNANT_WORDS.test(t)) { next.pregnancy_month = m; changed.push('pregnancy_month'); }
    else { next.child_age_months = m; changed.push('child_age_months'); }
  }

  const v = extractVaccine(t);
  if (v) { next.vaccine_given = v; changed.push('vaccine_given'); }

  const removing = /(नहीं है|नही है|nahi hai|nahin hai|हटाओ|hatao)/u.test(t);
  for (const s of extractSymptoms(t)) {
    if (removing) next.symptoms = next.symptoms.filter((x) => x !== s);
    else if (!next.symptoms.includes(s)) next.symptoms.push(s);
    changed.push('symptoms');
  }

  const nameMatch = t.match(/(?:naam|नाम)\s+(?:hai\s+|है\s+)?([^\d,]+)/u);
  if (nameMatch) { next.patient_name = extractName(`naam ${nameMatch[1]}`); changed.push('patient_name'); }

  return { record: next, changed: [...new Set(changed)] };
}

/** Fields that must be present before a record can be saved. */
export function missingRequired(record) {
  const missing = [];
  if (!record.patient_name) missing.push('patient_name');
  if (!record.visit_type) missing.push('visit_type');
  return missing;
}

/** Values outside a realistic range, to be read back as a question. */
export function implausibleFields(record) {
  const out = [];
  if (record.bp_systolic != null && (record.bp_systolic < 70 || record.bp_systolic > 250)) out.push('bp_systolic');
  if (record.bp_diastolic != null && (record.bp_diastolic < 40 || record.bp_diastolic > 150)) out.push('bp_diastolic');
  if (record.weight_kg != null && (record.weight_kg < 1 || record.weight_kg > 150)) out.push('weight_kg');
  if (record.pregnancy_month != null && (record.pregnancy_month < 1 || record.pregnancy_month > 10)) out.push('pregnancy_month');
  return out;
}
