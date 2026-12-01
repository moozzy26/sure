"use client";
import { useState } from "react";
import { Data, Earning, cents, incomePlan, receivedFor, receiveEarning, validateData } from "../../lib/model";
type Props = { data: Data; month: string; today: string; commit: (data: Data, message: string, undo?: boolean) => Promise<boolean> };
export default function IncomePlan({ data, month, today, commit }: Props) {
  const [draft, setDraft] = useState({ id: "", title: "", amount: "", due: "", kind: "gig" });
  const [payment, setPayment] = useState({ id: "", amount: "", date: today });
  const [error, setError] = useState("");
  const [all, setAll] = useState(false);
  const plan = incomePlan(data, month);
  const money = (n: number) => new Intl.NumberFormat(undefined, { style: "currency", currency: data.currency }).format(n / 100);
  const visible = data.earnings.filter(e => all ? e.cents > receivedFor(data, e.id) : e.due.startsWith(month + "-")).sort((a,b) => a.due.localeCompare(b.due));
  async function remove(earning: Earning) {
    // Keep received income: removing the plan detaches its payments, never deletes them.
    if (await commit({ ...data, earnings: data.earnings.filter(e => e.id !== earning.id), entries: data.entries.map(e => e.earningId === earning.id ? { ...e, earningId: undefined } : e) }, "Income plan removed; received payments kept", true)) {
      if (draft.id === earning.id) setDraft({ id: "", title: "", amount: "", due: "", kind: "gig" });
      if (payment.id === earning.id) setPayment({ id: "", amount: "", date: today });
    }
  }
  return <section className="panel incomePlan" id="incomePlan">
    <div className="panelHead"><div><h2>Incoming money</h2><p>Plan weekly payments and keep track of unpaid work.</p></div></div>
    <div className="form">
      <p className="incomingTotal"><span>Still coming this month</span><strong>{money(plan.outstanding)}</strong></p>
      <details className="forecastDetails"><summary>See month-end forecast</summary><dl className="planSummary"><div><dt>Received + still coming</dt><dd>{money(plan.projectedIncome)}</dd></div><div><dt>Left after spending budget</dt><dd>{money(plan.forecast)}</dd></div></dl><p className="hint">Assumes payments arrive. Uses your budget or actual spending, whichever is higher. This is a forecast, not received money.</p></details>
      <h3>Future earnings</h3><p><strong>{money(plan.allOutstanding)}</strong> still outstanding across all months.</p>
      <p className="hint">Add each gig or weekly payment. When money arrives, tap Record payment. Partial payments leave the rest here. Already logged it? Link that entry in Activity instead of adding it twice.</p>
      {error && <p className="banner error" role="alert">{error}</p>}
    </div>
    <form id="earningForm" className="form" onSubmit={async e => {
      e.preventDefault();setError("");
      try {
        const earning: Earning = { id: draft.id || crypto.randomUUID(), title: draft.title.trim(), due: draft.due, cents: cents(draft.amount), kind: draft.kind as Earning["kind"] };
        const next = validateData({ ...data, earnings: [...data.earnings.filter(e => e.id !== earning.id), earning] });
        if (await commit(next, "Future earning saved")) setDraft({ id: "", title: "", amount: "", due: "", kind: "gig" });
      } catch (err) { setError((err as Error).message); }
    }}>
      <label>Payment or gig name<input required maxLength={150} value={draft.title} placeholder="Weekend gig, weekly pay…" onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
      <label>Kind<select value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value })}><option value="gig">Unpaid gig / work</option><option value="planned">Planned income / weekly pay</option></select></label>
      <div className="formRow"><label>Expected total ({data.currency})<input required type="number" min="0.01" step="0.01" inputMode="decimal" value={draft.amount} onChange={e => setDraft({ ...draft, amount: e.target.value })}/></label><label>Expected payment date<input required type="date" value={draft.due} onChange={e => setDraft({ ...draft, due: e.target.value })}/></label></div>
      <button className="primary">{draft.id ? "Save earning changes" : "Add future earning"}</button>
      {draft.id && <button type="button" className="secondary" onClick={() => setDraft({ id: "", title: "", amount: "", due: "", kind: "gig" })}>Cancel earning edit</button>}
    </form>
    <div className="filters"><button className={!all ? "selected" : ""} onClick={() => setAll(false)}>Due this month</button><button className={all ? "selected" : ""} onClick={() => setAll(true)}>All outstanding</button></div>
    <div className="records">{visible.map(e => {
      const received = receivedFor(data,e.id), left = e.cents - received;
      return <article className="record" key={e.id}><div className="recordBody"><h3>{e.title}</h3><p>{e.kind === "gig" ? "Gig" : "Planned income"} · Due {e.due}{left > 0 && e.due < today ? " · Overdue" : ""}</p><p>Total {money(e.cents)} · Received {money(received)}</p><strong className={left ? "" : "positive"}>{left ? `${money(left)} still owed` : "Fully received"}</strong><div className="actions">
        {left > 0 && <button onClick={() => {setPayment({id:e.id,amount:String(left / 100),date:today});setError("");}}>Record payment</button>}
        <button onClick={() => {setDraft({ ...e, amount:String(e.cents / 100)});document.getElementById("earningForm")?.scrollIntoView({block:"start"});}}>Edit</button><button onClick={() => void remove(e)}>Remove</button>
      </div>
      {payment.id === e.id && <form className="paymentForm" onSubmit={async event => {
        event.preventDefault();setError("");
        try { if (await commit(receiveEarning(data,e.id,cents(payment.amount),payment.date,crypto.randomUUID(),today),"Payment received and added to income")) setPayment({id:"",amount:"",date:today}); }
        catch(err){setError((err as Error).message);}
      }}><p>Record only what arrived. A partial payment leaves the rest outstanding.</p><label>Amount received ({data.currency})<input required type="number" min="0.01" max={left/100} step="0.01" inputMode="decimal" value={payment.amount} onChange={event => setPayment({...payment,amount:event.target.value})}/></label><label>Date received<input required type="date" max={today} value={payment.date} onChange={event=>setPayment({...payment,date:event.target.value})}/></label><button className="primary">Confirm received payment</button><button type="button" className="secondary" onClick={()=>setPayment({id:"",amount:"",date:today})}>Cancel payment</button></form>}
      </div></article>;
    })}{!visible.length && <p className="empty">No {all ? "outstanding payments" : "payments planned for this month"} yet.</p>}</div>
  </section>;
}
