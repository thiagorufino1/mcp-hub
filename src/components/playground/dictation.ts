import { WebSpeechDictationAdapter, type DictationAdapter } from "@assistant-ui/react";

export const DICTATION_ERROR_EVENT = "playground:dictation-error";

/**
 * The browser's speech recognition, in the language the app is set to, reporting failures to the
 * screen (the library only writes them to the console).
 */
export function createDictation(language: () => string): DictationAdapter | undefined {
  if (typeof window === "undefined" || !WebSpeechDictationAdapter.isSupported()) return undefined;
  return {
    listen() {
      const session = new WebSpeechDictationAdapter({ language: language() }).listen();
      const watch = window.setInterval(() => {
        const { status } = session;
        if (status.type !== "ended") return;
        window.clearInterval(watch);
        if (status.reason === "error") {
          const code = (status.error as { code?: string } | undefined)?.code ?? "unknown";
          window.dispatchEvent(new CustomEvent(DICTATION_ERROR_EVENT, { detail: code }));
        }
      }, 250);
      return session;
    },
  };
}
