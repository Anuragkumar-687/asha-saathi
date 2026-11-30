// Danger-sign rules. Kept as data so a block health officer can change them
// without touching code. The app never diagnoses: a match only marks the visit
// "Referral needed" and tells the ASHA worker to refer the patient.

export const DANGER_RULES = [
  {
    id: 'preg_severe_bp', applies_to: ['pregnancy'], level: 'urgent',
    when: { bp_systolic_gte: 160, or_bp_diastolic_gte: 110 },
    hi: 'बीपी बहुत ज़्यादा है', en: 'Very high BP',
  },
  {
    id: 'preg_high_bp', applies_to: ['pregnancy'], level: 'refer',
    when: { bp_systolic_gte: 140, or_bp_diastolic_gte: 90 },
    hi: 'बीपी ज़्यादा है', en: 'High BP',
  },
  {
    id: 'preg_swelling_with_signs', applies_to: ['pregnancy'], level: 'refer',
    when: { all_symptoms: ['swelling'], any_symptoms: ['headache', 'blurred_vision'] },
    hi: 'सूजन के साथ सिर दर्द या धुंधला दिखना', en: 'Swelling with headache or blurred vision',
  },
  { id: 'preg_bleeding', applies_to: ['pregnancy'], level: 'urgent', when: { any_symptoms: ['bleeding'] }, hi: 'खून आ रहा है', en: 'Bleeding' },
  { id: 'preg_convulsions', applies_to: ['pregnancy'], level: 'urgent', when: { any_symptoms: ['convulsions'] }, hi: 'झटके आ रहे हैं', en: 'Convulsions' },
  { id: 'preg_fever', applies_to: ['pregnancy'], level: 'refer', when: { any_symptoms: ['fever'] }, hi: 'बुखार है', en: 'Fever' },
  { id: 'preg_reduced_movement', applies_to: ['pregnancy'], level: 'refer', when: { any_symptoms: ['reduced_movement'] }, hi: 'बच्चे की हलचल कम है', en: 'Reduced baby movement' },
  { id: 'baby_not_feeding', applies_to: ['newborn', 'child'], level: 'urgent', when: { any_symptoms: ['not_feeding'] }, hi: 'बच्चा दूध नहीं पी रहा', en: 'Not feeding' },
  { id: 'baby_fast_breathing', applies_to: ['newborn', 'child'], level: 'urgent', when: { any_symptoms: ['fast_breathing'] }, hi: 'तेज़ सांस चल रही है', en: 'Fast breathing' },
  { id: 'baby_convulsions', applies_to: ['newborn', 'child'], level: 'urgent', when: { any_symptoms: ['convulsions'] }, hi: 'झटके आ रहे हैं', en: 'Convulsions' },
  { id: 'newborn_fever', applies_to: ['newborn'], level: 'urgent', when: { any_symptoms: ['fever'] }, hi: 'नवजात को बुखार है', en: 'Fever in a newborn' },
];

function matches(rule, r) {
  const w = rule.when;
  const syms = r.symptoms || [];
  if (w.bp_systolic_gte != null) {
    const sysHit = r.bp_systolic != null && r.bp_systolic >= w.bp_systolic_gte;
    const diaHit = w.or_bp_diastolic_gte != null && r.bp_diastolic != null && r.bp_diastolic >= w.or_bp_diastolic_gte;
    if (!sysHit && !diaHit) return false;
  }
  if (w.all_symptoms && !w.all_symptoms.every((s) => syms.includes(s))) return false;
  if (w.any_symptoms && !w.any_symptoms.some((s) => syms.includes(s))) return false;
  return true;
}

/** Danger signs found in a record, urgent ones first, without overlap. */
export function checkDangerSigns(record, rules = DANGER_RULES) {
  const hits = rules.filter((rule) => rule.applies_to.includes(record.visit_type) && matches(rule, record));
  const ids = new Set(hits.map((h) => h.id));
  const filtered = hits.filter((h) => !(h.id === 'preg_high_bp' && ids.has('preg_severe_bp')));
  return filtered.sort((a, b) => Number(b.level === 'urgent') - Number(a.level === 'urgent'));
}

/** One spoken sentence for the ASHA worker. Never names a disease or a medicine. */
export function referralMessage(hits, lang = 'hi') {
  if (!hits.length) return null;
  const reasons = hits.map((h) => h[lang]).join(lang === 'hi' ? ' और ' : ' and ');
  const urgent = hits.some((h) => h.level === 'urgent');
  if (lang === 'hi') {
    return urgent
      ? `खतरे का संकेत: ${reasons}। कृपया तुरंत 108 एम्बुलेंस बुलाएँ या पीएचसी भेजें।`
      : `खतरे का संकेत: ${reasons}। कृपया आज ही एएनएम या पीएचसी को रेफ़र करें।`;
  }
  return urgent
    ? `Danger sign: ${reasons}. Call 108 or send to the PHC immediately.`
    : `Danger sign: ${reasons}. Please refer to the ANM or PHC today.`;
}
