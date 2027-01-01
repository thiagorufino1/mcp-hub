import { createAnthropic } from "@ai-sdk/anthropic";
import { createAzure } from "@ai-sdk/azure";
import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createGoogle } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createMistral } from "@ai-sdk/mistral";
import { createOpenAI } from "@ai-sdk/openai";
import { createXai } from "@ai-sdk/xai";
import type { LanguageModel } from "ai";

import type { LLMConfig } from "@/types/llm-config";
import { normalizeAzureBaseUrl } from "./azure-url.ts";

export function getModel(config: LLMConfig): LanguageModel {
  // Without a value the SDKs take one from the environment, and would send it to the address of this configuration.
  const keys = config as { apiKey?: string; accessKeyId?: string; secretKey?: string };
  if (config.provider === "bedrock" ? !keys.accessKeyId || !keys.secretKey : config.provider !== "ollama" && !keys.apiKey) {
    throw new Error("Enter the key of this model.");
  }
  switch (config.provider) {
    case "openai": {
      const openai = createOpenAI({ apiKey: config.apiKey });
      return openai(config.model);
    }
    case "azure": {
      const azure = createAzure({
        baseURL: normalizeAzureBaseUrl(config.endpoint),
        apiKey: config.apiKey,
        apiVersion: config.apiVersion,
        useDeploymentBasedUrls: true,
      });
      return azure.chat(config.deployment);
    }
    case "google": {
      const google = createGoogle({ apiKey: config.apiKey });
      return google(config.model);
    }
    case "bedrock": {
      // The region becomes part of the host name the credentials are sent to.
      if (!/^[a-z]{2}(-[a-z]+)+-\d{1,2}$/.test(config.region)) throw new Error("Enter a valid AWS region, such as us-east-1.");
      const bedrock = createAmazonBedrock({
        region: config.region,
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretKey,
        sessionToken: config.sessionToken || undefined,
      });
      return bedrock(config.modelId);
    }
    case "ollama": {
      const ollama = createOpenAI({
        baseURL: `${config.baseUrl.replace(/\/$/, "")}/v1`,
        apiKey: "ollama",
      });
      // Chat Completions is what every Ollama version serves.
      return ollama.chat(config.model);
    }
    case "anthropic": {
      const anthropic = createAnthropic({ apiKey: config.apiKey });
      return anthropic(config.model);
    }
    case "groq": {
      const groq = createGroq({ apiKey: config.apiKey });
      return groq(config.model);
    }
    case "xai": {
      const xai = createXai({ apiKey: config.apiKey });
      return xai(config.model);
    }
    case "mistral": {
      const mistral = createMistral({ apiKey: config.apiKey });
      return mistral(config.model);
    }
    case "deepseek": {
      const deepseek = createDeepSeek({ apiKey: config.apiKey });
      return deepseek(config.model);
    }
  }
}
