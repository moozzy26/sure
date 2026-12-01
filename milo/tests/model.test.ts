import assert from "node:assert/strict";
import test from "node:test";
import {
  cents,
  totals,
  migrateLegacy,
  validateData,
  emptyData,
  mapsLink,
} from "../lib/model.ts";
test("money uses integer cents and separates months and income/expenses", () => {
  const entries = [
    {
      id: "a",
      date: "2026-10-20",
      type: "income" as const,
      cents: cents("1500"),
      note: "",
      category: "Salary",
    },
    {
      id: "b",
      date: "2026-10-20",
      type: "expense" as const,
      cents: cents("12.35"),
      note: "",
      category: "Food",
    },
    {
      id: "c",
      date: "2026-09-20",
      type: "income" as const,
      cents: cents("99"),
      note: "",
      category: "Other",
    },
  ];
  assert.deepEqual(totals(entries, "2026-10"), {
    income: 150000,
    expense: 1235,
    net: 148765,
  });
  assert.equal(cents("0.29"), 29);
  assert.throws(() => cents("-1"));
  assert.throws(() => cents("1.001"));
  assert.throws(() => cents("1e5"));
});
test("legacy reminders migrate without fabricating dates or destroying completion", () => {
  const d = migrateLegacy(
    JSON.stringify([
      { id: 123, title: "Dentist", when: "Tomorrow · 10:00 AM", done: true },
    ]),
  );
  assert.equal(d.reminders[0].title, "Dentist");
  assert.equal(d.reminders[0].due, "");
  assert.equal(d.reminders[0].done, true);
  assert.equal(d.reminders[0].legacyLabel, "Tomorrow · 10:00 AM");
  assert.throws(() => migrateLegacy("{"));
});
test("backup round trip preserves records and rejects malformed financial data", () => {
  const d = emptyData();
  d.entries.push({
    id: "1",
    date: "2026-10-20",
    type: "expense",
    cents: 29,
    category: "Food",
    note: "Coffee",
  });
  d.goals["2026-10"] = { budget: 20000, savings: 10000 };
  assert.deepEqual(validateData(JSON.parse(JSON.stringify(d))), d);
  assert.throws(() =>
    validateData({ ...d, entries: [{ ...d.entries[0], cents: -2 }] }),
  );
  assert.throws(() =>
    validateData({ ...d, entries: [{ ...d.entries[0], date: "2026-02-30" }] }),
  );
  assert.throws(() =>
    validateData({ ...d, entries: [...d.entries, ...d.entries] }),
  );
  assert.throws(() =>
    validateData({ ...d, goals: { "2026-13": { budget: 2, savings: 3 } } }),
  );
});
test("saved map and direction links preserve the exact encoded destination", () => {
  const address = "Café & Bakery, Riyadh";
  assert.equal(
    new URL(mapsLink(address, true)).searchParams.get("destination"),
    address,
  );
  assert.equal(new URL(mapsLink(address)).searchParams.get("query"), address);
});

test("overnight rollover advances a new default date, preserving edits and historical selections", async () => {
  const { advanceEntryDate, advanceViewedMonth } = await import(
    "../lib/model.ts"
  );
  assert.equal(
    advanceEntryDate(
      { id: "", date: "2026-10-31" },
      "2026-10-31",
      "2026-11-01",
    ),
    "2026-11-01",
  );
  assert.equal(
    advanceEntryDate(
      { id: "saved", date: "2026-10-31" },
      "2026-10-31",
      "2026-11-01",
    ),
    "2026-10-31",
  );
  assert.equal(
    advanceEntryDate(
      { id: "", date: "2026-10-15" },
      "2026-10-31",
      "2026-11-01",
    ),
    "2026-10-15",
  );
  assert.equal(
    advanceViewedMonth("2026-10", "2026-10-31", "2026-11-01"),
    "2026-11",
  );
  assert.equal(
    advanceViewedMonth("2026-09", "2026-10-31", "2026-11-01"),
    "2026-09",
  );
});

