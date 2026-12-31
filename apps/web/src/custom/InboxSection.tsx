import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as Schema from "effect/Schema";
import { useGT } from "gt-react";
import { useEffect, useEffectEvent, useRef } from "react";

import { resolveThreadLastVisitedAt } from "../components/Sidebar.logic";
import { CollapsibleSectionHeader } from "../components/ui/collapsible-section-header";
import { toastManager } from "../components/ui/toast";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { isTerminalFocused } from "../lib/terminalFocus";
import { cn, isMacPlatform } from "../lib/utils";
import { useEnvironmentQuery } from "../state/query";
import { useUiStateStore } from "../uiStateStore";
import { type InboxEntry, type InboxKind, listInbox, nextInInbox } from "./inbox";
import { inboxTextQuery } from "./inboxTextQuery";
import { isAltKey } from "./keys";

const OPEN_KEY = "my-frontend:inbox-open";
const SHORT_LIST = 5;

type Entry = InboxEntry<EnvironmentThreadShell>;

const DOTS = {
  approval: "bg-warning",
  question: "bg-warning",
  action: "bg-warning",
  guest: "bg-warning",
  plan: "bg-warning",
  limited: "bg-warning",
  failed: "bg-error",
  done: "bg-success",
} as const satisfies Record<InboxKind, string>;

/** Threads waiting on me, above every project. Alt+N opens them one after another. */
export function InboxSection(props: {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly projectNames: ReadonlyMap<string, string>;
  readonly routeThreadKey: string | null;
  /** Search results take the list's place; the key keeps working. */
  readonly hidden: boolean;
  readonly onOpen: (thread: ScopedThreadRef) => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useLocalStorage(OPEN_KEY, true, Schema.Boolean);
  const [showAll, setShowAll] = useLocalStorage(`${OPEN_KEY}:all`, false, Schema.Boolean);
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const entries = listInbox(
    props.threads.map((thread) => ({
      ...thread,
      lastVisitedAt:
        resolveThreadLastVisitedAt(
          thread.lastVisitedAt,
          localLastVisitedAtById[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
        ) ?? null,
    })),
  );
  const lastOpened = useRef<Entry | null>(null);

  const openEntry = (entry: Entry) => {
    lastOpened.current = entry;
    props.onOpen(scopeThreadRef(entry.thread.environmentId, entry.thread.id));
  };
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (isTerminalFocused() || !isAltKey(event, "KeyN")) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    const here =
      lastOpened.current?.key === props.routeThreadKey
        ? lastOpened.current
        : (entries.find((entry) => entry.key === props.routeThreadKey) ?? null);
    const next = nextInInbox(entries, here);
    if (next) openEntry(next);
    else toastManager.add({ type: "info", title: gt`Nothing else is waiting on you` });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window key listener for Alt+N
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  if (props.hidden || entries.length === 0) return null;
  const shown = showAll ? entries : entries.slice(0, SHORT_LIST);
  return (
    <section aria-label={gt`Inbox`} data-testid="inbox" className="mb-3">
      <CollapsibleSectionHeader
        expanded={open}
        onClick={() => setOpen(!open)}
        accessory={
          <span className="flex items-center gap-2 font-normal">
            <kbd className="font-sans">{isMacPlatform(navigator.platform) ? "⌥N" : "Alt+N"}</kbd>
            <span className="tabular-nums">{entries.length}</span>
          </span>
        }
      >
        {gt`Inbox`}
      </CollapsibleSectionHeader>
      {open ? (
        <ul className="flex flex-col gap-px">
          {shown.map((entry) => (
            <InboxRow
              key={entry.key}
              entry={entry}
              project={
                props.projectNames.get(`${entry.thread.environmentId}:${entry.thread.projectId}`) ??
                null
              }
              current={entry.key === props.routeThreadKey}
              onOpen={openEntry}
            />
          ))}
          {entries.length > SHORT_LIST ? (
            <li>
              <button
                type="button"
                className="h-7 w-full cursor-pointer rounded-(--control-radius) px-2 text-left text-xs text-sidebar-muted-foreground outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                onClick={() => setShowAll(!showAll)}
              >
                {showAll ? gt`Show less` : gt`Show ${{ count: entries.length - SHORT_LIST }} more`}
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </section>
  );
}

function InboxRow({
  entry,
  project,
  current,
  onOpen,
}: {
  readonly entry: Entry;
  readonly project: string | null;
  readonly current: boolean;
  readonly onOpen: (entry: Entry) => void;
}) {
  const gt = useGT();
  const { kind, thread } = entry;
  const requestId =
    kind === "question" || kind === "approval"
      ? (thread.source.pendingRuntimeRequest?.id ?? null)
      : null;
  // A question a subagent asked sits in the subagent's thread, so there are no words for it here.
  const hasWords = kind === "done" || requestId !== null;
  const { data } = useEnvironmentQuery(
    hasWords
      ? inboxTextQuery({
          environmentId: thread.environmentId,
          input: {
            threadId: thread.id,
            requestId,
            revision: requestId ?? `${thread.latestRun?.runId}:${thread.latestRun?.completedAt}`,
          },
        })
      : null,
  );
  const label = {
    approval: gt`Needs approval`,
    question: gt`Asks`,
    action: gt`Needs you to finish a step`,
    guest: gt`A guest sent a message`,
    plan: gt`Plan ready to read`,
    limited: gt`Stopped at a usage limit`,
    failed: gt`Failed`,
    done: gt`Finished`,
  }[kind];
  const words = kind === "failed" ? thread.runtime?.lastError : data;
  return (
    <li>
      <button
        type="button"
        data-inbox-item={entry.key}
        aria-current={current ? "page" : undefined}
        onClick={() => onOpen(entry)}
        className={cn(
          "flex w-full cursor-pointer gap-2.5 rounded-(--control-radius) px-2 py-1.5 text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          current && "bg-sidebar-row-hover",
        )}
      >
        <span aria-hidden className={cn("mt-1.75 size-1.5 shrink-0 rounded-full", DOTS[kind])} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-sm text-sidebar-foreground" dir="auto">
              {thread.title}
            </span>
            {project ? (
              <span className="max-w-2/5 shrink-0 truncate text-xs text-sidebar-muted-foreground">
                {project}
              </span>
            ) : null}
          </span>
          <span className="line-clamp-2 text-xs text-sidebar-muted-foreground" dir="auto">
            {kind === "done" && words ? (
              words
            ) : (
              <>
                <span
                  className={cn(
                    "font-medium",
                    kind === "failed"
                      ? "text-error-foreground"
                      : kind !== "done" && "text-warning-foreground",
                  )}
                >
                  {label}
                </span>
                {words ? ` ${words}` : null}
              </>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}
