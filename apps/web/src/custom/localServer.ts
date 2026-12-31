/** My front end: a demo's page waits for its server to start, since T3 Code opens both at once. */
const RETRY_FOR_MS = 90_000;
/** A failure this long after the last one is a new start, not the same wait. */
const FORGET_AFTER_MS = 10_000;
/** Chromium's codes for connection refused, reset and empty response. */
const NOT_UP_YET = new Set([-102, -101, -324]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const waits = new Map<string, { readonly since: number; readonly last: number }>();

/** Whether a failed page is a local server that is probably still starting. */
export function isStarting(url: string, code: number, now: number): boolean {
  if (!NOT_UP_YET.has(code) || !URL.canParse(url)) return false;
  const { hostname, host } = new URL(url);
  if (!LOCAL_HOSTS.has(hostname)) return false;
  const wait = waits.get(host);
  const since = wait && now - wait.last < FORGET_AFTER_MS ? wait.since : now;
  waits.set(host, { since, last: now });
  return now - since < RETRY_FOR_MS;
}
