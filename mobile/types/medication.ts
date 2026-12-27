export type Frequency = 'daily' | 'twice-daily' | 'three-times-daily' | 'weekly' | 'monthly' | 'prn' | 'custom';

export interface Medication {
  id: string;
  name: string;
  dose: string;
  frequency: Frequency;
  times: string[]; // 'HH:MM'
  route: string;
  isPrn: boolean;
  isLai: boolean;
  laiIntervalDays: number | null;
  laiNextDue: string | null;
  color: string;
  sideEffectsToWatch: string[];
  notes: string | null;
  startDate: string;
}

export interface TodayDose {
  medicationId: string;
  name: string;
  dose: string;
  color: string;
  isLai: boolean;
  time: string; // 'HH:MM'
  scheduledTime: string; // ISO timestamp
  taken: boolean;
  takenAt: string | null;
  skipped: boolean;
  skipReason: string | null;
}

export interface Adherence {
  name: string;
  scheduled: number;
  taken: number;
  adherencePct: number | null;
}

export type SkipReason = 'forgot' | 'side_effects' | 'felt_well' | 'cost' | 'supply' | 'other';
