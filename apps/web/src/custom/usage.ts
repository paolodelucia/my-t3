/** My front end: what the usage panel shows for Claude and Gemini. */
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import type { ServerProvider } from "@t3tools/contracts/server";
import {
  collectLimitAccounts,
  type LimitPresentations,
  limitsNotice,
  remainingPercent,
} from "@t3tools/shared/usageLimits";

export type UsageAgent = "claude" | "gemini";

/** Gemini's limits come from Antigravity, the agent T3 Code runs Gemini through. */
const DRIVERS = { claude: "claudeAgent", gemini: "antigravity" } as const;
export const TOKEN_PROVIDERS = { claude: "claude", gemini: "antigravity" } as const;

export interface UsageLimitRow {
  readonly id: string;
  readonly kind: ServerProviderUsageWindow["kind"];
  readonly label: string;
  readonly left: number;
  readonly resetsAt: string | undefined;
}

export interface UsageAccount {
  readonly key: string;
  /** Set only when an agent has several accounts to tell apart. */
  readonly name: string | null;
  readonly rows: readonly UsageLimitRow[];
}

export interface AgentUsage {
  readonly agent: UsageAgent;
  readonly accounts: readonly UsageAccount[];
  /** Why there are no limits: access not given yet, a reason from the agent, or still loading. */
  readonly missing:
    | {
        readonly kind: "access";
        readonly environmentId: EnvironmentId;
        readonly environmentLabel: string;
        readonly provider: ServerProvider;
      }
    | { readonly kind: "notice"; readonly text: string }
    | { readonly kind: "loading" }
    | null;
}

/** Antigravity also meters Claude and GPT; only its Gemini quota belongs under Gemini. */
const belongsTo = (agent: UsageAgent, window: ServerProviderUsageWindow) =>
  agent === "claude" || window.id.startsWith("gemini");

/** A reading can predate its own reset, as from a computer that is offline: that limit is full again. */
const hasReset = (window: ServerProviderUsageWindow, now: number) =>
  window.resetsAt !== undefined && Date.parse(window.resetsAt) <= now;

export function readAgentUsage(
  presentations: LimitPresentations,
  now: number,
): readonly AgentUsage[] {
  const allAccounts = collectLimitAccounts(presentations);
  return (["claude", "gemini"] as const).flatMap((agent): AgentUsage[] => {
    const found = allAccounts
      .filter((account) => account.driver === DRIVERS[agent])
      .map((account) => ({
        account,
        windows: account.limits.windows.filter((window) => belongsTo(agent, window)),
      }))
      .filter(({ windows }) => windows.length > 0);
    const accounts = found.map(({ account, windows }) => ({
      key: account.key,
      name: found.length > 1 ? (account.email ?? account.displayName) : null,
      rows: windows.map((window) => ({
        id: window.id,
        kind: window.kind,
        label: window.label,
        ...(hasReset(window, now)
          ? { left: 100, resetsAt: undefined }
          : { left: remainingPercent(window), resetsAt: window.resetsAt }),
      })),
    }));
    if (accounts.length > 0) return [{ agent, accounts, missing: null }];

    const providers = [...presentations].flatMap(([environmentId, presentation]) =>
      (presentation.serverConfig?.providers ?? [])
        .filter((provider) => provider.driver === DRIVERS[agent] && provider.enabled)
        .map((provider) => ({
          environmentId,
          environmentLabel: presentation.entry.target.label,
          provider,
        })),
    );
    if (providers.length === 0) return [];
    const waiting = providers.find(({ provider }) => provider.usageLimits?.needsUsageAccess);
    if (waiting) return [{ agent, accounts, missing: { kind: "access", ...waiting } }];
    for (const { provider } of providers) {
      const text = provider.usageLimits ? limitsNotice(provider.usageLimits) : null;
      if (text !== null) return [{ agent, accounts, missing: { kind: "notice", text } }];
    }
    return [{ agent, accounts, missing: { kind: "loading" } }];
  });
}

/**
 * The day in front of a reset's time. A weekly limit always gets its weekday, so Claude and Gemini
 * read alike; a session resets within hours, so it needs none. Later than a week is "Jan 5".
 */
export function resetDay(
  { kind, resetsAt }: Pick<UsageLimitRow, "kind"> & { readonly resetsAt: string },
  now: number,
  locale: string,
): string | null {
  const at = Date.parse(resetsAt);
  const days = (at - now) / 86_400_000;
  if (kind !== "weekly" && days < 1) return null;
  return new Intl.DateTimeFormat(
    locale,
    days <= 7 ? { weekday: "short" } : { month: "short", day: "numeric" },
  ).format(at);
}

/** The tightest limit, for when the bubble is folded. */
export function lowestLeft(usage: AgentUsage): number | null {
  const left = usage.accounts.flatMap((account) => account.rows.map((row) => row.left));
  return left.length === 0 ? null : Math.min(...left);
}

export type LimitLevel = "fine" | "low" | "critical";

export function limitLevel(left: number): LimitLevel {
  return left <= 10 ? "critical" : left <= 25 ? "low" : "fine";
}
