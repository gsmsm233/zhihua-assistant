import type { ChatMessage } from "../types";

/** Shared waiting copy so phone, iPad and desktop show the same expectation. */
export const WAITING_MESSAGE = "AI 正在奋战，题目较难可能时间偏长，耐心等待";

/** Only the active unfinished assistant message may show a waiting spinner. */
export function isPendingAssistantMessage(
  message: Pick<ChatMessage, "id" | "role" | "content" | "stopped" | "incomplete" | "error">,
  activeAssistantId: string | null,
  streaming: boolean,
): boolean {
  return streaming && message.role === "assistant" && message.id === activeAssistantId &&
    !message.content && !message.stopped && !message.incomplete && !message.error;
}
