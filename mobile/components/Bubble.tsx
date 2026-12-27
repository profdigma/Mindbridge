import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing, Typography } from '../constants/theme';

interface Props {
  role: 'user' | 'assistant';
  text: string;
}

export default function Bubble({ role, text }: Props) {
  const mine = role === 'user';
  return (
    <View style={[styles.row, mine ? styles.rowMine : styles.rowTheirs]}>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
        <Text style={[styles.text, { color: mine ? '#FFFFFF' : Colors.text }]}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', marginVertical: Spacing.xs, paddingHorizontal: Spacing.lg },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '82%', paddingVertical: Spacing.sm + 2, paddingHorizontal: Spacing.md + 2, borderRadius: Radius.lg },
  mine: { backgroundColor: Colors.primary, borderBottomRightRadius: Radius.sm },
  theirs: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderBottomLeftRadius: Radius.sm },
  text: { ...Typography.body, fontSize: 15, lineHeight: 21 },
});
