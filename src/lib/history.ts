/** About 100 thousand tokens: above this the oldest turns are left out, not refused by the model. */
export const HISTORY_LIMIT = 400_000;

type Message = { role: string; parts?: unknown[] };

// An attachment is read into text afterwards, with its own limit, so its bytes are not counted here.
const size = (message: Message) =>
  JSON.stringify((message.parts ?? []).map((part) => ((part as { type?: string }).type === "file" ? { type: "file" } : part))).length;

/** Whole turns, from the newest back. The last request of the person always stays. */
export function trimHistory<T extends Message>(messages: T[], limit = HISTORY_LIMIT): { messages: T[]; dropped: boolean } {
  let total = 0;
  let start = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    total += size(messages[index]);
    if (messages[index].role === "user" && (total <= limit || start === -1)) start = index;
    if (total > limit && start !== -1) break;
  }
  return start <= 0 ? { messages, dropped: false } : { messages: messages.slice(start), dropped: true };
}
