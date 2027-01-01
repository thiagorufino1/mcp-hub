import type { LLMConfig } from "@/types/llm-config";

export function modelName(config: LLMConfig) {
  if (config.provider === "azure") return config.deployment;
  return config.provider === "bedrock" ? config.modelId : config.model;
}

export function uniqueName(wanted: string, others: { name: string }[]) {
  const taken = new Set(others.map((entry) => entry.name.toLowerCase()));
  let name = wanted;
  for (let copy = 2; taken.has(name.toLowerCase()); copy += 1) name = `${wanted} (${copy})`;
  return name;
}
