import { expect, it } from "vite-plus/test";

import { parseThemeFile, serializeThemeFile, THEME_COLOR_ROLES } from "../themePalette";
import { MIDNIGHT_THEME } from "./midnight";

it("is a complete theme that T3 Code can save and load", () => {
  const saved = parseThemeFile(JSON.parse(serializeThemeFile(MIDNIGHT_THEME)));
  expect(saved).toMatchObject({ id: "midnight", label: "Midnight", appearance: "dark" });
  expect(Object.keys(saved.colors).toSorted()).toEqual([...THEME_COLOR_ROLES].toSorted());
});
