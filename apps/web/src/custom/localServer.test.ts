import { expect, it } from "vite-plus/test";

import { isStarting } from "./localServer";

it("waits for a local server to start, then gives up until the next start", () => {
  const refused = -102;
  expect(isStarting("https://example.com/", refused, 0)).toBe(false);
  expect(isStarting("http://localhost:3010/", -105, 0)).toBe(false);
  for (let now = 0; now < 90_000; now += 2_000) {
    expect(isStarting("http://localhost:3010/", refused, now)).toBe(true);
  }
  expect(isStarting("http://localhost:3010/", refused, 90_000)).toBe(false);
  expect(isStarting("http://localhost:3010/", refused, 200_000)).toBe(true);
});
