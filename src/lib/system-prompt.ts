/**
 * What goes to the model as instructions: the default below, then the user's own prompt. MCP servers
 * are not described here, because their tools already reach the model as tool definitions.
 * Shared with the System Prompt window, so what it shows is what is sent.
 */
import type { AppLocale } from "./i18n.ts";

const BEHAVIOR: Record<AppLocale, string> = {
  "pt-BR":
    "Responda às solicitações do usuário com clareza, precisão e objetividade. Seja conciso por padrão, ajustando o nível de detalhamento à complexidade da solicitação. Priorize informações relevantes e confiáveis. Evite repetições e informações desnecessárias. Reconheça incertezas quando necessário.",
  en: "Answer the user's requests clearly, accurately and objectively. Be concise by default, adjusting the level of detail to the complexity of the request. Prioritize relevant and reliable information. Avoid repetition and unnecessary information. Acknowledge uncertainty when needed.",
};

export function defaultSystemPrompt(locale: AppLocale) {
  return BEHAVIOR[locale];
}

export function buildInstructions(customPrompt: string | undefined, locale: AppLocale = "en") {
  return [defaultSystemPrompt(locale), customPrompt].filter(Boolean).join("\n\n");
}
