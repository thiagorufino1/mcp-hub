import { withoutChartData } from "./chart-reply.ts";

/** The conversation as plain text, for the button that copies all of it. */
type Part = { type: string; text?: string; toolName?: string; args?: unknown; result?: unknown };
type MessageLike = { role: string; content: readonly unknown[]; attachments?: readonly { name: string }[] };

export type ConversationLabels = Record<"user" | "assistant" | "tool" | "args" | "result" | "attachment" | "chart", string>;

const plain = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value));

export function conversationText(
  messages: readonly MessageLike[],
  labels: ConversationLabels,
  toolLabel: (toolName: string) => string,
) {
  return messages
    .map((message) => {
      const lines = [`${message.role === "user" ? labels.user : labels.assistant}:`];
      for (const part of message.content as Part[]) {
        if (part.type === "text" && part.text) lines.push(withoutChartData(part.text, labels.chart));
        if (part.type !== "tool-call") continue;
        lines.push(`${labels.tool}: ${toolLabel(part.toolName ?? "")}`, `${labels.args}: ${plain(part.args)}`);
        // A result of this app keeps its readable text apart from the raw answer.
        const result = part.result as { text?: string } | string | undefined;
        if (result !== undefined) lines.push(`${labels.result}: ${plain(typeof result === "object" ? (result.text ?? result) : result)}`);
      }
      for (const file of message.attachments ?? []) lines.push(`${labels.attachment}: ${file.name}`);
      return lines.join("\n");
    })
    .join("\n\n");
}
