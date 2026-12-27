// PHQ-9 (public domain) for the optional weekly check. Scoring bands are the standard published ones.
export const PHQ9_ITEMS: string[] = [
  'Little interest or pleasure in doing things',
  'Feeling down, depressed, or hopeless',
  'Trouble falling or staying asleep, or sleeping too much',
  'Feeling tired or having little energy',
  'Poor appetite or overeating',
  'Feeling bad about yourself, or that you are a failure or have let yourself or your family down',
  'Trouble concentrating on things, such as reading or watching television',
  'Moving or speaking so slowly that other people could notice, or being so fidgety or restless that you move around more than usual',
  'Thoughts that you would be better off dead, or of hurting yourself in some way',
];

export const PHQ9_OPTIONS = [
  { value: 0, label: 'Not at all' },
  { value: 1, label: 'Several days' },
  { value: 2, label: 'More than half the days' },
  { value: 3, label: 'Nearly every day' },
];

export const scorePhq9 = (answers: number[]): number => answers.reduce((a, b) => a + b, 0);

export function phq9Severity(score: number): string {
  if (score <= 4) return 'minimal';
  if (score <= 9) return 'mild';
  if (score <= 14) return 'moderate';
  if (score <= 19) return 'moderately severe';
  return 'severe';
}

// Brief safety screen, mapped to the C-SSRS-style fields stored by the server.
// Wording MUST be reviewed and approved by your clinical team before release.
export const SAFETY_QUESTIONS = {
  ideation: 'Have you had thoughts of ending your life?',
  plan: 'Have you thought about how you might do it?',
  intent: 'Do you feel you might act on these thoughts?',
  behavior: 'Have you done anything recently to hurt yourself or get ready to end your life?',
} as const;
