import type { VoiceDraft } from "../../lib/voice";
import Input from "../ui/Input";
import { useEffect, useState } from "react";
import { localDay, cents } from "../../lib/model";
import { acknowledgeSpeech, listen, stopListening, type SpeechPhase } from "../../lib/speech";
import { browserKey, sureRequest } from "../../lib/sure";
import { areas, kinds, totals, draftTotals, voiceRows, type Book, type Draft } from "../../lib/daybook";
import Button from "../ui/Button";

export default function Daybook() {
  const [pendingVoice, setReview] = useState<{ draft: VoiceDraft; text: string; id: string } | undefined>(() => {
    if (!new URLSearchParams(location.search).has("review")) return;
    try {
      const pending = JSON.parse(sessionStorage.getItem(browserKey("payment-review")) || "null");
      if (pending?.draft && ["expense", "income"].includes(pending.draft.kind) && typeof pending.text === "string" &&
          typeof pending.id === "string" && /^[a-f0-9-]{36}$/.test(pending.id)) return pending;
    } catch { return; }
  });
  const [date, setDate] = useState<string>(pendingVoice?.draft.date || localDay());
  const [account, setAccount] = useState("");
  const [book, setBook] = useState<Book>();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [batch, setBatch] = useState<string>(pendingVoice?.id || crypto.randomUUID());
  const [target, setTarget] = useState("");
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<SpeechPhase>("idle");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setBook(undefined);
    if (!date) return;
    sureRequest("daybook?" + new URLSearchParams({ date, account_id: account }))
      .then(result => {
        if (!active) return;
        setBook(result);
        setTarget(result.target ? String(result.target / 100) : "");
      }).catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [date, account, refresh]);

  const selected = book?.accounts.find(a => a.id === book.account);
  const currency = selected?.currency || "USD";
  const money = (value: number) => (value / 100).toLocaleString(undefined, { style: "currency", currency });
  useEffect(() => {
    if (!pendingVoice || !selected) return;
    const { draft, text } = pendingVoice;
    if (draft.kind !== "income" && draft.kind !== "expense") return;
    if (draft.currency && draft.currency !== currency ) {
      setMessage("Choose an account in " + draft.currency + " to review this payment.");
      return;
    }
    setDrafts([{ area: /farm|feed|eggs|chicken/i.test(text) ? "farm" : /gig|client|visit/i.test(text) ? "gig" : "personal",
      name: draft.title || text, kind: draft.kind, amount: draft.amount }]);
    setMessage("Check the payment before saving.");
    setReview(undefined);
  }, [pendingVoice, selected, currency]);
  const today = (book?.rows || []).filter(row => row.date === date);
  const daily = totals(today);
  const month = totals(book?.rows || []);
  const remaining = Math.max(0, (book?.target || 0) - month.net);
  const day = new Date(date + "T12:00:00");
  const days = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate() - day.getDate() + 1;
  const busy = saving || phase !== "idle";
  let preview;
  try { preview = draftTotals(drafts); } catch { preview = null; }

  function edit(index: number, patch: Partial<Draft>) {
    setDrafts(rows => rows.map((row, i) => i === index ? { ...row, ...patch } : row));
  }

  async function save(plan = false) {
    if (!selected || busy) return;
    setSaving(true);
    try {
      const values = plan ? { target: cents(target || "0") } : { batch, rows: drafts.map(row => {
        const value = cents(row.amount);
        if (!row.name.trim() || !value) throw new Error("Enter a name and positive amount for every row.");
        return { ...row, cents: value };
      }) };
      const updated = await sureRequest("daybook", "POST", { ...values, date, account_id: selected.id });
      setBook(updated);
      if (!plan) {
        setDrafts([]);
        setBatch(crypto.randomUUID());
        for (const key of ["payment-review", "milo-voice-draft-v1"]) {
          try {
            const stored = browserKey(key);
            if (JSON.parse(sessionStorage.getItem(stored) || "null")?.id === batch) sessionStorage.removeItem(stored);
          } catch { /* Payment has already been saved. */ }
        }
      }
      setMessage(plan ? "Monthly plan saved." : "Saved to " + selected.name + ".");
    } catch (error) { setMessage((error as Error).message); }
    finally { setSaving(false); }
  }

  async function dictate() {
    try {
      if (phase === "recording") { await stopListening(); return; }
      const result = await listen(setPhase);
      if (result.text) {
        setText(previous => [previous, result.text].filter(Boolean).join("; "));
        await acknowledgeSpeech(result.id);
      }
    } catch (error) { setMessage((error as Error).message); }
    finally { setPhase("idle"); }
  }

  function review() {
    try {
      const rows = voiceRows(text, date, currency);
      if (!rows.length || rows.length + drafts.length > 50) throw new Error("Review up to 50 entries at a time.");
      setDrafts(previous => [...previous, ...rows]);
      setText("");
      setMessage("Check names, amounts and payment status before saving.");
    } catch (error) { setMessage((error as Error).message); }
  }

  return <main className="daybook">
    <header><h1>Farm &amp; gigs</h1><nav><a href="/budgets">Budgets</a> · <a href="/goals">Savings</a> · <a href="/purchase_inbox">Purchase inbox</a></nav></header>
    <div className="formRow">
      <label>Day<Input type="date" max={localDay()} value={date} disabled={busy || !!pendingVoice || !!drafts.length} onChange={e => setDate(e.target.value)} /></label>
      <label>Post to<select value={selected?.id || ""} disabled={busy || !!drafts.length} onChange={e => setAccount(e.target.value)}>
        {book?.accounts.map(a => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
      </select></label>
    </div>
    {message && <p role="status">{message}</p>}
    {!book && <Button variant="secondary" onClick={() => setRefresh(n => n + 1)}>Reload day</Button>}
    {book && !selected && <section className="panel"><div className="panelHead"><h2>Choose where money goes</h2></div><div className="form"><a href="/accounts">Add a manual checking or card account to get started</a></div></section>}
    {book && selected && <>
      <section className="panel">
        <div className="panelHead"><h2>Daily cash flow</h2><Button variant="secondary" disabled={busy || !!drafts.length} onClick={() => setRefresh(n => n + 1)}>Refresh</Button></div>
        <div className="form">
          <p>All writable manual accounts in {currency} · including phone alerts</p>
          <div className="cashFigures">{[["In", daily.income], ["Out", daily.expense], ["Net", daily.net]].map(([label, value]) => <div key={label}>{label}<strong>{money(Number(value))}</strong></div>)}</div>
          {Object.entries({...areas, other: "Other transactions"}).map(([key, label]) => {
            const values = totals(today.filter(row => row.area === key));
            return <div key={key} className="dayLine"><span>{label}</span><strong>{money(values.net)}</strong></div>;
          })}
          <label>Monthly net target ({currency})<Input inputMode="decimal" placeholder="0.00" value={target} onChange={e => setTarget(e.target.value)} /></label>
          <p>Month through {date} · {money(month.net)} net</p>
          {book.target > 0 && <><progress aria-label="Monthly net progress" max={book.target} value={Math.max(0, month.net)} />
            <strong>{remaining ? money(remaining) + " to go · " + money(Math.ceil(remaining / days)) + " per day including this day" : "Target reached"}</strong></>}
          <Button variant="secondary" disabled={busy} onClick={() => save(true)}>Save monthly plan</Button>
        </div>
      </section>
      {pendingVoice ? <Button variant="secondary" onClick={() => {
        setReview(undefined);
        setBatch(crypto.randomUUID());
        setMessage("Voice payment left unsaved.");
      }}>Leave payment unsaved</Button> : <section className="panel">
        <div className="panelHead"><h2>Log work and spending</h2></div>
        <div className="form">
          <label>Speak or type one item per line<textarea rows={3} value={text} onChange={e => setText(e.target.value)} placeholder="Visited Sam for tutoring 150 then visited Jo for 200 then spent 45 on feed" /></label>
          <div className="formRow">
            <Button disabled={saving || !["idle","recording"].includes(phase)} onClick={dictate}>{phase === "idle" ? "Add by voice" : phase === "recording" ? "Stop" : "Listening…"}</Button>
            <Button variant="secondary" disabled={busy || !text.trim()} onClick={review}>Review entries</Button>
          </div>
          {drafts.map((row, i) => <fieldset key={i} disabled={saving} className="workItem">
            <legend>{row.settle ? "Record payment" : "Entry " + (i+1)}</legend>
            <div className="formRow">
              <label>Activity<select value={row.area} disabled={!!row.settle} onChange={e => edit(i, {area:e.target.value as Draft["area"]})}>{Object.entries(areas).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
              <label>Status<select value={row.kind} disabled={!!row.settle} onChange={e => edit(i,{kind:e.target.value as Draft["kind"]})}>{Object.entries(kinds).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            </div>
            <label>Client, supplier or description<Input maxLength={160} value={row.name} disabled={!!row.settle} onChange={e => edit(i,{name:e.target.value})}/></label>
            <label>Amount ({currency})<Input inputMode="decimal" value={row.amount} onChange={e => edit(i,{amount:e.target.value})}/></label>
            <Button variant="secondary" onClick={() => setDrafts(rows => rows.filter((_,n) => n !== i))}>Remove</Button>
          </fieldset>)}
          <Button variant="secondary" disabled={busy || drafts.length >= 50} onClick={() => setDrafts(rows => [...rows,{area:"gig",kind:"income",name:"",amount:""}])}>Add a row</Button>
          {!!drafts.length && <>{preview && <strong>Net change · {money(preview.net)}</strong>}<Button disabled={busy || !preview} onClick={() => save()}>Save {drafts.length} to {selected.name}</Button></>}
        </div>
      </section>}
      <section className="panel"><div className="panelHead"><h2>Open credit</h2></div>
        <div className="form">
          {(["receivable","payable"] as const).map(kind => <div className="dayLine" key={kind}><span>{kind === "receivable" ? "Owed to you" : "You owe"}</span><strong>{money(book.credit.filter(d => d.kind === kind).reduce((n,d) => n+d.remaining,0))}</strong></div>)}
          {book.credit.map(debt => <div key={debt.id} className="workItem">
            <strong>{debt.name} · {money(debt.remaining)}</strong>
            <p>{debt.date} · {kinds[debt.kind]} · {book.accounts.find(a => a.id === debt.account)?.name}</p>
            <Button disabled={busy || !!pendingVoice || !!drafts.length} variant="secondary" onClick={() => {
              setAccount(debt.account);
              setDrafts([{...debt, settle:debt.id, amount:String(debt.remaining/100)}]);
              setMessage("Check the payment amount above. You can record a partial payment.");
              window.scrollTo(0,0);
            }}>{debt.kind === "receivable" ? "Collect payment" : "Pay supplier"}</Button>
          </div>)}
        </div>
      </section>
      <section className="panel"><div className="panelHead"><h2>Transactions for this day</h2></div>
        <div className="records">{!today.length && <p>No payments recorded.</p>}{today.map(row => <div className="record" key={row.id}><a className="recordBody" href={row.href}>{row.name}</a><strong>{money(row.cents)}</strong></div>)}</div>
      </section>
    </>}
  </main>;
}
