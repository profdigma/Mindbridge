import type { ConsentType } from '../types/patient';

// Bump this when the wording below changes; it is stored with every consent record.
export const CONSENT_TEXT_VERSION = '1.0';

export interface ConsentOption {
  type: ConsentType;
  title: string;
  description: string;
}

// Everything is opt-in and off by default. Wording must be approved by legal/clinical before launch.
export const CONSENT_OPTIONS: ConsentOption[] = [
  {
    type: 'share_clinician',
    title: 'Share with my care team',
    description: 'Lets your assigned clinician see your check-ins, medication log and trends.',
  },
  {
    type: 'crisis_escalation',
    title: 'Alert people if I may be in danger',
    description: 'If a check-in or message suggests you may be at risk, your care team and trusted contacts can be alerted.',
  },
  {
    type: 'push_notifications',
    title: 'Reminders on this phone',
    description: 'Daily check-in and medication reminders. They never show details on your lock screen.',
  },
  {
    type: 'activity_monitoring',
    title: 'Share daily step count',
    description: 'A single number per day. No location, no raw sensor data.',
  },
  {
    type: 'app_engagement_monitoring',
    title: 'Share how often I use the app',
    description: 'Counts only, such as whether you checked in today. No message content.',
  },
  {
    type: 'research_participation',
    title: 'Anonymised research',
    description: 'Allow de-identified data to be used for approved research. You can say no and still use everything.',
  },
];