test("old backups migrate; future earnings do not become available income", async () => {
  const { incomePlan, receiveEarning, receivedFor } = await import("../lib/model.ts");
  const old = {...emptyData(),version:2,earnings:undefined};
  const data=validateData(JSON.parse(JSON.stringify(old)));
  assert.equal(data.version,3);assert.equal(JSON.stringify(data.earnings),"[]");
  data.earnings.push({id:"gig",title:"Design gig",due:"2026-10-31",cents:120000,kind:"gig"});
  data.goals["2026-10"]={budget:70000,savings:50000};
  assert.equal(totals(data.entries,"2026-10").income,0);
  assert.equal(incomePlan(data,"2026-10").forecast,50000);
  const paid=receiveEarning(data,"gig",20000,"2026-10-24","payment1","2026-10-24");
  assert.equal(receivedFor(paid,"gig"),20000);
  assert.equal(incomePlan(paid,"2026-10").outstanding,100000);
  assert.equal(incomePlan(paid,"2026-10").projectedIncome,120000);
  assert.equal(totals(paid.entries,"2026-10").income,20000);
  assert.deepEqual(validateData(JSON.parse(JSON.stringify(paid))),paid);
  assert.throws(()=>receiveEarning(paid,"gig",100001,"2026-10-24","p2","2026-10-24"));
  assert.throws(()=>receiveEarning(paid,"gig",1,"2026-10-24","payment1","2026-10-24"));
  assert.throws(()=>receiveEarning(paid,"gig",1,"2026-10-25","p2","2026-10-24"));
  assert.throws(()=>receiveEarning(paid,"gig",0,"2026-10-24","p2","2026-10-24"));
  const done=receiveEarning(paid,"gig",100000,"2026-11-01","p2","2026-11-01");
  assert.equal(incomePlan(done,"2026-10").outstanding,0);
  assert.equal(totals(done.entries,"2026-11").income,100000);
  assert.equal(incomePlan(done,"2026-11").projectedIncome,100000);
  assert.throws(()=>receiveEarning(done,"gig",1,"2026-11-01","p3","2026-11-01"));
  assert.throws(()=>validateData({...paid,earnings:[{...paid.earnings[0],cents:19999}]}));
  assert.throws(()=>validateData({...paid,earnings:[]}));
  assert.throws(()=>validateData({...data,earnings:[{...data.earnings[0],due:"2026-02-30"}]}));
  const corrected={...paid,entries:[]};
  assert.equal(incomePlan(corrected,"2026-10").outstanding,120000);
});

test("weekly plans, overspending, and cross-month payments produce conservative forecasts", async()=>{
  const {incomePlan,receiveEarning}=await import("../lib/model.ts");
  let d=emptyData();d.goals["2026-10"]={budget:150000,savings:50000};
  d.earnings=[1,8,15,22].map(day=>({id:String(day),title:"Weekly pay",due:`2026-10-${String(day).padStart(2,"0")}`,cents:50000,kind:"planned" as const}));
  d=receiveEarning(d,"1",50000,"2026-10-01","p1","2026-10-24");
  d.entries.push({id:"lunch",type:"expense",cents:15000,date:"2026-10-01",note:"",category:"Food"});
  assert.equal(totals(d.entries,"2026-10").net,35000);
  assert.equal(incomePlan(d,"2026-10").forecast,50000);
  d.entries[1].cents=170000;
  assert.equal(incomePlan(d,"2026-10").forecast,30000);
  assert.equal(incomePlan(d,"2026-10").shortfall,20000);
  d=receiveEarning(d,"8",10000,"2026-09-30","early","2026-10-24");
  assert.equal(incomePlan(d,"2026-10").projectedIncome,190000);
});

