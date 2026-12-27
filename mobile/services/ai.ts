import { api } from './api';

export interface ChatReply {
  sessionId: string;
  reply: string;
  crisis: { level: number; eventId: string } | null;
}

// The app never talks to Anthropic directly: the API key stays on the server.
// The server stores the conversation (encrypted), applies its own crisis checks, and calls the model.
export const sendChatMessage = (message: string, sessionId?: string): Promise<ChatReply> =>
  api<ChatReply>('/api/chat/message', { method: 'POST', body: { message, sessionId } });
