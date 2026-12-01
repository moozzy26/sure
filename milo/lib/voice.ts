import { localDay, cents, validDay, validateData, receiveEarning } from "./model.ts";
import type { Data } from "./model.ts";
export type VoiceDraft = { kind: "expense" | "income" | "earning" | "task" | "reminder" | "place"; title: string; amount: string; date: string; due: string; address: string; category: string; currency: string };
export function normalizeVoiceText(text: string) {
  const hours:Record<string,number>={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
  return text.trim().replace(/\b([ap])\s*\.?\s*m\b\.?/gi,"$1m")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(am|pm)\b/gi,(_,hour,period)=>`${hours[hour.toLowerCase()]} ${period}`)
    .replace(/\b(?:tommorow|tommorrow|tomorow|tommor)\b/gi,"tomorrow");
}
export function reviewVoice(text: string, today: string, pending: VoiceDraft|null = null): VoiceDraft {
  const value=normalizeVoiceText(text);
  const timeReply=pending?.kind==="reminder"&&!pending.due&&/^(?:(?:tomorrow|today|\d{4}-\d{2}-\d{2})\s+)?(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)[.!]?$/i.test(value);
  return timeReply ? parseVoice(`remind me to ${pending.title} ${/tomorrow|today|\d{4}-\d{2}-\d{2}/i.test(value)?"":pending.date} ${/\bat\b/i.test(value)?value.replace(/[.!?]+$/,""):"at "+value.replace(/[.!?]+$/,"")}`,today) : parseVoice(value,today);
}
export function parseVoice(text: string, today = localDay()): VoiceDraft {
  const raw=normalizeVoiceText(text);
  const s = raw.toLowerCase();
  if (/\b(don[’']?t|do not|didn[’']?t|did not|cancel|delete|remove|not spent|not paid)\b/i.test(s) || /^(?:what|how|why|did|have|should|would)\b/i.test(s)) throw new Error("No change made. Tell me one thing to add, such as ‘I spent 20 on food today’.");
  if (/\b(?:last|next)\s+(?:week|month|year)|\b(?:last)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\bin\s+\d+\s+(?:minutes?|hours?|days?|weeks?|months?|years?)\b|\b\d+\s+(?:minutes?|hours?|days?|weeks?|months?|years?)\s+ago\b/i.test(s)) throw new Error("Please use today, yesterday, tomorrow, a weekday, or a date like 2026-10-31.");
  const draft: VoiceDraft = {kind:"expense",title:"",amount:"",date:today,due:"",address:"",category:"Other",currency:""};
  if (/\b(remind|reminder)\b/.test(s)) draft.kind="reminder";
  else if (/\b(task|to-do|todo)\b/.test(s)) draft.kind="task";
  else if (/\b(place|address)\b/.test(s)) draft.kind="place";
  else if (/\b(future|expect|expected|unpaid|owed|will get|will receive|will be paid)\b/.test(s)) draft.kind="earning";
  else if (/\b(spent|spend|expense|bought|money out|take out|took out)\b/.test(s)) draft.kind="expense";
  else if (/\b(income|received|got paid|got|money in|earned|receive|get paid|salary|wages|paycheck)\b/.test(s)) draft.kind="income";
  else if (!/\b(spent|spend|expense|paid|bought)\b/.test(s)) throw new Error("Try ‘add an expense of 20 for lunch’, ‘expected income 200 for a gig at the end of the month’, or ‘add a task buy milk’.");
  if (draft.kind === "place") {
    const place=raw.replace(/^(?:add|save)\s+(?:a\s+)?(?:place|address)\s*/i,"");
    const named=place.match(/^(.+?)\s+at\s+(.+)$/i);
    draft.title=named?named[1].trim():place;draft.address=named?named[2].trim():place;return draft;
  }
  if (draft.kind === "task") {draft.title=raw.replace(/^(?:add\s+)?(?:a\s+)?(?:task|to-do|todo)\s*/i,"");return draft;}
  let date = "";
  const explicit = s.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (explicit) date=explicit[1];
  else if (/\bend of (?:the |this )?month\b/.test(s)) { const d=new Date(today+"T12:00:00");date=localDay(new Date(d.getFullYear(),d.getMonth()+1,0)); }
  else if (/\b(tomorrow|yesterday|today)\b/.test(s)) {const d=new Date(today+"T12:00:00");d.setDate(d.getDate()+(/tomorrow/.test(s)?1:/yesterday/.test(s)?-1:0));date=localDay(d);}
  const weekday=s.match(/\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (!date && weekday) {const d=new Date(today+"T12:00:00"); const offset=(["sunday","monday","tuesday","wednesday","thursday","friday","saturday"].indexOf(weekday[2])-d.getDay()+7)%7; d.setDate(d.getDate()+(offset||7));date=localDay(d);}
  if (draft.kind === "reminder") {
    draft.date=date;
    draft.title=raw.replace(/^(?:add\s+(?:a\s+)?reminder|remind me)(?:\s+to\b)?\s*/i,"");
    draft.title=draft.title.replace(/\b(?:today|tomorrow|yesterday|(?:next\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|\d{4}-\d{2}-\d{2})\b/gi,"").replace(/\bat \d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi,"").replace(/\s+/g," ").trim().replace(/^to\s+/i,"").trim();
    const time=s.match(/\bat (\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
    if(date && time && +time[1]>=1 && +time[1]<=12 && +(time[2]||0)<60) draft.due=`${date}T${String(+time[1]%12+(time[3]==="pm"?12:0)).padStart(2,"0")}:${time[2]||"00"}`;
    return draft;
  }
  draft.date=draft.kind==="earning" ? date : date || today;
  // Parse one amount only. Additional numbers, ranges and unsupported phrasing
  // stay blank for review instead of silently selecting a financial value.
  let financial=s.replace(/\b\d{4}-\d{2}-\d{2}\b/g,"").replace(/\b(?:today|tomorrow|yesterday)\b/g,"");
  const words:Record<string,number>={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
  financial=financial.replace(/\b(?:(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)(?:[ -]+(?:and[ -]+)?)?)+\b/g, phrase=>{
    let total=0,part=0;for(const w of phrase.trim().split(/[ -]+/)){if(w==='and')continue;if(w==='hundred')part=(part||1)*100;else if(w==='thousand'){total+=(part||1)*1000;part=0;}else part+=words[w]||0;}return String(total+part)+" ";
  });
  const amounts=financial.match(/\b\d+(?:,\d{3})*(?:\.\d+)?\b/g)||[];
  if(amounts.length===1 && !/\b(?:to|too|for)\s+(?:hundred|thousand)\b/i.test(raw) && !/\b(?:point|minus|negative|between)\b|\d\s*[-–]\s*\d|[-−]\d/.test(financial)) draft.amount=amounts[0].replaceAll(",","");
  const note=raw.match(/\b(?:for|from|on)\s+(.+)/i);
  draft.title=note ? note[1].replace(/\s+(?:at\s+)?(?:the\s+)?end of (?:the |this )?month.*$/i,"").replace(/\s+(?:today|tomorrow|yesterday|\d{4}-\d{2}-\d{2})\b.*$/i,"").trim() : "";
  if (/^(?:today|yesterday|tomorrow|\d{4}-\d{2}-\d{2})$/i.test(draft.title)) draft.title="";
  if (!draft.title) {
    const category=categoryFor(raw);
    draft.title=category!=="Other"?category:draft.kind==="income"?"Income":draft.kind==="expense"?"Expense":"Future earning";
  }
  draft.category=categoryFor(draft.title);
  if (/\$|\b(?:usd|dollars?)\b/i.test(raw)) draft.currency="USD";
  else if (/€|\b(?:eur|euros?)\b/i.test(raw)) draft.currency="EUR";
  else if (/£|\b(?:gbp|pounds?)\b/i.test(raw)) draft.currency="GBP";
  else if (/\b(?:sar|riyals?)\b/i.test(raw)) draft.currency="SAR";
  return draft;
}

export function categoryFor(title: string) {
  const categories: [string, RegExp][] = [
    ["Food", /\b(food|lunch|dinner|breakfast|coffee|groceries|restaurant|snack)\b/i],
    ["Transport", /\b(taxi|uber|bus|train|fuel|petrol|transport|parking)\b/i],
    ["Home", /\b(rent|electricity|water|internet|home|bill)\b/i],
    ["Health", /\b(medicine|doctor|pharmacy|health|dentist)\b/i],
    ["Shopping", /\b(shopping|clothes|shoes)\b/i],
    ["Salary", /\b(salary|wages|paycheck)\b/i],
    ["Freelance", /\b(gig|freelance|client)\b/i],
    ["Gift", /\b(gift)\b/i],
  ];
  return categories.find(([,pattern])=>pattern.test(title))?.[0] || "Other";
}

// A single validated action is shared by reviewed speech and typed commands.
export function applyVoice(data: Data, draft: VoiceDraft, id: string, today=localDay(), now=Date.now()): Data {
  const title=draft.title.trim();
  if (!title) throw new Error("What was this for? Add a short name below.");
  if (["expense","income","earning"].includes(draft.kind)) {
    if (draft.currency && draft.currency !== data.currency) throw new Error(`You said ${draft.currency}, but your money is in ${data.currency}. Enter the amount in ${data.currency} below; Milo does not convert currencies.`);
    if (!draft.amount) throw new Error("How much? Enter one amount below.");
    const amount=cents(draft.amount);
    if (!amount) throw new Error("Enter an amount greater than zero.");
    if (!validDay(draft.date)) throw new Error("When is this payment expected? Choose a date below.");
    if (draft.kind==="earning") return validateData({...data,earnings:[...data.earnings,{id,title,cents:amount,due:draft.date,kind:"gig"}]});
    if (draft.date>today) throw new Error("This date is in the future. Choose Future earning for money you have not received.");
    const matching=data.earnings.filter(e=>e.title.trim().toLowerCase()===title.toLowerCase());
    if (draft.kind==="income" && matching.length===1) return receiveEarning(data,matching[0].id,amount,draft.date,id,today);
    if (draft.kind==="income" && matching.length>1) throw new Error("Several earnings have that name. Use Record payment in Incoming to choose the right one.");
    return validateData({...data,entries:[...data.entries,{id,type:draft.kind as "income"|"expense",cents:amount,date:draft.date,note:title,category:draft.category}]});
  }
  if (draft.kind==="task") return validateData({...data,tasks:[...data.tasks,{id,title,list:"Personal",done:false}]});
  if (draft.kind==="place") {
    if (!draft.address.trim()) throw new Error("What is the address?");
    return validateData({...data,places:[...data.places,{id,title,address:draft.address.trim(),note:""}]});
  }
  const due=new Date(draft.due);
  if (!draft.due) throw new Error(draft.date ? "What time? Say ‘at 9 am’ or choose the date and time below." : "What day and time? Say ‘tomorrow at 9 am’ or choose below.");
  if (!Number.isFinite(due.getTime()) || due.getTime()<=now) throw new Error("Choose a future reminder date and time.");
  return validateData({...data,reminders:[...data.reminders,{id,title,due:due.toISOString(),done:false}]});
}
