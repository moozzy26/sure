export type Reminder = {
  id: string;
  title: string;
  due: string;
  done: boolean;
  legacyLabel?: string;
  notified?: boolean;
};
export type Task = { id: string; title: string; list: string; done: boolean };
export type Place = {
  id: string;
  title: string;
  address: string;
  note: string;
};
export type Entry = {
  id: string;
  date: string;
  type: "income" | "expense";
  cents: number;
  note: string;
  category: string;
  earningId?: string;
};
export type Earning = { id: string; title: string; due: string; cents: number; kind: "planned" | "gig" };
export type Goal = { budget: number; savings: number };
export type SavingsTarget = { amount: number; deadline: string; startDate: string; opening: number; currency: string };
export type Data = {
  version: 3;
  savingsTarget?: SavingsTarget;
  reminders: Reminder[];
  tasks: Task[];
  places: Place[];
  entries: Entry[];
  goals: Record<string, Goal>;
  earnings: Earning[];
  currency: string;
};
export const emptyData = (): Data => ({
  version: 3,
  earnings: [],
  reminders: [],
  tasks: [],
  places: [],
  entries: [],
  goals: {},
  currency: "SAR",
});
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function cents(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value))
    throw new Error("Enter an amount with up to two decimal places.");
  const n = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(n) || n > 1e12)
    throw new Error("Amount is too large.");
  return n;
}
export function totals(entries: Entry[], month: string) {
  const selected = entries.filter((e) => e.date.startsWith(month + "-"));
  const income = selected
    .filter((e) => e.type === "income")
    .reduce((s, e) => s + e.cents, 0);
  const expense = selected
    .filter((e) => e.type === "expense")
    .reduce((s, e) => s + e.cents, 0);
  return { income, expense, net: income - expense };
}
export function mapsLink(address: string, directions = false) {
  return `https://www.google.com/maps/${directions ? "dir" : "search"}/?api=1&${directions ? "destination" : "query"}=${encodeURIComponent(address)}`;
}
export function migrateLegacy(raw: string | null): Data {
  const data = emptyData();
  if (!raw) return data;
  const old = JSON.parse(raw);
  if (!Array.isArray(old))
    throw new Error("Saved reminders could not be read.");
  data.reminders = old.map((r) => {
    if (typeof r.title !== "string")
      throw new Error("Saved reminder is invalid.");
    return {
      id: String(r.id),
      title: r.title,
      due: "",
      done: !!r.done,
      legacyLabel: typeof r.when === "string" ? r.when : undefined,
    };
  });
  return data;
}
export function validateData(raw: unknown): Data {
  const source = raw as Data & { version: number };
  const d = source && Number(source.version) === 2
    ? { ...source, version: 3 as const, earnings: [] }
    : source;
  const text = (v: unknown) => typeof v === "string" && v.length <= 10000;
  const money = (v: unknown) =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 1e12;
  const array = (v: unknown) => Array.isArray(v) && v.length <= 10000;
  if (
    !d ||
    d.version !== 3 ||
    !array(d.reminders) ||
    !array(d.tasks) ||
    !array(d.places) ||
    !array(d.entries) ||
    !array(d.earnings) ||
    !d.goals ||
    typeof d.goals !== "object" ||
    Array.isArray(d.goals) ||
    !["SAR", "USD", "EUR", "GBP", "AED", "EGP", "INR", "CAD"].includes(d.currency)
  )
    throw new Error("This is not a valid Milo backup.");
  if (
    !d.reminders.every(
      (r) =>
        text(r.id) &&
        text(r.title) &&
        text(r.due) &&
        (r.due === "" || Number.isFinite(Date.parse(r.due))) &&
        typeof r.done === "boolean",
    ) ||
    !d.tasks.every(
      (t) =>
        text(t.id) &&
        text(t.title) &&
        text(t.list) &&
        typeof t.done === "boolean",
    ) ||
    !d.places.every(
      (p) => text(p.id) && text(p.title) && text(p.address) && text(p.note),
    ) ||
    !d.entries.every(
      (e) =>
        text(e.id) &&
        /^\d{4}-\d{2}-\d{2}$/.test(e.date) &&
        localDay(new Date(e.date + "T12:00:00")) === e.date &&
        ["income", "expense"].includes(e.type) &&
        money(e.cents) &&
        e.cents > 0 &&
        text(e.note) &&
        text(e.category),
    ) ||
    !Object.entries(d.goals).every(
      ([m, g]) =>
        /^\d{4}-(0[1-9]|1[0-2])$/.test(m) &&
        g &&
        money(g.budget) &&
        money(g.savings),
    )
  )
    throw new Error("The backup contains invalid records.");
  if (!d.earnings.every((e) => e && text(e.id) && e.id.length > 0 && text(e.title) && e.title.trim().length > 0 && validDay(e.due) && money(e.cents) && e.cents > 0 && ["planned", "gig"].includes(e.kind)))
    throw new Error("The backup contains invalid future earnings.");
  if (d.savingsTarget !== undefined) {
    const g = d.savingsTarget;
    if (!g || !money(g.amount) || g.amount <= 0 || !money(g.opening) || !validDay(g.startDate) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(g.deadline) || g.deadline < g.startDate.slice(0,7) || !["SAR","USD","EUR","GBP","AED","EGP","INR","CAD"].includes(g.currency))
      throw new Error("The savings target is invalid.");
  }
  for (const e of d.entries) {
    if (e.earningId !== undefined && (typeof e.earningId !== "string" || e.type !== "income" || !d.earnings.some((p) => p.id === e.earningId)))
      throw new Error("A payment has no matching future earning.");
  }
  for (const e of d.earnings) {
    if (receivedFor(d, e.id) > e.cents) throw new Error("Payments cannot exceed the expected earning.");
  }
  for (const items of [d.reminders, d.tasks, d.places, d.entries, d.earnings])
    if (new Set(items.map((i) => i.id)).size !== items.length)
      throw new Error("The backup has duplicate records.");
  return d;
}