test("voice commands create review drafts, handle dates and leave ambiguous amounts blank", async()=>{
  const {parseVoice}=await import("../lib/voice.ts");
  const expense=parseVoice("Add an expense of 20 for lunch","2026-10-24");
  assert.equal(expense.kind,"expense");assert.equal(expense.amount,"20");assert.equal(expense.title,"lunch");
  const future=parseVoice("Expected income two hundred for a gig at the end of the month","2026-10-24");
  assert.equal(future.kind,"earning");assert.equal(future.amount,"200");assert.equal(future.date,"2026-10-31");
  assert.equal(parseVoice("received 1,200.50 from salary today","2026-10-24").amount,"1200.50");
  assert.equal(parseVoice("spent 20 or 30 for lunch","2026-10-24").amount,"");
  assert.equal(parseVoice("spent minus 20 for lunch","2026-10-24").amount,"");
  assert.equal(parseVoice("spent twenty point five for lunch","2026-10-24").amount,"");
  assert.equal(parseVoice("expected income 200 for gig","2026-10-24").date,"");
  assert.equal(parseVoice("remind me to pay rent tomorrow at 9 am","2026-10-24").due,"2026-10-25T09:00");
  assert.equal(parseVoice("add a task buy milk","2026-10-24").title,"buy milk");
  assert.throws(()=>parseVoice("delete all my records","2026-10-24"));
});

test("natural commands route food, received money and reminders to the correct records", async()=>{
  const {parseVoice,applyVoice}=await import("../lib/voice.ts");
  const data=emptyData();data.currency="USD";
  const today="2026-10-27";
  for(const text of ["I spent $20 TODAY ON food","I spend 20 dollars today on food","spent twenty on food today"]) {
    const draft=parseVoice(text,today);const result=applyVoice(data,draft,"food",today);
    assert.equal(result.entries.length,1);assert.equal(result.entries[0].cents,2000);
    assert.equal(result.entries[0].category,"Food");assert.equal(result.entries[0].date,today);
    assert.equal(result.entries[0].note.toLowerCase(),"food");assert.equal(result.entries[0].type,"expense");
    assert.equal(data.entries.length,0);
  }
  const income=applyVoice(data,parseVoice("I received 500 today from salary",today),"pay",today);
  assert.equal(income.entries[0].type,"income");assert.equal(income.entries[0].category,"Salary");
  for(const text of ["remind me tomorrow at 9 am to call Sam","remind me to call Sam tomorrow at 9 am"]) {
    const draft=parseVoice(text,today);assert.equal(draft.title,"call Sam");assert.equal(draft.due,"2026-10-28T09:00");
    const saved=applyVoice(data,draft,"call",today,new Date(today+"T12:00:00").getTime());
    assert.equal(saved.reminders[0].title,"call Sam");assert.equal(new Date(saved.reminders[0].due).getHours(),9);
  }
  const incomplete=parseVoice("remind me tomorrow to call Sam",today);
  assert.equal(incomplete.title,"call Sam");assert.equal(incomplete.date,"2026-10-28");
  assert.throws(()=>applyVoice(data,incomplete,"call",today),/What time/);
});

test("automatic saving rejects ambiguous amounts, dates, currency mismatch and negations",async()=>{
  const {parseVoice,applyVoice}=await import("../lib/voice.ts");
  const data=emptyData();const today="2026-10-27";
  assert.throws(()=>applyVoice(data,parseVoice("spent $20 on food",today),"x",today),/USD.*SAR/);
  for(const text of ["spent 20 or 30 on food", "spent minus 20 on food", "spent twenty point five on food"]) assert.throws(()=>applyVoice(data,parseVoice(text,today),"x",today));
  for(const text of ["don't add an expense of 20 for lunch", "I did not spend 20 on food", "what did I spend 20 on", "spent 20 on food last Friday"]) assert.throws(()=>parseVoice(text,today));
  assert.throws(()=>applyVoice(data,parseVoice("spent 20 tomorrow on food",today),"x",today),/future/);
  assert.equal(data.entries.length,0);assert.equal(data.reminders.length,0);
});

