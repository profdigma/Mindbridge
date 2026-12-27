import { Linking, Platform } from 'react-native';
import { CRISIS_RESOURCES } from '../constants/resources';
import type { CheckinInput } from '../types/checkin';
import { api } from './api';

// Local mirror of the server's check-in rules so the safety response appears instantly, even offline.
// Levels: 0 none, 2 moderate, 3 high, 4 imminent. The server remains the source of truth for alerts.
export function assessCheckinLocal(c: Pick<CheckinInput, 'mood' | 'cssrs'>): number {
  let level = 0;
  if (c.cssrs.ideation) level = Math.max(level, 2);
  if (c.cssrs.behavior || c.cssrs.plan || c.cssrs.intent) level = Math.max(level, 3);
  if (c.cssrs.plan && c.cssrs.intent) level = Math.max(level, 4);
  if (c.mood <= 2) level = Math.max(level, 2);
  return level;
}

export async function reportCrisisEvent(
  level: number,
  triggeredBy: 'cssrs_response' | 'explicit_disclosure' | 'passive_signal' | 'checkin_pattern' | 'missed_engagement',
  details: Record<string, string | number | boolean> = {}
): Promise<void> {
  const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : undefined;
  await api('/api/crisis/event', { method: 'POST', body: { level, triggeredBy, details, platform } });
}

export const callLifeline = (): Promise<void> => Linking.openURL(`tel:${CRISIS_RESOURCES.lifeline.phone}`);
export const callEmergency = (): Promise<void> => Linking.openURL(`tel:${CRISIS_RESOURCES.emergency.phone}`);

export function textCrisisLine(): Promise<void> {
  const { sms, keyword } = CRISIS_RESOURCES.textLine;
  const sep = Platform.OS === 'ios' ? '&' : '?';
  return Linking.openURL(`sms:${sms}${sep}body=${keyword}`);
}
