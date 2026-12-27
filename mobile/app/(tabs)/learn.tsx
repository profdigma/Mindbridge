import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import Card from '../../components/Card';
import { Colors, Spacing, Typography } from '../../constants/theme';

interface Topic { id: string; title: string; steps: string[] }

// General wellbeing skills only. Have a clinician review this content before release.
const TOPICS: Topic[] = [
  {
    id: 'grounding',
    title: 'Grounding: 5-4-3-2-1',
    steps: [
      'Look around and name 5 things you can see.',
      'Notice 4 things you can touch or feel.',
      'Listen for 3 things you can hear.',
      'Find 2 things you can smell.',
      'Name 1 thing you can taste, or take one slow sip of water.',
    ],
  },
  {
    id: 'breathing',
    title: 'Slow breathing (about 2 minutes)',
    steps: [
      'Sit comfortably and relax your shoulders.',
      'Breathe in through your nose for a count of 4.',
      'Breathe out slowly through your mouth for a count of 6.',
      'Repeat for ten breaths. If you feel dizzy, breathe normally and stop.',
    ],
  },
  {
    id: 'sleep',
    title: 'Steadier sleep',
    steps: [
      'Go to bed and get up at about the same time every day.',
      'Keep screens and bright light away for the last hour before bed.',
      'Limit caffeine in the afternoon and evening.',
      'If you cannot sleep for several nights in a row, tell your care team. It can be an early sign worth acting on.',
    ],
  },
  {
    id: 'early-signs',
    title: 'Knowing your early warning signs',
    steps: [
      'Think back to the last time you felt unwell. What changed first? Sleep, mood, thoughts, routine?',
      'Write your own early signs in your safety plan (Safety tab).',
      'Pick one person you trust to tell when you notice them.',
      'Reaching out early is a strength, and it usually makes things easier to manage.',
    ],
  },
  {
    id: 'thoughts',
    title: 'Checking an unhelpful thought',
    steps: [
      'Write down the thought exactly as it appears.',
      'Ask: what facts support it, and what facts do not?',
      'Ask: what would I say to a friend who had this thought?',
      'Write a kinder, more balanced version. If the thought feels very strong or frightening, talk to your care team.',
    ],
  },
];

export default function LearnScreen() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.intro}>Small skills you can try any time. They support your care plan and never replace it.</Text>
      {TOPICS.map((t) => {
        const isOpen = open === t.id;
        return (
          <Card key={t.id}>
            <Pressable onPress={() => setOpen(isOpen ? null : t.id)} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}>
              <Text style={styles.title}>{t.title}  {isOpen ? '-' : '+'}</Text>
            </Pressable>
            {isOpen && t.steps.map((s, i) => <Text key={s} style={styles.step}>{i + 1}. {s}</Text>)}
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 2 },
  intro: { ...Typography.body, fontSize: 15, color: Colors.textSecondary, marginBottom: Spacing.lg, lineHeight: 22 },
  title: { ...Typography.h3, color: Colors.text },
  step: { ...Typography.body, fontSize: 15, color: Colors.textSecondary, marginTop: Spacing.sm, lineHeight: 22 },
});
