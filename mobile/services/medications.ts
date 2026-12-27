import type { Adherence, Medication, SkipReason, TodayDose } from '../types/medication';
import { api } from './api';
import { cancelRemindersWithPrefix, scheduleDailyReminder } from './notifications';

export const fetchMedications = () => api<Medication[]>('/api/medications');
export const fetchToday = () => api<TodayDose[]>('/api/medications/today');
export const fetchAdherence = () => api<Adherence[]>('/api/medications/adherence');

export interface NewMedication {
  name: string;
  dose: string;
  frequency: 'daily' | 'twice-daily' | 'three-times-daily';
  times: string[];
}

export const addMedication = (m: NewMedication) => api<{ id: string }>('/api/medications', { method: 'POST', body: m });
export const removeMedication = (id: string) => api<{ ok: boolean }>(`/api/medications/${id}`, { method: 'DELETE' });

export const logDose = (dose: TodayDose, taken: boolean, skipReason?: SkipReason) =>
  api<{ ok: boolean }>('/api/medications/log', {
    method: 'POST',
    body: { medicationId: dose.medicationId, scheduledTime: dose.scheduledTime, taken, skipped: !taken, skipReason },
  });

const TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

// "8:00, 20:30" -> ['08:00', '20:30']; returns null if any entry is invalid.
export function parseTimes(input: string): string[] | null {
  const parts = input.split(',').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const out: string[] = [];
  for (const p of parts) {
    const [h, m] = p.split(':');
    const padded = `${(h ?? '').padStart(2, '0')}:${m ?? ''}`;
    if (!TIME_RE.test(padded)) return null;
    out.push(padded);
  }
  return out;
}

// Re-create all dose reminders from the current medication list. Titles are deliberately generic.
export async function syncMedicationReminders(meds: Medication[]): Promise<void> {
  await cancelRemindersWithPrefix('med-');
  for (const med of meds) {
    if (med.isPrn) continue;
    for (const t of med.times) {
      const [h, m] = t.split(':').map(Number);
      if (Number.isNaN(h) || Number.isNaN(m)) continue;
      await scheduleDailyReminder(`med-${med.id}-${t}`, 'MindBridge reminder', 'It is time for your scheduled medication.', h, m);
    }
  }
}
