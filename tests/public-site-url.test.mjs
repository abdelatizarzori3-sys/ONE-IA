import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizePublicHttpsOrigin,
  isMissingAuthorizedSitesTable
} from "../src/lib/security/public-site-url.ts";

test("normalizes a public HTTPS URL to its origin", () => {
  assert.equal(normalizePublicHttpsOrigin("https://example.com/path?q=1"), "https://example.com");
  assert.equal(normalizePublicHttpsOrigin("example.com/path"), "https://example.com");
});

test("rejects non-HTTPS and credential-bearing URLs", () => {
  assert.equal(normalizePublicHttpsOrigin("http://example.com"), null);
  assert.equal(normalizePublicHttpsOrigin("https://user:secret@example.com"), null);
});

test("rejects local hostnames and IP literals", () => {
  for (const value of [
    "https://localhost",
    "https://service.localhost",
    "https://printer.local",
    "https://127.0.0.1",
    "https://127.1",
    "https://2130706433",
    "https://[::1]"
  ]) {
    assert.equal(normalizePublicHttpsOrigin(value), null, value);
  }
});

test("rejects malformed, empty, and oversized input", () => {
  assert.equal(normalizePublicHttpsOrigin(""), null);
  assert.equal(normalizePublicHttpsOrigin("https://"), null);
  assert.equal(normalizePublicHttpsOrigin("x".repeat(2049)), null);
});

test("detects a missing delegation table without treating other errors as schema state", () => {
  assert.equal(isMissingAuthorizedSitesTable({ code: "42P01" }), true);
  assert.equal(isMissingAuthorizedSitesTable({ message: 'relation "authorized_sites" does not exist' }), true);
  assert.equal(isMissingAuthorizedSitesTable({ code: "23505", message: "duplicate key" }), false);
  assert.equal(isMissingAuthorizedSitesTable(new Error("network unavailable")), false);
});
