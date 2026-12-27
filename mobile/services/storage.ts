import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = 'mindbridge_token';

// The auth token goes in the OS keychain/keystore, never in AsyncStorage.
export const getToken = (): Promise<string | null> => SecureStore.getItemAsync(TOKEN_KEY);
export const setToken = (token: string): Promise<void> => SecureStore.setItemAsync(TOKEN_KEY, token);
export const clearToken = (): Promise<void> => SecureStore.deleteItemAsync(TOKEN_KEY);

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Cache failures must never break the app.
  }
}

export const cacheRemove = (key: string): Promise<void> => AsyncStorage.removeItem(key).catch(() => undefined);

// Remove everything cached on the device (called on sign-out).
export const clearAllCaches = (): Promise<void> => AsyncStorage.clear().catch(() => undefined);

// Local YYYY-MM-DD for the device's current day.
export function todayLocal(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Per-day engagement counters, uploaded as a privacy-preserving summary (counts only).
export type CounterName = 'chat' | 'med' | 'checkin';

export async function bumpCounter(name: CounterName): Promise<void> {
  const key = `counters_${todayLocal()}`;
  const current = (await cacheGet<Record<string, number>>(key)) ?? {};
  current[name] = (current[name] ?? 0) + 1;
  await cacheSet(key, current);
}

export const getCounters = async (date: string): Promise<Record<string, number>> =>
  (await cacheGet<Record<string, number>>(`counters_${date}`)) ?? {};
