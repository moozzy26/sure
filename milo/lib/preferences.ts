import { Preferences as DevicePreferences } from "@capacitor/preferences";
import { browserKey, inSure } from "./sure";

// Incidental map preferences must not cross between Sure users on a shared browser.
export const Preferences = {
  get: ({ key }: { key: string }) => inSure() ? Promise.resolve({ value: sessionStorage.getItem(browserKey(key)) }) : DevicePreferences.get({ key }),
  set: ({ key, value }: { key: string; value: string }) => inSure() ? Promise.resolve(sessionStorage.setItem(browserKey(key), value)) : DevicePreferences.set({ key, value }),
};
