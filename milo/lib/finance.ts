import { Capacitor, registerPlugin } from "@capacitor/core";
import { Preferences } from "./preferences";
import { inSure } from "./sure";
import { sureMiloUrl } from "./sure-link";

export const financeFeatures = [
  { id: "overview", title: "Overview & net worth", detail: "Your complete financial picture, cash flow and balances.", path: "/", icon: "bars" },
  { id: "accounts", title: "Accounts", detail: "Cash, banking, credit, loans, property and other assets.", path: "/accounts", icon: "dollar" },
  { id: "transactions", title: "Transactions", detail: "Search, categorize, split and manage your transactions.", path: "/transactions", icon: "list" },
  { id: "budgets", title: "Budgets", detail: "Plan spending by category and track your progress.", path: "/budgets", icon: "bars" },
  { id: "bills", title: "Bills & recurring payments", detail: "Upcoming obligations, payment history and recurring rules.", path: "/bills", icon: "bell" },
  { id: "goals", title: "Goals", detail: "Build saving plans and track contributions.", path: "/goals", icon: "check" },
  { id: "portfolio", title: "Investments & portfolio", detail: "Holdings, performance, trades and investment accounts.", path: "/portfolio", icon: "bars" },
  { id: "reports", title: "Reports", detail: "Explore spending, income and financial trends; export results.", path: "/reports", icon: "list" },
  { id: "imports", title: "Import data", detail: "Bring account and transaction files into your ledger.", path: "/imports", icon: "plus" },
  { id: "rules", title: "Rules & categories", detail: "Automate how incoming transactions are organized.", path: "/rules", icon: "check" },
  { id: "assistant", title: "Finance assistant", detail: "Ask about your finances using your configured AI provider.", path: "/chats", icon: "mic" },
  { id: "settings", title: "Connections & settings", detail: "Manage providers, preferences, security and exports.", path: "/settings/providers", icon: "more" },
] as const;
export type FinanceFeature = (typeof financeFeatures)[number];
const key = "milo-sure-server-v1";
const Finance = registerPlugin<{
  open(options: { server: string; path: string; title: string }): Promise<void>;
  configuration(): Promise<{ server: string }>;
  disconnect(): Promise<void>;
}>("MiloFinance");

export async function financeServer(): Promise<string> {
  if (inSure()) return window.location.origin;
  const saved = (await Preferences.get({ key })).value;
  if (saved !== null) return saved ? new URL(sureMiloUrl(saved)).origin : "";
  return Capacitor.isNativePlatform() ? (await Finance.configuration()).server : "";
}

export async function saveFinanceServer(value: string): Promise<string> {
  const server = new URL(sureMiloUrl(value)).origin;
  await Preferences.set({ key, value: server });
  return server;
}

export async function openFinance(server: string, feature: FinanceFeature): Promise<void> {
  const origin = new URL(sureMiloUrl(server)).origin;
  if (inSure()) { window.location.assign(origin + feature.path); return; }
  if (Capacitor.isNativePlatform()) await Finance.open({ server: origin, path: feature.path, title: feature.title });
  else window.location.assign(origin + feature.path);
}

export async function disconnectFinance(): Promise<void> {
  if (Capacitor.isNativePlatform()) await Finance.disconnect();
  await Preferences.set({ key, value: "" });
}
