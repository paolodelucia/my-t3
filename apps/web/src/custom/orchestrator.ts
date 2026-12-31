/**
 * My front end: one orchestrator per project.
 *
 * A project's orchestrator is its thread titled "Orchestrator". There is no other state, so it
 * works the same on every device. A project has none until its menu asks for one.
 */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveProjectFolderDot } from "@t3tools/client-runtime/state/thread-list";

type OrchestratorCandidate = Pick<
  EnvironmentThreadShell,
  "title" | "environmentId" | "projectId" | "archivedAt" | "settledOverride" | "createdAt"
>;

export const ORCHESTRATOR_TITLE = "Orchestrator";
/** Retiring one renames it to this, so turning it back on finds the same chat. */
export const RETIRED_ORCHESTRATOR_TITLE = "Past orchestrator";

export function isOrchestrator(thread: Pick<EnvironmentThreadShell, "title">): boolean {
  return hasTitle(thread, ORCHESTRATOR_TITLE);
}

function hasTitle(thread: Pick<EnvironmentThreadShell, "title">, title: string): boolean {
  return thread.title.trim().toLowerCase() === title.toLowerCase();
}

/** The project's orchestrator: an open one before a settled one, then the oldest. */
export function findOrchestrator<TThread extends OrchestratorCandidate>(
  group: {
    readonly memberProjectRefs: ReadonlyArray<{
      readonly environmentId: string;
      readonly projectId: string;
    }>;
  },
  threads: readonly TThread[],
  title: string = ORCHESTRATOR_TITLE,
): TThread | null {
  const rank = (thread: TThread) => (thread.settledOverride === "settled" ? 1 : 0);
  let best: TThread | null = null;
  for (const thread of threads) {
    if (thread.archivedAt !== null || !hasTitle(thread, title)) continue;
    const inProject = group.memberProjectRefs.some(
      (ref) => ref.environmentId === thread.environmentId && ref.projectId === thread.projectId,
    );
    if (!inProject) continue;
    if (
      best === null ||
      rank(thread) < rank(best) ||
      (rank(thread) === rank(best) && thread.createdAt < best.createdAt)
    )
      best = thread;
  }
  return best;
}

/** Orchestrators lead their folder; everything else keeps its order. */
export function orchestratorFirst<TThread extends Pick<EnvironmentThreadShell, "title">>(
  threads: readonly TThread[],
): readonly TThread[] {
  if (!threads.some(isOrchestrator)) return threads;
  return [
    ...threads.filter(isOrchestrator),
    ...threads.filter((thread) => !isOrchestrator(thread)),
  ];
}

export interface ProjectActivity {
  readonly attention: number;
  readonly failed: number;
  readonly working: number;
  readonly unread: number;
}

/** How many of a project's threads are in each state the folder reports. */
export function countProjectActivity(
  threads: ReadonlyArray<Parameters<typeof resolveProjectFolderDot>[0][number]>,
): ProjectActivity {
  const counts = { attention: 0, failed: 0, working: 0, unread: 0 };
  for (const thread of threads) {
    const state = resolveProjectFolderDot([thread]);
    if (state !== null) counts[state] += 1;
  }
  return counts;
}

/** Prefilled, never sent: the user reads it and presses Send. */
export const ORCHESTRATOR_PROMPT = `First, rename this thread to exactly "Orchestrator".

You are the orchestrator for this project, and the only thread I plan to talk to. You have my standing permission to start and message threads in this project only.

- Answer quick questions yourself. For real work, tell me the plan, and once I say go, start a thread with a full brief: goal, context, limits, and what "done" means. Have it wake you when it finishes.
- If two threads would edit code at the same time, give each its own worktree.
- Check the result yourself before telling me it's done.
- Only bring me decisions that are mine. Always ask before anything is merged, deployed, deleted, sent or paid for.
- Keep decisions and open items in orchestrator-notes.md. Read it before each reply and update it when something changes.

Start by reading the project and telling me what it is, what looks unfinished, and what you'd do first. Don't start any threads yet.`;
