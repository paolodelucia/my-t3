import * as Schema from "effect/Schema";

import { getLocalStorageItem, setLocalStorageItem } from "../hooks/useLocalStorage";
import { ensureClientSettingsHydrated, updateClientSettings } from "../hooks/useSettings";

const TURNED_ON_KEY = "my-frontend:project-sidebar-turned-on";

/**
 * My front end is built around projects, so the first load turns on T3 Code's project folders.
 * It is only the first load: Settings → Labs can still turn them off.
 */
export async function turnOnProjectSidebarOnce(): Promise<void> {
  try {
    if (getLocalStorageItem(TURNED_ON_KEY, Schema.Boolean) === true) return;
    await ensureClientSettingsHydrated();
    await updateClientSettings({ boringSidebarEnabled: true });
    setLocalStorageItem(TURNED_ON_KEY, true, Schema.Boolean);
  } catch (error) {
    console.error("Could not turn on the project sidebar; the next load tries again.", error);
  }
}
