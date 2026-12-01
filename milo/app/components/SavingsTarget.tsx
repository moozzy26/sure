"use client";
import { useState } from "react";
import { cents, Data, savingsProgress, validateData } from "../../lib/model";
type Props = { data: Data; today: string; commit: (data: Data, message: string, undo?: boolean) => Promise<boolean> };
export default function SavingsTarget({ data, today, commit }: Props) {
  const [editing,setEditing]=useState(false), [error,setError]=useState(""), [saving,setSaving]=useState(false);
  const [amount,setAmount]=useState(""),[deadline,setDeadline]=useState(""),[opening,setOpening]=useState(""),[start,setStart]=useState("");
  const goal=data.savingsTarget, progress=savingsProgress(data,today);
  const money=(n:number)=>new Intl.NumberFormat(undefined,{style:"currency",currency:goal?.currency||data.currency,maximumFractionDigits:2}).format(n/100);
  function edit(){setAmount(goal?String(goal.amount/100):"");setDeadline(goal?.deadline||today.slice(0,7));setOpening(String((goal?.opening||0)/100));setStart(goal?.startDate||today.slice(0,7)+"-01");setError("");setEditing(true);}
  async function save(e:React.FormEvent){e.preventDefault();if(saving)return;setSaving(true);setError("");try{
    if(start>today)throw new Error("Tracking must start today or earlier.");
    const next=validateData({...data,savingsTarget:{amount:cents(amount),deadline,startDate:start,opening:cents(opening||"0"),currency:data.currency}});
    if(await commit(next,"Savings target saved",true))setEditing(false);else setError("Could not save your target. Please try again.");
  }catch(e){setError((e as Error).message);}finally{setSaving(false);}}
  return <section className="targetCard" aria-label="Savings target"><div className="targetHeading"><h2>My savings target</h2><button type="button" onClick={edit}>{goal?"Edit target":"Set target"}</button></div>
    {!editing&&(!goal||!progress?<p>Choose an amount and a deadline. Watch every income and expense move you toward your goal.</p>:<>
      <strong className="targetAmount">{money(goal.amount)}</strong><p>By the end of {new Date(goal.deadline+"-01T12:00:00").toLocaleDateString([],{month:"long",year:"numeric"})}</p>
      {!progress.currencyMatches?<p role="alert">This target uses {goal.currency}. Switch your currency back to {goal.currency} to track it. Amounts are not converted.</p>:<>
        <div className="targetProgress" role="progressbar" aria-label="Savings target progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.percent)}><i style={{width:`${progress.percent}%`}}/></div>
        <div className="targetNumbers"><b>{money(progress.saved)} saved</b><b>{Math.round(progress.percent)}%</b></div>
        <p className="targetRemaining">{progress.reached?"Target reached!":`${money(progress.remaining)} to go`}</p>
        <p>{progress.reached?"Keep logging your spending to stay above your target.":progress.overdue?"Your deadline has passed. Your progress is still tracked; edit the deadline to make a new plan.":`Aim to keep ${money(progress.monthlyNeeded)} each month over ${progress.months} ${progress.months===1?"month":"months"}, including this month.`}</p>
        {progress.saved<0&&<p>Your tracked spending is higher than your starting savings and received income.</p>}
      </>}
      <small>Starting savings + income − spending since {goal.startDate}. Includes all tracked months, not unpaid future earnings. This tracks your records, not a bank balance.</small>
    </>)}
    {editing&&<form id="savingsTargetForm" onSubmit={save}>
      <label>Target amount ({data.currency})<input required type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="40000" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <label>Deadline month<input required type="month" min={start.slice(0,7)||today.slice(0,7)} value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>
      <label>Track income and spending from<input required type="date" max={today} value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label>Already saved before this date ({data.currency})<input required type="number" min="0" step="0.01" inputMode="decimal" value={opening} onChange={e=>setOpening(e.target.value)}/></label>
      <small>Do not include income already logged on or after the start date here—it will count automatically.</small>
      {error&&<p role="alert" className="banner error">{error}</p>}
      <div className="targetActions"><button className="primary" disabled={saving}>Save target</button><button type="button" disabled={saving} onClick={()=>setEditing(false)}>Cancel</button></div>
      {goal&&<button type="button" disabled={saving} onClick={async()=>{setSaving(true);try{const next={...data};delete next.savingsTarget;if(await commit(next,"Savings target removed",true))setEditing(false);else setError("Could not remove target.");}finally{setSaving(false);}}}>Remove target</button>}
    </form>}
  </section>;
}
