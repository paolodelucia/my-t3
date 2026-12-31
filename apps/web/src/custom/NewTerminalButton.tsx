import { useGT } from "gt-react";
import { SquareTerminalIcon } from "lucide-react";
import { useEffect, useEffectEvent } from "react";

import { preloadThreadTerminalDrawer } from "../components/PersistentThreadTerminals";
import { Button } from "../components/ui/button";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { useOwnerWindow } from "../lib/ownerWindow";
import { isMacPlatform } from "../lib/utils";
import { isAltKey } from "./keys";

/** Opens a new terminal in the thread's folder. Alt+T does the same from anywhere in the window. */
export function NewTerminalButton({ onOpen }: { readonly onOpen: () => void }) {
  const gt = useGT();
  const view = useOwnerWindow();
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!isAltKey(event, "KeyT")) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) onOpen();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window key listener for Alt+T
  useEffect(() => {
    view.addEventListener("keydown", onKeyDown, true);
    return () => view.removeEventListener("keydown", onKeyDown, true);
  }, [view]);

  const shortcut = isMacPlatform(navigator.platform) ? "⌥T" : "Alt+T";
  return (
    <SharedTooltipTrigger
      render={<span className="flex shrink-0" />}
      label={gt`New terminal (${{ shortcut }})`}
      side="bottom"
    >
      <Button
        className="[-webkit-app-region:no-drag]"
        // Themes fill header buttons but leave these controls plain, as they do T3's own toggles.
        data-slot="toggle"
        size="icon-sm"
        variant="ghost"
        aria-label={gt`New terminal`}
        onPointerEnter={preloadThreadTerminalDrawer}
        onFocus={preloadThreadTerminalDrawer}
        onClick={onOpen}
      >
        <SquareTerminalIcon className="size-4" aria-hidden />
      </Button>
    </SharedTooltipTrigger>
  );
}
