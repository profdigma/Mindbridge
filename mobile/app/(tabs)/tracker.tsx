import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Card from '../../components/Card';
import { SYMPTOMS } from '../../constants/symptoms';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { useCheckins } from '../../hooks/useCheckins';

const label = (id: string) => SYMPTOMS.find((s) => s.id === id)?.label ?? id.replace(/_/g, ' ');
const avg = (nums: number[]) => (nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null);

export default function TrackerScreen() {
  const { history, loading, reload } = useCheckins();
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));

  // history arrives newest-first; the chart reads oldest-to-newest.
  const recent = [...history].slice(0, 14).reverse();
  const week = history.slice(0, 7);
  const moodAvg = avg(week.map((h) => h.mood));
  const sleepAvg = avg(week.flatMap((h) => (h.sleep === null ? [] : [h.sleep])));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} />}>
      <Card title="Last 7 days">
        <View style={styles.stats}>
          <View style={styles.stat}><Text style={styles.statValue}>{moodAvg === null ? '-' : moodAvg.toFixed(1)}</Text><Text style={styles.statLabel}>Average mood</Text></View>
          <View style={styles.stat}><Text style={styles.statValue}>{sleepAvg === null ? '-' : sleepAvg.toFixed(1)}</Text><Text style={styles.statLabel}>Hours of sleep</Text></View>
          <View style={styles.stat}><Text style={styles.statValue}>{week.length}</Text><Text style={styles.statLabel}>Check-ins</Text></View>
        </View>
      </Card>

      <Card title="Mood, last 14 check-ins">
        {recent.length === 0 ? (
          <Text style={styles.muted}>Your mood chart will appear after your first check-in.</Text>
        ) : (
          <View style={styles.chart} accessible accessibilityLabel={`Mood chart with ${recent.length} check-ins`}>
            {recent.map((h) => (
              <View key={h.date} style={styles.barCol}>
                <View style={[styles.bar, { height: `${h.mood * 10}%`, backgroundColor: h.mood <= 3 ? Colors.warning : Colors.primary }]} />
                <Text style={styles.barLabel}>{h.date.slice(8)}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <Card title="History">
        {history.length === 0 ? <Text style={styles.muted}>No check-ins yet.</Text> : null}
        {history.slice(0, 14).map((h) => (
          <View key={h.date} style={styles.item}>
            <Text style={styles.itemDate}>{h.date.slice(5)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemMain}>Mood {h.mood}/10{h.sleep !== null ? `  |  Sleep ${h.sleep}h` : ''}</Text>
              {h.symptoms.length > 0 && <Text style={styles.muted}>{h.symptoms.map(label).join(', ')}</Text>}
            </View>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 2 },
  muted: { ...Typography.body, color: Colors.textSecondary },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { alignItems: 'center', flex: 1 },
  statValue: { ...Typography.h1, color: Colors.primaryDark },
  statLabel: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  chart: { height: 140, flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '70%', borderRadius: Radius.sm, minHeight: 4 },
  barLabel: { ...Typography.tiny, color: Colors.textMuted, marginTop: 4 },
  item: { flexDirection: 'row', paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border, gap: Spacing.md },
  itemDate: { ...Typography.h3, color: Colors.textSecondary, width: 52 },
  itemMain: { ...Typography.body, fontSize: 15, color: Colors.text },
});
