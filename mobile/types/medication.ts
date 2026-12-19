// types/medications.ts
export interface Medication {
  id: string;
  name: string;
  dose: string;
  frequency:
    | "daily"
    | "twice-daily"
    | "three-times-daily"
    | "weekly"
    | "monthly"
    | "prn";
  times: string[]; // e.g. ['08:00', '20:00']
  type: "oral" | "injection" | "patch" | "prn";
  color: string;
  prescribedBy: string;
  startDate: Date;
  notes?: string;
  sideEffectsToWatch?: string[];
  isLAI?: boolean; // Long-acting injectable
  laiIntervalDays?: number;
}

export interface MedLog {
  medicationId: string;
  scheduledTime: Date;
  takenTime?: Date;
  taken: boolean;
  skippedReason?: string;
  sideEffectsReported?: string[];
}