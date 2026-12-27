import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Colors } from '../constants/theme';
import { PatientProvider, usePatient } from '../hooks/usePatient';
import { setupNotifications } from '../services/notifications';

setupNotifications();

function Gate() {
  const { status, patient } = usePatient();
  const segments = useSegments();
  const router = useRouter();
  const inOnboarding = segments[0] === 'onboarding';

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'signedOut') {
      if (!inOnboarding) router.replace('/onboarding/welcome');
    } else if (patient && !patient.onboardingComplete) {
      if (!inOnboarding) router.replace('/onboarding/consent');
    } else if (patient && inOnboarding) {
      router.replace('/(tabs)');
    }
  }, [status, patient, inOnboarding, router]);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background }}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  return (
    <PatientProvider>
      <StatusBar style="dark" />
      <Gate />
    </PatientProvider>
  );
}
