import Slider from '@react-native-community/slider';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Spacing, Typography } from '../constants/theme';

interface Props {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  lowLabel?: string;
  highLabel?: string;
}

export default function Moodslider({ label, value, onChange, min = 1, max = 10, lowLabel, highLabel }: Props) {
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${label}: ${value} out of ${max}`}>
      <View style={styles.header}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{value}</Text>
      </View>
      <Slider
        minimumValue={min}
        maximumValue={max}
        step={1}
        value={value}
        onValueChange={(v) => onChange(Math.round(v))}
        minimumTrackTintColor={Colors.primary}
        maximumTrackTintColor={Colors.border}
        thumbTintColor={Colors.primary}
      />
      {lowLabel || highLabel ? (
        <View style={styles.ends}>
          <Text style={styles.endLabel}>{lowLabel}</Text>
          <Text style={styles.endLabel}>{highLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: Spacing.lg },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.xs },
  label: { ...Typography.h3, color: Colors.text },
  value: { ...Typography.h3, color: Colors.primary },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  endLabel: { ...Typography.caption, color: Colors.textMuted },
});
