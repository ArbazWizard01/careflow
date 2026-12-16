const DOCTOR =
  /\b(?:doctors?|doct(?:e)?r|dr\.?|physicians?|spe[cs]ialists?|clinicians?|providers?|who[m]?)\b/i;
const DIRECTION =
  /\b(?:which|what kind|what type|who|recommend\w*|best suited|should i|need to|suggest\w*|suitable|appropriate)\b/i;
const CONSULT =
  /\b(?:consult\w*|see|visit|go to|speak (?:to|with)|book|recommend\w*|suggest\w*|best|choos\w*|pick|suitable|appropriate|symptoms?)\b/i;
const EDUCATION =
  /^(?:what (?:is|are|does)|explain|define|how does|difference between)\b/i;
const CHOOSE =
  /\bwhich (?:one|of (?:them|these|those))\b|\b(?:who|which doctor)\b.{0,40}\b(?:choose|choos|pick|suit|available|symptoms)\w*/i;
const NEW_CONCERN = /\b(?:symptoms?|concern|pain|for my|i (?:have|feel))\b/i;

const specialties = [
  {
    matches: /\b(?:dentist\w*|dental|tooth(?:ache)?|teeth|gum pain)\b/i,
    slug: 'dentistry',
    label: 'Dentistry',
    guidance:
      'A dentist is the appropriate professional for a tooth or gum concern.',
  },
  {
    matches: /\b(?:ophthalmolog\w*|optometrist\w*|eye doctor)\b/i,
    slug: 'ophthalmology',
    label: 'Eye care',
    guidance:
      'An eye-care professional can assess concerns about your eyes or vision.',
  },
  {
    matches: /\b(?:gynaecolog\w*|gynecolog\w*|obstetri\w*)\b/i,
    slug: 'gynecology',
    label: 'Gynecology',
    guidance:
      'Gynecology covers reproductive health. A clinician in that specialty can advise on the next step.',
  },
  {
    matches: /\b(?:ent specialist|ear nose and throat|otolaryngolog\w*)\b/i,
    slug: 'ent',
    label: 'Ear, nose and throat',
    guidance:
      'An ear, nose and throat specialist focuses on concerns involving those areas.',
    primaryCareAlternative: true,
  },
  {
    matches:
      /\b(?:knees?|joint\s*pain|hip\s*pain|shoulder\s*pain|ortho(?:p(?:ae|e)dic\w*)?)\b/i,
    slug: 'orthopedics',
    label: 'Orthopedics',
    guidance:
      'Orthopedics focuses on bones and joints. An orthopedic clinician can assess an ongoing joint concern.',
    primaryCareAlternative: true,
  },
  {
    matches: /\b(?:skin|rash|acne|derma\w*)\b/i,
    slug: 'dermatology',
    label: 'Dermatology',
    guidance:
      'Dermatology focuses on skin, hair and nails. A dermatology consultation may be relevant for a skin concern.',
    primaryCareAlternative: true,
  },
  {
    matches: /\b(?:child|children|pediatric\w*|paediatric\w*)\b/i,
    slug: 'pediatrics',
    label: 'Pediatrics',
    guidance:
      'Pediatricians provide care for children. You can look for a pediatrician to discuss the concern.',
  },
  {
    matches: /\b(?:neurolog\w*)\b/i,
    slug: 'neurology',
    label: 'Neurology',
    guidance:
      'Neurology focuses on the brain and nervous system. A general physician can help assess whether a neurology consultation is appropriate.',
  },
  {
    matches: /\b(?:cardiolog\w*)\b/i,
    slug: 'cardiology',
    label: 'Cardiology',
    guidance:
      'Cardiology focuses on the heart and circulation. A clinician can advise which service fits your concern.',
  },
  {
    matches:
      /\b(?:head\s*(?:ache|ake|pain)|head(?:ache|ach|ech)\w*|general\s*(?:physician|medicine)|primary care|family (?:medicine|doctor)|fever|feaver|cough|fatigue|sore throat|stomach ache)\b/i,
    slug: 'general-medicine',
    label: 'General Medicine',
    guidance:
      'For non-urgent symptoms, a general physician can assess the concern and advise whether you need a specialist.',
  },
] satisfies {
  matches: RegExp;
  slug: string;
  label: string;
  guidance: string;
  primaryCareAlternative?: boolean;
}[];

