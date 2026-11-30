// Shared vocabulary for Hindi, Bhojpuri-leaning Hindi and Hinglish speech.
// Speech engines return either Devanagari ("सात महीने") or Roman script
// ("saat mahine"), often with digits mixed in, so every entry lists both.

export const NUMBER_WORDS = {
  // Devanagari
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'छे': 6,
  'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12,
  // Roman
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chah: 6, cheh: 6,
  saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10, gyarah: 11, barah: 12,
};

// Words that never belong to a patient's name. Used to find where the
// name ends in an utterance like "सुनीता देवी सात महीने की गर्भवती".
export const NAME_STOPWORDS = new Set([
  ...Object.keys(NUMBER_WORDS),
  'की', 'का', 'के', 'को', 'है', 'हैं', 'में', 'और', 'उम्र', 'साल', 'महीने', 'महीना', 'हफ्ते', 'दिन',
  'गर्भवती', 'प्रेग्नेंट', 'बीपी', 'वजन', 'वज़न', 'टीका', 'टीटी', 'बच्चा', 'बच्चे', 'बच्ची', 'नवजात', 'शिशु', 'बेटा', 'बेटी',
  'ki', 'ka', 'ke', 'ko', 'hai', 'hain', 'mein', 'me', 'aur', 'umar', 'umr', 'saal', 'mahine', 'mahina', 'month', 'months',
  'hafte', 'din', 'garbhvati', 'garbhwati', 'pregnant', 'bp', 'bee', 'vajan', 'wajan', 'weight', 'teeka', 'tika', 'tt',
  'baccha', 'bachcha', 'bachche', 'bachchi', 'navjat', 'baby', 'shishu', 'beta', 'beti', 'visit', 'naam', 'नाम',
]);

// Symptom vocabulary -> canonical English code.
export const SYMPTOMS = [
  { code: 'swelling', hi: 'सूजन', en: 'Swelling', patterns: ['सूजन', 'सुजन', 'sujan', 'soojan', 'sujaan', 'swelling'] },
  { code: 'headache', hi: 'सिर दर्द', en: 'Headache', patterns: ['सिर दर्द', 'सिरदर्द', 'sir dard', 'sar dard', 'sirdard', 'headache'] },
  { code: 'blurred_vision', hi: 'धुंधला दिखना', en: 'Blurred vision', patterns: ['धुंधला', 'धुँधला', 'dhundhla', 'dhundla', 'blurred', 'blurry'] },
  { code: 'bleeding', hi: 'खून आना', en: 'Bleeding', patterns: ['खून', 'ब्लीडिंग', 'रक्तस्राव', 'khoon', 'khun', 'bleeding'] },
  { code: 'fever', hi: 'बुखार', en: 'Fever', patterns: ['बुखार', 'बुख़ार', 'bukhar', 'bukhaar', 'fever'] },
  { code: 'not_feeding', hi: 'दूध नहीं पी रहा', en: 'Not feeding', patterns: ['दूध नहीं', 'दूध नही', 'doodh nahi', 'dudh nahi', 'doodh nahin', 'not feeding', 'feed nahi'] },
  { code: 'fast_breathing', hi: 'तेज़ सांस', en: 'Fast breathing', patterns: ['तेज सांस', 'तेज़ सांस', 'तेज साँस', 'तेज़ साँस', 'tez saans', 'tej saans', 'tez sans', 'fast breathing'] },
  { code: 'convulsions', hi: 'झटके / दौरे', en: 'Convulsions', patterns: ['झटके', 'दौरा', 'दौरे', 'jhatke', 'daura', 'daure', 'convulsion'] },
  { code: 'vomiting', hi: 'उल्टी', en: 'Vomiting', patterns: ['उल्टी', 'उलटी', 'ulti', 'ultee', 'vomit'] },
  { code: 'weakness', hi: 'कमज़ोरी', en: 'Weakness', patterns: ['कमजोरी', 'कमज़ोरी', 'kamzori', 'kamjori', 'weakness'] },
  { code: 'cough', hi: 'खांसी', en: 'Cough', patterns: ['खांसी', 'खाँसी', 'khansi', 'khaansi', 'cough'] },
  { code: 'diarrhoea', hi: 'दस्त', en: 'Diarrhoea', patterns: ['दस्त', 'dast', 'loose motion', 'diarrhea', 'diarrhoea'] },
  { code: 'reduced_movement', hi: 'बच्चे की हलचल कम', en: 'Reduced baby movement', patterns: ['हलचल कम', 'halchal kam', 'movement kam'] },
];

// Vaccines in India's Universal Immunisation Programme, plus maternal TT/Td.
export const VACCINES = [
  { code: 'TT1', hi: 'टीटी पहला टीका', en: 'TT dose 1', patterns: [/(?:tt|td|टीटी|टी टी)\s*(?:ka|का)?\s*(?:pehla|pahla|पहला|first|1|एक)/, /(?:pehla|pahla|पहला|first)\s*(?:tt|td|टीटी)/] },
  { code: 'TT2', hi: 'टीटी दूसरा टीका', en: 'TT dose 2', patterns: [/(?:tt|td|टीटी|टी टी)\s*(?:ka|का)?\s*(?:doosra|dusra|दूसरा|second|2|दो)/, /(?:doosra|dusra|दूसरा|second)\s*(?:tt|td|टीटी)/] },
  { code: 'TT_BOOSTER', hi: 'टीटी बूस्टर', en: 'TT booster', patterns: [/(?:tt|td|टीटी)\s*(?:ka|का)?\s*(?:booster|बूस्टर)/] },
  { code: 'BCG', hi: 'बीसीजी', en: 'BCG', patterns: [/\bbcg\b/, /बीसीजी/, /बी सी जी/] },
  { code: 'OPV', hi: 'पोलियो ड्रॉप', en: 'Polio drops (OPV)', patterns: [/\bopv\b/, /polio/, /पोलियो/] },
  { code: 'PENTA', hi: 'पेंटा', en: 'Pentavalent', patterns: [/penta/, /पेंटा/, /पेन्टा/] },
  { code: 'MR', hi: 'खसरा-रूबेला (MR)', en: 'Measles-Rubella', patterns: [/\bmr\b/, /khasra/, /खसरा/, /measles/] },
  { code: 'HEPB', hi: 'हेपेटाइटिस बी', en: 'Hepatitis B', patterns: [/hepatitis/, /hep b/, /हेपेटाइटिस/] },
];

export const VISIT_TYPES = {
  pregnancy: { hi: 'गर्भवती', en: 'Pregnancy' },
  newborn: { hi: 'नवजात', en: 'Newborn' },
  child: { hi: 'बच्चा', en: 'Child' },
};

export const symptomLabel = (code, lang = 'hi') => SYMPTOMS.find((s) => s.code === code)?.[lang] ?? code;
export const vaccineLabel = (code, lang = 'hi') => VACCINES.find((v) => v.code === code)?.[lang] ?? code;
