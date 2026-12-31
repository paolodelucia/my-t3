// oxlint-disable t3code/no-mock-soup-in-tests -- mounts the sidebar the way Sidebar.browser.test.tsx does.
import appCss from "../index.css?inline";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../test/render";
import Sidebar from "../components/Sidebar";
import { SidebarProvider } from "../components/ui/sidebar";
import { useHandleNewThread } from "../hooks/useHandleNewThread";
import { __setClientSettingsForTests, getClientSettings } from "../hooks/useSettings";
import { I18nProvider } from "../i18n/I18nProvider";
import {
  useProjects,
  useQuietThreadShells,
  useServerConfigEnvironmentIds,
} from "../state/entities";
import { makeThreadFixture } from "../test-fixtures";
import type { Project } from "../types";
import { useUiStateStore } from "../uiStateStore";
import { applyMidnightOnce } from "./midnight";
import { ORCHESTRATOR_PROMPT } from "./orchestrator";

vi.mock("../state/entities", { spy: true });
vi.mock("../hooks/useHandleNewThread", { spy: true });
vi.mock("../components/sidebar/SidebarChrome", () => ({
  SidebarChromeHeader: () => null,
  SidebarChromeFooter: () => null,
}));

const environmentId = EnvironmentId.make("local");
const project = (title: string, over: Partial<Project> = {}): Project => ({
  id: ProjectId.make(title),
  environmentId,
  title,
  workspaceRoot: `/projects/${title}`,
  repositoryIdentity: null,
  defaultModelSelection: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  scripts: [],
  ...over,
});
const thread = (projectId: string, id: string, title: string, over: object = {}) =>
  makeThreadFixture({
    environmentId,
    projectId: ProjectId.make(projectId),
    id: ThreadId.make(id),
    title,
    ...over,
  });

it("lists chats, then busy projects, and starts an orchestrator only from a project's menu", async () => {
  using stack = new DisposableStack();
  const style = document.createElement("style");
  style.textContent = appCss;
  document.head.append(style);
  stack.defer(() => style.remove());
  document.documentElement.classList.add("dark");
  stack.defer(() => document.documentElement.classList.remove("dark"));
  const previousSettings = getClientSettings();
  stack.defer(() => __setClientSettingsForTests(previousSettings));
  __setClientSettingsForTests({ ...DEFAULT_CLIENT_SETTINGS, boringSidebarEnabled: true });
  const ui = useUiStateStore.getState();
  stack.defer(() => useUiStateStore.setState(ui, true));

  applyMidnightOnce();
  const handleNewThread = vi.fn().mockResolvedValue(null);
  vi.mocked(useProjects).mockReturnValue([
    project("Bakery"),
    project("Trail Map"),
    project("Recipes"),
    project("No project", { isScratch: true }),
  ]);
  vi.mocked(useQuietThreadShells).mockReturnValue([
    thread("Bakery", "orders", "Fix order totals", { hasPendingUserInput: true }),
    thread("Bakery", "export", "Menu export", { remoteWorking: true }),
    thread("Bakery", "boss", "Orchestrator"),
    thread("Trail Map", "stats", "Elevation page"),
    thread("No project", "chat", "Dinner ideas"),
  ]);
  vi.mocked(useServerConfigEnvironmentIds).mockReturnValue(new Set([environmentId]));
  vi.mocked(useHandleNewThread).mockReturnValue({
    activeDraftThread: null,
    activeThread: null,
    defaultProjectRef: null,
    defaultProjectFallbackReady: true,
    handleNewThread,
    routeDraftId: null,
    routeThreadRef: null,
  });
  const root = createRootRoute({
    component: () => (
      <SidebarProvider>
        <div className="h-screen w-72 bg-sidebar text-sidebar-foreground">
          <Sidebar routeReveal={{ observedKey: null, pendingKey: null }} />
        </div>
      </SidebarProvider>
    ),
  });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/" }),
      createRoute({ getParentRoute: () => root, path: "/$environmentId/$threadId" }),
    ]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
    disableGlobalCatchBoundary: true,
  });
  await using screen = await render(
    <I18nProvider>
      <RouterProvider router={router} />
    </I18nProvider>,
    { router: false },
  );
  const row = (name: string) =>
    page.elementLocator(
      screen.container.querySelector(`[data-project-folder$="/projects/${name}"]`)!,
    );
  const activity = (name: string) =>
    Array.from(
      row(name).element().querySelectorAll('[data-testid="sidebar-project-activity"] > span'),
      (item) => item.textContent,
    );
  const threadTitles = () =>
    Array.from(screen.container.querySelectorAll("[data-thread-item]"), (item) =>
      item.getAttribute("data-thread-item"),
    );

  // Chats lead, then projects with something open. The empty one folds away.
  await expect.poll(threadTitles).toHaveLength(5);
  await page.screenshot({ path: "../../../../docs/my-frontend-sidebar.png" });
  expect(threadTitles()[0]).toBe("local:chat");
  expect(threadTitles().indexOf("local:boss")).toBeLessThan(threadTitles().indexOf("local:export"));
  expect(screen.container.querySelector("[data-project-folder]")?.textContent).toBe("Chats");
  expect(screen.container.querySelector('[data-project-folder$="/Recipes"]')).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "New chat" }));
  expect(handleNewThread.mock.lastCall).toEqual([{ environmentId, projectId: "No project" }]);

  // Open rows carry a dot; a project says what is going on once its rows are hidden.
  expect(screen.container.querySelectorAll('[data-testid="sidebar-status-dot"]')).toHaveLength(2);
  expect(activity("Bakery")).toEqual([]);
  await userEvent.click(row("Bakery"));
  await expect.poll(() => router.state.location.pathname).toBe("/local/boss");
  await userEvent.click(screen.getByRole("button", { name: "Hide threads in Bakery" }));
  await expect.poll(threadTitles).toHaveLength(3);
  await expect.poll(() => activity("Bakery")).toEqual(["1 waiting on you", "1 working"]);
  (row("Bakery").element() as HTMLElement).focus();
  await userEvent.keyboard("{ArrowRight}");
  await expect.poll(threadTitles).toHaveLength(5);

  // Without an orchestrator, clicking a project only folds it.
  await userEvent.click(row("Trail Map"));
  await expect.poll(threadTitles).toHaveLength(4);
  expect(handleNewThread).toHaveBeenCalledTimes(1);

  // An empty project opens a normal new thread.
  await userEvent.click(screen.getByRole("button", { name: "1 quiet project" }));
  await userEvent.click(row("Recipes"));
  expect(handleNewThread.mock.lastCall).toEqual([{ environmentId, projectId: "Recipes" }]);

  // The menu is the only way to an orchestrator, and it only fills in the message.
  const menuItem = (name: string) => page.getByRole("menuitem", { name });
  await userEvent.click(screen.getByRole("button", { name: "Trail Map menu" }));
  await userEvent.click(menuItem("Use an orchestrator"));
  await expect
    .poll(() => handleNewThread.mock.lastCall)
    .toEqual([{ environmentId, projectId: "Trail Map" }, { prompt: ORCHESTRATOR_PROMPT }]);
  await userEvent.click(screen.getByRole("button", { name: "Bakery menu" }));
  await expect.element(menuItem("Stop using the orchestrator")).toBeVisible();
});
