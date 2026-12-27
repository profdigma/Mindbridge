import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from '../../components/Button';
import { CONSENT_OPTIONS } from '../../constants/consents';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { usePatient } from '../../hooks/usePatient';
import { api } from '../../services/api';
import { setConsent } from '../../services/consent';
import { requestNotificationPermission } from '../../services/notifications';

export default function Consent() {
  const router = useRouter();
  const { refresh, signOut } = usePatient();
  // Everything starts OFF: the person opts in to each item.
  const [choices, setChoices] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      for (const opt of CONSENT_OPTIONS) await setConsent(opt.type, choices[opt.type] === true);
      if (choices.push_notifications) await requestNotificationPermission();
      await api('/api/patients/me', { method: 'PATCH', body: { onboardingComplete: true } });
      await refresh();
      router.replace('/(tabs)');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your choices. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Your privacy choices</Text>
        <Text style={styles.intro}>
          You are in control. Every option below is optional and off until you turn it on. You can change any of them later in the Safety tab.
        </Text>
        {CONSENT_OPTIONS.map((opt) => (
          <View key={opt.type} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{opt.title}</Text>
              <Text style={styles.cardText}>{opt.description}</Text>
            </View>
            <Switch
              value={choices[opt.type] === true}
              onValueChange={(v) => setChoices((c) => ({ ...c, [opt.type]: v }))}
              trackColor={{ true: Colors.primary }}
              accessibilityLabel={opt.title}
            />
          </View>
        ))}
        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        <Button title="Save and continue" onPress={() => void finish()} loading={busy} />
        <View style={{ height: Spacing.md }} />
        <Button title="Sign out" variant="secondary" onPress={() => void signOut().then(() => router.replace('/onboarding/welcome'))} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.xl },
  title: { ...Typography.h1, color: Colors.text },
  intro: { ...Typography.body, fontSize: 15, color: Colors.textSecondary, marginVertical: Spacing.lg, lineHeight: 22 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface, borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.border, gap: Spacing.md },
  cardTitle: { ...Typography.h3, color: Colors.text },
  cardText: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2, lineHeight: 17 },
  error: { color: Colors.danger, marginVertical: Spacing.md },
});
