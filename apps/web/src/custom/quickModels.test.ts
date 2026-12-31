import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { expect, it } from "vite-plus/test";

import { quickModels, readModelKey } from "./quickModels";

const claude = ProviderInstanceId.make("claude");
const gemini = ProviderInstanceId.make("gemini");
const input = {
  instanceIds: [claude, gemini],
  optionsByInstance: new Map([
    [
      claude,
      [
        { slug: "opus", name: "Opus" },
        { slug: "old", name: "Old", isLegacy: true },
      ],
    ],
    [
      gemini,
      [
        { slug: "neon", name: "Neon" },
        { slug: "gone", name: "Gone", isUnavailable: true },
      ],
    ],
  ]),
  favorites: [],
};

it("puts starred models on the keys, or every current model until one is starred", () => {
  expect(quickModels(input).map((model) => model.slug)).toEqual(["opus", "neon"]);
  const favorites = [
    { provider: gemini, model: "neon" },
    { provider: claude, model: "old" },
    { provider: gemini, model: "gone" },
  ];
  expect(quickModels({ ...input, favorites }).map((model) => model.slug)).toEqual(["old", "neon"]);
});

it("reads Alt with a digit and leaves AltGr and other chords alone", () => {
  const press = (code: string, over: object = {}) =>
    readModelKey({
      code,
      altKey: true,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      ...over,
    });
  expect(press("Digit1")).toEqual({ kind: "model", index: 0 });
  expect(press("Digit3", { shiftKey: true })).toEqual({ kind: "effort", index: 2 });
  expect(press("Digit1", { ctrlKey: true })).toBeNull();
  expect(press("Digit1", { altKey: false })).toBeNull();
  expect(press("Digit0")).toBeNull();
  expect(press("KeyQ")).toBeNull();
});
