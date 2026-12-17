"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  Data,
  Reminder,
  Task,
  Place,
  Entry,
  emptyData,
  localDay,
  cents,
  totals,
  mapsLink,
  validateData,
  advanceEntryDate,
  advanceViewedMonth,
} from "../lib/model";
import {
  native,
  loadData,
  saveData,
  syncReminders,
  enableNotifications,
  notificationStatus,
  exactAlarms,
  exportBackup,
  keepBeforeImport,
  exportBeforeImport,
} from "../lib/device";
import {browserMapsLink} from "../lib/map-links";
import PlaceButton from "./ui/Button";
import { phoneCoordinates, openMaps } from "../lib/maps";
import Icon from "./components/Icon";
import MoneyOverview from "./components/MoneyOverview";
import IncomePlan from "./components/IncomePlan";
import TraccarTracking from "./components/TraccarTracking";
import {Preferences} from "../lib/preferences";
import {inSure} from "../lib/sure";
import SureAccount from "./components/SureAccount";
import ServerConnection from "./components/ServerConnection";
import VoiceCommands from "./components/VoiceCommands";
type Tab = "home" | "reminders" | "tasks" | "places" | "money" | "settings";
const tabs: [Tab, string, string][] = [
  ["home", "home", "Home"],
  ["money", "bars", "Money"],
  ["reminders", "bell", "Reminders"],
  ["settings", "more", "More"],
];
const uid = () => crypto.randomUUID();
const toInput = (iso: string) => {
  const d = new Date(iso);
  return `${localDay(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
export default function App() {
  if (native() && !inSure() && new URLSearchParams(window.location.search).get("mode") !== "offline") return <ServerConnection />;
  return <Home />;
}

function Home() {
  const [data, setData] = useState<Data>(emptyData);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [tab, setTab] = useState<Tab>(() => { const section = new URLSearchParams(window.location.search).get("tab"); return ["home", "reminders", "tasks", "places", "money", "settings"].includes(section || "") ? section as Tab : "reminders"; });
  const [moneySection, setMoneySection] = useState<"overview"|"activity"|"incoming"|"goals">("overview");
  const [voiceOpen,setVoiceOpen]=useState(false);
  const [voiceSession,setVoiceSession]=useState(0);
  function openVoice(){setToast("");setError("");setVoiceSession(n=>n+1);setVoiceOpen(true);window.scrollTo(0,0);}
  const [isNative, setIsNative] = useState(false);
  const [notice, setNotice] = useState("");
  const [today, setToday] = useState("");
  const [now, setNow] = useState(0);
  const [month, setMonth] = useState("");
  const [filter, setFilter] = useState("active");
  const [undo, setUndo] = useState<Data | null>(null);
  const [reminder, setReminder] = useState({ id: "", title: "", due: "" });
  const [task, setTask] = useState({ id: "", title: "", list: "Personal" });
  const [list, setList] = useState("All");
  const [locating, setLocating] = useState(false);
  const [place, setPlace] = useState({
    id: "",
    title: "",
    address: "",
    note: "",
  });
  const [browserMaps,setBrowserMaps]=useState(false);
  useEffect(()=>{void Preferences.get({key:"milo-browser-maps"}).then(({value})=>setBrowserMaps(value==="true")).catch(()=>{});},[]);
  async function changeMapMode(value:boolean){try{await Preferences.set({key:"milo-browser-maps",value:String(value)});setBrowserMaps(value);}catch{setError("Could not save your map preference. Try again.");}}
  const [query, setQuery] = useState("");
  const [entry, setEntry] = useState({
    id: "",
    type: "expense",
    amount: "",
    date: "",
    note: "",
    category: "Everyday",
    earningId: "",
  });
  const [goalDraft, setGoal] = useState<{
    month: string;
    budget: string;
    savings: string;
  } | null>(null);
  const savedGoal = data.goals[month];
  const goal =
    goalDraft?.month === month
      ? goalDraft
      : {
          month,
          budget: savedGoal?.budget ? String(savedGoal.budget / 100) : "",
          savings: savedGoal?.savings ? String(savedGoal.savings / 100) : "",
        };
  const [restore, setRestore] = useState<Data | null>(null);
  const current = useRef(data);
  const locked = useRef(false);
  const syncing = useRef(Promise.resolve());
  const fileRef = useRef<HTMLInputElement>(null);
  const message = useCallback((s: string) => setToast(s), []);
  const schedule = useCallback((rs: Reminder[]) => {
    syncing.current = syncing.current
      .catch(() => {})
      .then(() => syncReminders(rs))
      .catch(() =>
        setNotice(
          "Your reminders are saved, but phone alerts could not be scheduled. Enable notifications in Settings and try again.",
        ),
      );
  }, []);
  useEffect(() => {
    let live = true;
    let previousDay = localDay();
    const refreshClock = () => {
      const instant = Date.now();
      const day = localDay(new Date(instant));
      setNow(instant);
      setToday(day);
      if (day !== previousDay) {
        const oldDay = previousDay;
        setEntry((e) => ({ ...e, date: advanceEntryDate(e, oldDay, day) }));
        setMonth((m) => advanceViewedMonth(m, oldDay, day));
        previousDay = day;
      }
    };
    loadData()
      .then((d) => {
        if (!live) return;
        const day = localDay();
        previousDay = day;
        setIsNative(native());
        setNow(Date.now());
        setToday(day);
        setMonth(day.slice(0, 7));
        setEntry((e) => ({ ...e, date: day }));
        current.current = d;
        setData(d);
        setReady(true);
        schedule(d.reminders);
      })
      .catch(() =>
        setError(
          "Milo could not read your saved data. Nothing has been overwritten. Reload to try again.",
        ),
      );
    const status = () =>
      notificationStatus()
        .then((s) => {
          if (live) setNotice(s);
        })
        .catch(() => {});
    status();
    const resume = () => {
      refreshClock();
      void status();
    };
    const timer = window.setInterval(refreshClock, 15000);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    if (!inSure() && !native() && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [schedule]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  const commit = useCallback(
    async (next: Data, text: string, reversible = false, beforeImport = false) => {
      if (locked.current || !ready) return false;
      locked.current = true;
      setBusy(true);
      try {
        if (beforeImport) await keepBeforeImport(current.current);
        await saveData(next);
        const old = current.current;
        current.current = next;
        setData(next);
        if (old.goals !== next.goals) setGoal(null);
        setError("");
        setUndo(reversible ? old : null);
        if (old.reminders !== next.reminders) schedule(next.reminders);
        message(text);
        return true;
      } catch (error) {
        setError(error instanceof Error ? error.message : "Could not save. Please try again.");
        return false;
      } finally {
        locked.current = false;
        setBusy(false);
      }
    },
    [ready, schedule, message],
  );
  useEffect(() => {
    if (!ready || isNative) return;
    const check = () => {
      const due = current.current.reminders.filter(
        (r) =>
          !r.done && !r.notified && r.due && Date.parse(r.due) <= Date.now(),
      );
      if (!due.length || locked.current) return;
      setToast(`Due now: ${due.map((r) => r.title).join(", ")}`);
      if ("Notification" in window && Notification.permission === "granted") {
        navigator.serviceWorker?.ready
          .then((sw) =>
            sw.showNotification("Milo reminder", {
              body: due.map((r) => r.title).join(", "),
            }),
          )
          .catch(() => {});
      }
      void commit(
        {
          ...current.current,
          reminders: current.current.reminders.map((r) =>
            due.some((d) => d.id === r.id) ? { ...r, notified: true } : r,
          ),
        },
        `Due now: ${due.map((r) => r.title).join(", ")}`,
      );
    };
    const timer = setInterval(check, 15000);
    const initial = setTimeout(check, 0);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [ready, isNative, commit]);
  const money = (n: number) =>
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: data.currency,
    }).format(n / 100);
  const summary = totals(data.entries, month);
  const g = data.goals[month] || { budget: 0, savings: 0 };
  const active = data.reminders.filter((r) => !r.done);
  const visible = data.reminders
    .filter((r) => filter === "all" || (filter === "done" ? r.done : !r.done))
    .sort(
      (a, b) =>
        (Date.parse(a.due) || Infinity) - (Date.parse(b.due) || Infinity),
    );
  const lists = Array.from(new Set(data.tasks.map((t) => t.list))).sort();
  async function addReminder(e: FormEvent) {
    e.preventDefault();
    if (!reminder.title.trim() || !reminder.due) return;
    const due = new Date(reminder.due);
    if (!Number.isFinite(due.getTime()) || due.getTime() <= Date.now()) {
      setError("Choose a future date and time for your reminder.");
      return;
    }
    const r: Reminder = {
      id: reminder.id || uid(),
      title: reminder.title.trim(),
      due: due.toISOString(),
      done: false,
      notified: false,
    };
    if (
      await commit(
        {
          ...data,
          reminders: [...data.reminders.filter((x) => x.id !== r.id), r],
        },
        "Reminder saved",
      )
    )
      setReminder({ id: "", title: "", due: "" });
  }
  async function addTask(e: FormEvent) {
    e.preventDefault();
    if (!task.title.trim() || !task.list.trim()) return;
    const t: Task = {
      ...task,
      id: task.id || uid(),
      title: task.title.trim(),
      list: task.list.trim(),
      done: task.id ? !!data.tasks.find((t) => t.id === task.id)?.done : false,
    };
    if (
      await commit(
        { ...data, tasks: [...data.tasks.filter((x) => x.id !== t.id), t] },
        "Task saved",
      )
    )
      setTask({ ...task, id: "", title: "" });
  }
  async function addPlace(e: FormEvent) {
    e.preventDefault();
    if (!place.title.trim() || !place.address.trim()) return;
    const p: Place = {
      ...place,
      id: place.id || uid(),
      title: place.title.trim(),
      address: place.address.trim(),
    };
    if (
      await commit(
        { ...data, places: [...data.places.filter((x) => x.id !== p.id), p] },
        "Place and directions saved",
      )
    )
      setPlace({ id: "", title: "", address: "", note: "" });
  }
  async function addEntry(e: FormEvent) {
    e.preventDefault();
    try {
      const amount = cents(entry.amount);
      if (!amount) throw new Error("Enter an amount greater than zero.");
      if (!entry.date || entry.date > today)
        throw new Error("Choose today or an earlier date.");
      const en: Entry = {
        earningId: entry.type === "income" && entry.earningId ? entry.earningId : undefined,
        id: entry.id || uid(),
        type: entry.type as Entry["type"],
        cents: amount,
        date: entry.date,
        note: entry.note.trim(),
        category: entry.category,
      };
      if (
        await commit(
          validateData({
            ...data,
            entries: [...data.entries.filter((x) => x.id !== en.id), en],
          }),
          "Money entry saved",
        )
      ) {
        setMonth(entry.date.slice(0, 7));
        setEntry({ ...entry, id: "", amount: "", note: "", earningId: "" });
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function editFocus(id: string) {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
    document.querySelector<HTMLInputElement>(`#${id} input`)?.focus();
  }
  async function notifications() {
    try {
      await enableNotifications();
      schedule(current.current.reminders);
      setNotice(await notificationStatus());
      message("Notifications enabled");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <main className={tab==="money"||voiceOpen?"moneyDesign":""}>
      <header className="topbar">
        <a className="brand" href="#top" onClick={()=>{setVoiceOpen(false);setTab("home");}}>Milo</a>
        <button className="profileButton" aria-label="Open settings" onClick={()=>{setVoiceOpen(false);setTab("settings");}}><Icon name="user"/></button>
      </header>
      <div className="appShell" id="top">
        <section className="hero" hidden={tab==="money"||voiceOpen}>
          <div className="eyebrow">✦ YOUR PERSONAL COMPANION</div>
          <h1>
            {tab === "money"
              ? "A little closer to your goal."
              : tab === "places"
                ? "Keep your places close."
                : tab === "tasks"
                  ? "One thing at a time."
                  : tab === "settings"
                    ? "Make yourself at home."
                    : "Make room for your day."}
          </h1>
          <p>
            {tab === "money"
              ? "Money in, money out. A clearer picture, every day."
              : tab === "places"
                ? "Save the places you love, and the way back."
                : tab === "tasks"
                  ? "Small steps. Less to carry in your head."
                  : tab === "settings"
                    ? "Your reminders, your lists, your day."
                    : `${active.length} open reminder${active.length === 1 ? "" : "s"}. Let’s remember what matters.`}
          </p>
        </section>
        <nav className="navigation" aria-label="Main navigation" hidden={voiceOpen}>
          {tabs.map(([id, icon, label]) => (
            <button
              key={id}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => {
                if (id === "money" && inSure()) { window.location.assign("/transactions"); return; }
                setTab(id);
                setVoiceOpen(false);
                if(id==="money")setMoneySection("overview");
                window.scrollTo(0,0);
                setError("");
              }}
            >
              <Icon name={icon}/>
              {inSure() && id === "money" ? "Finance" : label}
            </button>
          ))}
        </nav>
        {error && (
          <div className="banner error" role="alert">
            {error}
            <button onClick={() => setError("")} aria-label="Dismiss error">
              ×
            </button>
          </div>
        )}
        {undo && !voiceOpen && (
          <div className="banner">
            Last change saved. You can undo it.
            <button disabled={busy} onClick={() => commit(undo, "Restored")}>
              Undo
            </button>
          </div>
        )}
        {!ready ? (
          <div className="empty">
            {error
              ? "Saved data is protected. Reload Milo to try again."
              : "Opening your personal space…"}
          </div>
        ) : (
          <fieldset className="workspace" disabled={busy}>
            <VoiceCommands key={voiceSession} data={data} today={today} open={voiceOpen} onClose={()=>setVoiceOpen(false)} commit={commit} canUndo={!!undo} onUndo={()=>undo?commit(undo,"Entry undone"):Promise.resolve(false)} onSaved={draft=>{
              setVoiceOpen(false);setFilter("active");setList("All");window.scrollTo(0,0);
              if (["expense","income","earning"].includes(draft.kind)) {setTab("money");setMonth(draft.date.slice(0,7));setMoneySection(draft.kind==="earning"?"incoming":"overview");}
              else {if(draft.kind==="reminder")void enableNotifications().then(()=>{schedule(current.current.reminders);return notificationStatus();}).then(setNotice).catch(e=>setNotice((e as Error).message));setTab(draft.kind==="task"?"tasks":draft.kind==="place"?"places":"reminders");}
            }}/>
            <div hidden={voiceOpen}>
            {(tab!=="money"||moneySection!=="overview")&&<button className="secondary otherVoice" onClick={openVoice}><Icon name="mic"/>Add by voice</button>}
            {tab==="home"&&<section className="panel homeMenu"><h2>Your day, in one place</h2><button onClick={()=>setTab("reminders")}><Icon name="bell"/>Reminders · {active.length} open</button><button onClick={()=>setTab("tasks")}><Icon name="list"/>Lists · {data.tasks.filter(t=>!t.done).length} to do</button><button onClick={()=>setTab("places")}><Icon name="pin"/>Saved places · {data.places.length}</button><button onClick={()=>{if(inSure()){window.location.assign("/milo?tab=work");return;}setTab("money");setMoneySection("overview");}}><Icon name="bars"/>{inSure() ? "Farm & gigs" : "My money"}</button></section>}
            {tab === "reminders" && (
              <div className="contentGrid">
                <section className="panel" id="reminderForm">
                  <div className="panelHead">
                    <div>
                      <span className="sectionIcon lavender">＋</span>
                      <h2>
                        {reminder.id ? "Edit reminder" : "A little nudge"}
                      </h2>
                    </div>
                  </div>
                  <form className="form" onSubmit={addReminder}>
                    <label>
                      Remind me to
                      <input
                        required
                        maxLength={200}
                        value={reminder.title}
                        onChange={(e) =>
                          setReminder({ ...reminder, title: e.target.value })
                        }
                        placeholder="Call Mom, take medicine, pay a bill…"
                      />
                    </label>
                    <label>
                      Date and time
                      <input
                        required
                        type="datetime-local"
                        value={reminder.due}
                        onChange={(e) =>
                          setReminder({ ...reminder, due: e.target.value })
                        }
                      />
                    </label>
                    <button className="primary">
                      {reminder.id ? "Save changes" : "Add reminder"}
                    </button>
                    {reminder.id && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          setReminder({ id: "", title: "", due: "" })
                        }
                      >
                        Cancel edit
                      </button>
                    )}
                    <p className="hint">
                      Times use your device’s time zone. {notice}
                    </p>
                    <button
                      type="button"
                      className="textButton"
                      onClick={notifications}
                    >
                      Enable notifications
                    </button>
                    {isNative && (
                      <button
                        type="button"
                        className="textButton"
                        onClick={() =>
                          exactAlarms().catch(() =>
                            setError(
                              "Open Android Settings → Apps → Milo → Alarms & reminders.",
                            ),
                          )
                        }
                      >
                        Allow precise alarms
                      </button>
                    )}
                  </form>
                </section>
                <section className="panel">
                  <div className="panelHead">
                    <div>
                      <h2>Your reminders</h2>
                    </div>
                    <span className="count">{active.length} open</span>
                  </div>
                  <div className="filters">
                    {[
                      ["active", "Upcoming"],
                      ["done", "Completed"],
                      ["all", "All"],
                    ].map(([id, label]) => (
                      <button
                        key={id}
                        aria-pressed={filter === id}
                        onClick={() => setFilter(id)}
                      >
                        {inSure() && id === "money" ? "Notebook" : label}
                      </button>
                    ))}
                  </div>
                  <div className="records">
                    {visible.map((r) => (
                      <article
                        key={r.id}
                        className={`record ${r.done ? "done" : ""}`}
                      >
                        <button
                          className="check"
                          aria-label={`${r.done ? "Reopen" : "Complete"} ${r.title}`}
                          aria-pressed={r.done}
                          onClick={() =>
                            commit(
                              {
                                ...data,
                                reminders: data.reminders.map((x) =>
                                  x.id === r.id ? { ...x, done: !x.done } : x,
                                ),
                              },
                              r.done
                                ? "Reminder reopened"
                                : "Reminder completed",
                            )
                          }
                        >
                          {r.done ? "✓" : ""}
                        </button>
                        <div className="recordBody">
                          <h3>{r.title}</h3>
                          <p
                            className={
                              !r.done && r.due && Date.parse(r.due) < now
                                ? "overdue"
                                : ""
                            }
                          >
                            {r.due
                              ? `${!r.done && Date.parse(r.due) < now ? "Overdue · " : ""}${new Date(r.due).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`
                              : `${r.legacyLabel || "Saved reminder"} · Set a date to enable alerts`}
                          </p>
                          <div className="actions">
                            <button
                              onClick={() => {
                                setReminder({
                                  id: r.id,
                                  title: r.title,
                                  due: r.due ? toInput(r.due) : "",
                                });
                                editFocus("reminderForm");
                              }}
                            >
                              Edit
                            </button>
                            <button
                              onClick={() =>
                                commit(
                                  {
                                    ...data,
                                    reminders: data.reminders.filter(
                                      (x) => x.id !== r.id,
                                    ),
                                  },
                                  "Reminder removed",
                                  true,
                                )
                              }
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                    {!visible.length && (
                      <div className="empty">
                        <span>◷</span>
                        <h3>A little less on your mind.</h3>
                        <p>
                          {filter === "done"
                            ? "Completed reminders will appear here."
                            : "Add a reminder and it will stay here when you return."}
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}
            {tab === "tasks" && (
              <div className="contentGrid">
                <section className="panel" id="taskForm">
                  <div className="panelHead">
                    <h2>{task.id ? "Edit task" : "What needs doing?"}</h2>
                  </div>
                  <form className="form" onSubmit={addTask}>
                    <label>
                      Task
                      <input
                        required
                        maxLength={200}
                        placeholder="Pick up groceries"
                        value={task.title}
                        onChange={(e) =>
                          setTask({ ...task, title: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      List name
                      <input
                        required
                        maxLength={80}
                        list="listNames"
                        value={task.list}
                        onChange={(e) =>
                          setTask({ ...task, list: e.target.value })
                        }
                      />
                      <datalist id="listNames">
                        {Array.from(
                          new Set(["Personal", "Shopping", "Work", ...lists]),
                        ).map((l) => (
                          <option key={l}>{l}</option>
                        ))}
                      </datalist>
                    </label>
                    <button className="primary">
                      {task.id ? "Save changes" : "Add task"}
                    </button>
                    {task.id && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setTask({ ...task, id: "", title: "" })}
                      >
                        Cancel edit
                      </button>
                    )}
                    <p className="hint">
                      Create a list by entering a new name. Everything saves on
                      Milo.
                    </p>
                  </form>
                </section>
                <section className="panel">
                  <div className="panelHead">
                    <h2>Your lists</h2>
                    <span className="count">
                      {data.tasks.filter((t) => !t.done).length} to do
                    </span>
                  </div>
                  <div className="filters">
                    {["All", ...lists.filter((l) => l !== "All")].map((l) => (
                      <button
                        key={l}
                        aria-pressed={list === l}
                        onClick={() => setList(l)}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                  <div className="records">
                    {data.tasks
                      .filter((t) => list === "All" || t.list === list)
                      .map((t) => (
                        <article
                          className={`record ${t.done ? "done" : ""}`}
                          key={t.id}
                        >
                          <button
                            className="check"
                            aria-label={`${t.done ? "Reopen" : "Complete"} ${t.title}`}
                            aria-pressed={t.done}
                            onClick={() =>
                              commit(
                                {
                                  ...data,
                                  tasks: data.tasks.map((x) =>
                                    x.id === t.id ? { ...x, done: !x.done } : x,
                                  ),
                                },
                                t.done ? "Task reopened" : "Task completed",
                              )
                            }
                          >
                            {t.done ? "✓" : ""}
                          </button>
                          <div className="recordBody">
                            <h3>{t.title}</h3>
                            <p>{t.list}</p>
                            <div className="actions">
                              <button
                                onClick={() => {
                                  setTask({
                                    id: t.id,
                                    title: t.title,
                                    list: t.list,
                                  });
                                  editFocus("taskForm");
                                }}
                              >
                                Edit
                              </button>
                              <button
                                onClick={() =>
                                  commit(
                                    {
                                      ...data,
                                      tasks: data.tasks.filter(
                                        (x) => x.id !== t.id,
                                      ),
                                    },
                                    "Task removed",
                                    true,
                                  )
                                }
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    {!data.tasks.some(
                      (t) => list === "All" || t.list === list,
                    ) && (
                      <div className="empty">
                        <span>✓</span>
                        <h3>Start with one small thing.</h3>
                        <p>Add tasks to a shopping, work, or personal list.</p>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}
            <div hidden={tab!=="places"}><TraccarTracking active={tab==="places"&&!voiceOpen} browserMaps={browserMaps}/></div>
            {tab === "places" && (
              <div className="contentGrid">
                <section className="panel" id="placeForm">
                  <div className="panelHead">
                    <h2>{place.id ? "Edit saved place" : "Save a place"}</h2>
                  </div>
                  <form className="form" onSubmit={addPlace}>
                    <label>
                      Place name
                      <input
                        required
                        maxLength={150}
                        placeholder="My favorite café"
                        value={place.title}
                        onChange={(e) =>
                          setPlace({ ...place, title: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Address or coordinates
                      <input
                        required
                        maxLength={500}
                        placeholder="Street, city, or latitude, longitude"
                        value={place.address}
                        onChange={(e) =>
                          setPlace({ ...place, address: e.target.value })
                        }
                      />
                    </label>
                    {native() && <PlaceButton variant="secondary" disabled={locating} onClick={async () => {
                      setLocating(true);
                      try {
                        const address = await phoneCoordinates();
                        setPlace(current => ({ ...current, address }));
                      } catch (error) { setError((error as Error).message); }
                      finally { setLocating(false); }
                    }}>{locating ? "Finding location…" : "Use my current location"}</PlaceButton>}
                    <label>
                      Note <span className="optional">optional</span>
                      <textarea
                        maxLength={1000}
                        placeholder="Parking, opening times, a reason to return…"
                        value={place.note}
                        onChange={(e) =>
                          setPlace({ ...place, note: e.target.value })
                        }
                      />
                    </label>
                    <button className="primary">
                      {place.id ? "Save changes" : "Save place and directions"}
                    </button>
                    {place.id && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          setPlace({ id: "", title: "", address: "", note: "" })
                        }
                      >
                        Cancel edit
                      </button>
                    )}
                    <p className="hint">
                      Saved places and notes stay in Milo. Maps and
                      directions need internet. If the Maps app does not work on your phone, select the browser option below.
                    </p>
                  </form>
                  <label className="mapMode">Open maps with<select value={browserMaps?"browser":"auto"} onChange={e=>void changeMapMode(e.target.value==="browser")}><option value="auto">Maps app, with browser fallback</option><option value="browser">Bing Maps in browser (no Google required)</option></select></label>
                  <form
                    className="form searchForm"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (query.trim()) void openMaps(query,false,browserMaps).catch(e => setError(e.message));
                    }}
                  >
                    <label>
                      Find somewhere new
                      <input
                        required
                        placeholder="Pasta near me"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                    <button className="secondary">Search maps ↗</button>
                  </form>
                </section>
                <section className="panel">
                  <div className="panelHead">
                    <h2>Your saved places</h2>
                    <span className="count">{data.places.length} saved</span>
                  </div>
                  <div className="records">
                    {data.places.map((p) => (
                      <article className="record" key={p.id}>
                        <span className="sectionIcon mint">⌖</span>
                        <div className="recordBody">
                          <h3>{p.title}</h3>
                          <p>{p.address}</p>
                          {p.note && <p className="placeNote">{p.note}</p>}
                          <div className="actions">
                            <a
                              href={browserMaps?browserMapsLink(p.address):mapsLink(p.address)}
                              onClick={e => { e.preventDefault(); void openMaps(p.address,false,browserMaps).catch(error => setError(error.message)); }}
                              target="_blank"
                              rel="noreferrer"
                            >
                              View map ↗
                            </a>
                            <a
                              href={browserMaps?browserMapsLink(p.address,true):mapsLink(p.address,true)}
                              onClick={e => { e.preventDefault(); void openMaps(p.address,true,browserMaps).catch(error => setError(error.message)); }}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Directions ↗
                            </a>
                            <button
                              onClick={() => {
                                setPlace(p);
                                editFocus("placeForm");
                              }}
                            >
                              Edit
                            </button>
                            <button
                              onClick={() =>
                                commit(
                                  {
                                    ...data,
                                    places: data.places.filter(
                                      (x) => x.id !== p.id,
                                    ),
                                  },
                                  "Place removed",
                                  true,
                                )
                              }
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                    {!data.places.length && (
                      <div className="empty">
                        <span>⌖</span>
                        <h3>Some places are worth keeping.</h3>
                        <p>
                          Save an address once. Find your way back whenever you
                          need.
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}
            {tab === "money" && (
              <>
                {inSure() && <p className="hint">Money notebook · These companion records are separate from your finance accounts. Manage your finances from the main dashboard; copy received income and expenses from More when needed.</p>}
                <div className="moneyHeading"><h1>{moneySection==="overview"?"My money":moneySection==="activity"?"Daily activity":moneySection==="incoming"?"Future earnings":"My goals"}</h1><label><span className="srOnly">Viewing month</span><input aria-label="Viewing month" type="month" required value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value);}}/></label></div>
                {moneySection!=="overview"&&<button className="moneyBack" onClick={()=>setMoneySection("overview")}><Icon name="arrow" size={18}/>My money</button>}
                <nav className="moneyTabs" aria-label="Money sections" hidden={moneySection==="overview"}>{(["overview","activity","incoming","goals"] as const).map(section=><button key={section} aria-current={moneySection===section?"page":undefined} onClick={()=>setMoneySection(section)}>{section[0].toUpperCase()+section.slice(1)}</button>)}</nav>
                {moneySection==="overview"&&<MoneyOverview commit={commit} data={data} month={month} today={today} onSpeak={openVoice} onEdit={en=>{setEntry({id:en.id,type:en.type,amount:String(en.cents/100),date:en.date,note:en.note,category:en.category,earningId:en.earningId||""});setMoneySection("activity");window.scrollTo(0,0);}} onOpen={(section,kind)=>{setMoneySection(section);window.scrollTo(0,0);if(kind)setEntry({...entry,id:"",type:kind,amount:"",note:kind==="income"?"Salary":"",earningId:"",date:today,category:kind==="income"?"Salary":"Everyday"});}}/>}
                <div className="stats" hidden={moneySection!=="activity"}>
                  <article>
                    <p>Received</p>
                    <strong className="positive">
                      {money(summary.income)}
                    </strong>
                  </article>
                  <article>
                    <p>Spent</p>
                    <strong>{money(summary.expense)}</strong>
                  </article>
                  <article>
                    <p>Left this month</p>
                    <strong
                      className={summary.net < 0 ? "overdue" : "positive"}
                    >
                      {money(summary.net)}
                    </strong>
                  </article>
                </div>
                <div className="moneyForms">
                  <section className="panel" id="entryForm" hidden={moneySection!=="activity"}>
                    <div className="panelHead">
                      <h2>{entry.id ? "Edit money entry" : "Log your day"}</h2>
                    </div>
                    <form className="form" onSubmit={addEntry}>
                      <div className="filters inline">
                        <button
                          type="button"
                          aria-pressed={entry.type === "expense"}
                          onClick={() =>
                            setEntry({ ...entry, type: "expense" })
                          }
                        >
                          Money out
                        </button>
                        <button
                          type="button"
                          aria-pressed={entry.type === "income"}
                          onClick={() => setEntry({ ...entry, type: "income" })}
                        >
                          Money in
                        </button>
                      </div>
                      <div className="formRow">
                        <label>
                          Amount ({data.currency})
                          <input
                            required
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            max="10000000000"
                            step="0.01"
                            placeholder="0.00"
                            value={entry.amount}
                            onChange={(e) =>
                              setEntry({ ...entry, amount: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Date
                          <input
                            required
                            type="date"
                            max={today}
                            value={entry.date}
                            onChange={(e) =>
                              setEntry({ ...entry, date: e.target.value })
                            }
                          />
                        </label>
                      </div>
                      <label>
                        Category
                        <select
                          value={entry.category}
                          onChange={(e) =>
                            setEntry({ ...entry, category: e.target.value })
                          }
                        >
                          {[
                            "Everyday",
                            "Food",
                            "Transport",
                            "Home",
                            "Health",
                            "Shopping",
                            "Salary",
                            "Freelance",
                            "Gift",
                            "Other",
                          ].map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Note <span className="optional">optional</span>
                        <input
                          maxLength={200}
                          placeholder="What was it for?"
                          value={entry.note}
                          onChange={(e) =>
                            setEntry({ ...entry, note: e.target.value })
                          }
                        />
                      </label>
                      {entry.type === "income" && <label>Link to a future earning <span className="optional">optional</span><select value={entry.earningId} onChange={e=>setEntry({...entry,earningId:e.target.value})}><option value="">Separate income</option>{data.earnings.map(e=><option key={e.id} value={e.id}>{e.title} · {e.due}</option>)}</select><span className="hint">Link income you already logged to reduce what is still owed, without adding another payment.</span></label>}
                      <button className="primary">
                        {entry.id ? "Save changes" : "Save money entry"}
                      </button>
                      {entry.id && (
                        <button
                          type="button"
                          className="secondary"
                          onClick={() =>
                            setEntry({ ...entry, id: "", amount: "", note: "", earningId: "" })
                          }
                        >
                          Cancel edit
                        </button>
                      )}
                    </form>
                  </section>
                  <section className="panel" hidden={moneySection!=="goals"}>
                    <div className="panelHead">
                      <h2>Your monthly objective</h2>
                    </div>
                    <div className="goalSummary">
                      <div className="goalTop">
                        <span>Savings goal</span>
                        <b>
                          {g.savings
                            ? `${Math.max(0, Math.round((summary.net / g.savings) * 100))}%`
                            : "Not set"}
                        </b>
                      </div>
                      <progress
                        max={100}
                        value={
                          g.savings
                            ? Math.min(
                                100,
                                Math.max(0, (summary.net / g.savings) * 100),
                              )
                            : 0
                        }
                      />
                      <p>
                        {g.savings
                          ? summary.net >= g.savings
                            ? "Goal reached. You did it!"
                            : `${money(g.savings - summary.net)} to reach ${money(g.savings)}`
                          : "Give this month something to work toward."}
                      </p>
                      {g.budget > 0 && (
                        <p
                          className={
                            summary.expense > g.budget ? "overdue" : ""
                          }
                        >
                          {money(Math.abs(g.budget - summary.expense))}{" "}
                          {summary.expense > g.budget
                            ? "over your spending budget"
                            : "left in your spending budget"}
                        </p>
                      )}
                    </div>
                    <form
                      className="form"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await commit(
                            {
                              ...data,
                              goals: {
                                ...data.goals,
                                [month]: {
                                  budget: cents(goal.budget || "0"),
                                  savings: cents(goal.savings || "0"),
                                },
                              },
                            },
                            "Monthly objective saved",
                          );
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      <label>
                        Monthly spending budget ({data.currency})
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          placeholder="0.00"
                          value={goal.budget}
                          onChange={(e) =>
                            setGoal({ ...goal, budget: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        Monthly savings goal ({data.currency})
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          placeholder="0.00"
                          value={goal.savings}
                          onChange={(e) =>
                            setGoal({ ...goal, savings: e.target.value })
                          }
                        />
                      </label>
                      <button className="secondary">
                        Save monthly objective
                      </button>
                      <p className="hint">
                        Net saved = this month’s income minus expenses. Each
                        month has its own budget and goal.
                      </p>
                    </form>
                  </section>
                </div>
                <div hidden={moneySection!=="incoming"}><IncomePlan data={data} month={month} today={today} commit={commit} /></div>
                <section className="panel ledger" hidden={moneySection!=="activity"}>
                  <div className="panelHead">
                    <h2>Daily activity</h2>
                    <span className="count">
                      {
                        data.entries.filter((e) =>
                          e.date.startsWith(month + "-"),
                        ).length
                      }{" "}
                      entries
                    </span>
                  </div>
                  {Array.from(
                    new Set(
                      data.entries
                        .filter((e) => e.date.startsWith(month + "-"))
                        .map((e) => e.date),
                    ),
                  )
                    .sort()
                    .reverse()
                    .map((day) => {
                      const es = data.entries.filter((e) => e.date === day);
                      const net = es.reduce(
                        (s, e) =>
                          s + (e.type === "income" ? e.cents : -e.cents),
                        0,
                      );
                      return (
                        <div className="dayGroup" key={day}>
                          <div className="dayLabel">
                            <strong>
                              {new Date(day + "T12:00:00").toLocaleDateString(
                                [],
                                {
                                  weekday: "short",
                                  month: "short",
                                  day: "numeric",
                                },
                              )}
                            </strong>
                            <span>Net {money(net)}</span>
                          </div>
                          {es.map((en) => (
                            <article className="record" key={en.id}>
                              <span
                                className={`entrySign ${en.type === "income" ? "in" : ""}`}
                              >
                                {en.type === "income" ? "＋" : "−"}
                              </span>
                              <div className="recordBody">
                                <h3>{en.note || en.category}</h3>
                                <p>
                                  {en.category} ·{" "}
                                  {en.type === "income" ? "Income" : "Expense"}
                                </p>
                                <div className="actions">
                                  <button
                                    onClick={() => {
                                      setEntry({
                                        id: en.id,
                                        type: en.type,
                                        amount: String(en.cents / 100),
                                        date: en.date,
                                        note: en.note,
                                        category: en.category,
                                        earningId: en.earningId || "",
                                      });
                                      editFocus("entryForm");
                                    }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() =>
                                      commit(
                                        {
                                          ...data,
                                          entries: data.entries.filter(
                                            (x) => x.id !== en.id,
                                          ),
                                        },
                                        "Entry removed",
                                        true,
                                      )
                                    }
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                              <strong
                                className={
                                  en.type === "income" ? "positive" : ""
                                }
                              >
                                {en.type === "income" ? "+" : "−"}
                                {money(en.cents)}
                              </strong>
                            </article>
                          ))}
                        </div>
                      );
                    })}
                  {!data.entries.some((e) =>
                    e.date.startsWith(month + "-"),
                  ) && (
                    <div className="empty">
                      <span>↗</span>
                      <h3>A fresh start for this month.</h3>
                      <p>Log money in or out to see your daily activity.</p>
                    </div>
                  )}
                </section>
              </>
            )}
            {tab === "settings" && (
              <div className="contentGrid">
                {inSure() ? <SureAccount data={data} /> : <ServerConnection embedded />}
                <section className="panel moreMenu"><h2>More from Milo</h2><p>Milo 2.3.1</p><button onClick={()=>setTab("tasks")}>Lists</button><button onClick={()=>setTab("places")}>Places</button><button onClick={()=>{setTab("money");setMoneySection("incoming");}}>{inSure() ? "Previous records & future earnings" : "Future earnings"}</button><h3>Settings</h3></section>
                <section className="panel">
                  <div className="panelHead">
                    <h2>Milo on your phone</h2>
                  </div>
                  <div className="form">
                    <p>
                      {isNative
                        ? "Your Android app keeps reminders, lists, saved places, and money entries on this device."
                        : "Download the Android app for offline access and scheduled phone reminders."}
                    </p>
                    {!isNative && (
                      <a
                        className="primary download"
                        href="https://github.com/moozzy26/milo-android-installer/releases/download/v1.5.0/Milo-1.5.0.apk"
                        download
                      >
                        Download Milo APK ↓
                      </a>
                    )}
                    <p className="hint">
                      Allow notifications after installing. Android may delay
                      alerts if battery restrictions are enabled or Milo is
                      force-stopped.
                    </p>
                    <button className="secondary" onClick={notifications}>
                      Enable notifications
                    </button>
                    {isNative && (
                      <button
                        className="secondary"
                        onClick={() =>
                          exactAlarms().catch(() =>
                            setError(
                              "Open Alarms & reminders for Milo in Android Settings.",
                            ),
                          )
                        }
                      >
                        Allow precise alarms
                      </button>
                    )}
                    <p className="hint">{notice}</p>
                    <label>
                      Currency
                      <select
                        disabled={
                          data.entries.length > 0 || data.earnings.length > 0 ||
                          Object.values(data.goals).some(
                            (g) => g.budget || g.savings,
                          )
                        }
                        value={data.currency}
                        onChange={(e) =>
                          commit(
                            { ...data, currency: e.target.value },
                            "Currency saved",
                          )
                        }
                      >
                        {["SAR", "USD", "EUR", "GBP", "AED", "EGP", "INR", "CAD"].map(
                          (c) => (
                            <option key={c}>{c}</option>
                          ),
                        )}
                      </select>
                    </label>
                    <p className="hint">
                      Choose your currency before adding amounts. Existing
                      amounts are never converted automatically.
                    </p>
                  </div>
                </section>
                <section className="panel">
                  <div className="panelHead">
                    <h2>Move to another phone</h2>
                  </div>
                  <div className="form">
                    <p>
                      Installing Milo from the same link does not transfer your records.
                      {inSure() ? "In Milo, records are saved to your account. Sign in to your Milo server on another phone and open Milo. Use the backup steps below to bring records from the standalone Android app." : "The standalone app and each browser store data separately; there is no automatic cloud sync."}
                    </p>
                    <ol>
                      <li>On your old phone, open the Milo app or browser where your records appear. Choose More → Export backup.</li>
                      <li>Save the JSON file privately and transfer it to your new phone using Quick Share, a cable, or your private drive.</li>
                      <li>On the new phone, open Milo → More → Import backup. Check the record counts, then confirm the restore.</li>
                      <li>Check Money, Reminders, Lists, and Places before removing anything from the old phone.</li>
                    </ol>
                    <p className="hint">Keep Milo installed on your old phone until the transfer is checked. Update by installing over the existing app.</p>
                    <button
                      className="primary"
                      onClick={() =>
                        exportBackup(data)
                          .then(() =>
                            message(
                              isNative
                                ? "Choose where to save your backup"
                                : "Backup downloaded",
                            ),
                          )
                          .catch(() =>
                            setError(
                              "Backup could not be exported. Please try again.",
                            ),
                          )
                      }
                    >
                      Export backup
                    </button>
                    <button
                      className="secondary"
                      onClick={() => fileRef.current?.click()}
                    >
                      Import backup
                    </button>
                    <button type="button" className="secondary" onClick={() => void exportBeforeImport().then(() => message("Recovery backup exported")).catch(e => setError(e.message))}>Export data from before last import</button>
                    <input
                      hidden
                      type="file"
                      accept=".json,application/json"
                      ref={fileRef}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (!f) return;
                        setRestore(null);
                        try {
                          if (f.size > 5_000_000)
                            throw new Error(
                              "Backup must be smaller than 5 MB.",
                            );
                          setRestore(validateData(JSON.parse(await f.text())));
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    />
                    <p className="hint">
                      A backup includes your reminders, task lists, places,
                      money entries, future earnings, monthly goals, and your dated savings target. Save it somewhere private.
                      Uninstalling Milo or clearing app data can remove your
                      records.
                    </p>
                    {restore && (
                      <div className="restore">
                        <h3>Replace data with this backup?</h3>
                        <p>
                          {restore.reminders.length} reminders ·{" "}
                          {restore.tasks.length} tasks · {restore.places.length}{" "}
                          places · {restore.entries.length} money entries · {restore.earnings.length} future earnings · {Object.keys(restore.goals).length} monthly goals{restore.savingsTarget ? " · 1 savings target" : ""} · {restore.currency}
                        </p>
                        <p>
                          This replaces your current Milo records with the backup. Milo keeps a recovery copy before each import. Export your current data first if you need to retain more than one recovery copy.
                        </p>
                        <button
                          className="primary"
                          onClick={async () => {
                            if (await commit(restore, "Backup restored", true, true))
                              setRestore(null);
                          }}
                        >
                          Replace and restore
                        </button>
                        <button
                          className="textButton"
                          onClick={() => setRestore(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}
            </div>
          </fieldset>
        )}
        <footer hidden={tab==="money"||voiceOpen}>
          <span>✦</span>
          <p>{inSure() ? "Saved privately in your Milo account." : "Private by design. Saved on this device."}</p>
          <button className="textButton" onClick={() => setTab("settings")}>
            Backup & settings
          </button>
        </footer>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
