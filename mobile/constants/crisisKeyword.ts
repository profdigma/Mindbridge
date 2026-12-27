// Client-side crisis phrase detection. This runs on-device so the safety response works even
// offline. The server runs its own check as well (server/routes/chat.js). Keep both lists in sync
// and have them reviewed by clinicians; regex matching is a safety net, not a risk assessment.
export const CRISIS_PATTERNS: RegExp[] = [
  /suicid/i,
  /kill myself/i,
  /end my life/i,
  /self.harm/i,
  /hurt myself/i,
  /voices tell me to/i,
  /want to die/i,
  /no reason to live/i,
  /better off dead/i,
];

export const isCrisisText = (text: string): boolean => CRISIS_PATTERNS.some((p) => p.test(text));

export const LOCAL_CRISIS_REPLY =
  'I am really glad you told me, and I am worried about your safety. You deserve support right now.\n\n' +
  'If you might act on these thoughts, call or text 988 (Suicide and Crisis Lifeline) or call 911 now.\n\n' +
  'Please also contact your care team or someone you trust. I am an AI, so I cannot keep you safe the way a person can.';
