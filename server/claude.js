// Optional Claude extractor. Used only when ANTHROPIC_API_KEY is set.
// Any failure (no key, timeout, refusal, bad output) returns null and the
// caller falls back to the on-device rule parser, so the app never breaks.

import { z } from 'zod';

const SYMPTOM_CODES = [
  'swelling', 'headache', 'blurred_vision', 'bleeding', 'fever', 'not_feeding', 'fast_breathing',
  'convulsions', 'vomiting', 'weakness', 'cough', 'diarrhoea', 'reduced_movement',
];
const VACCINE_CODES = ['TT1', 'TT2', 'TT_BOOSTER', 'TT', 'BCG', 'OPV', 'PENTA', 'MR', 'HEPB'];

const VisitSchema = z.object({
  patient_name: z.string().nullable(),
  visit_type: z.enum(['pregnancy', 'newborn', 'child']).nullable(),
  pregnancy_month: z.number().nullable(),
  child_age_months: z.number().nullable(),
  bp_systolic: z.number().nullable(),
  bp_diastolic: z.number().nullable(),
  weight_kg: z.number().nullable(),
  symptoms: z.array(z.enum(SYMPTOM_CODES)),
  vaccine_given: z.enum(VACCINE_CODES).nullable(),
  notes: z.string().nullable(),
});

const SYSTEM = `You turn an ASHA worker's spoken home-visit report into a structured record.
The report is speech-to-text output in Hindi, Bhojpuri or Hinglish, in Devanagari or Roman script, with no punctuation and possible recognition errors.

Rules:
- Fill only what the worker actually said. If a value was not mentioned, use null (or [] for symptoms). Never guess or infer a value.
- patient_name: the woman's or child's name exactly as spoken, in the same script. Drop "ji".
- visit_type: "pregnancy" for a pregnant woman, "newborn" for a baby up to 42 days old, "child" for an older child.
- pregnancy_month: month of pregnancy (1-10) if stated. child_age_months: child's age in months if stated.
- BP "130 by 90", "130 upar 90", "130 बटा 90" means bp_systolic 130, bp_diastolic 90.
- symptoms: use only the listed codes. "sujan" = swelling, "sir dard" = headache, "dhundhla" = blurred_vision, "khoon" = bleeding, "bukhar" = fever, "doodh nahi pee raha" = not_feeding, "tez saans" = fast_breathing, "jhatke" = convulsions, "halchal kam" = reduced_movement.
- vaccine_given: TT1/TT2/TT_BOOSTER for the mother's tetanus doses (TT if the dose number is not said), otherwise the child's vaccine code.
- notes: any other clinically relevant detail in short Hindi, or null.
- Never diagnose and never add medical advice.`;

let client = null;

export function claudeEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function extractWithClaude(text) {
  if (!claudeEnabled()) return null;
  try {
    if (!client) {
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      client = new Anthropic({ timeout: 20_000, maxRetries: 1 });
    }
    const { zodOutputFormat } = await import('@anthropic-ai/sdk/helpers/zod');
    const response = await client.messages.parse({
      model: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
      max_tokens: 4000,
      system: SYSTEM,
      messages: [{ role: 'user', content: `Visit report:\n${text}` }],
      output_config: { effort: 'low', format: zodOutputFormat(VisitSchema) },
    });
    if (response.stop_reason === 'refusal' || !response.parsed_output) return null;
    return response.parsed_output;
  } catch (err) {
    console.warn('[claude] falling back to rule parser:', err?.status || '', err?.message || err);
    return null;
  }
}
