// oxlint-disable t3code/no-mock-soup-in-tests, t3code/no-wall-clock-in-tests -- boots the app the way Sidebar.shortcuts.browser.test.tsx does; reset times only feed the screenshot.
import "~/index.css";
import type * as Context from "effect/Context";
import {
  NodeId,
  ProjectId,
  RunId,
  RuntimeRequestId,
  TurnItemId,
} from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

// These load lazily; their first transform would eat the test's timeout.
import "~/components/ChatView";
import "~/components/ThreadTerminalDrawer";
import {
  answerRpc,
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
      { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 82, resetsAt: hours(60) },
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

const visited = DateTime.makeUnsafe("2026-03-17T19:12:28.000Z");
const ended = DateTime.makeUnsafe("2026-03-17T19:40:00.000Z");
const reply = (name: string, title: string, projectId: string, text: string) => {
  const thread = threadWithHistory(name, 1, selection);
  return {
    ...thread,
    title,
    items: thread.items.map((item) =>
      item.type === "assistant_message" ? { ...item, text } : item,
    ),
    shell: {
      projectId: ProjectId.make(projectId),
      lastVisitedAt: visited,
      latestRunCompletedAt: ended,
      updatedAt: ended,
    },
  };
};
const asking = () => {
  const thread = reply("import", "Import the cookbook", "p3", "Reading the files.");
  const requestId = RuntimeRequestId.make("ask-units");
  return {
    ...thread,
    items: [
      ...thread.items,
      {
        id: TurnItemId.make("ask-units"),
        threadId: thread.id,
        runId: RunId.make("import-run-0"),
        nodeId: null,
        providerThreadId: null,
        providerTurnId: null,
        nativeItemRef: null,
        parentItemId: null,
        title: null,
        startedAt: ended,
        updatedAt: ended,
        ordinal: 9,
        status: "waiting" as const,
        completedAt: null,
        type: "user_input_request" as const,
        requestId,
        questions: [
          {
            id: "units",
            header: "Units",
            question: "Should the recipes use **grams** or cups?",
            options: [
              { label: "Grams", description: "Weigh everything" },
              { label: "Cups", description: "Keep the original" },
            ],
          },
        ],
      },
    ],
    runtimeRequests: [
      {
        id: requestId,
        nodeId: NodeId.make("ask-node"),
        providerTurnId: null,
        nativeRequestRef: null,
        kind: "user_input" as const,
        status: "pending" as const,
        responseCapability: { type: "message" as const },
        createdAt: ended,
        resolvedAt: null,
      },
    ],
    shell: {
      ...thread.shell,
      pendingRuntimeRequest: { id: requestId, kind: "user_input" as const, createdAt: ended },
    },
  };
};

it("runs the whole app with usage under the thread details and number keys for model and effort", async () => {
  using _environment = installFakeEnvironment(
    [
      { ...threadWithHistory("weather", 2, selection), title: "Fix the weather feed" },
      { ...threadWithHistory("stats", 1, selection), title: "Elevation page" },
      asking(),
      reply(
        "watering",
        "Watering schedule",
        "p2",
        "## Done\n\nThe pump now runs at **6 AM** and skips rainy days. All 14 tests pass.",
      ),
      reply("export", "Export readings", "p2", "The readings export as a CSV, newest first."),
    ],
    {
      boundedSnapshots: true,
      acceptCommands: true,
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
  const checks: unknown[] = [];
  using _limits = answerRpc(WS_METHODS.serverRefreshProviders, (input) => {
    checks.push(input);
    return Effect.succeed({ providers: [] });
  });
  setLocalStorageItem("my-frontend:midnight-applied", false, Schema.Boolean);
  applyMidnightOnce();
  await page.viewport(1440, 900);
  await using app = await openApp(`/${ENVIRONMENT_ID}/weather`);
  await updateClientSettings({ boringSidebarEnabled: true });
  const editor = page.getByTestId("composer-editor");
  await expect.element(editor).toBeVisible();

  const usage = page.getByTestId("usage-panel");
  await expect.element(usage.getByRole("progressbar", { name: "Claude Weekly" })).toBeVisible();
  // Another computer's reading can be hours old, so opening the app asks for new ones.
  await expect
    .poll(() => checks)
    .toContainEqual(expect.objectContaining({ limitsOnly: true, fresh: false }));
  await expect.element(usage.getByText("18% left")).toHaveAttribute("data-level", "low");
  await expect.element(usage.getByRole("button", { name: "Set up" })).toBeVisible();
  const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
  const details = box("[data-thread-details-card]");
  const bubble = box('[data-testid="usage-panel"]');
  expect([bubble.left, bubble.width]).toEqual([details.left, details.width]);
  expect(bubble.top - details.bottom).toBe(12);

  // The inbox leads with the question, says what each agent said, and Alt+N walks through it.
  const inbox = () =>
    Array.from(document.querySelectorAll("[data-inbox-item]"), (row) => row.textContent);
  await expect
    .poll(inbox)
    .toEqual([
      "Import the cookbookRecipesAsks Should the recipes use grams or cups?",
      "Export readingsPlant SensorThe readings export as a CSV, newest first.",
      "Watering schedulePlant SensorThe pump now runs at 6 AM and skips rainy days. All 14 tests pass.",
    ]);
  // The loading shimmer never ends, so only wait for the list to finish moving.
  const moving = () =>
    document
      .getAnimations()
      .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
  await expect.poll(() => moving().length).toBe(0);
  await page.screenshot({ path: "../../../../docs/my-frontend.png" });
  await userEvent.click(editor);
  const currentThread = () => app.router.state.location.pathname.split("/").at(-1)!;
  const opened: string[] = [];
  for (let press = 0; press < 4; press++) {
    const from = currentThread();
    await userEvent.keyboard("{Alt>}{n}{/Alt}");
    await expect.poll(currentThread).not.toBe(from);
    opened.push(currentThread());
  }
  expect(opened).toEqual(["import", "export", "watering", "import"]);
  await expect.poll(inbox).toHaveLength(1);

  // The question labels its answers Alt+1 and Alt+2, so there the number keys answer it.
  const trigger = () => document.querySelector(".group\\/model-trigger")?.textContent;
  await userEvent.click(editor);
  await userEvent.keyboard("{Alt>}");
  const keys = page.getByTestId("model-keys");
  await expect.element(keys.getByText("Medium")).toBeVisible();
  expect(keys.getByText("Gemini Neon").query()).toBeNull();
  await userEvent.keyboard("{Digit2}{/Alt}");
  await expect
    .element(page.getByRole("button", { name: /^Cups/ }))
    .toHaveAttribute("aria-pressed", "true");
  expect(trigger()).toContain("Opus 5.6");
  await userEvent.click(page.getByRole("button", { name: /^Inbox/ }));
  await expect.poll(inbox).toHaveLength(0);
  await userEvent.click(page.getByRole("button", { name: /^Inbox/ }));
  await userEvent.click(page.getByText("Fix the weather feed").first());
  await expect.poll(currentThread).toBe("weather");
  await expect.element(editor).toBeVisible();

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
  await userEvent.click(editor);
  await userEvent.keyboard("{Alt>}");
  await expect.element(keys).toBeVisible();
  await page.screenshot({ path: "../../../../docs/my-frontend-keys.png" });
  await expect.element(keys.getByText("Gemini Neon")).toBeVisible();
  await userEvent.keyboard("2{/Alt}");
  await expect.poll(trigger).toContain("Sonnet 5.6");
  await expect.poll(() => keys.query()).toBeNull();
  await userEvent.keyboard("{Alt>}{Shift>}{Digit1}{/Shift}{/Alt}");
  await expect.poll(trigger).toContain("Low");
  expect(editor.element().textContent).toBe("");

  // The button and Alt+T each open another terminal in the thread's folder.
  const started: Array<Record<"threadId" | "terminalId" | "cwd", string>> = [];
  using _terminals = answerRpc(WS_METHODS.terminalOpen, (input: (typeof started)[number]) => {
    started.push(input);
    return Effect.succeed({
      ...input,
      worktreePath: null,
      status: "running",
      pid: 1,
      history: "",
      exitCode: null,
      exitSignal: null,
      label: input.terminalId,
      updatedAt: checkedAt,
    });
  });
  await userEvent.click(editor);
  await userEvent.keyboard("{Alt>}{t}{/Alt}");
  await expect.poll(() => started).toHaveLength(1);
  await expect
    .poll(() => document.querySelector("[data-thread-terminal-drawer]")?.clientHeight ?? 0)
    .toBeGreaterThan(0);
  await userEvent.click(
    document.querySelector('[data-panel-layout-controls] [aria-label="New terminal"]')!,
  );
  await expect.poll(() => started).toHaveLength(2);
  expect(new Set(started.map(({ terminalId }) => terminalId)).size).toBe(2);
  expect(started.map(({ cwd }) => cwd)).toEqual(["/workspace/render", "/workspace/render"]);

  // Folded, the bubble still shows the tightest limit.
  await userEvent.click(usage.getByRole("button", { name: "Hide usage" }));
  await expect
    .element(usage.getByRole("img", { name: "Claude: 18% left at the lowest" }))
    .toBeVisible();
  await userEvent.click(usage.getByRole("button", { name: "Show usage" }));
  await expect.element(usage.getByRole("progressbar", { name: "Claude Session" })).toBeVisible();
});
