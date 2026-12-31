import * as Schema from "effect/Schema";

import { getLocalStorageItem, setLocalStorageItem } from "../hooks/useLocalStorage";
import { setAppearanceMode, setTheme } from "../hooks/useTheme";
import {
  getThemeDefinition,
  installCustomTheme,
  OCEAN_THEME,
  type ThemeDefinition,
} from "../themePalette";

const APPLIED_KEY = "my-frontend:midnight-applied";

const CANVAS = "#070a10";
const SIDEBAR = "#0c1626";
const RAISED = "#101a2b";
const OVERLAY = "#152136";
const LIFT = "#1b2638";
const LIFT_STRONG = "#233047";
const LINE = "#1b2331";
const TEXT = "#eef2f8";
const MUTED = "#93a0b4";
const BLUE = "#7aa7ff";

/** My front end's look: near-black page, deep navy sidebar. Everything unnamed follows Ocean dark. */
export const MIDNIGHT_THEME: ThemeDefinition = {
  id: "midnight",
  // oxlint-disable-next-line t3code/no-untranslated-copy -- a theme name, like Ocean and Ember
  label: "Midnight",
  appearance: "dark",
  colors: {
    ...(OCEAN_THEME.variants?.dark ?? OCEAN_THEME.colors),
    canvas: CANVAS,
    chrome: CANVAS,
    toolbar: CANVAS,
    surface: CANVAS,
    terminalBackground: CANVAS,
    text: TEXT,
    toolbarForeground: TEXT,
    toolbarControlForeground: TEXT,
    secondaryForeground: TEXT,
    accentSurfaceForeground: TEXT,
    messageForeground: TEXT,
    codeForeground: TEXT,
    sidebarForeground: TEXT,
    terminalForeground: TEXT,
    toolbarBorder: LINE,
    toolbarControl: LIFT,
    toolbarControlHover: LIFT_STRONG,
    surfaceRaised: RAISED,
    surfaceOverlay: OVERLAY,
    textMuted: MUTED,
    secondaryLabel: MUTED,
    iconMuted: MUTED,
    mutedForeground: MUTED,
    placeholder: MUTED,
    border: LINE,
    input: "#2a3750",
    accent: BLUE,
    accentForeground: CANVAS,
    focus: BLUE,
    update: BLUE,
    terminalCursor: BLUE,
    secondary: LIFT,
    accentSurface: LIFT_STRONG,
    muted: "#121b2a",
    messageSurface: LIFT,
    messageAction: BLUE,
    messageActionForeground: CANVAS,
    messageActionHover: "#94b8ff",
    codeBackground: "#0d1420",
    updateSurface: "#16233c",
    sidebar: SIDEBAR,
    sidebarMutedForeground: MUTED,
    sidebarControlSurface: "#16223a",
    sidebarRowHover: "#152238",
    sidebarRowActive: "#1e2c45",
    sidebarRowSelected: "#24344f",
    sidebarBorder: LINE,
    terminalSelection: "#24344f",
    terminalScrollbar: "#3a475d",
    terminalScrollbarHover: "#55637b",
  },
};

/** Midnight. Installs it again if it was deleted from the theme list. */
export function showNavy(): boolean {
  if (getThemeDefinition(MIDNIGHT_THEME.id) === null) installCustomTheme(MIDNIGHT_THEME);
  return setTheme(MIDNIGHT_THEME.id) && setAppearanceMode("dark");
}

/** T3 Code's own dark look, which is true black. */
export function showBlack(): boolean {
  return setTheme("dark") && setAppearanceMode("dark");
}

/** Picks Midnight on the first load only, so Settings → Appearance can change it for good. */
export function applyMidnightOnce(): void {
  try {
    if (getLocalStorageItem(APPLIED_KEY, Schema.Boolean) === true) return;
    if (!showNavy()) return;
    setLocalStorageItem(APPLIED_KEY, true, Schema.Boolean);
  } catch (error) {
    console.error("Could not apply the Midnight theme; the next load tries again.", error);
  }
}
