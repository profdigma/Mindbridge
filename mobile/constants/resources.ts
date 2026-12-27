// Crisis contacts. These default to the United States. Change them per region before launch.
export const CRISIS_RESOURCES = {
  lifeline: { name: '988 Suicide & Crisis Lifeline', phone: '988' },
  emergency: { name: 'Emergency services', phone: '911' },
  textLine: { name: 'Crisis Text Line', sms: '741741', keyword: 'HOME' },
} as const;
