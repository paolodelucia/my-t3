import { isCommandPaletteOpen } from "../commandPaletteBus";
import { isModelPickerOpen } from "../modelPickerVisibility";
import { blockConfirmationShortcut, isInsideKeybindingCapture } from "../shortcuts/dispatcher";

/** Whether this is Alt and `code` alone, with nothing open that should have the key instead. */
export function isAltKey(event: KeyboardEvent, code: `Key${string}`): boolean {
  if (event.code !== code || !event.altKey) return false;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return false;
  if (event.defaultPrevented || isCommandPaletteOpen() || isModelPickerOpen()) return false;
  if (isInsideKeybindingCapture(event.target)) return false;
  if (document.querySelector('[data-slot="dialog-popup"]')) return false;
  return !blockConfirmationShortcut(event);
}
