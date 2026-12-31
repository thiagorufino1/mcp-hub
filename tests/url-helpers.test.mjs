import test from "node:test";
import assert from "node:assert/strict";
import { isImageUrl } from "../src/lib/image-url.ts";
import { normalizeAzureBaseUrl } from "../src/lib/azure-url.ts";

test("image URLs are recognized by extension or exact CDN host", () => {
  for (const url of ["https://a.example/x.png", "http://a.example/x.JPG?w=1", "https://cdn.shopify.com/s/files/abc"]) {
    assert.equal(isImageUrl(url), true, url);
  }
  for (const url of [
    "https://attacker.example/cdn.shopify.com",
    "https://cdn.shopify.com.attacker.example/x",
    "https://attacker.example/?u=cdn.shopify.com",
    "javascript:alert(1)//x.png",
    "x.png",
  ]) {
    assert.equal(isImageUrl(url), false, url);
  }
});

test("Azure base URL ends in /openai without trailing slashes", () => {
  for (const input of [" https://x.azure.com ", "https://x.azure.com///", "https://x.azure.com/openai/"]) {
    assert.equal(normalizeAzureBaseUrl(input), "https://x.azure.com/openai");
  }
});

test("Azure URL normalization stays fast on many slashes", () => {
  const started = performance.now();
  normalizeAzureBaseUrl(`${"/".repeat(100_000)}x`);
  assert.ok(performance.now() - started < 500);
});
