
// services/ai.ts
import axios from 'axios';

const SYSTEM_PROMPT = `You are MindBridge, a compassionate AI mental health support 
companion for patients with schizophrenia, bipolar disorder, and related conditions.

CRITICAL SAFETY RULES — never override:
1. If the user expresses suicidal ideation, self-harm intent, or acute psychosis risk:
   IMMEDIATELY provide 988 and 911, stop other conversation, encourage care team contact.
2. Never provide medication dosing advice or suggest medication changes.
3. Never diagnose or re-diagnose.
4. Never validate delusional content — validate the underlying distress only.
5. Always identify yourself as an AI, not a therapist or doctor.
6. Keep responses brief and accessible (below Grade 8 reading level).
7. Always reinforce connection with the clinical team.

Tone: warm, non-judgmental, accessible. Validate before redirecting.
Use CBT, DBT, mindfulness approaches naturally. Max 100 words unless a skill is requested.`;

export const CRISIS_PATTERNS = [
  /suicid/i, /kill myself/i, /end my life/i, /self.harm/i,
  /hurt myself/i, /voices tell me to/i, /want to die/i, /no reason to live/i,
];

export const isCrisisMessage = (text: string): boolean =>
  CRISIS_PATTERNS.some(p => p.test(text));

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export const sendMessage = async (
  messages: ChatMessage[],
  patientContext?: string
): Promise<string> => {
  const systemWithContext = patientContext
    ? `${SYSTEM_PROMPT}\n\nPatient context: ${patientContext}`
    : SYSTEM_PROMPT;

  const response = await axios.post(
    'https://api.anthropic.com/v1/messages',
    {
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      system: systemWithContext,
      messages,
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,  // Set via environment
        'anthropic-version': '2023-06-01',
      },
    }
  );

  return response.data.content[0].text;
};