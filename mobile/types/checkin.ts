export interface CssrsAnswers {
  ideation: boolean;
  plan: boolean;
  intent: boolean;
  behavior: boolean;
}

export interface CheckinInput {
  date: string; // YYYY-MM-DD in the patient's local day
  mood: number;
  sleepHours?: number;
  energy?: number;
  stress?: number;
  anxiety?: number;
  symptoms: string[];
  cssrs: CssrsAnswers;
  phq9Score?: number;
  notes?: string;
  durationSeconds?: number;
  platform?: 'ios' | 'android';
}

export interface CheckinRecord {
  date: string;
  mood: number;
  sleep: number | null;
  energy: number | null;
  stress: number | null;
  anxiety: number | null;
  symptoms: string[];
  flagged: boolean;
}

export interface CheckinResult {
  id: string;
  crisis: { level: number; eventId: string } | null;
}
