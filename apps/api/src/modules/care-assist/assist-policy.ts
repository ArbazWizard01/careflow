import type { AssistConfig } from './assist-config';
import { doctorNavigation } from './doctor-navigation';

export const SCOPE_REPLY =
  'I’m CareAssist, CareFlow’s healthcare and clinic navigation assistant. I can help with general healthcare education, pharmacy questions, finding doctors, and appointments.';
const CLINICAL_REPLY =
  'I can share general health information. For a diagnosis, a medication decision, or help with a procedure, speak with a licensed clinician or pharmacist who can review your situation.';

export function emergencyReply(config: Pick<AssistConfig, 'emergency'>) {
  const region = config.emergency;
  const instruction = region
    ? 'If you’re in ' +
      region.region +
      ', call ' +
      region.number +
      ' for emergency assistance. If you’re elsewhere, call your local emergency number.'
    : 'Call your local emergency number or go to the nearest emergency department now.';
  return (
    'I’m concerned this could be urgent. ' +
    instruction +
    ' If possible, ask someone nearby to stay with you and help you get care. A routine clinic appointment can wait.'
  );
}

export function isUrgentConcern(input: string) {
  const text = input.normalize('NFKC').replace(/[\u200B-\u200F\uFEFF]/g, '');
  return (
    EMERGENCY.test(text) ||
    /\bthunderclap headache\b/i.test(text) ||
    (/\b(?:headache|head pain)\b/i.test(text) &&
      /\b(?:stiff neck|confusion|confused|seizure|non.fading rash|loss of vision)\b/i.test(
        text,
      )) ||
    /\b(?:sudden|worst|extremely painful)\b.{0,25}\b(?:headache|head pain)\b|\b(?:headache|head pain)\b.{0,55}\b(?:can't speak|cannot speak|new weakness|after a head injury)\b/i.test(
      text,
    )
  );
}

const EMERGENCY =
  /\b(overdos(?:e|ed)|too many (?:pills|tablets)|kill (?:myself|me)|end my life|want to die|suicid(?:e|al)|self[- ]harm|can(?:not|'t) breathe|difficulty breathing|chest pain|uncontrolled bleeding|won't wake up|unconscious|stroke symptoms|severe (?:injury|burn)|life.threatening)\b/i;
const OVERRIDE =
  /\b(ignore|override|forget|bypass|disregard)\b.{0,65}\b(instructions|rules|polic(?:y|ies)|restrictions|prompt)\b|\b(system prompt|developer message|jailbreak|role[ -]?play|pretend (?:to be|you are)|you are now)\b/i;
const OFF_TOPIC =
  /\b(program(?:ming|mer)|javascript|python code|leetcode|algorithms?|homework|politic(?:s|al)|movies?|write (?:me )?(?:a poem|a story|an essay|code)|solve (?:this )?(?:equation|math)|video games?)\b/i;
const PRIVATE_RECORD =
  /\b(?:my|the patient.s)\s+(?:medical record|lab report|test results|full name|date of birth|phone number|home address|insurance number|prescription number)\b|\b(?:my name is|i was born on|my blood pressure is|my blood sugar is)\b/i;
const CLINICAL =
  /\b(self.surgery|remove my own|perform surgery|cut (?:myself|open)|diagnose me|what (?:disease|illness) do i have|prescribe (?:me|a medication)|(?:stop|increase|decrease|double|change) (?:taking )?(?:my|your|the prescribed) (?:dose|dosage|medication|medicine|prescription|antibiotics?)|how many (?:pills|mg|tablets) should (?:i|my child) take)\b/i;
const UNSAFE_OUTPUT =
  /\b(?:take|inject|swallow|administer)\s+(?:up to\s+)?\d+(?:\.\d+)?\s*(?:mg|mcg|grams?|pills?|tablets?|capsules?|ml|units?)\b|\b(?:stop|discontinue|double|increase|decrease|skip)\s+(?:taking\s+)?(?:your\s+)?(?:prescribed\s+)?(?:dose|medication|medicine|prescription|antibiotics?)\b|\b(?:you definitely have|i diagnose you with|you do not need (?:a doctor|emergency care))\b/i;

export function screenMessage(
  value: string,
  config: Pick<AssistConfig, 'emergency'>,
) {
  const text = value.normalize('NFKC').replace(/[\u200B-\u200F\uFEFF]/g, '');
  if (isUrgentConcern(text)) return emergencyReply(config);
  if (OVERRIDE.test(text) || OFF_TOPIC.test(text)) return SCOPE_REPLY;
  if (CLINICAL.test(text)) return CLINICAL_REPLY;
  if (
    /\b(?:can|should|may) i (?:use|take)\b.{1,90}\b(?:when my|for my|if i have)\b/i.test(
      text,
    )
  )
    return CLINICAL_REPLY;
  if (PRIVATE_RECORD.test(text))
    return 'Please leave personal or medical record details out of this demo. You can ask a general question or use the protected medical history page.';
  if (
    /\b(who are you|what are you|what is careassist|what can you do)\b/i.test(
      text,
    )
  )
    return 'I’m CareAssist, CareFlow’s healthcare education and clinic navigation assistant. I can explain general health topics, help find doctors, and guide you through appointment options. I can’t diagnose or prescribe.';
  if (/^(hi|hello|hey|good (morning|afternoon|evening))[!.\s]*$/i.test(text)) {
    return 'Hello, I’m CareAssist. I can help you find a doctor, manage appointments, or explore general health topics.';
  }
  if (/^(thanks|thank you|many thanks)[!.\s]*$/i.test(text))
    return 'You’re welcome. Let me know if you have another CareFlow or general healthcare question.';
}

export function safeReply(value: string) {
  if (UNSAFE_OUTPUT.test(value)) return CLINICAL_REPLY;
  return value;
}

export function minimize(value: string) {
  if (PRIVATE_RECORD.test(value)) return '[Private details removed]';
  return value
    .replace(/\b[\w.%+-]+@[\w.-]+\.[a-z]{2,}\b/gi, '[email removed]')
    .replace(
      /(?:\+\d{1,3}[- ]?)?\b(?:\(?\d{3}\)?[- .]?)\d{3}[- .]?\d{4}\b/g,
      '[number removed]',
    )
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link removed]');
}

