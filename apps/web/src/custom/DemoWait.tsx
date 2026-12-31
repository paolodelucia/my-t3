import { useGT } from "gt-react";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";

import { isStarting } from "./localServer";

const RETRY_EVERY_MS = 1_500;

/** Reloads a local page until its server answers. Shows `children`, the error, once it gives up. */
export function DemoWait({
  url,
  code,
  onReload,
  children,
}: {
  readonly url: string;
  readonly code: number;
  readonly onReload: () => void;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const [starting, setStarting] = useState(() => isStarting(url, code, Date.now()));
  const retry = useEffectEvent(() => {
    if (isStarting(url, code, Date.now())) onReload();
    else setStarting(false);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls a server that cannot announce it is up
  useEffect(() => {
    if (!starting) return;
    const timer = setInterval(retry, RETRY_EVERY_MS);
    return () => clearInterval(timer);
  }, [starting]);
  if (!starting) return children;
  return (
    <div className="flex h-full items-center justify-center bg-background p-8" role="status">
      <p className="text-sm text-muted-foreground">
        {gt`Waiting for ${{ host: new URL(url).host }} to start…`}
      </p>
    </div>
  );
}
