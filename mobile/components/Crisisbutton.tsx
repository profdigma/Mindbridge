import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { CRISIS_RESOURCES } from '../constants/resources';
import { Colors, Radius, Spacing, Typography } from '../constants/theme';
import { callEmergency, callLifeline, textCrisisLine } from '../services/crisis';

interface ModalProps {
  visible: boolean;
  onClose: () => void;
  message?: string;
}

// Full-screen help sheet. Used by the button below and by the check-in and chat screens.
export function CrisisModal({ visible, onClose, message }: ModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <Text style={styles.title}>You are not alone</Text>
        <Text style={styles.body}>
          {message ?? 'If you are thinking about harming yourself or you feel unsafe, please reach out to someone right now.'}
        </Text>

        <Pressable style={[styles.big, { backgroundColor: Colors.danger }]} onPress={() => void callLifeline()} accessibilityRole="button">
          <Text style={styles.bigText}>Call {CRISIS_RESOURCES.lifeline.phone}</Text>
          <Text style={styles.bigSub}>{CRISIS_RESOURCES.lifeline.name}</Text>
        </Pressable>
        <Pressable style={[styles.big, { backgroundColor: Colors.primary }]} onPress={() => void textCrisisLine()} accessibilityRole="button">
          <Text style={styles.bigText}>Text {CRISIS_RESOURCES.textLine.keyword} to {CRISIS_RESOURCES.textLine.sms}</Text>
          <Text style={styles.bigSub}>{CRISIS_RESOURCES.textLine.name}</Text>
        </Pressable>
        <Pressable style={[styles.big, { backgroundColor: Colors.text }]} onPress={() => void callEmergency()} accessibilityRole="button">
          <Text style={styles.bigText}>Call {CRISIS_RESOURCES.emergency.phone}</Text>
          <Text style={styles.bigSub}>If you are in immediate danger</Text>
        </Pressable>

        <Text style={styles.note}>You can also contact your care team or someone you trust.</Text>
        <Pressable style={styles.close} onPress={onClose} accessibilityRole="button">
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

export default function Crisisbutton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        style={[styles.btn, compact && styles.btnCompact]}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Get help now"
      >
        <Text style={[styles.btnText, compact && styles.btnTextCompact]}>{compact ? 'Help' : 'I need help now'}</Text>
      </Pressable>
      <CrisisModal visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  btn: { backgroundColor: Colors.danger, borderRadius: Radius.full, paddingVertical: Spacing.md, paddingHorizontal: Spacing.xl, alignItems: 'center' },
  btnCompact: { paddingVertical: Spacing.xs + 2, paddingHorizontal: Spacing.md, marginRight: Spacing.md },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  btnTextCompact: { fontSize: 13 },
  sheet: { flex: 1, backgroundColor: Colors.background, padding: Spacing.xl, paddingTop: Spacing.xxl * 2, justifyContent: 'center' },
  title: { ...Typography.h1, color: Colors.text, textAlign: 'center', marginBottom: Spacing.md },
  body: { ...Typography.body, fontSize: 16, color: Colors.textSecondary, textAlign: 'center', marginBottom: Spacing.xl, lineHeight: 23 },
  big: { borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.md, alignItems: 'center' },
  bigText: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  bigSub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 },
  note: { ...Typography.body, color: Colors.textSecondary, textAlign: 'center', marginTop: Spacing.md },
  close: { alignSelf: 'center', marginTop: Spacing.xl, padding: Spacing.md },
  closeText: { ...Typography.h3, color: Colors.textSecondary },
});
