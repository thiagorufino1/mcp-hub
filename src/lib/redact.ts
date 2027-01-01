const SECRET_FIELDS = ["apiKey", "secretKey", "accessKeyId", "sessionToken"] as const;

/** Providers sometimes echo the credential in their error text, which reaches the screen. */
export function redactSecrets(message: string, config: object): string {
  return SECRET_FIELDS.reduce((text, field) => {
    const secret = (config as Record<string, unknown>)[field];
    return typeof secret === "string" && secret.length >= 6 ? text.split(secret).join("***") : text;
  }, message);
}
