import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import type { ContextMenuSource } from "@t3tools/contracts/ipc";
import {
  ChevronDownIcon,
  EllipsisIcon,
  MessagesSquareIcon,
  PinIcon,
  SquarePenIcon,
  PlusIcon,
} from "lucide-react";
import { useGT } from "gt-react";
import { memo, useState } from "react";

import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { contextMenuSourceOf } from "../../contextMenuSource";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useUiStateStore } from "../../uiStateStore";
import { countProjectActivity } from "../../custom/orchestrator";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { ProjectFavicon } from "../ProjectFavicon";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

const PROJECT_DRAG_TYPE = "application/x-t3-project-folder";

const ACTIVITY_CLASS_NAME = {
  attention: "bg-warning",
  failed: "bg-error",
  working: "bg-primary",
  unread: "bg-success",
} as const;
const ACTIVITY_ORDER = ["attention", "failed", "working", "unread"] as const;

function folderSection(group: SidebarProjectSnapshot) {
  return group.archived ? "archived" : group.pinned ? "pinned" : "open";
}

/** The folder's sidebar tree row; its thread rows name it as their parent. */
export function sidebarFolderRowId(projectKey: string) {
  return `folder:${projectKey}`;
}

/**
 * A project in my sidebar, or "Chats" for the threads without one. Clicking it opens the
 * project's orchestrator when it has one and folds it otherwise; hovering turns the icon into
 * a chevron that always folds. A folded project says what its threads are doing.
 */