// Follow the local day only for a new entry still using yesterday's default.
// Editing old entries or intentionally viewing an earlier month must stay put.
export function advanceEntryDate(
  entry: { id: string; date: string },
  previousDay: string,
  nextDay: string,
) {
  return !entry.id && entry.date === previousDay ? nextDay : entry.date;
}
export function advanceViewedMonth(
  month: string,
  previousDay: string,
  nextDay: string,
) {
  return month === previousDay.slice(0, 7) ? nextDay.slice(0, 7) : month;
}

export function validDay(day: string) {
  return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && localDay(new Date(day + "T12:00:00")) === day;
}
export function receivedFor(data: Data, id: string) {
  return data.entries.filter(e => e.earningId === id).reduce((sum, e) => sum + e.cents, 0);
}
export function receiveEarning(data: Data, id: string, amount: number, date: string, entryId: string, today = localDay()): Data {
  const earning = data.earnings.find(e => e.id === id);
  if (!earning) throw new Error("This earning no longer exists.");
  if (data.entries.some(e => e.id === entryId)) throw new Error("This payment is already recorded.");
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > earning.cents - receivedFor(data, id))
    throw new Error("Enter a payment greater than zero and no more than the outstanding amount.");
  if (!validDay(date) || date > today) throw new Error("Choose today or an earlier payment date.");
  return validateData({ ...data, entries: [...data.entries, { id: entryId, type: "income", cents: amount, date, note: earning.title, category: earning.kind === "gig" ? "Freelance" : "Other", earningId: id }] });
}
export function incomePlan(data: Data, month: string) {
  const actual = totals(data.entries, month);
  const due = data.earnings.filter(e => e.due.startsWith(month + "-"));
  const expected = due.reduce((sum, e) => sum + e.cents, 0);
  const outstanding = due.reduce((sum, e) => sum + e.cents - receivedFor(data, e.id), 0);
  const allOutstanding = data.earnings.reduce((sum, e) => sum + e.cents - receivedFor(data, e.id), 0);
  const projectedIncome = actual.income + outstanding;
  const budget = data.goals[month]?.budget || 0;
  const forecast = projectedIncome - Math.max(budget, actual.expense);
  return { expected, outstanding, allOutstanding, projectedIncome, forecast, shortfall: Math.max(0, (data.goals[month]?.savings || 0) - forecast) };
}

// The opening balance is savings BEFORE startDate. Only received income and
// recorded expenses from startDate through today count; unpaid plans never do.
export function savingsProgress(data: Data, today = localDay()) {
  const goal = data.savingsTarget;
  if (!goal) return null;
  const net = data.entries.filter(e => e.date >= goal.startDate && e.date <= today)
    .reduce((sum,e) => sum + (e.type === "income" ? e.cents : -e.cents), 0);
  const saved = goal.opening + net;
  const remaining = Math.max(0, goal.amount - saved);
  const monthIndex = (m: string) => Number(m.slice(0,4))*12 + Number(m.slice(5,7))-1;
  const months = Math.max(0, monthIndex(goal.deadline)-monthIndex(today.slice(0,7))+1);
  return { saved, remaining, percent: Math.max(0, Math.min(100,saved/goal.amount*100)),
    months, monthlyNeeded: months ? Math.ceil(remaining/months) : remaining,
    reached: saved >= goal.amount, overdue: !months && remaining > 0,
    currencyMatches: data.currency === goal.currency };
}
