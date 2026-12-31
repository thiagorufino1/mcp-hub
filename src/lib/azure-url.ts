export function normalizeAzureBaseUrl(endpoint: string): string {
  let trimmed = endpoint.trim();
  // A /\/+$/ regex backtracks quadratically on long runs of slashes.
  while (trimmed.endsWith("/")) trimmed = trimmed.slice(0, -1);
  return trimmed.endsWith("/openai") ? trimmed : `${trimmed}/openai`;
}
