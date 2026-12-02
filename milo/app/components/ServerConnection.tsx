import { useEffect, useState } from "react";
import { financeServer, saveFinanceServer, openFinance, financeFeatures, disconnectFinance } from "../../lib/finance";
import Button from "../ui/Button";
import Input from "../ui/Input";

export default function ServerConnection({ embedded = false }: { embedded?: boolean }) {
  const [address, setAddress] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let live = true;
    financeServer().then(value => { if (live) setAddress(value); }).catch(() => { if (live) setMessage("Enter your server address to continue."); }).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);
  async function connect() {
    setBusy(true); setMessage("");
    try { const origin = await saveFinanceServer(address); await openFinance(origin, financeFeatures[0]); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not connect. Please try again."); }
    finally { setBusy(false); }
  }
  return <section className="panel" aria-label="Milo setup">
    <div className="panelHead"><h1>Milo, built on Sure.</h1></div>
    <form className="form" onSubmit={event => { event.preventDefault(); void connect(); }}>
      <p>Your complete financial workspace, with reminders, lists, places and voice built in.</p>
      <p>Open to your Sure dashboard. Manage accounts, transactions, budgets, bills, goals, investments, reports and connections from the same app.</p>
      <label htmlFor="milo-server">Your Milo server</label>
      <Input id="milo-server" type="url" required value={address} placeholder="https://milo.example.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={!ready || busy} onChange={event => setAddress(event.target.value)} />
      <p className="hint">Use a server you trust running this Milo-enabled Sure build. It can use Milo’s phone features with Android permissions. Your finance and companion records are stored in your signed-in server account.</p>
      <Button type="submit" disabled={!ready || busy || !address.trim()}>{busy ? "Opening…" : "Open Milo"}</Button>
      {embedded && address && <Button variant="secondary" disabled={busy} onClick={() => { setBusy(true); void disconnectFinance().then(() => { setAddress(""); setMessage("Server sign-in and saved address cleared. Your offline records remain."); }).catch(() => setMessage("Could not disconnect. Please try again.")).finally(() => setBusy(false)); }}>Disconnect server</Button>}
      {message && <p role="status">{message}</p>}
      {!embedded && <Button variant="secondary" onClick={() => window.location.assign("/?mode=offline")}>Use offline companion</Button>}
      <p className="hint">Existing local records remain in the offline companion. Importing them into your account is a separate, explicit step.</p>
    </form>
  </section>;
}
