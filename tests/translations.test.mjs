import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { translateError } from "../src/lib/error-messages.ts";

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]));

// Sentences written in the server code; a value in them is replaced by a sample one.
test("every sentence the local server answers with has a Portuguese version", () => {
  const missing = [];
  for (const file of [...files("src/lib"), ...files("src/app/api")]) {
    if (!file.endsWith(".ts") || /i18n|error-messages/.test(file)) continue;
    for (const [, , text] of readFileSync(file, "utf8").matchAll(/(?:new \w*Error\(|\berror:\s*|\bfail\()\s*(["'`])((?:\\.|(?!\1).)*)\1/g)) {
      const sentence = text.replace(/\$\{[^}]*\}/g, "5");
      // Codes the screen maps itself (backup.*, diagnosis stage names) are not sentences.
      if (sentence.includes(" ") && translateError(sentence, "pt-BR") === sentence) missing.push(`${file}: ${sentence}`);
    }
  }
  assert.deepEqual(missing, []);
});
