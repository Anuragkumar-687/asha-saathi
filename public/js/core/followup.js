// Closing the referral loop: a referral is not done until the family reaches
// the PHC. The app asks the ASHA every day until she says "haan, pahunch gayi",
// and tells her to inform the ANM once a referral is stuck for too long.

const DAY = 86400000;

/** Days a referral can stay open before the ASHA is told to inform the ANM. */
export const ESCALATE_AFTER_DAYS = 3;

const daysSince = (iso, now) => Math.max(0, Math.floor((now - new Date(iso)) / DAY));

/** Open referrals, one per patient (her latest referred visit), oldest first. */
export function openReferrals(visits, now = new Date()) {
  const byPatient = new Map();
  for (const v of visits) {
    if (!v.referral || v.referral_done) continue;
    const key = (v.patient_name || '').trim().toLowerCase();
    const prev = byPatient.get(key);
    if (!prev || new Date(v.created_at) > new Date(prev.created_at)) byPatient.set(key, v);
  }
  return [...byPatient.values()]
    .map((v) => {
      const days = daysSince(v.created_at, now);
      const followups = v.followups || [];
      return {
        id: v.id,
        name: v.patient_name,
        days,
        attempts: followups.length,
        asked_today: followups.some((f) => daysSince(f.at, now) === 0),
        escalate: days >= ESCALATE_AFTER_DAYS,
      };
    })
    .sort((a, b) => b.days - a.days);
}

/** The spoken follow-up question for one open referral. */
export function followupQuestion(item, lang = 'hi') {
  if (lang === 'hi') {
    const when = item.days === 0 ? 'आज' : item.days === 1 ? 'कल' : `${item.days} दिन पहले`;
    return `${item.name} को ${when} रेफ़र किया था। क्या वे पीएचसी पहुँचीं?`;
  }
  const when = item.days === 0 ? 'today' : item.days === 1 ? 'yesterday' : `${item.days} days ago`;
  return `${item.name} was referred ${when}. Did she reach the PHC?`;
}

const NOT_REACHED = /(नहीं|नही|^ना$|nahi|nahin|nahee|\bno\b|not yet|अभी तक|abhi tak|मना|mana)/u;
const REACHED = /(हाँ|हां|^हा\b|haan|\bhan\b|\bha\b|yes|पहुँच|पहुंच|pahunch|pahuch|गई|गयी|gayi|gai\b|हो गया|ho gaya|दिखा|dikha|भर्ती|bharti|admit)/u;

/** "haan, pahunch gayi" -> reached; "nahi, abhi nahi gayi" -> not_reached; anything else -> null. */
export function classifyFollowup(text) {
  const t = String(text || '').toLowerCase().replace(/[।,.!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (NOT_REACHED.test(t)) return 'not_reached';
  if (REACHED.test(t)) return 'reached';
  return null;
}

/** The record change for an answer. The visit itself is never edited, only the follow-up log. */
export function applyFollowup(visit, outcome, now = new Date()) {
  const at = now.toISOString();
  const followups = [...(visit.followups || []), { at, reached: outcome === 'reached' }];
  return outcome === 'reached'
    ? { followups, referral_done: true, referral_closed_at: at }
    : { followups };
}

/** What the app says back after her answer. */
export function followupReply(outcome, item, lang = 'hi') {
  const hi = lang === 'hi';
  if (outcome === 'reached') return hi ? 'बहुत अच्छा। रेफ़रल पूरा हो गया।' : 'Good. The referral is closed.';
  if (item.escalate) {
    return hi
      ? `${item.days} दिन हो गए। कृपया आज ही एएनएम दीदी को बताएँ और परिवार से फिर बात करें।`
      : `It has been ${item.days} days. Please inform the ANM today and talk to the family again.`;
  }
  return hi
    ? 'ठीक है। परिवार को आज ही पीएचसी जाने को कहें। मैं कल फिर पूछूँगी।'
    : 'OK. Ask the family to go to the PHC today. I will ask again tomorrow.';
}
