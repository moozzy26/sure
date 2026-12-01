import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyData } from "../lib/model.ts";
import { browserKey, inSure, keepSureBeforeImport, loadSureData, saveSureData, sureRecovery, sureRequest } from "../lib/sure.ts";

test("Sure storage uses the session, detects conflicts and preserves import recovery", async () => {
  const oldFetch = globalThis.fetch;
  const oldDocument = globalThis.document;
  const calls: { url: string; options: RequestInit }[] = [];
  let status = 200;
  let payload: unknown = { data: emptyData(), revision: 0 };
  Object.defineProperty(globalThis, "document", { configurable: true, value: { querySelector: (selector: string) => ({ content: selector.includes("csrf") ? "test-csrf" : "user-one" }) } });
  globalThis.fetch = async (input, options) => {
    calls.push({ url: String(input), options: options! });
    return new Response(JSON.stringify(payload), { status });
  };
  try {
    assert.equal(inSure(), true);
    assert.equal(browserKey("draft"), "sure-milo:user-one:draft");
    await assert.rejects(saveSureData(emptyData()), /Reload/);
    assert.deepEqual(await loadSureData(), emptyData());
    assert.equal(calls[0].url, "/milo/data");
    assert.equal(calls[0].options.redirect, "error");
    assert.equal(calls[0].options.credentials, "same-origin");
    assert.equal((calls[0].options.headers as Record<string, string>)["X-CSRF-Token"], "test-csrf");
    assert.equal((calls[0].options.headers as Record<string, string>)["X-Milo-User"], "user-one");
    keepSureBeforeImport(); payload = { revision: 1 };
    await saveSureData(emptyData());
    assert.deepEqual(JSON.parse(calls.at(-1)!.options.body as string).milo, { data: emptyData(), revision: 0, before_import: true });
    status = 409;
    await assert.rejects(saveSureData(emptyData()), /another tab/);
    assert.equal(JSON.parse(calls.at(-1)!.options.body as string).milo.revision, 1);
    status = 403;
    await assert.rejects(sureRequest("accounts"), /sign-in/);
    keepSureBeforeImport(); status = 422;
    await assert.rejects(saveSureData(emptyData()), /could not save/);
    status = 200; payload = { revision: 2 };
    await saveSureData(emptyData());
    assert.equal(JSON.parse(calls.at(-1)!.options.body as string).milo.before_import, false);
    status = 200; payload = { data: null };
    await assert.rejects(sureRecovery(), /No previous/);
    payload = { data: emptyData() };
    assert.deepEqual(await sureRecovery(), emptyData());
    payload = { revision: 99 };
    await assert.rejects(saveSureData(emptyData()), /verify this save/);
  } finally {
    globalThis.fetch = oldFetch;
    Object.defineProperty(globalThis, "document", { configurable: true, value: oldDocument });
  }
});
