import test from "node:test";
import assert from "node:assert/strict";
import { buildInstructions, defaultSystemPrompt } from "../src/lib/system-prompt.ts";

const PT = "Responda às solicitações do usuário com clareza, precisão e objetividade. Seja conciso por padrão, ajustando o nível de detalhamento à complexidade da solicitação. Priorize informações relevantes e confiáveis. Evite repetições e informações desnecessárias. Reconheça incertezas quando necessário.";

test("the default prompt is the agreed text, with no detail about charts, schemas or language", () => {
  assert.equal(defaultSystemPrompt("pt-BR"), PT);
  assert.doesNotMatch(defaultSystemPrompt("en"), /chart|schema|language|—/i);
});

test("nothing but the default and the user's prompt is sent when no chart is asked for", () => {
  assert.equal(buildInstructions("Seja breve.", "pt-BR"), `${PT}\n\nSeja breve.`);
  assert.equal(buildInstructions(undefined, "en"), defaultSystemPrompt("en"));
});
