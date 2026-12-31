import { EnvironmentSupervisor } from "@t3tools/client-runtime/connection";
import { createEnvironmentQueryAtomFamily } from "@t3tools/client-runtime/state/runtime";
import { ThreadSnapshotLoader } from "@t3tools/client-runtime/state/threads";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as SubscriptionRef from "effect/SubscriptionRef";

import { connectionAtomRuntime } from "../connection/runtime";
import { inboxText } from "./inbox";

/**
 * Threads in the list carry no message text, so this reads the newest turn the way opening the
 * thread does, and keeps only the line. `revision` changes when there is something new to read.
 */
export const inboxTextQuery = createEnvironmentQueryAtomFamily(connectionAtomRuntime, {
  label: "my-frontend:inbox-text",
  staleTimeMs: Number.POSITIVE_INFINITY,
  idleTtlMs: 5 * 60_000,
  execute: Effect.fn("myFrontend.inboxText")(function* (input: {
    readonly threadId: ThreadId;
    readonly requestId: string | null;
    readonly revision: string;
  }) {
    const supervisor = yield* EnvironmentSupervisor.EnvironmentSupervisor;
    const prepared = yield* SubscriptionRef.get(supervisor.prepared);
    if (Option.isNone(prepared)) return null;
    const loader = yield* ThreadSnapshotLoader;
    const result = yield* loader.load(prepared.value, input.threadId, { deferTurns: true });
    return result._tag === "present"
      ? inboxText(result.snapshot.projection, input.requestId)
      : null;
  }),
});
