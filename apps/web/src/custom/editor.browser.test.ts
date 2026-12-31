import { EditorId } from "@t3tools/contracts/editor";
import { expect, it } from "vite-plus/test";

import { getLocalStorageItem, setLocalStorageItem } from "../hooks/useLocalStorage";
import { defaultEditor, LAST_EDITOR_KEY, preferVsCodeOnce } from "./editor";

it("opens in VS Code by default, and keeps Cursor once it is picked", () => {
  expect(defaultEditor(["cursor", "vscode"])).toBe("vscode");
  expect(defaultEditor(["zed", "cursor"])).toBe("cursor");
  expect(defaultEditor([])).toBeNull();

  const pick = (editor: EditorId) => setLocalStorageItem(LAST_EDITOR_KEY, editor, EditorId);
  localStorage.clear();
  pick("cursor");
  preferVsCodeOnce();
  expect(getLocalStorageItem(LAST_EDITOR_KEY, EditorId)).toBe("vscode");
  pick("cursor");
  preferVsCodeOnce();
  expect(getLocalStorageItem(LAST_EDITOR_KEY, EditorId)).toBe("cursor");
});
