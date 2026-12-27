import { useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Bubble from '../../components/Bubble';
import { CrisisModal } from '../../components/Crisisbutton';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { useChats } from '../../hooks/useChats';

export default function ChatScreen() {
  const { messages, sending, send, crisisActive, dismissCrisis } = useChats();
  const [draft, setDraft] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const listRef = useRef<FlatList>(null);

  const submit = () => {
    const text = draft;
    if (!text.trim() || sending) return;
    setDraft('');
    void send(text);
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Text style={styles.disclaimer}>AI support companion. Not a therapist, doctor or emergency service.</Text>

      {crisisActive && (
        <Pressable style={styles.banner} onPress={() => setHelpOpen(true)} accessibilityRole="button">
          <Text style={styles.bannerText}>If you are in danger or thinking of hurting yourself, tap here for help now.</Text>
        </Pressable>
      )}
      <CrisisModal visible={helpOpen} onClose={() => { setHelpOpen(false); dismissCrisis(); }} />

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => <Bubble role={item.role} text={item.text} />}
        contentContainerStyle={{ paddingVertical: Spacing.md }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListFooterComponent={sending ? <Text style={styles.typing}>MindBridge is typing...</Text> : null}
      />

      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Type a message"
          multiline
          maxLength={2000}
          accessibilityLabel="Message"
        />
        <Pressable onPress={submit} disabled={!draft.trim() || sending} style={[styles.send, (!draft.trim() || sending) && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel="Send message">
          <Text style={styles.sendText}>Send</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  disclaimer: { ...Typography.caption, color: Colors.textMuted, textAlign: 'center', paddingVertical: Spacing.sm },
  banner: { backgroundColor: Colors.dangerLight, margin: Spacing.md, padding: Spacing.md, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.danger },
  bannerText: { color: Colors.danger, fontWeight: '600', textAlign: 'center' },
  typing: { ...Typography.caption, color: Colors.textMuted, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', padding: Spacing.md, gap: Spacing.sm, backgroundColor: Colors.surface, borderTopWidth: 1, borderTopColor: Colors.border },
  input: { flex: 1, maxHeight: 110, backgroundColor: Colors.background, borderRadius: Radius.lg, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 2, fontSize: 15, color: Colors.text },
  send: { backgroundColor: Colors.primary, borderRadius: Radius.full, paddingVertical: Spacing.md, paddingHorizontal: Spacing.lg },
  sendText: { color: '#FFFFFF', fontWeight: '600' },
});
