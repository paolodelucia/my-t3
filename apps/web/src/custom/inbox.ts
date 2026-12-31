/** My front end: what is waiting on me, across every project. */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts/orchestrationV2";

export type InboxKind =
  | "approval"
  | "question"
  | "action"
  | "guest"
  | "plan"
  | "limited"
  | "failed"
  | "done";

export interface InboxEntry<TThread> {
  readonly key: string;
  readonly kind: InboxKind;
  /** When it started waiting. */
  readonly at: number;
  readonly thread: TThread;
}

type InboxThread = Parameters<typeof resolveThreadListRowStatus>[0] &
  Pick<
    EnvironmentThreadShell,
    | "environmentId"
    | "id"
    | "hasActionableProposedPlan"
    | "interactionMode"
    | "limitRecovery"
    | "pendingUserInputAt"
    | "updatedAt"
  >;

function inboxKind(thread: InboxThread): InboxKind | null {
  const status = resolveThreadListRowStatus(thread);
  switch (status) {
    case "approval":
    case "action":
    case "failed":
      return status;
    case "input":
      return "question";
    case "request":
      return "guest";
    case "limited":
      // It picks itself up after the reset, so there is nothing to do.
      return thread.limitRecovery?.autoResume ? null : "limited";
    case "ready":
      if (thread.interactionMode === "plan" && thread.hasActionableProposedPlan) return "plan";
      return hasUnseenCompletion(thread) ? "done" : null;
    default:
      return null;
  }
}

/** Requests hold an agent up, failures may need a retry, finished work can wait. */
const rank = (kind: InboxKind) => (kind === "done" ? 2 : kind === "failed" ? 1 : 0);

function compareEntries(a: InboxEntry<unknown>, b: InboxEntry<unknown>): number {
  return rank(a.kind) - rank(b.kind) || b.at - a.at || a.key.localeCompare(b.key);
}

export function listInbox<TThread extends InboxThread>(
  threads: readonly TThread[],
): ReadonlyArray<InboxEntry<TThread>> {
  return threads
    .flatMap((thread): Array<InboxEntry<TThread>> => {
      const kind = inboxKind(thread);
      if (kind === null) return [];
      const since =
        kind === "question" || kind === "action"
          ? thread.pendingUserInputAt
          : thread.latestRun?.completedAt;
      return [
        {
          key: `${thread.environmentId}:${thread.id}`,
          kind,
          at: Date.parse(since ?? thread.updatedAt),
          thread,
        },
      ];
    })
    .sort(compareEntries);
}

/**
 * The entry after `current`, wrapping around. Opening finished work takes it off the list, so the
 * place is found by order instead of position; otherwise one open question would trap the key.
 */
export function nextInInbox<TThread>(
  entries: ReadonlyArray<InboxEntry<TThread>>,
  current: InboxEntry<unknown> | null,
): InboxEntry<TThread> | null {
  if (current === null) return entries[0] ?? null;
  const others = entries.filter((entry) => entry.key !== current.key);
  return others.find((entry) => compareEntries(entry, current) > 0) ?? others[0] ?? null;
}

const EXCERPT_LENGTH = 180;

/** Markdown as one plain line. A heading only names what follows, so the words come first. */
export function excerpt(markdown: string): string {
  const text = markdown
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s.*$/gm, " ")
    .replace(/^\s*(>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/^[\s|:-]+$/gm, " ")
    .replace(/\*\*|__|`|\|/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH).trimEnd()}…` : text;
}

/** The words an entry shows: the open question or request, or the agent's last message. */
export function inboxText(
  projection: Pick<OrchestrationV2ThreadProjection, "visibleTurnItems">,
  requestId: string | null,
): string | null {
  for (const { item } of projection.visibleTurnItems.toReversed()) {
    if (requestId !== null) {
      if (item.type === "user_input_request" && item.requestId === requestId)
        return excerpt(item.questions[0]?.question ?? "") || null;
      if (item.type === "approval_request" && item.requestId === requestId)
        return excerpt(item.prompt ?? item.reason ?? "") || null;
    } else if (item.type === "assistant_message" && item.text.trim() !== "") {
      return excerpt(item.text) || null;
    }
  }
  return null;
}
