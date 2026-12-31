import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render } from "../../test/render";
import { PreviewUnreachable } from "../components/preview/PreviewUnreachable";

it("reloads a local page that is still starting, and leaves other failures to the reader", async () => {
  const onReload = vi.fn();
  const failed = (url: string) => (
    <PreviewUnreachable
      url={url}
      code={-102}
      description="ERR_CONNECTION_REFUSED"
      onReload={onReload}
    />
  );
  {
    await using _local = await render(failed("http://localhost:3010/"));
    await expect.element(page.getByText("Waiting for localhost:3010 to start…")).toBeVisible();
    await vi.waitFor(() => expect(onReload).toHaveBeenCalled(), { timeout: 5_000 });
  }
  await using _remote = await render(failed("https://example.com/"));
  await expect.element(page.getByRole("button", { name: "Reload" })).toBeVisible();
});
