import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { LimitPresentations } from "@t3tools/shared/usageLimits";
import { expect, it } from "vite-plus/test";

import { lowestLeft, readAgentUsage, resetDay } from "./usage";

const checkedAt = "2026-12-30T12:00:00.000Z";
const provider = (driver: string, usageLimits: object | undefined, over: object = {}) => ({
  driver,
  instanceId: driver,
  enabled: true,
  installed: true,
  auth: { status: "authenticated" },
  usageLimits,
  ...over,
});
const presentations = (...providers: object[]) =>
  new Map([
    [
      EnvironmentId.make("pc"),
      { entry: { target: { label: "This PC" } }, serverConfig: { providers } },
    ],
  ]) as unknown as LimitPresentations;
const window = (id: string, kind: string, usedPercent: number) => ({
  id,
  kind,
  label: kind,
  usedPercent,
});

it("shows what is left for Claude, and only Gemini's own quota for Gemini", () => {
  const [claude, gemini] = readAgentUsage(
    presentations(
      provider("claudeAgent", {
        checkedAt,
        windows: [window("five_hour", "session", 5), window("seven_day", "weekly", 24)],
      }),
      provider("antigravity", {
        checkedAt,
        windows: [
          window("gemini-5h", "session", 38),
          window("gemini-weekly", "weekly", 59),
          window("3p-weekly", "weekly", 99),
        ],
      }),
    ),
  );
  expect(claude?.accounts[0]?.rows.map((row) => [row.kind, row.left])).toEqual([
    ["session", 95],
    ["weekly", 76],
  ]);
  expect(gemini?.accounts[0]?.rows.map((row) => row.left)).toEqual([62, 41]);
  expect(lowestLeft(gemini!)).toBe(41);
});

it("says why limits are missing and skips agents that are not set up", () => {
  const usage = readAgentUsage(
    presentations(
      provider("codex", { checkedAt, windows: [window("primary", "session", 1)] }),
      provider("claudeAgent", undefined),
      provider("antigravity", { checkedAt, windows: [], needsUsageAccess: true }),
    ),
  );
  expect(usage.map((item) => [item.agent, item.missing?.kind, lowestLeft(item)])).toEqual([
    ["claude", "loading", null],
    ["gemini", "access", null],
  ]);
  expect(
    readAgentUsage(presentations(provider("antigravity", undefined, { enabled: false }))),
  ).toEqual([]);
});

it("gives every weekly reset its weekday and a session none", () => {
  const now = Date.parse("2026-12-30T19:00:00");
  const day = (kind: "session" | "weekly" | "monthly", resetsAt: string) =>
    resetDay({ kind, resetsAt }, now, "en-CA");
  expect(day("session", "2026-12-30T23:00:00")).toBeNull();
  expect(day("weekly", "2026-12-30T23:00:00")).toBe("Wed");
  expect(day("weekly", "2027-01-01T11:00:00")).toBe("Fri");
  expect(day("weekly", "2027-01-05T23:59:00")).toBe("Tue");
  expect(day("monthly", "2027-01-20T11:00:00")).toBe("Jan 20");
});
