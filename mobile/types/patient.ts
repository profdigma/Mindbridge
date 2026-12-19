typescript
// types/patient.ts
export interface Patient {
  id: string;
  name: string;
  diagnoses: string[];
  clinicianName: string;
  clinicianPhone: string;
  caregivers: Caregiver[];
  medications: Medication[];
  earlyWarningSigns: string[];
  crisisPlan: CrisisPlan;
  consentLog: ConsentEntry[];
}