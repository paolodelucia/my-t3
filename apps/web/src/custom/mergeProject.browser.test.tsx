// oxlint-disable t3code/no-mock-soup-in-tests -- boots the app the way myFrontend.browser.test.tsx does.
import "~/index.css";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { OrchestrationDispatchCommandError } from "@t3tools/contracts/orchestrationDispatch";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

// The thread route loads ChatView lazily; its first transform would eat the test's timeout.
import "~/components/ChatView";
import {
  answerRpc,
  ENVIRONMENT_ID,
  type FakeDriver,
  installFakeEnvironment,
  threadWithHistory,
} from "../../test/fakeEnvironment";
import { openApp } from "../../test/openApp";
import { updateClientSettings } from "../hooks/useSettings";

// The socket is the only fake layer.
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

it("moves a duplicate's chats and archives it only once every chat has moved", async () => {
  using _environment = installFakeEnvironment(
    [
      { ...threadWithHistory("weather", 1), title: "Fix the weather feed" },
      { ...threadWithHistory("elevation", 1), title: "Elevation page" },
    ],
    {
      capabilities: { threadWorkspaceMoves: true, projectOrganization: true },
      extraProjects: [{ id: ProjectId.make("trailmap"), title: "Trail Map" }],
    },
  );
  const calls: string[] = [];
  let busy = true;
  using _move = answerRpc(
    WS_METHODS.threadsMoveWorkspace,
    ({ threadId, target }: { threadId: string; target: { projectId: string } }) => {
      if (busy && threadId === "elevation") {
        return Effect.fail(
          new OrchestrationDispatchCommandError({ message: "Stop the thread first." }),
        );
      }
      calls.push(`${threadId} to ${target.projectId}`);
      return Effect.succeed({ projectId: target.projectId, cwd: "/workspace/Trail Map" });
    },
  );
  using _update = answerRpc(
    WS_METHODS.projectsMutate,
    (command: { type: string; projectId: string; archived?: boolean }) => {
      calls.push(`${command.type} ${command.projectId} archived=${command.archived}`);
      return Effect.succeed({ sequence: 1 });
    },
  );
  await page.viewport(1440, 900);
  await using _app = await openApp(`/${ENVIRONMENT_ID}/weather`);
  await updateClientSettings({ boringSidebarEnabled: true });

  // The thread still settling after boot closes a menu opened too early.
  const mergeItem = page.getByRole("menuitem", { name: "Merge into…" });
  await expect
    .poll(async () => {
      await userEvent.click(page.getByRole("button", { name: "render menu" }));
      return mergeItem.query();
    })
    .not.toBeNull();
  await userEvent.click(mergeItem);
  const dialog = page.getByRole("dialog");
  await expect.element(dialog.getByText("Its 2 chats move over", { exact: false })).toBeVisible();
  await userEvent.click(dialog.getByText("/workspace/Trail Map"));
  const merge = dialog.getByRole("button", { name: "Merge", exact: true });

  // One chat refuses, so the project stays and says why.
  await userEvent.click(merge);
  await expect
    .element(dialog.getByRole("alert").getByText("Elevation page: Stop the thread first."))
    .toBeVisible();
  expect(calls).toEqual(["weather to trailmap"]);

  calls.length = 0;
  busy = false;
  await userEvent.click(merge);
  await expect.element(page.getByText("Merged into Trail Map")).toBeVisible();
  await expect.poll(() => page.getByText("Merge render into…").query()).toBeNull();
  expect(calls.toSorted()).toEqual([
    "elevation to trailmap",
    "project.update project-render archived=true",
    "weather to trailmap",
  ]);
  expect(calls.at(-1)).toContain("archived=true");
});
