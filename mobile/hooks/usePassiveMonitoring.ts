// hooks/usePassiveMonitoring.ts
import { useState, useEffect } from "react";
import { Accelerometer } from "expo-sensors";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface SleepMetrics {
  estimatedHours: number;
  fragmentationIndex: number; // 0-1, higher = more fragmented
  date: string;
}

// Sleep is estimated from accelerometer movement patterns overnight
// Raw accelerometer data is processed on-device; only the derived metric is stored
export const useSleepTracking = (consentGranted: boolean) => {
  const [lastNightSleep, setLastNightSleep] = useState<SleepMetrics | null>(
    null,
  );

  useEffect(() => {
    if (!consentGranted) return;

    // Sample accelerometer at low frequency to detect movement
    // Movement during sleep hours → wake events
    const subscription = Accelerometer.addListener(({ x, y, z }) => {
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      // On-device processing: classify as movement or stillness
      // No raw data persisted — only derived sleep metrics
      processMovementLocally(magnitude);
    });
    Accelerometer.setUpdateInterval(10000); // every 10s during sleep hours

    return () => subscription.remove();
  }, [consentGranted]);

  const processMovementLocally = (magnitude: number) => {
    // All processing happens here on device
    // Only summary metrics are stored
  };

  return { lastNightSleep };
};

// Activity tracking — steps and active minutes only
export const useActivityTracking = (consentGranted: boolean) => {
  // Uses HealthKit (iOS) / Health Connect (Android)
  // Returns daily step count and active minutes only
  // No location, no route, no GPS
};
