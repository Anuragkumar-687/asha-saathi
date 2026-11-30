// Visit records live on the device (localStorage), so the app works without
// a server database and without sharing patient data. Seeded with synthetic patients.

const KEY = 'asha-saathi:v2';
const DAY = 86400000;

function ago(days, now) {
  return new Date(now.getTime() - days * DAY).toISOString();
}

export function seedVisits(now = new Date()) {
  return [
    // Earlier visits, so each patient has a history (Meena's BP has been rising).
    {
      id: 'seed-1a', patient_name: 'सुनीता देवी', visit_type: 'pregnancy', pregnancy_month: 5, child_age_months: null,
      bp_systolic: 120, bp_diastolic: 78, weight_kg: 52, symptoms: [], vaccine_given: null, notes: null,
      created_at: ago(59, now), referral: false,
    },
    {
      id: 'seed-2a', patient_name: 'मीना देवी', visit_type: 'pregnancy', pregnancy_month: 6, child_age_months: null,
      bp_systolic: 128, bp_diastolic: 84, weight_kg: 57, symptoms: [], vaccine_given: 'TT1', notes: null,
      created_at: ago(58, now), referral: false,
    },
    {
      id: 'seed-2b', patient_name: 'मीना देवी', visit_type: 'pregnancy', pregnancy_month: 7, child_age_months: null,
      bp_systolic: 136, bp_diastolic: 88, weight_kg: 59, symptoms: [], vaccine_given: 'TT2', notes: null,
      created_at: ago(30, now), referral: false,
    },
    {
      id: 'seed-1',patient_name: 'सुनीता देवी', visit_type: 'pregnancy', pregnancy_month: 6, child_age_months: null,
      bp_systolic: 124, bp_diastolic: 82, weight_kg: 54, symptoms: [], vaccine_given: 'TT1', notes: null,
      created_at: ago(31, now), referral: false,
    },
    {
      id: 'seed-2', patient_name: 'मीना देवी', visit_type: 'pregnancy', pregnancy_month: 8, child_age_months: null,
      bp_systolic: 146, bp_diastolic: 96, weight_kg: 61, symptoms: ['swelling', 'headache'], vaccine_given: null, notes: null,
      created_at: ago(2, now), referral: true, referral_done: false,
      followups: [{ at: ago(1, now), reached: false }],
    },
    {
      id: 'seed-3', patient_name: 'रानी देवी', visit_type: 'child', pregnancy_month: null, child_age_months: 2,
      bp_systolic: null, bp_diastolic: null, weight_kg: 4.8, symptoms: [], vaccine_given: 'PENTA', notes: 'बेटा, पेंटा-1 लगा',
      created_at: ago(26, now), dob: ago(68, now), doses_before: 1, referral: false,
    },
    {
      id: 'seed-4', patient_name: 'पूजा कुमारी', visit_type: 'newborn', pregnancy_month: null, child_age_months: 0,
      bp_systolic: null, bp_diastolic: null, weight_kg: 2.9, symptoms: [], vaccine_given: 'BCG', notes: null,
      created_at: ago(1, now), dob: ago(5, now), referral: false,
    },
    {
      id: 'seed-5', patient_name: 'कविता देवी', visit_type: 'pregnancy', pregnancy_month: 5, child_age_months: null,
      bp_systolic: 118, bp_diastolic: 76, weight_kg: 50, symptoms: [], vaccine_given: null, notes: null,
      created_at: ago(10, now), referral: false,
    },
  ];
}

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

export function saveVisits(visits) {
  try { localStorage.setItem(KEY, JSON.stringify(visits)); } catch { /* private mode: keep in memory */ }
  return visits;
}

export function loadVisits() {
  const stored = read();
  return Array.isArray(stored) ? stored : saveVisits(seedVisits());
}

export function addVisit(visits, record) {
  const visit = { ...record, id: `v-${Date.now().toString(36)}`, created_at: new Date().toISOString() };
  return saveVisits([...visits, visit]);
}

export function updateVisit(visits, id, patch) {
  return saveVisits(visits.map((v) => (v.id === id ? { ...v, ...patch } : v)));
}

export function resetDemo() {
  return saveVisits(seedVisits());
}
