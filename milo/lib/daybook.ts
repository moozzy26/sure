import { parseVoice } from "./voice.ts";
import { cents, localDay } from "./model.ts";

export const areas = { farm: "Chicken farm", gig: "Private gigs", personal: "Personal" };
export const kinds = { income: "Received", expense: "Spent", receivable: "Customer owes me", payable: "I owe a supplier" };
export type Draft = { area: keyof typeof areas; kind: keyof typeof kinds; name: string; amount: string; settle?: string };
export type Row = { id: string; area: Draft["area"] | "other"; name: string; account: string; date: string; cents: number; href: string };
export type Book = {
  accounts: { id: string; name: string; currency: string }[];
  account: string;
  target: number;
  rows: Row[];
  credit: (Omit<Draft, "amount"> & { id: string; account: string; date: string; remaining: number })[];
};

export function voiceRows(text: string, date: string, currency?: string): Draft[] {
  const parts = text.split(/(?:[;\n]+|\b(?:and then|then)\b|(?:,|\band\b)\s*(?=(?:I )?(?:visited|earned|spent|paid|received|sold|bought|gig|farm)\b))/i);
  return parts.filter(part => part.trim()).map(part => {
    const name = part.trim().replace(/^[,. ]+|[,. ]+$/g, "");
    const area = /\b(farm|feed|chickens?|eggs?|poultry)\b/i.test(name) ? "farm" :
      /\b(visit(?:ed)?|gig|client|lesson|tutoring)\b/i.test(name) ? "gig" : "personal";
    const outgoing = /\b(spent|bought|expense|paid for|I paid|we paid|purchased)\b|^paid\b/i.test(name);
    const onCredit = /\b(on credit|unpaid)\b/i.test(name);
    const payable = /\b(I owe|we owe|payable)\b/i.test(name) || (outgoing && onCredit);
    const incoming = /\b(owes|owed|earned|sold|received|visited|gig|paid|collected)\b/i.test(name);
    if (!outgoing && !incoming && !payable) throw new Error("Say who paid, what you spent, or who owes money. You can also add a row.");
    const kind = payable ? "payable" : onCredit || /\b(owes|owed)\b/i.test(name) ? "receivable" : outgoing ? "expense" : "income";
    const parsed = parseVoice((outgoing ? "spent " : "earned ") + name, localDay());
    const explicit = name.match(/\b(CAD|USD|EUR|GBP|SAR|AED|INR|EGP)\b/i)?.[1].toUpperCase();
    const spokenCurrency = explicit || (currency === "CAD" && /[$]|\bdollars?\b/i.test(name) ? "CAD" : parsed.currency);
    if (currency && spokenCurrency && spokenCurrency !== currency) throw new Error("Choose an account in " + spokenCurrency + " before reviewing.");
    if (/\b(today|yesterday|tomorrow|\w+day|\d{4}-\d\d-\d\d)\b/i.test(name) && parsed.date !== date)
      throw new Error("Select the spoken date before reviewing.");
    return { name, area, kind, amount: parsed.amount };
  });
}

export function totals(rows: Pick<Row, "cents">[]) {
  const income = rows.reduce((n, row) => n + Math.max(0, row.cents), 0);
  const expense = rows.reduce((n, row) => n + Math.max(0, -row.cents), 0);
  return { income, expense, net: income - expense };
}

export function draftTotals(rows: Draft[]) {
  return totals(rows.filter(r => r.settle || r.kind === "income" || r.kind === "expense").map(r => ({
    cents: cents(r.amount) * (r.kind === "expense" || r.kind === "payable" ? -1 : 1)
  })));
}
