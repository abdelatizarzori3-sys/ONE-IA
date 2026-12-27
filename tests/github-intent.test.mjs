import test from "node:test";
import assert from "node:assert/strict";
import { shouldRouteToGitHubIntent } from "../src/lib/github-intent.ts";

test("routes explicit GitHub and repository actions", () => {
  assert.equal(shouldRouteToGitHubIntent("انشر التعديلات على مستودعي"), true);
  assert.equal(shouldRouteToGitHubIntent("inspect this repository"), true);
  assert.equal(shouldRouteToGitHubIntent("ما حالة مستودعي؟"), true);
});

test("routes code work from natural Arabic and English requests", () => {
  assert.equal(shouldRouteToGitHubIntent("ساعدني في بناء وتصحيح الكود"), true);
  assert.equal(shouldRouteToGitHubIntent("Fix the bug in this source file"), true);
});

test("routes a plain repository-name reply when the assistant requested it", () => {
  assert.equal(shouldRouteToGitHubIntent("owner/repo", [{ role: "assistant", content: "اكتب اسم المستودع المطلوب هنا في المحادثة." }]), true);
});

test("understands short follow-up actions from recent GitHub context", () => {
  assert.equal(shouldRouteToGitHubIntent("انشره الآن", [
    { role: "user", content: "افحص مستودع GitHub الخاص بي" },
    { role: "assistant", content: "وجدت مشكلة في الفرع الحالي." },
  ]), true);
});

test("keeps ordinary chat and creative design requests out of GitHub execution", () => {
  assert.equal(shouldRouteToGitHubIntent("اكتب بريداً إلكترونياً احترافياً"), false);
  assert.equal(shouldRouteToGitHubIntent("What can you do?"), false);
  assert.equal(shouldRouteToGitHubIntent("Create a logo for my website"), false);
  assert.equal(shouldRouteToGitHubIntent("write an email", [{ role: "assistant", content: "GitHub repository connected." }]), false);
});
