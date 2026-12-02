import { useEffect, useState } from "react";
import type { Data } from "../../lib/model";
import { sureRequest } from "../../lib/sure";

export default function SureAccount({ data }: { data: Data }) {
  const [accounts, setAccounts] = useState<{ id: string; name: string; currency: string }[]>([]);
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { let live = true; sureRequest("accounts").then(result => { if (live) setAccounts(result.accounts); }).catch(() => { if (live) setMessage("Could not load finance accounts. Reload to retry."); }); return () => { live = false; }; }, []);
  async function copy() {
    if (busy || !account) return;
    setBusy(true); setMessage("");
    try {
      const result = await sureRequest("transactions", "POST", { account_id: account });
      setMessage(`Copied ${result.created} entries. ${result.skipped} were already copied to this account.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Copy failed. Please try again."); }
    finally { setBusy(false); }
  }
  const matching = accounts.filter(a => a.currency === data.currency);
  return <section className="panel"><div className="panelHead"><h2>Your Milo account</h2></div><div className="form">
    <p>Your Milo records are saved privately to your Milo sign-in. Open your Milo server on another device to load them. Reload after editing elsewhere.</p>
    <h3>Copy money entries to finance</h3>
    <p>Copy your {data.entries.length} saved income and expense entries to a writable cash account in {data.currency}. Repeating a copy to the same account skips existing entries. Later edits and deletions stay separate; manage copied transactions in Milo.</p>
    <label>Finance account<select value={account} onChange={event => setAccount(event.target.value)} disabled={busy}><option value="">Choose an account</option>{matching.map(a => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select></label>
    {!matching.length && <p>Create a cash account in Milo using {data.currency}, then reload Milo.</p>}
    <button type="button" className="primary" disabled={busy || !account || !data.entries.length} onClick={() => void copy()}>{busy ? "Copying…" : "Copy saved money entries"}</button>
    {message && <p role="status">{message}</p>}
    <a href="/transactions">Open transactions</a>
  </div></section>;
}
