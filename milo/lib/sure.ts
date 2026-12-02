import { validateData, type Data } from "./model.ts";

export const inSure = () => typeof document !== "undefined" && !!document.querySelector('meta[name="milo-user"]');
const meta = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ?? "";
let revision: number | undefined;
let beforeImport = false;

export async function sureRequest(path: string, method = "GET", body?: unknown) {
  const response = await fetch(`/milo/${path}`, {
    method, credentials: "same-origin", redirect: "error", cache: "no-store",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": meta("csrf-token"), "X-Milo-User": meta("milo-user") },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 409) throw new Error("Milo changed in another tab or your sign-in changed. Reload before making more changes.");
  if (!response.ok) throw new Error("Milo could not save or load these records. Check your connection and sign-in, then try again.");
  return response.json();
}

export async function loadSureData(): Promise<Data> {
  const result = await sureRequest("data");
  const data = validateData(result.data);
  if (!Number.isSafeInteger(result.revision) || result.revision < 0) throw new Error("Invalid Milo revision");
  revision = result.revision;
  return data;
}

export function keepSureBeforeImport() { beforeImport = true; }

export async function saveSureData(data: Data) {
  if (revision === undefined) throw new Error("Reload Milo before saving.");
  const preserveRecovery = beforeImport;
  beforeImport = false;
  const result = await sureRequest("data", "PUT", { milo: { data: validateData(data), revision, before_import: preserveRecovery } });
  if (!Number.isSafeInteger(result.revision) || result.revision !== revision + 1) throw new Error("Reload Milo to verify this save.");
  revision = result.revision;
}

export async function sureRecovery(): Promise<Data> {
  const result = await sureRequest("recovery");
  if (!result.data) throw new Error("No previous import backup is stored in Milo yet.");
  return validateData(result.data);
}

export function browserKey(key: string) { return inSure() ? `sure-milo:${meta("milo-user")}:${key}` : key; }
