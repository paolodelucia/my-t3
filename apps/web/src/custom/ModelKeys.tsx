import {
  isReasoningControl,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { resolveSelectableModel } from "@t3tools/shared/model";
import { useGT } from "gt-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { isCommandPaletteOpen } from "../commandPaletteBus";
import { type TraitsSelectionInput, useTraitsSelection } from "../components/chat/TraitsPicker";
import { toastManager } from "../components/ui/toast";
import { useEnvironmentModelPreferences } from "../hooks/useSettings";
import { announce } from "../lib/announce";
import { isTerminalFocused } from "../lib/terminalFocus";
import { isElementOfAnyWindow, useOwnerWindow } from "../lib/ownerWindow";
import { cn } from "../lib/utils";
import type { AppModelOption } from "../modelSelection";
import { isProviderInstancePickerReady, type ProviderInstanceEntry } from "../providerInstances";
import { quickModels, readModelKey } from "./quickModels";

/** A tap of Alt opens the app menu, so the list waits until the key is clearly held. */
const HOLD_MS = 350;
const SIDE_CHAT_PANE = "[data-side-chat-pane]";

interface ModelKeysProps {
  readonly environmentId: EnvironmentId;
  readonly instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  readonly modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<AppModelOption>>;
  readonly activeInstanceId: ProviderInstanceId;
  readonly activeModel: string;
  readonly traits: TraitsSelectionInput | null;
  readonly disabled: boolean;
  /** Set when a started chat cannot move to another agent, as in the model picker. */
  readonly lockedProvider: ProviderDriverKind | null;
  readonly lockedContinuationGroupKey: string | null;
  readonly getModelDisabledReason:
    | ((instanceId: ProviderInstanceId, model: string) => string | null)
    | undefined;
  readonly onPickModel: (instanceId: ProviderInstanceId, model: string) => void;
}

/** Number keys for the composer's model and effort. Holding Alt lists what each one picks. */
export function ModelKeys(props: ModelKeysProps) {
  return props.traits ? (
    <ModelKeysWithEffort {...props} traits={props.traits} />
  ) : (
    <ModelKeyListener {...props} levels={[]} />
  );
}

interface EffortLevel {
  readonly id: string;
  readonly label: string;
  readonly selected: boolean;
  readonly pick: () => void;
}

function ModelKeysWithEffort(props: ModelKeysProps & { readonly traits: TraitsSelectionInput }) {
  const traits = useTraitsSelection(props.traits);
  const reasoning = traits.selectDescriptors.find((descriptor) => isReasoningControl(descriptor));
  const levels: readonly EffortLevel[] =
    reasoning === undefined || traits.modelIsUnavailable || traits.ultrathinkInBodyText
      ? []
      : selectableProviderOptionChoices(reasoning).map((choice) => ({
          id: choice.id,
          label: choice.label,
          selected: choice.id === traits.selectValue(reasoning),
          pick: () => traits.changeSelect(reasoning, choice.id),
        }));
  return <ModelKeyListener {...props} levels={levels} />;
}

function ModelKeyListener(props: ModelKeysProps & { readonly levels: readonly EffortLevel[] }) {
  const gt = useGT();
  const view = useOwnerWindow();
  const markerRef = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<{ left: number; bottom: number; width: number } | null>(null);
  const [answering, setAnswering] = useState(false);
  const { favorites } = useEnvironmentModelPreferences(props.environmentId);
  const models = quickModels({
    instanceIds: props.instanceEntries
      .filter(isProviderInstancePickerReady)
      .map((entry) => entry.instanceId),
    optionsByInstance: props.modelOptionsByInstance,
    favorites,
  });

  const pickModel = (index: number) => {
    const model = models[index];
    if (!model) return;
    const entry = props.instanceEntries.find((item) => item.instanceId === model.instanceId);
    if (!entry) return;
    const locked =
      props.lockedProvider !== null &&
      (entry.driverKind !== props.lockedProvider ||
        (props.lockedContinuationGroupKey !== null &&
          entry.continuationGroupKey !== props.lockedContinuationGroupKey));
    const reason = locked
      ? gt`This chat cannot switch to ${{ agent: entry.displayName }}. Start a new one to use it.`
      : props.getModelDisabledReason?.(model.instanceId, model.slug);
    if (reason) {
      toastManager.add({ type: "info", title: reason });
      return;
    }
    const slug = resolveSelectableModel(
      entry.driverKind,
      model.slug,
      props.modelOptionsByInstance.get(model.instanceId) ?? [],
    );
    if (!slug) return;
    props.onPickModel(model.instanceId, slug);
    announce(gt`Model: ${{ name: model.name }}`, "model-keys");
  };
  const pickLevel = (index: number) => {
    const level = props.levels[index];
    if (!level) return;
    level.pick();
    announce(gt`Effort: ${{ name: level.label }}`, "model-keys");
  };

  /** The main composer and a side chat's can both be on screen; the focused one takes the key. */
  const ownsKeys = (target: EventTarget | null) => {
    const marker = markerRef.current;
    if (!marker || props.disabled) return false;
    if (isCommandPaletteOpen(view) || isTerminalFocused()) return false;
    if (view.document.querySelector('[data-slot="dialog-popup"]')) return false;
    const focused = isElementOfAnyWindow(target) ? target.closest(SIDE_CHAT_PANE) : null;
    return focused === marker.closest(SIDE_CHAT_PANE);
  };
  /** An open question numbers its answers, and Alt with a number picks one of those. */
  const isAnswering = () =>
    markerRef.current?.closest("form")?.querySelector("[data-pending-user-input-options]") != null;
  const onDigit = useEffectEvent((event: KeyboardEvent) => {
    const key = readModelKey(event);
    if (key === null || event.isComposing || !ownsKeys(event.target)) return;
    if (key.kind === "model" && isAnswering()) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (key.kind === "model") pickModel(key.index);
    else pickLevel(key.index);
  });
  const show = useEffectEvent((target: EventTarget | null) => {
    if (!ownsKeys(target)) return;
    const box = markerRef.current?.closest("form")?.getBoundingClientRect();
    if (!box) return;
    setAnswering(isAnswering());
    setPlace({ left: box.left, bottom: view.innerHeight - box.top + 8, width: box.width });
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window key listeners for the number keys and the held-Alt list
  useEffect(() => {
    let holding: number | undefined;
    let shown = false;
    const hide = () => {
      view.clearTimeout(holding);
      holding = undefined;
      shown = false;
      setPlace(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Alt" && !event.ctrlKey && !event.metaKey) {
        if (event.repeat || holding !== undefined) return;
        holding = view.setTimeout(() => {
          shown = true;
          show(event.target);
        }, HOLD_MS);
        return;
      }
      if (event.key !== "Shift" && readModelKey(event) === null) hide();
      onDigit(event);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== "Alt") return;
      // Letting go after reading the list should not open the app menu.
      if (shown) event.preventDefault();
      hide();
    };
    view.addEventListener("keydown", onKeyDown, true);
    view.addEventListener("keyup", onKeyUp, true);
    view.addEventListener("blur", hide);
    return () => {
      view.clearTimeout(holding);
      view.removeEventListener("keydown", onKeyDown, true);
      view.removeEventListener("keyup", onKeyUp, true);
      view.removeEventListener("blur", hide);
    };
  }, [view]);

  return (
    <>
      <span ref={markerRef} hidden />
      {place && !(answering && props.levels.length === 0)
        ? createPortal(
            <div
              data-testid="model-keys"
              className="pointer-events-none fixed z-100 flex justify-center"
              style={place}
            >
              <div className="flex max-w-full gap-6 rounded-xl border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg">
                {answering ? null : (
                  <KeyColumn
                    title={gt`Model`}
                    prefix="Alt"
                    rows={models.map((model) => ({
                      key: `${model.instanceId}:${model.slug}`,
                      label: model.name,
                      selected:
                        model.instanceId === props.activeInstanceId &&
                        model.slug === props.activeModel,
                    }))}
                  />
                )}
                {props.levels.length > 0 ? (
                  <KeyColumn
                    title={gt`Effort`}
                    prefix="Alt Shift"
                    rows={props.levels.map((level) => ({
                      key: level.id,
                      label: level.label,
                      selected: level.selected,
                    }))}
                  />
                ) : null}
              </div>
            </div>,
            view.document.body,
          )
        : null}
    </>
  );
}

function KeyColumn({
  title,
  prefix,
  rows,
}: {
  readonly title: string;
  readonly prefix: string;
  readonly rows: ReadonlyArray<{
    readonly key: string;
    readonly label: string;
    readonly selected: boolean;
  }>;
}) {
  return (
    <div className="flex min-w-36 flex-col gap-1">
      <div className="flex justify-between gap-4 pb-1 text-muted-foreground">
        <span>{title}</span>
        <span>{prefix}</span>
      </div>
      {rows.slice(0, 9).map((row, index) => (
        <div
          key={row.key}
          className={cn(
            "flex justify-between gap-4 rounded-sm px-1.5 py-0.5",
            row.selected ? "bg-accent text-foreground" : "text-muted-foreground",
          )}
        >
          <span className="truncate">{row.label}</span>
          <kbd className="font-sans tabular-nums">{index + 1}</kbd>
        </div>
      ))}
    </div>
  );
}
