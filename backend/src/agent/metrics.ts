
export interface AgentMetrics {
  requestedToolCalls: number;
  executedToolCalls: number;
  blockedToolCalls: number;
  geminiCalls: number;
  promptTokens: number;
  responseTokens: number;
  totalTokens: number;
}

const metrics = new Map<string, AgentMetrics>();

export function startMetrics(conversationId: string): AgentMetrics {
  const initial: AgentMetrics = {
    requestedToolCalls: 0,
    executedToolCalls: 0,
    blockedToolCalls: 0,
    geminiCalls: 0,
    promptTokens: 0,
    responseTokens: 0,
    totalTokens: 0
  };

  metrics.set(conversationId, initial);
  return initial;
}

export function recordRequestedTool(conversationId: string): void {
  const item = metrics.get(conversationId);
  if (item) item.requestedToolCalls++;
}

export function recordExecutedTool(conversationId: string): void {
  const item = metrics.get(conversationId);
  if (item) item.executedToolCalls++;
}

export function recordBlockedTool(conversationId: string): void {
  const item = metrics.get(conversationId);
  if (item) item.blockedToolCalls++;
}

export function recordGeminiCall(
  conversationId: string,
  usage?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  }
): void {
  const item = metrics.get(conversationId);
  if (!item) return;

  item.geminiCalls++;
  item.promptTokens += usage?.promptTokenCount ?? 0;
  item.responseTokens += usage?.candidatesTokenCount ?? 0;
  item.totalTokens += usage?.totalTokenCount ?? 0;
}

export function getMetrics(
  conversationId: string
): AgentMetrics | undefined {
  const item = metrics.get(conversationId);
  return item ? { ...item } : undefined;
}
