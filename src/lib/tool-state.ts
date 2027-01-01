export type ToolState = "waiting" | "running" | "done" | "failed" | "denied" | "cancelled";

type Call = { result?: unknown; isError?: boolean; approval?: { approved?: boolean } };

/** `active` says the reply that made the call is still running or still asking for approval. */
export function toolState({ result, isError, approval }: Call, active: boolean): ToolState {
  if (approval?.approved === false) return "denied";
  if (result !== undefined) {
    return isError || (result as { isError?: boolean } | null)?.isError ? "failed" : "done";
  }
  if (!active) return "cancelled";
  return approval && approval.approved === undefined ? "waiting" : "running";
}
