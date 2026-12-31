import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { expect, it } from "vite-plus/test";

import { makeThreadFixture } from "../test-fixtures";
import { excerpt, type InboxEntry, listInbox, nextInInbox } from "./inbox";

const environmentId = EnvironmentId.make("local");
const visited = "2026-01-01T10:00:00.000Z";
const thread = (id: string, over: object = {}) => ({
  ...makeThreadFixture({ environmentId, id: ThreadId.make(id) }),
  lastVisitedAt: visited,
  ...over,
});
const run = (status: string, completedAt: string) => ({
  latestRun: { runId: "run", status, requestedAt: visited, startedAt: visited, completedAt },
  runtime: { status, lastErrorClass: null },
});

it("lists requests, then failures, then finished work, newest first, and leaves the rest out", () => {
  const list = listInbox([
    thread("read", run("completed", "2026-01-01T09:00:00.000Z")),
    thread("done-early", run("completed", "2026-01-01T11:00:00.000Z")),
    thread("done-late", run("completed", "2026-01-01T12:00:00.000Z")),
    thread("stopped", run("interrupted", "2026-01-01T12:00:00.000Z")),
    thread("broke", run("failed", "2026-01-01T11:00:00.000Z")),
    thread("asks", { hasPendingUserInput: true, pendingUserInputAt: "2026-01-01T08:00:00.000Z" }),
    thread("busy", { runtime: { status: "running" } }),
    thread("limited", {
      runtime: { status: "failed", lastErrorClass: "usage_limit" },
      limitRecovery: { autoResume: false },
    }),
    thread("resumes-itself", {
      runtime: { status: "failed", lastErrorClass: "usage_limit" },
      limitRecovery: { autoResume: true },
    }),
  ] as Parameters<typeof listInbox>[0]);
  expect(list.map(({ kind, thread: { id } }) => `${id}: ${kind}`)).toEqual([
    "asks: question",
    "limited: limited",
    "broke: failed",
    "done-late: done",
    "done-early: done",
  ]);
});

it("moves on from finished work that left the list instead of returning to an open question", () => {
  const entry = (key: string, kind: "question" | "done", at: number): InboxEntry<null> => ({
    key,
    kind,
    at,
    thread: null,
  });
  const question = entry("question", "question", 1);
  const late = entry("late", "done", 3);
  const early = entry("early", "done", 2);
  expect(nextInInbox([question, late, early], null)).toBe(question);
  expect(nextInInbox([question, late, early], question)).toBe(late);
  expect(nextInInbox([question, early], late)).toBe(early);
  expect(nextInInbox([question], early)).toBe(question);
  expect(nextInInbox([question], question)).toBeNull();
});

it("turns a reply into one plain line", () => {
  expect(
    excerpt("## Done\n\n- **Fixed** `a_b.ts`, see [the notes](/n.md)\n\n```ts\nconst x = 1;\n```"),
  ).toBe("Fixed a_b.ts, see the notes");
  expect(excerpt("| Day | Rain |\n| --- | --- |\n| Mon | 4 mm |")).toBe("Day Rain Mon 4 mm");
  expect(excerpt("x".repeat(500))).toHaveLength(181);
});
