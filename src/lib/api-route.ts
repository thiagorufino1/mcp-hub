import type { z } from "zod";

import { rejectUnsafeApiRequest } from "./local-api-request";

/** The common start of every route: who is calling, then whether the body is what it says. */
export async function readRequest<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<{ data: z.infer<Schema>; response?: never } | { data?: never; response: Response }> {
  const rejected = rejectUnsafeApiRequest(request);
  if (rejected) return { response: rejected };

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return { response: fail(parsed.error.issues[0]?.message ?? "Invalid request.", 400) };
  return { data: parsed.data };
}

export function fail(error: unknown, status = 422) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "Request failed.";
  return Response.json({ error: message }, { status });
}
