import { useCallback, useEffect, useState } from 'react';
import { bumpCounter } from '../services/storage';
import {
  addMedication, fetchAdherence, fetchMedications, fetchToday, logDose, removeMedication, syncMedicationReminders,
  type NewMedication,
} from '../services/medications';
import type { Adherence, Medication, SkipReason, TodayDose } from '../types/medication';

export function useMedication() {
  const [meds, setMeds] = useState<Medication[]>([]);
  const [today, setToday] = useState<TodayDose[]>([]);
  const [adherence, setAdherence] = useState<Adherence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [m, t, a] = await Promise.all([fetchMedications(), fetchToday(), fetchAdherence()]);
      setMeds(m);
      setToday(t);
      setAdherence(a);
      setError(null);
      void syncMedicationReminders(m).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load medications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const record = useCallback(
    async (dose: TodayDose, taken: boolean, skipReason?: SkipReason) => {
      // Optimistic update so the row responds instantly.
      setToday((prev) =>
        prev.map((d) =>
          d.medicationId === dose.medicationId && d.scheduledTime === dose.scheduledTime
            ? { ...d, taken, skipped: !taken, takenAt: taken ? new Date().toISOString() : null }
            : d
        )
      );
      try {
        await logDose(dose, taken, skipReason);
        void bumpCounter('med');
        void load();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not save');
        void load(); // revert to server state
      }
    },
    [load]
  );

  const add = useCallback(
    async (m: NewMedication) => {
      await addMedication(m);
      await load();
    },
    [load]
  );

  const remove = useCallback(
    async (id: string) => {
      await removeMedication(id);
      await load();
    },
    [load]
  );

  return { meds, today, adherence, loading, error, record, add, remove, reload: load };
}
