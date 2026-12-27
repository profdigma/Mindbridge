import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '../constants/theme';
import type { TodayDose } from '../types/medication';

interface Props {
  dose: TodayDose;
  onTaken: () => void;
  onSkip: () => void;
}

export default function Medrow({ dose, onTaken, onSkip }: Props) {
  const done = dose.taken || dose.skipped;
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: dose.color }]} />
      <View style={styles.info}>
        <Text style={styles.name}>{dose.name}</Text>
        <Text style={styles.meta}>{dose.dose} at {dose.time}</Text>
      </View>
      {done ? (
        <Text style={[styles.status, { color: dose.taken ? Colors.success : Colors.textMuted }]}>
          {dose.taken ? 'Taken' : 'Skipped'}
        </Text>
      ) : (
        <View style={styles.actions}>
          <Pressable style={[styles.btn, styles.take]} onPress={onTaken} accessibilityRole="button" accessibilityLabel={`Mark ${dose.name} as taken`}>
            <Text style={styles.takeText}>Taken</Text>
          </Pressable>
          <Pressable style={[styles.btn, styles.skip]} onPress={onSkip} accessibilityRole="button" accessibilityLabel={`Skip ${dose.name}`}>
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  dot: { width: 12, height: 12, borderRadius: 6, marginRight: Spacing.md },
  info: { flex: 1 },
  name: { ...Typography.h3, color: Colors.text },
  meta: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  status: { ...Typography.body, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  btn: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: Radius.full, minWidth: 56, alignItems: 'center' },
  take: { backgroundColor: Colors.primary },
  takeText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  skip: { backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border },
  skipText: { color: Colors.textSecondary, fontWeight: '600', fontSize: 13 },
});
