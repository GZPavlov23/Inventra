import { api } from '@/lib/api'

// Shapes match the backend schemas in apps/api/app/schemas/assistant.py.

export type ChatTurn = { role: 'user' | 'assistant'; text: string }

// The pages of the app an answer's numbers come from, to link under it.
export type AssistantSource = 'products' | 'inventory' | 'deliveries' | 'sales' | 'dashboard' | 'forecast' | 'orders'

export type AssistantAnswer = { answer: string; sources: AssistantSource[] }

export const assistantApi = {
  status: () => api<{ available: boolean }>('/assistant/status'),
  ask: (messages: ChatTurn[]) => api<AssistantAnswer>('/assistant/ask', { method: 'POST', body: { messages } }),
}
