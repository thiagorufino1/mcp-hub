/** The sentence inside an error, which reaches the screen wrapped in one or more layers of JSON. */
export function errorText(value: unknown, depth = 0): string {
  if (typeof value === "string") {
    if (depth < 5 && value.startsWith("{")) {
      try {
        return errorText(JSON.parse(value), depth + 1);
      } catch {
        return value;
      }
    }
    return value;
  }
  const inner = value as { error?: unknown; message?: unknown; text?: unknown; reason?: unknown } | null;
  const found = inner?.error ?? inner?.message ?? inner?.text ?? inner?.reason;
  return found === undefined ? (JSON.stringify(value) ?? String(value)) : errorText(found, depth + 1);
}
