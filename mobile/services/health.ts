import { Pedometer } from 'expo-sensors';

// Steps for today from the phone's motion coprocessor. Returns null when unavailable or denied.
// Note: Pedometer.getStepCountAsync is only supported on iOS. On Android this returns null.
// Sleep tracking needs HealthKit / Health Connect native modules (a custom dev build, not Expo Go),
// so it is intentionally not implemented here.
export async function getTodayStepCount(): Promise<number | null> {
  try {
    if (!(await Pedometer.isAvailableAsync())) return null;
    const perm = await Pedometer.requestPermissionsAsync();
    if (!perm.granted) return null;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const { steps } = await Pedometer.getStepCountAsync(start, new Date());
    return steps;
  } catch {
    return null;
  }
}
