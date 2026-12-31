import { useAtomValue } from "@effect/atom-react";
import { formatTokens, makeWindow } from "@t3tools/shared/usageFormat";
import { environmentIdsKey, refreshUsageLimits } from "@t3tools/client-runtime/state/usage";
import * as Schema from "effect/Schema";
import { type M, useGT, useLocale, useMessages } from "gt-react";
import { ChevronDownIcon, ChevronRightIcon, TriangleAlertIcon } from "lucide-react";
import { type Ref, useEffect, useEffectEvent, useState } from "react";

import { UsageAccessDialog } from "../components/usage/UsageAccessDialog";
import { Button } from "../components/ui/button";
import { ScrollArea } from "../components/ui/scroll-area";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { useNowMinute } from "../hooks/useNowMinute";
import { usePrimarySettings } from "../hooks/useSettings";
import { cn } from "../lib/utils";
import { environmentPresentations } from "../state/presentation";
import { serverEnvironment } from "../state/server";
import { useAtomCommand } from "../state/use-atom-command";
import { useUsage } from "../state/usage";
import type { TimestampFormat } from "@t3tools/contracts/settings";
import { formatUpcomingTimestamp } from "../timestampFormat";
import {
  type AgentUsage,
  type LimitLevel,
  limitLevel,
  lowestLeft,
  readAgentUsage,
  resetDay,
  TOKEN_PROVIDERS,
  type UsageLimitRow,
} from "./usage";

const OPEN_KEY = "my-frontend:usage-panel-open";
/** The shared cooldown lets a read through every five minutes at most. */
const LIMITS_EVERY_MS = 60_000;
const TOKENS_EVERY_MS = 30 * 60_000;

const AGENTS = {
  claude: { name: "Claude", color: "#d97757" },
  gemini: { name: "Gemini", color: "#6f9bff" },
} as const;

/** Claude's own bar is orange, so a low limit also gets an icon. */
const LEVELS = {
  fine: { text: "", bar: undefined },
  low: { text: "font-medium text-warning-foreground", bar: "var(--warning)" },
  critical: { text: "font-medium text-error-foreground", bar: "var(--error)" },
} as const satisfies Record<LimitLevel, { text: string; bar: string | undefined }>;

/** "11:00 p.m." for a session, "Fri 11:00 a.m." for a weekly limit. */
function formatReset(
  row: UsageLimitRow & { readonly resetsAt: string },
  now: number,
  format: TimestampFormat,
  locale: string,
  m: M,
) {
  const day = resetDay(row, now, locale);
  if (day === null) return formatUpcomingTimestamp(row.resetsAt, format, now, undefined, m);
  // Asked about its own day, it gives the time alone.
  const at = Date.parse(row.resetsAt);
  return `${day} ${formatUpcomingTimestamp(row.resetsAt, format, at, undefined, m)}`;
}

function useUsageWeek() {
  // The clock gives UTC without a zone, which Date would read as local time.
  const now = Date.parse(`${useNowMinute()}Z`);
  const [week, setWeek] = useState(() => makeWindow(7));
  const thisWeek = makeWindow(7, new Date(now));
  if (thisWeek.untilDay !== week.untilDay) setWeek(thisWeek);
  return { now, usage: useUsage(week) };
}