test("voice receipt links a uniquely named future earning without double counting",async()=>{
  const {parseVoice,applyVoice}=await import("../lib/voice.ts");
  const {incomePlan}=await import("../lib/model.ts");
  const data=emptyData();data.earnings=[{id:"gig",title:"design gig",due:"2026-10-31",kind:"gig",cents:120000}];
  const result=applyVoice(data,parseVoice("received 200 from design gig today","2026-10-27"),"payment","2026-10-27");
  assert.equal(result.entries[0].earningId,"gig");assert.equal(incomePlan(result,"2026-10").outstanding,100000);
  assert.equal(totals(result.entries,"2026-10").income,20000);
});

test("salary and daily spending commands support simple everyday wording",async()=>{
  const {parseVoice,applyVoice}=await import("../lib/voice.ts");
  const today="2026-10-31";const data=emptyData();data.currency="USD";
  for(const text of ["My salary is 5000 today","Today I get my salary 5000","Salary comes in 5000", "I received my salary of five thousand today"]){
    const draft=parseVoice(text,today);assert.equal(draft.kind,"income");assert.equal(draft.title,"Salary");assert.equal(draft.category,"Salary");assert.equal(draft.amount,"5000");
    const saved=applyVoice(data,draft,"salary",today);assert.equal(saved.entries[0].cents,500000);
  }
  const expense=parseVoice("I take out 20 today for food",today);assert.equal(expense.kind,"expense");assert.equal(expense.category,"Food");assert.equal(expense.amount,"20");
  assert.equal(parseVoice("I spent 20 from my salary today",today).kind,"expense");
  const salary=applyVoice(data,parseVoice("My salary is 5000 today",today),"salary",today);
  const spent=applyVoice(salary,parseVoice("I spent 1200 on food today",today),"food",today);
  spent.goals["2026-10"]={budget:0,savings:100000};
  assert.equal(totals(spent.entries,"2026-10").net,380000);
  assert.equal(totals(spent.entries,"2026-10").net-spent.goals["2026-10"].savings,280000);
  assert.equal(totals(spent.entries,"2026-11").income,0);
});

test("dated savings target spans months, expenses reduce progress and unpaid earnings stay out",async()=>{
  const {savingsProgress}=await import("../lib/model.ts");
  const data=emptyData();data.savingsTarget={amount:4000000,opening:1000000,startDate:"2026-10-01",deadline:"2027-02",currency:"SAR"};
  data.entries=[
    {id:"old",date:"2026-09-30",type:"income",cents:999999,note:"already included in opening",category:"Salary"},
    {id:"salary",date:"2026-10-01",type:"income",cents:500000,note:"salary",category:"Salary"},
    {id:"food",date:"2026-10-30",type:"expense",cents:100000,note:"food",category:"Food"},
    {id:"next-pay",date:"2026-11-05",type:"income",cents:500000,note:"salary",category:"Salary"},
    {id:"future",date:"2026-11-20",type:"income",cents:900000,note:"future date",category:"Salary"}];
  data.earnings=[{id:"unpaid",title:"unpaid gig",due:"2026-11-30",cents:200000,kind:"gig"}];
  let p=savingsProgress(validateData(data),"2026-11-05")!;
  assert.equal(p.saved,1900000);assert.equal(p.remaining,2100000);assert.equal(p.percent,47.5);assert.equal(p.months,4);assert.equal(p.monthlyNeeded,525000);
  data.entries.push({id:"withdrawal",date:"2026-11-05",type:"expense",cents:2000,note:"food",category:"Food"});
  p=savingsProgress(data,"2026-11-05")!;assert.equal(p.saved,1898000);assert.equal(p.remaining,2102000);
  data.entries.pop();assert.equal(savingsProgress(data,"2026-11-05")!.saved,1900000);
  data.currency="USD";assert.equal(savingsProgress(data,"2026-11-05")!.currencyMatches,false);
});

