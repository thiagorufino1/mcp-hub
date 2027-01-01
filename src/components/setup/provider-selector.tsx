import type { LLMConfig } from "@/types/llm-config";

type ProviderType = LLMConfig["provider"];

export type Provider = {
  id: ProviderType;
  name: string;
  shortName: string;
  label: string;
};

export const PROVIDERS: Provider[] = [
  {
    id: "anthropic",
    name: "Anthropic",
    shortName: "Anthropic",
    label: "Claude 3.5, Opus...",
  },
  {
    id: "bedrock",
    name: "Amazon Bedrock",
    shortName: "Amazon Bedrock",
    label: "Claude, Titan, Llama...",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    shortName: "DeepSeek",
    label: "V3, R1...",
  },
  {
    id: "google",
    name: "Google Gemini",
    shortName: "Gemini",
    label: "Gemini 2.0, 1.5 Pro...",
  },
  {
    id: "groq",
    name: "Groq",
    shortName: "Groq",
    label: "Llama, Mixtral...",
  },
  {
    id: "azure",
    name: "Microsoft Foundry",
    shortName: "Microsoft Foundry",
    label: "Endpoint corporativo",
  },
  {
    id: "mistral",
    name: "Mistral AI",
    shortName: "Mistral",
    label: "Large, Codestral...",
  },
  {
    id: "ollama",
    name: "Ollama",
    shortName: "Ollama",
    label: "Modelos locais",
  },
  {
    id: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    label: "GPT-4o, o3-mini...",
  },
  {
    id: "xai",
    name: "xAI",
    shortName: "xAI",
    label: "Grok 2, Grok Vision...",
  },
];

export function getProviderMeta(providerId: ProviderType | null) {
  return PROVIDERS.find((provider) => provider.id === providerId) ?? null;
}