/** Keeps usage current from the app's frame, since the bubble comes and goes with each thread. */
export function UsageRefresh() {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const { usage } = useUsageWeek();
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const refresh = useEffectEvent((withTokens: boolean) => {
    if (document.visibilityState !== "visible") return;
    for (const [environmentId, presentation] of presentations) {
      if (presentation.connection.phase !== "connected" || presentation.serverConfig === null) {
        continue;
      }
      // Shares the Usage page's cooldown, so opening both never reads twice.
      void refreshUsageLimits(
        environmentId,
        () => refreshProviders({ environmentId, input: { limitsOnly: true, fresh: false } }),
        true,
      ).catch((error: unknown) => console.error("Could not refresh usage limits.", error));
    }
    if (withTokens) {
      void usage
        .refresh()
        .catch((error: unknown) => console.error("Could not refresh token usage.", error));
    }
  });
  const connected = environmentIdsKey(
    Array.from(presentations)
      .filter(
        ([, { connection, serverConfig }]) => connection.phase === "connected" && serverConfig,
      )
      .map(([environmentId]) => environmentId),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a computer that just connected still shows its last saved reading
  useEffect(() => {
    if (connected !== "") refresh(false);
  }, [connected]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls limits that no server event announces
  useEffect(() => {
    const onVisible = () => refresh(false);
    document.addEventListener("visibilitychange", onVisible);
    const limits = setInterval(() => refresh(false), LIMITS_EVERY_MS);
    const totals = setInterval(() => refresh(true), TOKENS_EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(limits);
      clearInterval(totals);
    };
  }, []);

  return null;
}

/** Claude and Gemini limits in a bubble under the thread details, in the same style. */
export function UsageBubble({ contentRef }: { readonly contentRef: Ref<HTMLDivElement> }) {
  const gt = useGT();
  const [open, setOpen] = useLocalStorage(OPEN_KEY, true, Schema.Boolean);
  const { now, usage } = useUsageWeek();
  const agents = readAgentUsage(
    useAtomValue(environmentPresentations.presentationsWithProvidersAtom),
    now,
  );
  const tokens = (usage.shown?.merged ?? usage.merged).providers;

  if (agents.length === 0) return null;
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon;
  return (
    <section
      aria-label={gt`Usage`}
      data-testid="usage-panel"
      className="dropdown-glass isolate grid min-h-10 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl contain-paint"
    >
      <ScrollArea scrollFade className="min-h-0">
        <div ref={contentRef} className="flex flex-col gap-4 px-4.5 py-3">
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-xs text-muted-foreground">{gt`Usage`}</h2>
            {open ? null : agents.map((agent) => <FoldedAgent key={agent.agent} usage={agent} />)}
            <Button
              size="icon-xs"
              variant="ghost-muted"
              className="-me-1.5"
              aria-expanded={open}
              aria-label={open ? gt`Hide usage` : gt`Show usage`}
              onClick={() => setOpen(!open)}
            >
              <Chevron aria-hidden />
            </Button>
          </div>
          {open
            ? agents.map((agent) => (
                <AgentSection
                  key={agent.agent}
                  usage={agent}
                  tokens={
                    tokens.find(({ provider }) => provider === TOKEN_PROVIDERS[agent.agent])
                      ?.totalTokens ?? null
                  }
                  now={now}
                />
              ))
            : null}
        </div>
      </ScrollArea>
    </section>
  );
}

function FoldedAgent({ usage }: { readonly usage: AgentUsage }) {
  const gt = useGT();
  const { name, color } = AGENTS[usage.agent];
  const left = lowestLeft(usage);
  const label =
    left === null
      ? gt`${{ name }}: no limits yet`
      : gt`${{ name }}: ${{ left }}% left at the lowest`;
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={label}
      render={
        <span
          role="img"
          aria-label={label}
          className="flex items-center gap-1.5 text-xs tabular-nums"
        />
      }
    >
      <span aria-hidden className="size-2 rounded-xs" style={{ background: color }} />
      <span aria-hidden className={left === null ? undefined : LEVELS[limitLevel(left)].text}>
        {left === null ? "–" : `${left}%`}
      </span>
    </SharedTooltipTrigger>
  );
}

function AgentSection({
  usage,
  tokens,
  now,
}: {
  readonly usage: AgentUsage;
  readonly tokens: number | null;
  readonly now: number;
}) {
  const gt = useGT();
  const m = useMessages();
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const locale = useLocale();
  const { name, color } = AGENTS[usage.agent];
  return (
    <section aria-label={name} className="flex flex-col gap-3 text-xs">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden className="size-2 rounded-xs" style={{ background: color }} />
        {name}
      </h3>
      {usage.accounts.map((account) => (
        <div key={account.key} className="flex flex-col gap-3">
          {account.name ? <p className="truncate text-muted-foreground">{account.name}</p> : null}
          {account.rows.map((row) => (
            <div key={row.id} className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-2">
                <span className="min-w-0 truncate text-muted-foreground">{row.label}</span>
                <span
                  data-level={limitLevel(row.left)}
                  className={cn(
                    "flex shrink-0 items-center gap-1 tabular-nums",
                    LEVELS[limitLevel(row.left)].text,
                  )}
                >
                  {limitLevel(row.left) === "fine" ? null : (
                    <TriangleAlertIcon aria-hidden className="size-3" />
                  )}
                  {gt`${{ left: row.left }}% left`}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`${name} ${row.label}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={row.left}
                className="h-1.5 overflow-hidden rounded-full bg-foreground/10"
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${row.left}%`,
                    background: LEVELS[limitLevel(row.left)].bar ?? color,
                  }}
                />
              </div>
              {row.resetsAt ? (
                <p className="text-muted-foreground">
                  {gt`Resets ${{
                    time: formatReset(
                      { ...row, resetsAt: row.resetsAt },
                      now,
                      timestampFormat,
                      locale,
                      m,
                    ),
                  }}`}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ))}
      <MissingLimits usage={usage} name={name} />
      {tokens === null ? null : (
        <div className="flex justify-between gap-2 border-t border-border pt-2.5">
          <span className="text-muted-foreground">{gt`Tokens, 7 days`}</span>
          <span className="tabular-nums">{formatTokens(tokens)}</span>
        </div>
      )}
    </section>
  );
}

function MissingLimits({ usage, name }: { readonly usage: AgentUsage; readonly name: string }) {
  const gt = useGT();
  const [asking, setAsking] = useState(false);
  const { missing } = usage;
  if (missing === null) return null;
  if (missing.kind !== "access") {
    return (
      <p className="text-muted-foreground">
        {missing.kind === "loading" ? gt`Checking limits…` : missing.text}
      </p>
    );
  }
  return (
    <>
      <p className="text-muted-foreground">
        {gt`T3 Code needs your OK to read ${{ name }} limits.`}
      </p>
      <Button size="xs" variant="outline" className="self-start" onClick={() => setAsking(true)}>
        {gt`Set up`}
      </Button>
      {asking ? (
        <UsageAccessDialog
          prompts={[
            {
              environmentId: missing.environmentId,
              environmentLabel: missing.environmentLabel,
              instanceId: missing.provider.instanceId,
              driver: missing.provider.driver,
            },
          ]}
          onOpenChange={setAsking}
        />
      ) : null}
    </>
  );
}