test("savings target survives backup and legacy migration; edge cases are explicit",async()=>{
  const {savingsProgress}=await import("../lib/model.ts");
  const data=emptyData();assert.equal(savingsProgress(validateData(data)),null);
  data.savingsTarget={amount:4000000,opening:4000000,startDate:"2026-11-01",deadline:"2026-11",currency:"SAR"};
  const restored=validateData(JSON.parse(JSON.stringify(data)));assert.deepEqual(restored.savingsTarget,data.savingsTarget);
  assert.equal(savingsProgress(restored,"2026-11-05")!.reached,true);
  data.savingsTarget.opening=0;
  data.entries=[{id:"negative",date:"2026-11-05",type:"expense",cents:10000,note:"food",category:"Food"}];
  const p=savingsProgress(data,"2026-12-01")!;assert.equal(p.saved,-10000);assert.equal(p.percent,0);assert.equal(p.remaining,4010000);assert.equal(p.overdue,true);assert.equal(p.months,0);
  for(const goal of [{...data.savingsTarget,amount:0},{...data.savingsTarget,opening:-1},{...data.savingsTarget,deadline:"2026-13"},{...data.savingsTarget,deadline:"2026-10"},{...data.savingsTarget,startDate:"2026-02-30"}])assert.throws(()=>validateData({...data,savingsTarget:goal}),/target/);
});


test("Whisper punctuation keeps reminder time and money amount intact",async()=>{
 const {parseVoice}=await import("../lib/voice.ts");
 assert.equal(parseVoice("Remind me tomorrow at 9 a.m. to call Sam.","2026-11-05").due,"2026-11-06T09:00");
 const expense=parseVoice("I spent twenty riyals on food today.","2026-11-05");assert.equal(expense.amount,"20");assert.equal(expense.currency,"SAR");assert.equal(expense.category,"Food");
});

test("named places and nonfinancial voice commands create the right records",async()=>{
 const {parseVoice,applyVoice}=await import("../lib/voice.ts");
 const data=emptyData();const day="2026-11-09";
 const place=applyVoice(data,parseVoice("save place Work at Kingdom Centre Riyadh",day),"work",day);
 assert.equal(place.places[0].title,"Work");assert.equal(place.places[0].address,"Kingdom Centre Riyadh");
 const task=applyVoice(place,parseVoice("add a task buy oranges",day),"task",day);
 assert.equal(task.tasks[0].title,"buy oranges");assert.equal(task.tasks[0].list,"Personal");assert.equal(task.entries.length,0);
 assert.throws(()=>applyVoice(task,parseVoice("add a task buy oranges",day),"task",day),/duplicate/);
});


test("spoken reminder follow-up accepts Whisper punctuation and spoken hours",async()=>{
 const {parseVoice,reviewVoice}=await import("../lib/voice.ts");
 const pending=parseVoice("remind me tomorrow to call Ada","2026-11-09");
 for(const words of ["At 9 a.m.","at nine AM","9 AM","at 9am."]) {
  const result=reviewVoice(words,"2026-11-09",pending);assert.equal(result.due,"2026-11-10T09:00");assert.equal(result.title,"call Ada");
 }
 assert.equal(reviewVoice("at nine PM","2026-11-09",pending).due,"2026-11-10T21:00");
 assert.equal(reviewVoice("spent 20 on food today","2026-11-09",pending).kind,"expense");
});


test("uncertain number homophones never become a partial financial amount",async()=>{
 const {parseVoice,applyVoice}=await import("../lib/voice.ts");
 for(const phrase of ["to hundred","too thousand","for hundred"]) {
  const draft=parseVoice(`expected income ${phrase} for design work at the end of the month`,"2026-11-09");
  assert.equal(draft.amount,"");assert.throws(()=>applyVoice(emptyData(),draft,"unclear","2026-11-09"),/How much/);
  draft.amount="200";assert.equal(applyVoice(emptyData(),draft,"corrected","2026-11-09").earnings[0].cents,20000);
 }
 assert.equal(parseVoice("expected income two hundred for design work at the end of the month","2026-11-09").amount,"200");
});
