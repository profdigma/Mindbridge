import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Button from '../../components/Button';
import Card from '../../components/Card';
import Crisisbutton, { CrisisModal } from '../../components/Crisisbutton';
import Moodslider from '../../components/Moodslider';
import { PHQ9_ITEMS, PHQ9_OPTIONS, SAFETY_QUESTIONS, scorePhq9 } from '../../constants/clinicalScales';
import { SYMPTOMS } from '../../constants/symptoms';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { useCheckins } from '../../hooks/useCheckins';
import { useMedication } from '../../hooks/useMedication';
import { usePatient } from '../../hooks/usePatient';
import { todayLocal } from '../../services/storage';
import type { CheckinInput } from '../../types/checkin';

type Step = 'mood' | 'body' | 'symptoms' | 'phq9' | 'safety' | 'notes';

function YesNo({ question, value, onChange }: { question: string; value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <View style={{ marginBottom: Spacing.lg }}>
      <Text style={styles.question}>{question}</Text>
      <View style={styles.yesNo}>
        {[true, false].map((opt) => (
          <Pressable
            key={String(opt)}
            onPress={() => onChange(opt)}
            accessibilityRole="button"
            accessibilityState={{ selected: value === opt }}
            style={[styles.choice, value === opt && styles.choiceOn]}
          >
            <Text style={[styles.choiceText, value === opt && styles.choiceTextOn]}>{opt ? 'Yes' : 'No'}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function TodayScreen() {
  const { patient } = usePatient();
  const { doneToday, submit, reload } = useCheckins();
  const { today, reload: reloadMeds } = useMedication();

  // Optional weekly PHQ-9 on Mondays.
  const weeklyDue = new Date().getDay() === 1;
  const steps = useMemo<Step[]>(() => ['mood', 'body', 'symptoms', ...(weeklyDue ? (['phq9'] as Step[]) : []), 'safety', 'notes'], [weeklyDue]);

  const [idx, setIdx] = useState(-1); // -1 = home, steps.length = finished
  const [mood, setMood] = useState(5);
  const [sleep, setSleep] = useState(7);
  const [energy, setEnergy] = useState(5);
  const [stress, setStress] = useState(5);
  const [anxiety, setAnxiety] = useState(5);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [phq, setPhq] = useState<number[]>(Array(9).fill(-1));
  const [ideation, setIdeation] = useState<boolean | null>(null);
  const [plan, setPlan] = useState<boolean | null>(null);
  const [intent, setIntent] = useState<boolean | null>(null);
  const [behavior, setBehavior] = useState<boolean | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);
  const [crisisOpen, setCrisisOpen] = useState(false);
  const startedAt = useRef(Date.now());

  useFocusEffect(
    useCallback(() => {
      void reload();
      void reloadMeds();
    }, [reload, reloadMeds])
  );

  const step: Step | null = idx >= 0 && idx < steps.length ? steps[idx] : null;
  const safetyReady = ideation !== null && behavior !== null && (ideation === false || (plan !== null && intent !== null));
  const canContinue = step === 'safety' ? safetyReady : step === 'phq9' ? phq.every((v) => v >= 0) : true;

  const finish = async () => {
    setSaving(true);
    setError(null);
    const input: CheckinInput = {
      date: todayLocal(),
      mood,
      sleepHours: sleep,
      energy,
      stress,
      anxiety,
      symptoms,
      cssrs: { ideation: ideation === true, plan: ideation === true && plan === true, intent: ideation === true && intent === true, behavior: behavior === true },
      phq9Score: weeklyDue && phq.every((v) => v >= 0) ? scorePhq9(phq) : undefined,
      notes: notes.trim() || undefined,
      durationSeconds: Math.round((Date.now() - startedAt.current) / 1000),
    };
    try {
      const out = await submit(input);
      setQueued(out.queued);
      if (out.level >= 2) setCrisisOpen(true);
      setIdx(steps.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your check-in. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const next = () => (idx === steps.length - 1 ? void finish() : setIdx(idx + 1));
  const toggleSymptom = (id: string) => setSymptoms((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const pending = today.filter((d) => !d.taken && !d.skipped).slice(0, 3);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <CrisisModal
        visible={crisisOpen}
        onClose={() => setCrisisOpen(false)}
        message="Thank you for being honest in your check-in. Your answers suggest you may need support right now. Please reach out to one of these options."
      />

      {idx === -1 && (
        <>
          <Text style={styles.h1}>Hello{patient?.name ? `, ${patient.name.split(' ')[0]}` : ''}</Text>
          <Card title="Daily check-in">
            {doneToday ? (
              <Text style={styles.muted}>You have checked in today. Thank you. You can update it if something changes.</Text>
            ) : (
              <Text style={styles.muted}>It takes about two minutes. How are you today?</Text>
            )}
            <View style={{ height: Spacing.md }} />
            <Button title={doneToday ? 'Update today\'s check-in' : 'Start check-in'} onPress={() => { startedAt.current = Date.now(); setIdx(0); }} />
          </Card>
          {pending.length > 0 && (
            <Card title="Coming up">
              {pending.map((d) => (
                <Text key={`${d.medicationId}-${d.time}`} style={styles.muted}>{d.time}  {d.name} ({d.dose})</Text>
              ))}
            </Card>
          )}
          <View style={{ marginTop: Spacing.lg }}><Crisisbutton /></View>
        </>
      )}

      {step && (
        <Text style={styles.progress}>Step {idx + 1} of {steps.length}</Text>
      )}

      {step === 'mood' && (
        <Card title="How is your mood right now?">
          <Moodslider label="Mood" value={mood} onChange={setMood} lowLabel="Very low" highLabel="Very high" />
        </Card>
      )}

      {step === 'body' && (
        <Card title="Body and mind">
          <Moodslider label="Hours of sleep last night" value={sleep} onChange={setSleep} min={0} max={14} />
          <Moodslider label="Energy" value={energy} onChange={setEnergy} lowLabel="Drained" highLabel="Energised" />
          <Moodslider label="Stress" value={stress} onChange={setStress} lowLabel="Calm" highLabel="Overwhelmed" />
          <Moodslider label="Anxiety" value={anxiety} onChange={setAnxiety} lowLabel="None" highLabel="Intense" />
        </Card>
      )}

      {step === 'symptoms' && (
        <Card title="Anything you noticed today?">
          <Text style={styles.muted}>Tap all that apply, or skip if none.</Text>
          <View style={styles.chips}>
            {SYMPTOMS.map((s) => {
              const on = symptoms.includes(s.id);
              return (
                <Pressable key={s.id} onPress={() => toggleSymptom(s.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{s.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}

      {step === 'phq9' && (
        <Card title="Weekly questionnaire">
          <Text style={styles.muted}>Over the last 2 weeks, how often have you been bothered by the following?</Text>
          {PHQ9_ITEMS.map((item, i) => (
            <View key={item} style={{ marginTop: Spacing.lg }}>
              <Text style={styles.question}>{i + 1}. {item}</Text>
              <View style={styles.chips}>
                {PHQ9_OPTIONS.map((o) => (
                  <Pressable key={o.value} onPress={() => setPhq((p) => p.map((v, j) => (j === i ? o.value : v)))} accessibilityRole="button" accessibilityState={{ selected: phq[i] === o.value }} style={[styles.chip, phq[i] === o.value && styles.chipOn]}>
                    <Text style={[styles.chipText, phq[i] === o.value && styles.chipTextOn]}>{o.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </Card>
      )}

      {step === 'safety' && (
        <Card title="A few questions about your safety">
          <Text style={[styles.muted, { marginBottom: Spacing.lg }]}>These are important. Please answer honestly. There are no wrong answers.</Text>
          <YesNo question={SAFETY_QUESTIONS.ideation} value={ideation} onChange={(v) => { setIdeation(v); if (!v) { setPlan(null); setIntent(null); } }} />
          {ideation === true && (
            <>
              <YesNo question={SAFETY_QUESTIONS.plan} value={plan} onChange={setPlan} />
              <YesNo question={SAFETY_QUESTIONS.intent} value={intent} onChange={setIntent} />
            </>
          )}
          <YesNo question={SAFETY_QUESTIONS.behavior} value={behavior} onChange={setBehavior} />
        </Card>
      )}

      {step === 'notes' && (
        <Card title="Anything else you want your care team to know?">
          <TextInput style={styles.notes} value={notes} onChangeText={setNotes} multiline maxLength={2000} placeholder="Optional" textAlignVertical="top" />
        </Card>
      )}

      {step && (
        <>
          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
          <Button title={idx === steps.length - 1 ? 'Save check-in' : 'Continue'} onPress={next} disabled={!canContinue} loading={saving} />
          <View style={{ height: Spacing.md }} />
          <Button title="Back" variant="secondary" onPress={() => setIdx(idx - 1)} />
        </>
      )}

      {idx === steps.length && (
        <>
          <Card title="Check-in saved">
            <Text style={styles.muted}>
              {queued
                ? 'You are offline, so your check-in is saved on this phone and will upload automatically when you are back online.'
                : 'Thank you. Taking a moment to check in is a real step for your wellbeing.'}
            </Text>
          </Card>
          <Button title="Done" onPress={() => setIdx(-1)} />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 2 },
  h1: { ...Typography.h1, color: Colors.text, marginBottom: Spacing.lg },
  muted: { ...Typography.body, fontSize: 15, color: Colors.textSecondary, lineHeight: 22 },
  progress: { ...Typography.caption, color: Colors.textMuted, marginBottom: Spacing.sm },
  question: { ...Typography.h3, color: Colors.text, marginBottom: Spacing.sm, lineHeight: 22 },
  yesNo: { flexDirection: 'row', gap: Spacing.md },
  choice: { flex: 1, paddingVertical: Spacing.md, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', backgroundColor: Colors.surface },
  choiceOn: { backgroundColor: Colors.primaryLight, borderColor: Colors.primary },
  choiceText: { ...Typography.h3, color: Colors.textSecondary },
  choiceTextOn: { color: Colors.primaryDark },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.md },
  chip: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: Radius.full, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  chipOn: { backgroundColor: Colors.primaryLight, borderColor: Colors.primary },
  chipText: { ...Typography.body, color: Colors.textSecondary },
  chipTextOn: { color: Colors.primaryDark, fontWeight: '600' },
  notes: { minHeight: 110, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: Spacing.md, fontSize: 15, color: Colors.text, backgroundColor: Colors.background },
  error: { color: Colors.danger, marginBottom: Spacing.md },
});
