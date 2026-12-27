export interface SymptomOption { id: string; label: string }

// ids must match /^[a-z_]{2,50}$/ (validated by the server)
export const SYMPTOMS: SymptomOption[] = [
  { id: 'racing_thoughts', label: 'Racing thoughts' },
  { id: 'hearing_voices', label: 'Hearing voices' },
  { id: 'paranoia', label: 'Feeling watched or unsafe' },
  { id: 'low_energy', label: 'Very low energy' },
  { id: 'irritability', label: 'Irritable' },
  { id: 'poor_concentration', label: 'Hard to concentrate' },
  { id: 'hopelessness', label: 'Feeling hopeless' },
  { id: 'restlessness', label: 'Restless' },
  { id: 'loss_of_interest', label: 'Lost interest in things' },
  { id: 'social_withdrawal', label: 'Avoiding people' },
  { id: 'confused_thinking', label: 'Confused thinking' },
  { id: 'medication_side_effects', label: 'Medication side effects' },
];
