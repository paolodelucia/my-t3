/** My front end: which projects lead the sidebar, which fold away, and how two become one. */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

type ThreadRef = Pick<EnvironmentThreadShell, "environmentId" | "projectId">;

interface ProjectGroup {
  readonly projectKey: string;
  readonly isScratch?: boolean | undefined;
  readonly archived: boolean;
  readonly pinned: boolean;
  readonly memberProjectRefs: ReadonlyArray<{
    readonly environmentId: string;
    readonly projectId: string;
  }>;
}

export function isInProject(
  group: Pick<ProjectGroup, "memberProjectRefs">,
  thread: { readonly environmentId: string; readonly projectId: string },
): boolean {
  return group.memberProjectRefs.some(
    (ref) => ref.environmentId === thread.environmentId && ref.projectId === thread.projectId,
  );
}

/** Threads without a project are my chats, and they lead the list. */
export function chatsFirst<TFolder extends { readonly group: Pick<ProjectGroup, "isScratch"> }>(
  folders: readonly TFolder[],
): readonly TFolder[] {
  return [
    ...folders.filter((folder) => folder.group.isScratch),
    ...folders.filter((folder) => !folder.group.isScratch),
  ];
}

/**
 * Projects with nothing open fold into one row. They all stay listed when none is busy, because
 * a sidebar that shows only "3 quiet projects" hides more than it helps.
 */
export function splitQuietProjects<
  TFolder extends { readonly group: ProjectGroup; readonly allThreads: readonly unknown[] },
>(
  folders: readonly TFolder[],
  openElsewhere: ReadonlyArray<{ readonly environmentId: string; readonly projectId: string }>,
): { readonly listed: readonly TFolder[]; readonly quiet: readonly TFolder[] } {
  const isQuiet = ({ group, allThreads }: TFolder) =>
    !group.isScratch &&
    !group.archived &&
    !group.pinned &&
    allThreads.length === 0 &&
    !openElsewhere.some((thread) => isInProject(group, thread));
  const listed = folders.filter((folder) => !isQuiet(folder));
  if (!listed.some((folder) => !folder.group.isScratch)) return { listed: folders, quiet: [] };
  return { listed, quiet: folders.filter(isQuiet) };
}

interface MergeGroup extends ProjectGroup {
  readonly memberProjects: ReadonlyArray<{
    readonly environmentId: EnvironmentThreadShell["environmentId"];
    readonly id: EnvironmentThreadShell["projectId"];
    readonly workspaceRoot: string;
  }>;
}

/** Projects the source can merge into: a thread cannot change machines, so each must be there. */
export function mergeTargets<TGroup extends MergeGroup>(
  source: MergeGroup,
  groups: readonly TGroup[],
): readonly TGroup[] {
  return groups.filter(
    (group) =>
      group.projectKey !== source.projectKey &&
      !group.isScratch &&
      !group.archived &&
      source.memberProjects.every((member) =>
        group.memberProjects.some((candidate) => candidate.environmentId === member.environmentId),
      ),
  );
}

type MergeThread = ThreadRef &
  Pick<EnvironmentThreadShell, "id" | "title" | "archivedAt" | "worktreePath" | "lineage">;

/**
 * The threads a merge moves. One with its own copy of the code stays, since moving it would
 * switch it to the other project's folder. Side chats and subagents belong to their parent.
 */
export function planMerge<TThread extends MergeThread>(
  source: MergeGroup,
  threads: readonly TThread[],
): { readonly move: readonly TThread[]; readonly stay: readonly TThread[] } {
  const own = threads.filter(
    (thread) =>
      thread.archivedAt === null &&
      thread.lineage.sideChat !== true &&
      thread.lineage.relationshipToParent !== "subagent" &&
      isInProject(source, thread),
  );
  const hasOwnCopy = (thread: TThread) =>
    thread.worktreePath !== null &&
    !source.memberProjects.some(
      (member) =>
        member.environmentId === thread.environmentId &&
        member.workspaceRoot === thread.worktreePath,
    );
  return {
    move: own.filter((thread) => !hasOwnCopy(thread)),
    stay: own.filter(hasOwnCopy),
  };
}
