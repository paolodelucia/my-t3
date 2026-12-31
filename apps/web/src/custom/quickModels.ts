/** My front end: Alt+1–9 picks a model, Alt+Shift+1–9 picks how hard it thinks. */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { providerModelKey, sortProviderModelItems } from "@t3tools/client-runtime/model-ordering";

type InstanceId = EnvironmentThreadShell["modelSelection"]["instanceId"];

export interface QuickModel {
  readonly instanceId: InstanceId;
  readonly slug: string;
  readonly name: string;
}

/**
 * The models on the number keys: the starred ones, in the order the picker's Favorites tab shows
 * them. Until something is starred, the current models of each agent, which keeps the keys useful.
 */
export function quickModels(input: {
  readonly instanceIds: readonly InstanceId[];
  readonly optionsByInstance: ReadonlyMap<
    InstanceId,
    ReadonlyArray<{
      readonly slug: string;
      readonly name: string;
      readonly isLegacy?: boolean;
      readonly isUnavailable?: boolean;
    }>
  >;
  readonly favorites: ReadonlyArray<{ readonly provider: InstanceId; readonly model: string }>;
}): readonly QuickModel[] {
  const models = input.instanceIds.flatMap((instanceId) =>
    (input.optionsByInstance.get(instanceId) ?? [])
      .filter((option) => !option.isUnavailable)
      .map((option) => ({ instanceId, ...option })),
  );
  const starred = new Set(
    input.favorites.map((favorite) => providerModelKey(favorite.provider, favorite.model)),
  );
  const favorites = models.filter((model) =>
    starred.has(providerModelKey(model.instanceId, model.slug)),
  );
  return sortProviderModelItems(
    favorites.length > 0 ? favorites : models.filter((model) => !model.isLegacy),
    { instanceOrder: input.instanceIds },
  )
    .slice(0, 9)
    .map(({ instanceId, slug, name }) => ({ instanceId, slug, name }));
}

/** Reads the physical digit, because Shift turns the typed character into a symbol. */
export function readModelKey(
  event: Pick<KeyboardEvent, "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">,
): { readonly kind: "model" | "effort"; readonly index: number } | null {
  // AltGr reports as Ctrl+Alt on Windows, and it types characters.
  if (!event.altKey || event.ctrlKey || event.metaKey) return null;
  const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
  if (digit === undefined) return null;
  return { kind: event.shiftKey ? "effort" : "model", index: Number(digit) - 1 };
}
