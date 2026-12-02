import { useEffect, useState } from "react";
import { Preferences } from "../../lib/preferences";
import { openWebsite } from "../../lib/maps";
import { sureMiloUrl } from "../../lib/sure-link";
import Button from "../ui/Button";
import Input from "../ui/Input";

const serverKey = "milo-sure-server-v1";

export default function SureLauncher() {
  const [server, setServer] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let live = true;
    Preferences.get({ key: serverKey }).then(({ value }) => {
      if (live) setServer(value || "");
    }).catch(() => { if (live) setMessage("Could not read the saved address. You can enter it again."); })
      .finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);

  async function open() {
    if (!ready || busy) return;
    setBusy(true); setMessage("");
    try {
      const url = sureMiloUrl(server);
      await Preferences.set({ key: serverKey, value: new URL(url).origin });
      setServer(new URL(url).origin);
      await openWebsite(url);
      setMessage("Opened Sure in your browser. Your offline records remain on this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not open Sure. Please try again.");
    } finally { setBusy(false); }
  }

  async function forget() {
    setBusy(true); setMessage("");
    try {
      await Preferences.set({ key: serverKey, value: "" });
      setServer(""); setMessage("Saved server address removed. Your records are unchanged.");
    } catch { setMessage("Could not remove the address. Please try again."); }
    finally { setBusy(false); }
  }

  return <section className="panel" aria-labelledby="sure-launcher-title">
    <div className="panelHead"><h2 id="sure-launcher-title">Milo and Sure</h2></div>
    <form className="form" onSubmit={event => { event.preventDefault(); void open(); }}>
      <p>Use Milo inside your own Sure server for private online storage and copying money entries into Sure accounts.</p>
      <label htmlFor="sure-server">Your Sure server address</label>
      <Input id="sure-server" type="url" placeholder="https://sure.example.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="url" required value={server} disabled={!ready || busy} onChange={event => setServer(event.target.value)} aria-describedby="sure-server-help" />
      <p id="sure-server-help" className="hint">Requires the Milo-enabled Sure version. Sign in in your browser and enable Settings → Preferences → Preview features.</p>
      <Button type="submit" disabled={!ready || busy || !server.trim()}>{busy ? "Opening…" : "Open Milo in Sure"}</Button>
      <Button variant="secondary" disabled={!ready || busy || !server} onClick={() => void forget()}>Forget server address</Button>
      {message && <p role="status">{message}</p>}
      <h3>Bring your records with you</h3>
      <p>Export a backup below, then use More → Import backup in Sure. Copies stay separate: this app does not automatically sync with Sure.</p>
      <p className="hint">Only the server address is remembered here. Passwords stay in your browser. Offline voice and phone reminders continue to work in this app.</p>
    </form>
  </section>;
}
