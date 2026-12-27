import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Button from '../../components/Button';
import Card from '../../components/Card';
import Medrow from '../../components/Medrow';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { useMedication } from '../../hooks/useMedication';
import { parseTimes } from '../../services/medications';
import type { SkipReason, TodayDose } from '../../types/medication';

export default function MedicationsScreen() {
  const { meds, today, adherence, loading, error, record, add, remove, reload } = useMedication();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [times, setTimes] = useState('08:00');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));

  const askSkip = (d: TodayDose) => {
    const pick = (reason: SkipReason) => () => void record(d, false, reason);
    Alert.alert('Skip this dose?', 'Your care team finds it helpful to know why.', [
      { text: 'Side effects', onPress: pick('side_effects') },
      { text: 'I forgot', onPress: pick('forgot') },
      { text: 'Other', onPress: pick('other') },
    ], { cancelable: true });
  };

  const save = async () => {
    const parsed = parseTimes(times);
    if (!name.trim() || !dose.trim()) return setFormError('Please enter the medication name and dose.');
    if (!parsed) return setFormError('Enter times like 08:00 or 08:00, 20:00.');
    if (parsed.length > 3) return setFormError('Up to three times per day are supported.');
    setSaving(true);
    setFormError(null);
    try {
      await add({ name: name.trim(), dose: dose.trim(), frequency: parsed.length === 1 ? 'daily' : parsed.length === 2 ? 'twice-daily' : 'three-times-daily', times: parsed });
      setName(''); setDose(''); setTimes('08:00'); setShowForm(false);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not save this medication.');
    } finally {
      setSaving(false);
    }
  };

  const confirmRemove = (id: string, medName: string) =>
    Alert.alert('Remove medication?', `${medName} will stop appearing in your schedule. Your history is kept.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void remove(id) },
    ]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} />}>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Card title="Today">
        {today.length === 0 ? (
          <Text style={styles.muted}>No doses scheduled today.</Text>
        ) : (
          today.map((d) => <Medrow key={`${d.medicationId}-${d.time}`} dose={d} onTaken={() => void record(d, true)} onSkip={() => askSkip(d)} />)
        )}
      </Card>

      <Card title="My medications">
        {meds.length === 0 ? <Text style={styles.muted}>Nothing added yet.</Text> : null}
        {meds.map((m) => (
          <View key={m.id} style={styles.medRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.medName}>{m.name} {m.dose}</Text>
              <Text style={styles.muted}>{m.isPrn ? 'As needed' : m.times.join(', ')}</Text>
            </View>
            <Pressable onPress={() => confirmRemove(m.id, m.name)} accessibilityRole="button" accessibilityLabel={`Remove ${m.name}`}>
              <Text style={styles.remove}>Remove</Text>
            </Pressable>
          </View>
        ))}
        {showForm ? (
          <View style={{ marginTop: Spacing.lg }}>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Medication name" />
            <TextInput style={styles.input} value={dose} onChangeText={setDose} placeholder="Dose, e.g. 10 mg" />
            <TextInput style={styles.input} value={times} onChangeText={setTimes} placeholder="Times, e.g. 08:00, 20:00" />
            <Text style={styles.hint}>Please enter exactly what your prescriber told you. This app does not give dosing advice.</Text>
            {formError ? <Text style={styles.error}>{formError}</Text> : null}
            <Button title="Save medication" onPress={() => void save()} loading={saving} />
            <View style={{ height: Spacing.sm }} />
            <Button title="Cancel" variant="secondary" onPress={() => setShowForm(false)} />
          </View>
        ) : (
          <View style={{ marginTop: Spacing.md }}><Button title="Add a medication" variant="secondary" onPress={() => setShowForm(true)} /></View>
        )}
      </Card>

      {adherence.length > 0 && (
        <Card title="Last 30 days">
          {adherence.map((a) => (
            <View key={a.name} style={styles.medRow}>
              <Text style={[styles.medName, { flex: 1 }]}>{a.name}</Text>
              <Text style={styles.muted}>{a.adherencePct === null ? 'n/a' : `${Math.round(a.adherencePct)}%`} ({a.taken}/{a.scheduled})</Text>
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 2 },
  muted: { ...Typography.body, fontSize: 14, color: Colors.textSecondary },
  error: { color: Colors.danger, marginBottom: Spacing.md },
  medRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm },
  medName: { ...Typography.h3, color: Colors.text },
  remove: { ...Typography.body, color: Colors.danger, fontWeight: '600' },
  input: { backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: Spacing.md, fontSize: 15, marginBottom: Spacing.sm, color: Colors.text },
  hint: { ...Typography.caption, color: Colors.textMuted, marginBottom: Spacing.md, lineHeight: 17 },
});
