import { useCallback, useRef, useState } from 'react';
import { isCrisisText, LOCAL_CRISIS_REPLY } from '../constants/crisisKeyword';
import { sendChatMessage } from '../services/ai';
import { bumpCounter } from '../services/storage';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const GREETING: ChatMessage = {
  id: 'greeting',
  role: 'assistant',
  text: 'Hi, I am MindBridge, an AI support companion (not a therapist or doctor). How are you feeling today?',
};

let counter = 0;
const nextId = () => `m${Date.now()}-${counter++}`;

export function useChats() {
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [sending, setSending] = useState(false);
  const [crisisActive, setCrisisActive] = useState(false);
  const sessionId = useRef<string | undefined>(undefined);

  const send = useCallback(async (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    setMessages((m) => [...m, { id: nextId(), role: 'user', text }]);
    setSending(true);
    void bumpCounter('chat');

    // Show crisis resources immediately, even if the network or the AI is down.
    const localCrisis = isCrisisText(text);
    if (localCrisis) setCrisisActive(true);

    try {
      const res = await sendChatMessage(text, sessionId.current);
      sessionId.current = res.sessionId;
      if (res.crisis) setCrisisActive(true);
      setMessages((m) => [...m, { id: nextId(), role: 'assistant', text: res.reply }]);
    } catch {
      const fallback = localCrisis
        ? LOCAL_CRISIS_REPLY
        : 'Sorry, I could not connect just now. Please try again in a moment. If you need help right away, use the Safety tab.';
      setMessages((m) => [...m, { id: nextId(), role: 'assistant', text: fallback }]);
    } finally {
      setSending(false);
    }
  }, []);

  return { messages, sending, send, crisisActive, dismissCrisis: () => setCrisisActive(false) };
}