export const SidebarProjectFolderHeader = memo(function SidebarProjectFolderHeader(props: {
  group: SidebarProjectSnapshot;
  collapsed: boolean;
  hiddenThreads: readonly EnvironmentThreadShell[];
  threads: readonly EnvironmentThreadShell[];
  onOpen: (group: SidebarProjectSnapshot) => void;
  onDragProject: ((key: string | null) => void) | undefined;
  draggedProject: SidebarProjectSnapshot | undefined;
  onDropProject: (group: SidebarProjectSnapshot) => void;
  onToggle: (group: SidebarProjectSnapshot) => void;
  onNewThread: (group: SidebarProjectSnapshot) => void;
  onContextMenu: (
    group: SidebarProjectSnapshot,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
}) {
  const gt = useGT();
  const { group, collapsed, hiddenThreads } = props;
  const name = group.isScratch
    ? gt({ context: "sidebar section for threads without a project" })`Chats`
    : group.displayName;
  const machine =
    group.environmentPresence === "remote-only"
      ? (group.memberProjects[0]?.environmentLabel ?? null)
      : null;
  const [dragOver, setDragOver] = useState(false);
  const [cutOffName, setCutOffName] = useState<string | null>(null);
  const canDrop =
    props.onDragProject &&
    props.draggedProject &&
    props.draggedProject !== group &&
    folderSection(props.draggedProject) === folderSection(group);
  if (dragOver && !canDrop) setDragOver(false);
  const rowId = sidebarFolderRowId(group.projectKey);
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const activity = countProjectActivity(
    props.threads.map((thread) => ({
      ...thread,
      lastVisitedAt: resolveThreadLastVisitedAt(
        thread.lastVisitedAt,
        localLastVisitedAtById[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
      ),
    })),
  );
  const activityLabel = {
    attention: gt`${{ count: activity.attention }} waiting on you`,
    failed: gt`${{ count: activity.failed }} failed`,
    working: gt`${{ count: activity.working }} working`,
    unread: gt`${{ count: activity.unread }} done`,
  };
  // Open, the rows below show it themselves.
  const activeStates = collapsed ? ACTIVITY_ORDER.filter((state) => activity[state] > 0) : [];
  const hasCount = collapsed && hiddenThreads.length > 0;
  const canFold = props.threads.length > 0;
  return (
    <li
      data-testid="sidebar-project-folder"
      className="group/project-folder relative mt-3 list-none first:mt-0"
    >
      <button
        type="button"
        data-sidebar-row={rowId}
        data-project-folder={group.projectKey}
        aria-expanded={props.threads.length > 0 ? !collapsed : undefined}
        draggable={!!props.onDragProject}
        onDragStart={(event) => {
          event.dataTransfer.setData(PROJECT_DRAG_TYPE, "");
          event.dataTransfer.effectAllowed = "move";
          props.onDragProject?.(group.projectKey);
        }}
        onDragEnd={() => props.onDragProject?.(null)}
        onDragOver={(event) => {
          if (!canDrop || !event.dataTransfer.types.includes(PROJECT_DRAG_TYPE)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          setDragOver(true);
        }}
        onDragLeave={(event) => {
          if (
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          )
            return;
          setDragOver(false);
        }}
        onDrop={(event) => {
          if (!canDrop || !event.dataTransfer.types.includes(PROJECT_DRAG_TYPE)) return;
          event.preventDefault();
          setDragOver(false);
          props.onDropProject(group);
        }}
        data-thread-move-over={dragOver ? "" : undefined}
        onClick={() => props.onOpen(group)}
        onContextMenu={(event) => {
          event.preventDefault();
          props.onContextMenu(
            group,
            { x: event.clientX, y: event.clientY },
            contextMenuSourceOf(event),
          );
        }}
        className="flex min-h-8 w-full cursor-pointer [&[draggable=true]]:cursor-grab items-center gap-2.5 rounded-(--control-radius) py-1 ps-(--sidebar-row-content-inset) pe-9 text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-thread-move-over:bg-sidebar-row-hover data-thread-move-over:ring-1 data-thread-move-over:ring-inset data-thread-move-over:ring-primary/70"
      >
        <span
          className={cn(
            "flex shrink-0",
            canFold &&
              "group-hover/project-folder:invisible group-has-[[data-folder-toggle]:focus]/project-folder:invisible",
          )}
        >
          {group.isScratch ? (
            <MessagesSquareIcon aria-hidden className="size-4 text-sidebar-muted-foreground" />
          ) : (
            <ProjectFavicon
              project={group}
              fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
              className="pointer-events-none size-4"
            />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-baseline gap-1.5">
            <SharedTooltipTrigger
              render={
                <span
                  ref={(label) => {
                    if (label === null) return;
                    return observeResize(label, () =>
                      setCutOffName(label.scrollWidth > label.clientWidth ? name : null),
                    );
                  }}
                  className="min-w-0 truncate text-sm font-semibold text-sidebar-foreground"
                  dir={textDirection(name)}
                />
              }
              label={name}
              align="start"
              disabled={cutOffName !== name}
            >
              {name}
            </SharedTooltipTrigger>
            {machine ? (
              <span className="max-w-1/2 shrink-0 truncate text-xs text-sidebar-muted-foreground">
                {machine}
              </span>
            ) : null}
          </span>
          {activeStates.length > 0 ? (
            <span
              data-testid="sidebar-project-activity"
              className="flex min-w-0 items-center gap-2.5 overflow-hidden text-xs text-sidebar-muted-foreground"
            >
              {activeStates.map((state) => (
                <span
                  key={state}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5",
                    state === "attention" && "font-medium text-warning-foreground",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn("size-1.5 rounded-full", ACTIVITY_CLASS_NAME[state])}
                  />
                  {activityLabel[state]}
                </span>
              ))}
            </span>
          ) : null}
        </span>
        {group.pinned ? (
          <PinIcon
            aria-label={gt`Pinned`}
            role="img"
            className="size-3 shrink-0 text-sidebar-muted-foreground"
          />
        ) : null}
        {hasCount ? (
          <span
            className={cn(
              "text-xs tabular-nums text-sidebar-muted-foreground",
              !group.isScratch &&
                "group-hover/project-folder:invisible group-has-[[data-sidebar-action-for]:focus]/project-folder:invisible pointer-coarse:invisible",
            )}
          >
            {hiddenThreads.length}
          </span>
        ) : null}
      </button>
      {canFold ? (
        <button
          type="button"
          tabIndex={-1}
          data-folder-toggle
          data-sidebar-action-for={rowId}
          aria-label={
            collapsed
              ? gt`Show threads in ${{ project: name }}`
              : gt`Hide threads in ${{ project: name }}`
          }
          onClick={() => props.onToggle(group)}
          className="absolute top-0 left-0 flex h-8 w-8.5 cursor-pointer items-center justify-center rounded-(--control-radius) text-sidebar-muted-foreground opacity-0 group-hover/project-folder:opacity-100 hover:text-sidebar-foreground focus:opacity-100"
        >
          <ChevronDownIcon
            aria-hidden
            className={cn("size-3.5 transition-transform", collapsed && "-rotate-90")}
          />
        </button>
      ) : null}
      <span className="absolute top-0 right-1.5 flex h-8 items-center">
        <span
          className={cn(
            "flex",
            !group.isScratch &&
              "opacity-0 group-hover/project-folder:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100",
          )}
        >
          <SharedTooltipTrigger
            render={
              <Button
                data-sidebar-action-for={rowId}
                size="icon-xs"
                variant="ghost-muted"
                aria-label={group.isScratch ? gt`New chat` : gt`New thread in ${{ project: name }}`}
                onClick={() => props.onNewThread(group)}
              />
            }
            label={group.isScratch ? gt`New chat` : gt`New thread in ${{ project: name }}`}
          >
            {group.isScratch ? <SquarePenIcon aria-hidden /> : <PlusIcon aria-hidden />}
          </SharedTooltipTrigger>
        </span>
        {group.isScratch ? null : (
          <Button
            data-sidebar-action-for={rowId}
            size="icon-xs"
            variant="ghost-muted"
            aria-haspopup="menu"
            aria-label={gt`${{ project: name }} menu`}
            onClick={(event) => {
              const bounds = event.currentTarget.getBoundingClientRect();
              props.onContextMenu(
                group,
                { x: bounds.left, y: bounds.bottom + 4 },
                contextMenuSourceOf(event),
              );
            }}
          >
            <EllipsisIcon aria-hidden />
          </Button>
        )}
      </span>
    </li>
  );
});
