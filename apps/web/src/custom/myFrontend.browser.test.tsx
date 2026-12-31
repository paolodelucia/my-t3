// oxlint-disable t3code/no-mock-soup-in-tests, t3code/no-wall-clock-in-tests -- boots the app the way Sidebar.shortcuts.browser.test.tsx does; reset times only feed the screenshot.
import "~/index.css";
import type * as Context from "effect/Context";
import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as Schema from "effect/Schema";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

// The thread route loads ChatView lazily; its first transform would eat the test's timeout.
import "~/components/ChatView";
import {
  CLAUDE_PROVIDER,
  ENVIRONMENT_ID,
  type FakeDriver,
  installFakeEnvironment,
  threadWithHistory,
} from "../../test/fakeEnvironment";
import { openApp } from "../../test/openApp";
import { setLocalStorageItem } from "../hooks/useLocalStorage";
import { updateClientSettings } from "../hooks/useSettings";
import { applyMidnightOnce } from "./midnight";

// The socket is the only fake layer.
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const effort = {
  optionDescriptors: [
    {
      id: "effort",
      type: "select",
      label: "Effort",
      options: [
        { id: "low", label: "Low" },
        { id: "medium", label: "Medium" },
        { id: "high", label: "High", isDefault: true },
      ],
    },
  ],
};
const model = (slug: string, name: string) => ({
  slug,
  name,
  isCustom: false,
  capabilities: effort,
});
const checkedAt = "2026-12-30T12:00:00.000Z";
const hours = (count: number) => new Date(Date.now() + count * 3_600_000).toISOString();
const claude = {
  ...CLAUDE_PROVIDER,
  models: [model("claude-opus-5-6", "Opus 5.6"), model("claude-sonnet-5-6", "Sonnet 5.6")],
  usageLimits: {
    checkedAt,
    windows: [
      { id: "five_hour", kind: "session", label: "Session", usedPercent: 5, resetsAt: hours(3) },
      { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 24, resetsAt: hours(60) },
    ],
  },
};
const gemini = {
  ...CLAUDE_PROVIDER,
  instanceId: "antigravity",
  driver: "antigravity",
  models: [model("gemini-neon", "Gemini Neon")],
  usageLimits: { checkedAt, windows: [], needsUsageAccess: true },
};
const selection = {
  instanceId: ProviderInstanceId.make("claudeAgent"),
  model: "claude-opus-5-6",
};

it("runs the whole app with usage under the thread details and number keys for model and effort", async () => {
  using _environment = installFakeEnvironment(
    [
      { ...threadWithHistory("weather", 2, selection), title: "Fix the weather feed" },
      { ...threadWithHistory("stats", 1, selection), title: "Elevation page" },
    ],
    {
      providers: [claude, gemini],
      settings: {
        providerInstances: { antigravity: { driver: "antigravity", enabled: true, config: {} } },
      },
      extraProjects: [
        { id: ProjectId.make("p2"), title: "Plant Sensor" },
        { id: ProjectId.make("p3"), title: "Recipes" },
      ],
    },
  );
  setLocalStorageItem("my-frontend:midnight-applied", false, Schema.Boolean);
  applyMidnightOnce();
  await page.viewport(1440, 900);
  await using _app = await openApp(`/${ENVIRONMENT_ID}/weather`);
  await updateClientSettings({ boringSidebarEnabled: true });
  const editor = page.getByTestId("composer-editor");
  await expect.element(editor).toBeVisible();

  const usage = page.getByTestId("usage-panel");
  await expect.element(usage.getByRole("progressbar", { name: "Claude Weekly" })).toBeVisible();
  await expect.element(usage.getByText("76% left")).toBeVisible();
  await expect.element(usage.getByRole("button", { name: "Set up" })).toBeVisible();
  const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
  const details = box("[data-thread-details-card]");
  const bubble = box('[data-testid="usage-panel"]');
  expect([bubble.left, bubble.width]).toEqual([details.left, details.width]);
  expect(bubble.top - details.bottom).toBe(12);

  // One click swaps navy for T3's own black, and back.
  const canvas = () =>
    getComputedStyle(document.querySelector("[data-chat-header]")!).backgroundColor;
  const navy = canvas();
  await userEvent.click(page.getByRole("button", { name: "Switch to black" }));
  await expect.poll(canvas).toBe("rgb(0, 0, 0)");
  await page.screenshot({ path: "../../../../docs/my-frontend-black.png" });
  await userEvent.click(page.getByRole("button", { name: "Switch to navy" }));
  await expect.poll(canvas).toBe(navy);

  // Holding Alt lists the keys; letting go hides them.
  const trigger = () => document.querySelector(".group\\/model-trigger")?.textContent;
  await userEvent.click(editor);
  await userEvent.keyboard("{Alt>}");
  const keys = page.getByTestId("model-keys");
  await expect.element(keys).toBeVisible();
  await page.screenshot({ path: "../../../../docs/my-frontend-keys.png" });
  await expect.element(keys.getByText("Gemini Neon")).toBeVisible();
  await userEvent.keyboard("2{/Alt}");
  await expect.poll(trigger).toContain("Sonnet 5.6");
  await expect.poll(() => keys.query()).toBeNull();
  await userEvent.keyboard("{Alt>}{Shift>}{Digit1}{/Shift}{/Alt}");
  await expect.poll(trigger).toContain("Low");
  expect(editor.element().textContent).toBe("");

  // Folded, the bubble still shows the tightest limit.
  await userEvent.click(usage.getByRole("button", { name: "Hide usage" }));
  await expect
    .element(usage.getByRole("img", { name: "Claude: 76% left at the lowest" }))
    .toBeVisible();
  await userEvent.click(usage.getByRole("button", { name: "Show usage" }));
  await expect.element(usage.getByRole("progressbar", { name: "Claude Session" })).toBeVisible();
  await page.screenshot({ path: "../../../../docs/my-frontend.png" });
});