export type NavigationGoal =
  'recommend' | 'profile' | 'slots' | 'book' | 'cheapest' | 'another';

function goalFor(input: string): NavigationGoal {
  if (
    /\b(?:lowest|cheapest|least expensive|most affordable|lower)\b/i.test(input)
  )
    return 'cheapest';
  if (/\b(?:another|someone else|other doctors?)\b/i.test(input))
    return 'another';
  if (/\bprofile\b/i.test(input)) return 'profile';
  if (/\b(?:book|schedule)\b/i.test(input)) return 'book';
  if (/\b(?:available|availability|slots?|times?)\b/i.test(input))
    return 'slots';
  return 'recommend';
}

function explicit(input: string) {
  return DOCTOR.test(input) && DIRECTION.test(input) && CONSULT.test(input);
}

export function doctorNavigation(
  message: string,
  recentUserMessages: string[],
  hasDirectoryContext = false,
  hasDoctorReference = hasDirectoryContext,
) {
  const input = message.trim();
  const previous = recentUserMessages.slice(-4).reverse();
  const goal = goalFor(input);
  if (
    goal === 'book' &&
    /\bwith\s+(?!(?:this|that|the|another)\b).+?\s+(?:today|tomor+ow|\d{4}-\d{2}-\d{2})\b/i.test(
      input,
    )
  )
    return undefined;
  const current = specialties.find(({ matches }) => matches.test(input));
  const followsDirectory = hasDirectoryContext || previous.some(explicit);
  const namesAnotherDoctor =
    /\b(?:another doctor|other doctors?|someone else)\b/i.test(input);
  const followUp =
    followsDirectory && (CHOOSE.test(input) || goal !== 'recommend');
  if (EDUCATION.test(input) && !(goal === 'cheapest' && followUp))
    return undefined;
  if (
    !explicit(input) &&
    !followUp &&
    !(
      current &&
      (goal !== 'recommend' || (DIRECTION.test(input) && CONSULT.test(input)))
    ) &&
    !namesAnotherDoctor
  )
    return undefined;

  const day = input
    .match(/\b(?:today|tomor+ow|\d{4}-\d{2}-\d{2})\b/i)?.[0]
    .toLowerCase()
    .replace(/^tomor+ow$/, 'tomorrow');
  const part = input
    .match(/\b(morning|afternoon|evening)\b/i)?.[0]
    .toUpperCase() as 'MORNING' | 'AFTERNOON' | 'EVENING' | undefined;
  const request = { goal, day, part: part ?? ('ALL' as const) };

  if (current) return { type: 'specialty' as const, ...current, ...request };
  // An unresolved new concern should not inherit an older, unrelated specialty.
  if (
    followUp &&
    NEW_CONCERN.test(input) &&
    /\b(?:for my (?!symptoms?\b|concern\b)|i have|i feel)\b/i.test(input)
  )
    return { type: 'clarify' as const };
  if (hasDoctorReference && followUp)
    return { type: 'reference' as const, ...request };
  for (const earlier of previous) {
    const match = specialties.find(({ matches }) => matches.test(earlier));
    if (match) return { type: 'specialty' as const, ...match, ...request };
  }
  if (hasDoctorReference) return { type: 'reference' as const, ...request };
  return { type: 'clarify' as const };
}

export type DirectoryNavigation = Exclude<
  NonNullable<ReturnType<typeof doctorNavigation>>,
  { type: 'clarify' }
>;
