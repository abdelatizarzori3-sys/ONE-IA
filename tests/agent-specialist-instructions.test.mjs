import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/chat/route.ts", import.meta.url), "utf8");

test("selected agents load their saved role and specialty description", () => {
  assert.match(route, /SELECT name, description, instructions FROM agents/);
  assert.match(route, /Specialty description:/);
});

test("selected agent instructions are mandatory specialist behavior, not optional preferences", () => {
  assert.match(route, /MANDATORY ROLE INSTRUCTIONS/);
  assert.match(route, /Answer as this specialist, not as a generic all-purpose assistant/);
  assert.match(route, /Apply the role instructions directly to the user/);
});

test("the selected specialist prompt is passed to the configured model providers", () => {
  assert.match(route, /systemInstruction: \{ parts: \[\{ text: systemPrompt \}\] \}/);
  assert.match(route, /\{ role: "system", content: systemPrompt \}/);
});
