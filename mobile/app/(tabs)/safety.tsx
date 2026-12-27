import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Button from '../../components/Button';
import Card from '../../components/Card';
import Crisisbutton from '../../components/Crisisbutton';
import { CONSENT_OPTIONS } from '../../constants/consents';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { usePatient } from '../../hooks/usePatient';
import { api } from '../../services/api';
import { fetchConsents, setConsent } from '../../services/consent';
import type { Caregiver, SafetyPlan } from '../../types/patient';

const toLines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);

export default function SafetyScreen() {
  const router = useRouter();
  const { patient, signOut } = usePatient();
  const [plan, setPlan] = useState<SafetyPlan | null>(null);
  const [editing, setEditing] = useState(false);
  const [warning, setWarning] = useState('');
  const [coping, setCoping] = useState('');
  const [wellness, setWellness] = useState('');
  const [caregivers, setCaregivers] = useState<Caregiver[]>([]);
  const [cgName, setCgName] = useState('');
  const [cgPhone, setCgPhone] = useState('');
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, c, cons] = await Promise.all([
        api<SafetyPlan | null>('/api/patients/me/safety-plan'),
        api<Caregiver[]>('/api/patients/me/caregivers'),
        fetchConsents(),
      ]);
      setPlan(p);
      setCaregivers(c);
      setConsents(Object.fromEntries(cons.map((x) => [x.consentType, x.granted])));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not load this page.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const startEdit = () => {
    setWarning((plan?.warningSigns ?? []).join('\n'));
    setCoping((plan?.copingStrategies ?? []).join('\n'));
    setWellness((plan?.wellnessTools ?? []).join('\n'));
    setEditing(true);
  };

  const savePlan = async () => {
    try {
      await api('/api/patients/me/safety-plan', { method: 'PUT', body: { warningSigns: toLines(warning), copingStrategies: toLines(coping), wellnessTools: toLines(wellness) } });
      setEditing(false);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save your plan.');
    }
  };

  const addCaregiver = async () => {
    if (!cgName.trim()) return setMessage('Please enter a name.');
    try {
      await api('/api/patients/me/caregivers', { method: 'POST', body: { name: cgName.trim(), relationship: 'friend', phone: cgPhone.trim() || undefined } });
      setCgName(''); setCgPhone(''); setMessage(null);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not add this person.');
    }
  };

  const removeCaregiver = (c: Caregiver) =>
    Alert.alert('Remove contact?', `${c.name} will no longer be listed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void api(`/api/patients/me/caregivers/${c.id}`, { method: 'DELETE' }).then(load) },
    ]);

  const toggleConsent = async (type: string, value: boolean) => {
    setConsents((c) => ({ ...c, [type]: value })); // optimistic
    try {
      await setConsent(type, value);
    } catch (e) {
      setConsents((c) => ({ ...c, [type]: !value }));
      setMessage(e instanceof Error ? e.message : 'Could not update this choice.');
    }
  };

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'Reminders and data stored on this phone will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut().then(() => router.replace('/onboarding/welcome')) },
    ]);

  const list = (items: string[]) => (items.length ? items.map((i) => <Text key={i} style={styles.item}>- {i}</Text>) : <Text style={styles.muted}>Nothing added yet.</Text>);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {message ? <Text style={styles.error}>{message}</Text> : null}

      <Card title="Need help right now?"><Crisisbutton /></Card>

      <Card title="My safety plan">
        {editing ? (
          <>
            <Text style={styles.label}>Signs that I am getting unwell (one per line)</Text>
            <TextInput style={styles.area} value={warning} onChangeText={setWarning} multiline textAlignVertical="top" />
            <Text style={styles.label}>Things that help me cope</Text>
            <TextInput style={styles.area} value={coping} onChangeText={setCoping} multiline textAlignVertical="top" />
            <Text style={styles.label}>People, places and activities that help</Text>
            <TextInput style={styles.area} value={wellness} onChangeText={setWellness} multiline textAlignVertical="top" />
            <Button title="Save plan" onPress={() => void savePlan()} />
            <View style={{ height: Spacing.sm }} />
            <Button title="Cancel" variant="secondary" onPress={() => setEditing(false)} />
          </>
        ) : (
          <>
            <Text style={styles.label}>Signs that I am getting unwell</Text>{list(plan?.warningSigns ?? [])}
            <Text style={styles.label}>Things that help me cope</Text>{list(plan?.copingStrategies ?? [])}
            <Text style={styles.label}>People, places and activities that help</Text>{list(plan?.wellnessTools ?? [])}
            <View style={{ height: Spacing.md }} />
            <Button title={plan ? 'Edit my plan' : 'Create my plan'} variant="secondary" onPress={startEdit} />
          </>
        )}
      </Card>

      {patient?.clinician && (
        <Card title="My care team">
          <Text style={styles.item}>{patient.clinician.name}</Text>
          {patient.clinician.phone ? <Button title="Call my clinician" variant="secondary" onPress={() => void Linking.openURL(`tel:${patient.clinician?.phone}`)} /> : null}
        </Card>
      )}

      <Card title="People I trust">
        {caregivers.length === 0 ? <Text style={styles.muted}>No one added yet.</Text> : null}
        {caregivers.map((c) => (
          <View key={c.id} style={styles.row}>
            <Text style={[styles.item, { flex: 1 }]}>{c.name}{c.phone ? `  ${c.phone}` : ''}</Text>
            <Pressable onPress={() => removeCaregiver(c)} accessibilityRole="button" accessibilityLabel={`Remove ${c.name}`}><Text style={styles.remove}>Remove</Text></Pressable>
          </View>
        ))}
        <TextInput style={styles.input} value={cgName} onChangeText={setCgName} placeholder="Name" />
        <TextInput style={styles.input} value={cgPhone} onChangeText={setCgPhone} placeholder="Phone (optional)" keyboardType="phone-pad" />
        <Button title="Add person" variant="secondary" onPress={() => void addCaregiver()} />
      </Card>

      <Card title="My privacy choices">
        {CONSENT_OPTIONS.map((o) => (
          <View key={o.type} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.item}>{o.title}</Text>
              <Text style={styles.muted}>{o.description}</Text>
            </View>
            <Switch value={consents[o.type] === true} onValueChange={(v) => void toggleConsent(o.type, v)} trackColor={{ true: Colors.primary }} accessibilityLabel={o.title} />
          </View>
        ))}
      </Card>

      <Button title="Sign out" variant="secondary" onPress={confirmSignOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 2 },
  muted: { ...Typography.caption, color: Colors.textSecondary, lineHeight: 17 },
  error: { color: Colors.danger, marginBottom: Spacing.md },
  label: { ...Typography.h3, color: Colors.text, marginTop: Spacing.md, marginBottom: Spacing.xs },
  item: { ...Typography.body, fontSize: 15, color: Colors.text, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm, gap: Spacing.md },
  remove: { ...Typography.body, color: Colors.danger, fontWeight: '600' },
  input: { backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: Spacing.md, fontSize: 15, marginTop: Spacing.sm },
  area: { backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: Spacing.md, fontSize: 15, minHeight: 80, marginBottom: Spacing.sm, color: Colors.text },
});
