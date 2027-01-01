"use client";

import { isSafeAuthorizationUrl } from "./oauth-url.ts";

/**
 * Opened empty, and on the click itself, before anything is awaited: later the browser blocks it.
 * Empty also so the opener can be cut before the authorization page loads.
 */
export function openOAuthWindow() {
  return window.open("", "mcp-oauth", "width=520,height=720");
}

export function waitForMcpOAuthCallback(
  state: string,
  authUrl: string,
  options?: { timeoutMs?: number; popup?: Window | null },
) {
  return new Promise<{ code?: string; error?: string; errorDescription?: string; iss?: string }>((resolve, reject) => {
    if (!isSafeAuthorizationUrl(authUrl)) {
      reject(new Error("Blocked unsafe OAuth authorization URL."));
      return;
    }

    let popup: Window | null = null;
    let timeoutId: number | undefined;
    let intervalId: number | undefined;
    const channel = new BroadcastChannel("mcp-oauth");

    function cleanup() {
      channel.close();
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
      if (intervalId) {
        window.clearInterval(intervalId);
      }
      if (popup && !popup.closed) {
        popup.close();
      }
    }

    function handleMessage(event: MessageEvent) {
      const data = event.data as {
        code?: string;
        error?: string;
        errorDescription?: string;
        state?: string;
        iss?: string;
        type?: string;
      } | null;

      if (!data || data.type !== "mcp-oauth-callback" || data.state !== state) {
        return;
      }

      cleanup();
      resolve({
        code: data.code,
        error: data.error,
        errorDescription: data.errorDescription,
        iss: data.iss,
      });
    }

    channel.addEventListener("message", handleMessage);
    popup = options?.popup ?? openOAuthWindow();

    if (!popup) {
      cleanup();
      reject(new Error("Popup blocked. Allow popups and try again."));
      return;
    }
    popup.opener = null;
    popup.location.replace(authUrl);

    intervalId = window.setInterval(() => {
      if (popup?.closed) {
        cleanup();
        reject(new Error("OAuth popup closed before authorization completed."));
      }
    }, 400);

    timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error("OAuth flow timed out."));
    }, options?.timeoutMs ?? 180000);
  });
}
