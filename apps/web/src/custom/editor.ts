/** My front end: folders and files open in VS Code unless another editor is picked. */
import { EDITORS, EditorId } from "@t3tools/contracts/editor";
import * as Schema from "effect/Schema";

import { getLocalStorageItem, setLocalStorageItem } from "../hooks/useLocalStorage";

export const LAST_EDITOR_KEY = "t3code:last-editor";
const APPLIED_KEY = "my-frontend:vscode-applied";

/** The editor to use before one is picked: VS Code, or T3's first choice where it is missing. */
export function defaultEditor(available: readonly EditorId[]): EditorId | null {
  if (available.includes("vscode")) return "vscode";
  return EDITORS.find((editor) => available.includes(editor.id))?.id ?? null;
}

/**
 * T3 saves its own first choice, Cursor, as if it had been picked. This replaces that once, so
 * picking Cursor in the "Open in" menu later still sticks.
 */
export function preferVsCodeOnce(): void {
  try {
    if (getLocalStorageItem(APPLIED_KEY, Schema.Boolean) === true) return;
    if (getLocalStorageItem(LAST_EDITOR_KEY, EditorId) === "cursor") {
      setLocalStorageItem(LAST_EDITOR_KEY, "vscode", EditorId);
    }
    setLocalStorageItem(APPLIED_KEY, true, Schema.Boolean);
  } catch (error) {
    console.error("Could not make VS Code the default editor; the next load tries again.", error);
  }
}
