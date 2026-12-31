import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { expect, it } from "vite-plus/test";

import { makeThreadFixture } from "../test-fixtures";
import { chatsFirst, mergeTargets, planMerge, splitQuietProjects } from "./projects";

const pc = EnvironmentId.make("pc");
const server = EnvironmentId.make("server");
const group = (key: string, over: object = {}, environments = [pc]) => ({
  projectKey: key,
  isScratch: false,
  archived: false,
  pinned: false,
  memberProjectRefs: environments.map((environmentId) => ({ environmentId, projectId: key })),
  memberProjects: environments.map((environmentId) => ({
    environmentId,
    id: ProjectId.make(key),
    workspaceRoot: `/code/${key}`,
  })),
  ...over,
});
const folder = (key: string, threads = 0, over: object = {}) => ({
  group: group(key, over),
  allThreads: Array.from({ length: threads }),
});
const keys = (folders: ReadonlyArray<{ group: { projectKey: string } }>) =>
  folders.map((item) => item.group.projectKey);

it("puts chats before projects and keeps the rest in order", () => {
  expect(
    keys(chatsFirst([folder("a"), folder("chats", 2, { isScratch: true }), folder("b")])),
  ).toEqual(["chats", "a", "b"]);
});

it("folds away only projects with nothing open", () => {
  const folders = [
    folder("chats", 0, { isScratch: true }),
    folder("busy", 1),
    folder("empty"),
    folder("pinned", 0, { pinned: true }),
    folder("working elsewhere"),
  ];
  const { listed, quiet } = splitQuietProjects(folders, [
    { environmentId: pc, projectId: "working elsewhere" },
  ]);
  expect(keys(listed)).toEqual(["chats", "busy", "pinned", "working elsewhere"]);
  expect(keys(quiet)).toEqual(["empty"]);
});

it("folds nothing when no project is open", () => {
  const folders = [folder("chats", 3, { isScratch: true }), folder("a"), folder("b")];
  expect(splitQuietProjects(folders, [])).toEqual({ listed: folders, quiet: [] });
});

it("offers only projects on the same machines as merge targets", () => {
  const source = group("dupe");
  const groups = [
    source,
    group("same pc"),
    group("other machine", {}, [server]),
    group("both", {}, [pc, server]),
    group("archived", { archived: true }),
    group("chats", { isScratch: true }),
  ];
  expect(mergeTargets(source, groups).map((item) => item.projectKey)).toEqual(["same pc", "both"]);
});

it("moves the project's own chats and leaves ones with their own copy of the code", () => {
  const thread = (id: string, over: object = {}) =>
    makeThreadFixture({
      id: ThreadId.make(id),
      environmentId: pc,
      projectId: ProjectId.make("dupe"),
      ...over,
    });
  const plain = thread("plain");
  const { lineage } = plain;
  const { move, stay } = planMerge(group("dupe"), [
    plain,
    thread("in the project folder", { worktreePath: "/code/dupe" }),
    thread("worktree", { worktreePath: "/worktrees/x" }),
    thread("archived", { archivedAt: "2026-01-01T00:00:00.000Z" }),
    thread("side chat", { lineage: { ...lineage, sideChat: true } }),
    thread("subagent", { lineage: { ...lineage, relationshipToParent: "subagent" } }),
    thread("elsewhere", { projectId: ProjectId.make("other") }),
  ]);
  expect(move.map((item) => item.id)).toEqual(["plain", "in the project folder"]);
  expect(stay.map((item) => item.id)).toEqual(["worktree"]);
});
