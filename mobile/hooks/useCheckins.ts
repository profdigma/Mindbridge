import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { api, isNetworkError } from '../services/api';
import { assessCheckinLocal } from '../services/crisis';
import { bumpCounter, cacheGet, cacheSet, todayLocal } from '../services/storage';
import type { CheckinInput, CheckinRecord, CheckinResult } from '../types/checkin';

const QUEUE_KEY = 'pending_checkins';

export interface SubmitOutcome {
  queued: boolean; // true when saved on the device because the server could not be reached
  level: number; // crisis level from the local rules (0 = none)
}

export function useCheckins() {
  const [history, setHistory] = useState<CheckinRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const flushQueue = useCallback(async () => {
    const queue = (await cacheGet<CheckinInput[]>(QUEUE_KEY)) ?? [];
    if (!queue.length) return;
    const remaining: CheckinInput[] = [];
    for (const item of queue) {
      try {
        await api<CheckinResult>('/api/checkins', { method: 'POST', body: item });
      } catch (e) {
        if (isNetworkError(e)) remaining.push(item);
        // Other errors (validation) mean the item can never succeed, so it is dropped.
      }
    }
    await cacheSet(QUEUE_KEY, remaining);
  }, []);

  const load = useCallback(async () => {
    try {
      await flushQueue();
      setHistory(await api<CheckinRecord[]>('/api/checkins?days=30'));
    } catch {
      // Offline: keep whatever is already shown.
    } finally {
      setLoading(false);
    }
  }, [flushQueue]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = useCallback(
    async (input: CheckinInput): Promise<SubmitOutcome> => {
      const payload: CheckinInput = {
        ...input,
        platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : undefined,
      };
      const level = assessCheckinLocal(payload);
      void bumpCounter('checkin');
      try {
        await api<CheckinResult>('/api/checkins', { method: 'POST', body: payload });
        void load();
        return { queued: false, level };
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        const queue = (await cacheGet<CheckinInput[]>(QUEUE_KEY)) ?? [];
        await cacheSet(QUEUE_KEY, [...queue.filter((q) => q.date !== payload.date), payload]);
        return { queued: true, level };
      }
    },
    [load]
  );

  const doneToday = history.some((h) => h.date === todayLocal());

  return { history, loading, doneToday, submit, reload: load };
}