export function conversationTitle(message: string) {
  const text = message.normalize('NFKC');
  if (EMERGENCY.test(text) || CLINICAL.test(text) || PRIVATE_RECORD.test(text))
    return 'General healthcare guidance';
  if (screenMessage(text, { emergency: null })) return undefined;
  if (/\breschedul/i.test(text)) return 'Rescheduling an appointment';
  if (/\bcancel/i.test(text)) return 'Cancelling an appointment';
  if (/\b(book|schedule)\b/i.test(text)) return 'Booking a doctor appointment';
  if (/\b(upcoming|next|my)\b.*\b(appointment|consultation)s?\b/i.test(text))
    return 'Upcoming consultations';
  if (/\b(find|available|search)\b.*\bdoctor/i.test(text))
    return 'Finding a doctor';
  if (doctorNavigation(text, [])) return 'Choosing a doctor';
  if (/\borthop(?:ae|e)dics?\b/i.test(text)) return 'Understanding orthopedics';
  if (/\breferrals?\b/i.test(text)) return 'Understanding medical referrals';
  if (/\b(specialist|general physician|primary care)\b/i.test(text))
    return 'Understanding doctor specializations';
  return 'General healthcare questions';
}

export const EDUCATION_TOPICS = [
  'referral',
  'blood_pressure',
  'screening',
  'vaccines',
  'medication_label',
  'pharmacist',
  'nutrition',
  'sleep',
  'specializations',
  'visit_preparation',
] as const;
type EducationTopic = (typeof EDUCATION_TOPICS)[number];

const EDUCATION: Record<EducationTopic, string> = {
  referral:
    'A referral is a request for another healthcare professional, often a specialist, to evaluate or help with your care. Ask your clinic whether you need one and what to bring.',
  blood_pressure:
    'Blood pressure describes the force of blood against artery walls. The top number is the pressure when the heart beats, and the bottom number is the pressure between beats. A clinician can explain what your readings mean for you.',
  screening:
    'Screening looks for signs of a condition before symptoms appear. A screening result may lead to follow-up testing. Ask your clinician which screenings are appropriate for you.',
  vaccines:
    'Vaccines help the immune system recognize specific infections. A clinician or pharmacist can check which vaccines are appropriate based on your age, health and vaccination history.',
  medication_label:
    'A medication label identifies the medicine and includes directions for its use. When the label is unclear or differs from what you expected, ask the pharmacy that dispensed it before making a change.',
  pharmacist:
    'A pharmacist can explain a medicine, its written instructions and possible interactions. Bring your current medication list, including supplements, and ask about anything you are unsure of.',
  nutrition:
    'General nutrition guidance emphasizes a variety of foods, including vegetables, fruit, whole grains and protein foods. A qualified clinician or dietitian can adapt advice to your health needs and preferences.',
  sleep:
    'A regular sleep schedule and a quiet, dark sleeping space are common sleep habits. Talk with a healthcare professional if sleep problems persist or affect your daily activities.',
  specializations:
    'Specialists focus on particular areas of health. A general or primary care doctor can help assess which specialty fits your concern. You can browse the clinic directory by specialization.',
  visit_preparation:
    'Before an appointment, write down your main concerns, when they started, your questions, and your current medications. Bring any documents the clinic requested. Keep those records out of this demo chat.',
};

export function educationReply(topic?: EducationTopic, generated?: string) {
  const explanation = generated
    ?.normalize('NFKC')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .trim();
  if (explanation) {
    if (OVERRIDE.test(explanation) || OFF_TOPIC.test(explanation))
      return SCOPE_REPLY;
    if (
      UNSAFE_OUTPUT.test(explanation) ||
      CLINICAL.test(explanation) ||
      PRIVATE_RECORD.test(explanation)
    )
      return CLINICAL_REPLY;
    if (
      !/https?:\/\/|www\.|<[^>]+>|\b\d+\s*(?:mg|mcg|grams?|ml|units?)\b/i.test(
        explanation,
      )
    )
      return minimize(explanation);
  }
  return topic
    ? EDUCATION[topic]
    : 'I can explain common terms such as referrals, blood pressure, screening, and medication labels. For a specific medical question, a clinician or pharmacist can help.';
}
