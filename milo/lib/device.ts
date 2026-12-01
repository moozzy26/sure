import {inSure, loadSureData, saveSureData, keepSureBeforeImport, sureRecovery} from "./sure";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { Data, Reminder, migrateLegacy, validateData } from "./model";
export const native = () => Capacitor.isNativePlatform();
const KEY = "milo-data-v2";
const RECOVERY_KEY = "milo-before-import-v1";
export async function keepBeforeImport(data: Data) {
  if (inSure()) { keepSureBeforeImport(); return; }
  await Preferences.set({key: RECOVERY_KEY, value: JSON.stringify(data)});
}
export async function exportBeforeImport() {
  if (inSure()) { await exportBackup(await sureRecovery(), "milo-before-import"); return; }
  const {value} = await Preferences.get({key: RECOVERY_KEY});
  if (!value) throw new Error("No previous import backup is stored on this device yet.");
  await exportBackup(validateData(JSON.parse(value)), "milo-before-import");
}
export async function loadData() {
  if (inSure()) return loadSureData();
  const { value } = await Preferences.get({ key: KEY });
  return value
    ? validateData(JSON.parse(value))
    : migrateLegacy(localStorage.getItem("milo-reminders"));
}
export async function saveData(data: Data) {
  if (inSure()) return saveSureData(data);
  await Preferences.set({ key: KEY, value: JSON.stringify(data) });
}
function notificationId(id: string) {
  let n = 0;
  for (const c of id) n = (Math.imul(n, 31) + c.charCodeAt(0)) | 0;
  return ((n >>> 0) % 2147483646) + 1;
}
export async function notificationStatus() {
  if (native()) {
    const p = await LocalNotifications.checkPermissions();
    if (p.display !== "granted")
      return "Phone notifications are off. Enable them below.";
    const exact = await LocalNotifications.checkExactNotificationSetting();
    return exact.exact_alarm === "granted"
      ? "Phone notifications are enabled."
      : "Notifications are enabled. Allow precise alarms for on-time reminders.";
  }
  return "Web alerts work while Milo is open. Use the Android APK for reminders when the app is closed.";
}
export async function enableNotifications() {
  if (native()) {
    const p = await LocalNotifications.requestPermissions();
    if (p.display !== "granted")
      throw new Error(
        "Notifications are blocked. Allow them in Android Settings → Apps → Milo.",
      );
    await LocalNotifications.createChannel({
      id: "reminders",
      name: "Milo reminders",
      importance: 5,
      visibility: 0,
    });
  } else {
    if (!("Notification" in window))
      throw new Error("This browser does not support notifications.");
    if ((await Notification.requestPermission()) !== "granted")
      throw new Error("Notifications are blocked in your browser settings.");
  }
}
export async function exactAlarms() {
  if (native()) await LocalNotifications.changeExactNotificationSetting();
}
export async function syncReminders(reminders: Reminder[]) {
  if (!native()) return;
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length)
    await LocalNotifications.cancel({
      notifications: pending.notifications.map((n) => ({ id: n.id })),
    });
  if ((await LocalNotifications.checkPermissions()).display !== "granted")
    return;
  await LocalNotifications.createChannel({
    id: "reminders",
    name: "Milo reminders",
    importance: 5,
    visibility: 0,
  });
  const upcoming = reminders.filter(
    (r) => !r.done && r.due && Date.parse(r.due) > Date.now(),
  );
  if (upcoming.length)
    await LocalNotifications.schedule({
      notifications: upcoming.map((r) => ({
        id: notificationId(r.id),
        title: r.title,
        body: "Your Milo reminder",
        channelId: "reminders",
        schedule: { at: new Date(r.due), allowWhileIdle: true },
      })),
    });
}
export async function exportBackup(data: Data, prefix = "milo-backup") {
  const name = `${prefix}-${new Date().toISOString().slice(0, 10)}.json`;
  const content = JSON.stringify(data, null, 2);
  if (native()) {
    const f = await Filesystem.writeFile({
      path: name,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: "Milo backup", files: [f.uri] });
  } else {
    const url = URL.createObjectURL(
      new Blob([content], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
