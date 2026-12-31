import { useGT } from "gt-react";
import { MoonIcon } from "lucide-react";

import { Button } from "../components/ui/button";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { useTheme } from "../hooks/useTheme";
import { MIDNIGHT_THEME, showBlack, showNavy } from "./midnight";

/** Flips between Midnight's navy, a filled moon, and T3 Code's own black, an outline. */
export function LookSwitch() {
  const gt = useGT();
  const navy = useTheme().theme === MIDNIGHT_THEME.id;
  const label = navy ? gt`Switch to black` : gt`Switch to navy`;
  return (
    <SharedTooltipTrigger render={<span className="flex shrink-0" />} label={label} side="bottom">
      <Button
        className="[-webkit-app-region:no-drag]"
        // Themes fill header buttons but leave these controls plain, as they do T3's own toggles.
        data-slot="toggle"
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        onClick={navy ? showBlack : showNavy}
      >
        <MoonIcon className={navy ? "size-4 fill-current" : "size-4"} aria-hidden />
      </Button>
    </SharedTooltipTrigger>
  );
}
