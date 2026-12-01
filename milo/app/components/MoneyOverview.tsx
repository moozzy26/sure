"use client";
import { Data, Entry, totals } from "../../lib/model";
import Icon from "./Icon";
import SavingsTarget from "./SavingsTarget";
export default function MoneyOverview({data,month,today,onOpen,onSpeak,onEdit,commit}:{data:Data;commit:(data:Data,message:string,undo?:boolean)=>Promise<boolean>;month:string;today:string;onOpen:(section:"activity"|"incoming"|"goals",kind?:"income"|"expense")=>void;onSpeak:()=>void;onEdit:(entry:Entry)=>void}) {
  const actual=totals(data.entries,month), goal=data.goals[month]?.savings||0;
  const money=(n:number)=>new Intl.NumberFormat(undefined,{style:"currency",currency:data.currency,minimumFractionDigits:n%100?2:0,maximumFractionDigits:2}).format(n/100);
  const afterGoal=actual.net-goal;
  const recent=data.entries.filter(e=>e.date.startsWith(month+"-")).map((e,i)=>({e,i})).sort((a,b)=>b.e.date.localeCompare(a.e.date)||b.i-a.i).slice(0,3).map(x=>x.e);
  const flow=[{name:"Received",value:actual.income,kind:"received"},{name:"Spent",value:actual.expense,kind:"spent"},{name:"Remaining",value:actual.net,kind:"remaining"}];
  return <div className="moneyOverview mockOverview">
    <section className="balanceCard"><p>Money left this month</p><strong className={actual.net<0?"negative":""}>{money(actual.net)}</strong><p>{money(actual.income)} received − {money(actual.expense)} spent</p></section>
    <div className="moneyQuick"><button className="incomeAction" onClick={()=>onOpen("activity","income")}><Icon name="plus"/>Add income</button><button className="expenseAction" onClick={()=>onOpen("activity","expense")}><Icon name="minus"/>Add expense</button></div>
    <SavingsTarget data={data} today={today} commit={commit}/>
    <section className="savingsCard"><div><h2>My savings goal</h2><button onClick={()=>onOpen("goals")}>Edit goal</button></div><strong>{goal?money(goal):"Set a goal"}</strong><p>{goal?(afterGoal>=0?`${money(afterGoal)} left after keeping your goal aside`:`${money(-afterGoal)} more needed to cover your goal`):"Choose how much you want to keep this month."}</p><small>This is a planning calculation. No money has been transferred.</small></section>
    <section className="flowSection"><h2>Money flow</h2><div className="flowRows">{flow.map(row=>{const percentage=actual.income?Math.max(0,row.value/actual.income*100):0;return <div className={`flowRow ${row.kind}`} key={row.name}><span>{row.name}</span><div className="flowTrack" role="meter" aria-label={`${row.name} compared with received income`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,percentage)} aria-valuetext={`${money(row.value)}${actual.income?`, ${Math.round(percentage)}%`:""}`}><i style={{width:`${Math.min(100,percentage)}%`}}/></div><b>{money(row.value)}</b><small>{actual.income?`${Math.round(percentage)}%`:"—"}</small></div>;})}</div></section>
    <section className="recentSection"><div className="recentHeading"><h2>Recent activity</h2>{data.entries.filter(e=>e.date.startsWith(month+"-")).length>3&&<button onClick={()=>onOpen("activity")}>View all</button>}</div><div className="recentList">{recent.map(e=><button className="recentEntry" key={e.id} onClick={()=>onEdit(e)} aria-label={`Edit ${e.note||e.category}`}><span className={`transactionIcon ${e.type==="income"?"received":e.category==="Food"?"spent":"remaining"}`}><Icon name={e.type==="income"?"dollar":e.category==="Food"?"food":e.category==="Transport"?"transport":"dollar"}/></span><span><b>{e.note||e.category}</b><small>{e.date===today?"Today":new Date(e.date+"T12:00:00").toLocaleDateString([],{month:"short",day:"numeric"})}</small></span><strong className={e.type==="income"?"incomeText":"expenseText"}>{e.type==="income"?"+":"−"}{money(e.cents)}</strong></button>)}{!recent.length&&<p className="recentEmpty">Start with your salary or today’s first expense.</p>}</div></section>
    <button className="primary speakMoney" onClick={onSpeak}><Icon name="mic"/>Speak to add money</button>
    <div className="moneyExtras"><button onClick={()=>onOpen("activity")}>Daily activity</button><button onClick={()=>onOpen("incoming")}>Future earnings</button></div>
  </div>;
}
