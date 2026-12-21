// Reader-voted tags. Until a book has votes, Librex shows suggestions derived from its Open Library
// subjects and labels them as suggestions, so nothing on screen pretends to be a vote.
export const MOODS = [
  "adventurous", "challenging", "dark", "emotional", "funny", "hopeful", "informative",
  "inspiring", "lighthearted", "mysterious", "reflective", "relaxing", "sad", "tense",
] as const;
export type Mood = (typeof MOODS)[number];

export const PACES = ["slow", "medium", "fast"] as const;
export type Pace = (typeof PACES)[number];

export const SPICE = ["0", "1", "2", "3", "4", "5"] as const;

export const WARNING_SEVERITIES = ["minor", "moderate", "graphic"] as const;
export type Severity = (typeof WARNING_SEVERITIES)[number];

export const COMMON_WARNINGS = [
  "violence", "death", "grief", "suicide", "self-harm", "sexual assault", "abuse", "child abuse",
  "addiction", "animal death", "war", "gore", "racism", "homophobia", "mental illness",
  "medical trauma", "pregnancy loss", "torture", "kidnapping", "domestic abuse",
];

const MOOD_HINTS: [Mood, RegExp][] = [
  ["adventurous", /adventure|quests?|voyages|exploration|pirates/],
  ["dark", /horror|dystopia|murder|war|death|serial killer|gothic/],
  ["funny", /humor|humorous|comedy|satire|wit/],
  ["mysterious", /mystery|detective|secrets|puzzles|suspense/],
  ["tense", /thriller|suspense|espionage|psychological fiction/],
  ["emotional", /grief|love stories|loss|family life|friendship/],
  ["informative", /history|science|economics|biography|guides|handbooks|textbooks|engineering|programming/],
  ["inspiring", /self-help|success|motivation|biography|leadership/],
  ["reflective", /philosophy|psychology|meditation|essays|memoir|autobiography/],
  ["lighthearted", /juvenile fiction|picture books|cozy|humor/],
  ["challenging", /philosophy|mathematics|physics|classic literature|literary/],
  ["hopeful", /hope|courage|resilience/],
  ["relaxing", /nature|cooking|gardening|travel/],
];

export function suggestedMoods(subjects: string[], genres: string[]): Mood[] {
  const text = [...subjects, ...genres].join(" | ");
  const out: Mood[] = [];
  for (const [mood, re] of MOOD_HINTS) if (re.test(text) && !out.includes(mood)) out.push(mood);
  return out.slice(0, 3);
}

export function lengthBucket(pages: number | null): "short" | "medium" | "long" | null {
  if (!pages) return null;
  return pages < 250 ? "short" : pages <= 450 ? "medium" : "long";
}
