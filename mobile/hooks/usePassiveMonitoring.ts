import { useEffect } from 'react';
import { AppState } from 'react-native';
import { api } from '../services/api';
import { getTodayStepCount } from '../services/health';
import { cacheGet, cacheSet, getCounters, todayLocal } from '../services/storage';
import type { Consent } from '../types/patient';

const LAST_UPLOAD_KEY = 'passive_last_upload';
const CONSENT_VERSION = '1.0';

const MIN_INTERVAL_MS = 3 * 60 * 60 * 1000; // refresh today's row at most every 3 hours (the server upserts)

// Uploads a small summary of today (step count and app-use counts), only for data types the person
// has currently consented to. Raw sensor data never leaves the phone.
async function uploadSummary(): Promise<void> {
  const date = todayLocal();
  const last = await cacheGet<number>(LAST_UPLOAD_KEY);
  if (last && Date.now() - last < MIN_INTERVAL_MS) return;

  const consents = await api<Consent[]>('/api/patients/me/consents');
  const granted = new Set(consents.filter((c) => c.granted).map((c) => c.consentType));
  const body: Record<string, unknown> = { date, consentVersion: CONSENT_VERSION };

  if (granted.has('activity_monitoring')) {
    const steps = await getTodayStepCount();
    if (steps !== null) body.activity = { steps, source: 'pedometer' };
  }
  if (granted.has('app_engagement_monitoring')) {
    const c = await getCounters(date);
    body.engagement = {
      checkinCompleted: (c.checkin ?? 0) > 0,
      chatSessionCount: c.chat ?? 0,
      medLogInteractions: c.med ?? 0,
    };
  }
  if (!body.activity && !body.engagement) return;

  await api('/api/passive/summary', { method: 'POST', body });
  await cacheSet(LAST_UPLOAD_KEY, Date.now());
}

export function usePassiveMonitoring(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const run = () => {
      uploadSummary().catch(() => undefined);
    };
    run();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') run();
    });
    return () => sub.remove();
  }, [enabled]);
}
