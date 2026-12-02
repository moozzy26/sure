import test from "node:test";
import assert from "node:assert/strict";
import { sureMiloUrl } from "../lib/sure-link.ts";

test("Sure launcher opens only the Milo route of the entered HTTPS server", () => {
  assert.equal(sureMiloUrl(" https://sure.example.com/ "), "https://sure.example.com/milo");
  assert.equal(sureMiloUrl("https://sure.example.com:8443/milo/"), "https://sure.example.com:8443/milo");
});

test("Sure launcher rejects credentials, unsafe schemes and accidental private URL parameters", () => {
  for (const value of ["", "sure.example.com", "http://sure.example.com", "javascript:alert(1)", "https://user:pass@sure.example.com", "https://sure.example.com?token=secret", "https://sure.example.com/#secret", "https://sure.example.com/login"]) {
    assert.throws(() => sureMiloUrl(value));
  }
});
