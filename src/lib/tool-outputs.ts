type Message = { role: string; parts?: unknown[] };

/**
 * An earlier tool result goes to the model as the text it was given then. Without this, a server
 * that was turned off leaves the whole record, raw result included, to be sent on every turn.
 */
export function slimToolOutputs<T extends Message>(messages: T[]): T[] {
  return messages.map((message) => ({
    ...message,
    parts: message.parts?.map((part) => {
      const { state, output } = part as { state?: string; output?: { forModel?: unknown } };
      if (state !== "output-available" || typeof output?.forModel !== "string") return part;
      return { ...(part as object), output: { forModel: output.forModel } };
    }),
  }));
}
