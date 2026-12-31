import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { part, plural, useGT, useMessages } from "gt-react";
import { useState } from "react";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { Button } from "../components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../components/ui/dialog";
import { Radio, RadioGroup } from "../components/ui/radio-group";
import { toastManager } from "../components/ui/toast";
import { useProjectGroupUpdate } from "../hooks/useProjectGroupUpdate";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { readUnloadedThreadCount } from "../state/olderSettledShelf";
import { projectEnvironment } from "../state/projects";
import { useAtomCommand } from "../state/use-atom-command";
import { textDirection } from "../textDirection";
import { planMerge } from "./projects";

/** Moves a duplicate project's threads into another project, then archives the empty one. */
export function MergeProjectDialog({
  source,
  targets,
  threads,
  onClose,
}: {
  readonly source: SidebarProjectSnapshot;
  readonly targets: readonly SidebarProjectSnapshot[];
  readonly threads: readonly EnvironmentThreadShell[];
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const [targetKey, setTargetKey] = useState("");
  const [pending, setPending] = useState(false);
  const [problems, setProblems] = useState<readonly string[]>([]);
  const move = useAtomCommand(projectEnvironment.moveThreadWorkspace, { reportFailure: false });
  const { updateProjectGroup } = useProjectGroupUpdate();
  const target = targets.find((candidate) => candidate.projectKey === targetKey);
  const plan = planMerge(source, threads);
  const unloaded = readUnloadedThreadCount(source.memberProjects, threads);
  const count = plan.move.length;

  const merge = async () => {
    if (!target || pending) return;
    setPending(true);
    setProblems([]);
    const failed: string[] = [];
    // One at a time: the server reads each thread's activity before it lets it move.
    for (const thread of plan.move) {
      const destination = target.memberProjects.find(
        (member) => member.environmentId === thread.environmentId,
      );
      if (!destination) continue;
      const result = await move({
        environmentId: thread.environmentId,
        input: { threadId: thread.id, target: { type: "project", projectId: destination.id } },
      });
      if (result._tag === "Failure") {
        const reason =
          errorDisplayMessage(squashAtomCommandFailure(result), m) ?? gt`It could not be moved.`;
        failed.push(`${thread.title}: ${reason}`);
      }
    }
    // Archiving would hide whatever is still inside, so it waits until nothing is.
    const emptied = failed.length === 0 && plan.stay.length === 0 && unloaded === 0;
    const archived =
      emptied &&
      (
        await updateProjectGroup(
          source.memberProjects,
          { archived: true },
          gt`The chats moved, but the old project could not be archived`,
        )
      )._tag === "Success";
    setPending(false);
    if (failed.length > 0) {
      setProblems(failed);
      return;
    }
    toastManager.add({
      type: "success",
      title: gt`Merged into ${{ project: target.displayName }}`,
      description: archived
        ? gt`${{ project: source.displayName }} is archived. Its files are still where they were.`
        : gt`${{ project: source.displayName }} stays in the list because something is still in it.`,
    });
    onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogPopup className="max-h-[min(36rem,80dvh)] max-w-md" showCloseButton={!pending}>
        <DialogHeader className="shrink-0">
          <DialogTitle>{gt`Merge ${{ project: source.displayName }} into…`}</DialogTitle>
          <DialogDescription>
            {count === 0
              ? gt`It has no chats to move.`
              : gt`${plural(
                  { count },
                  {
                    one: part`Its ${{ count }} chat moves over and works in the other project's folder from then on.`,
                    other: part`Its ${{ count }} chats move over and work in the other project's folder from then on.`,
                  },
                )}`}{" "}
            {gt`Files stay where they are.`}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="space-y-4">
            <RadioGroup
              aria-label={gt`Project to merge into`}
              value={targetKey}
              onValueChange={(value) => setTargetKey(String(value))}
              disabled={pending}
            >
              {targets.map((candidate) => (
                <label
                  key={candidate.projectKey}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3"
                >
                  <Radio value={candidate.projectKey} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      <ProjectFavicon project={candidate} className="size-4" defer />
                      <span dir={textDirection(candidate.displayName)}>
                        {candidate.displayName}
                      </span>
                    </span>
                    <span className="block font-mono text-xs break-all text-muted-foreground">
                      {candidate.workspaceRoot}
                    </span>
                  </span>
                </label>
              ))}
            </RadioGroup>
            {plan.stay.length > 0 ? (
              <p className="text-sm text-muted-foreground">
                {gt`These stay, because each has its own copy of the code: ${{
                  chats: plan.stay.map((thread) => thread.title).join(", "),
                }}`}
              </p>
            ) : null}
            {unloaded > 0 ? (
              <p className="text-sm text-muted-foreground">
                {gt`Older settled chats that are not loaded stay too.`}
              </p>
            ) : null}
            {problems.length > 0 ? (
              <div role="alert" className="space-y-1 text-sm text-destructive">
                <p>{gt`Some chats did not move. Fix these, then merge again:`}</p>
                <ul className="list-disc ps-4">
                  {problems.map((problem) => (
                    <li key={problem}>{problem}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </DialogPanel>
        <DialogFooter className="shrink-0">
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {gt`Cancel`}
          </Button>
          <Button onClick={() => void merge()} disabled={pending || !target}>
            {pending ? gt`Merging…` : gt`Merge`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
