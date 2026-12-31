import { describe, expect, it } from "vite-plus/test";

import { findOrchestrator, orchestratorFirst } from "./orchestrator";

const thread = (id: string, title: string, over: Record<string, unknown> = {}) =>
  ({
    id,
    title,
    environmentId: "local",
    projectId: "app",
    archivedAt: null,
    settledOverride: null,
    createdAt: `2026-01-0${id}T00:00:00.000Z`,
    ...over,
  }) as unknown as Parameters<typeof findOrchestrator>[1][number] & { id: string };
const app = { memberProjectRefs: [{ environmentId: "local", projectId: "app" }] };

describe("findOrchestrator", () => {
  it("picks the project's own open orchestrator over settled, archived and other projects' ones", () => {
    const threads = [
      thread("1", "Orchestrator", { settledOverride: "settled" }),
      thread("2", "Orchestrator", { archivedAt: "2026-01-09T00:00:00.000Z" }),
      thread("3", "Orchestrator", { projectId: "other" }),
      thread("4", "Fix the orchestrator"),
      thread("5", " orchestrator "),
    ];
    expect(findOrchestrator(app, threads)).toBe(threads[4]);
    expect(findOrchestrator(app, threads.slice(0, 4))).toBe(threads[0]);
    expect(findOrchestrator(app, threads.slice(1, 4))).toBeNull();
  });
});

it("lists the orchestrator first and keeps the other threads in order", () => {
  const threads = [thread("1", "B"), thread("2", "A"), thread("3", "Orchestrator")];
  expect(orchestratorFirst(threads).map((item) => item.title)).toEqual(["Orchestrator", "B", "A"]);
});
