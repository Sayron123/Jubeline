/** Why a request to the account service failed, in kinds that need different words. */
export type Problem = "offline" | "expired" | "refused" | "slow" | "busy" | "full" | "failed";

/** An error that keeps what the service answered. */
export type Refusal = Error & { code?: string; status?: number };

/** Postgres and PostgREST codes for "not allowed" and "not set up": missing grant, table, schema or function. */
const REFUSED = ["42501", "42P01", "42883", "3F000", "PGRST202", "PGRST205", "PGRST106"];
const EXPIRED = ["PGRST301", "PGRST302", "PGRST303", "session_not_found", "session_expired", "refresh_token_not_found", "bad_jwt"];
/** Raised by our own size limits (supabase/migrations/20261225140000_fair_limits.sql). */
const FULL = "54000";
const SLOW = ["57014", "PGRST003"];

const fields = (err: unknown): Partial<Refusal> => {
  const { code, status, message, name } = (err ?? {}) as Partial<Refusal>;
  return { code, status, message, name };
};

/**
 * Sorts a failed request into a kind.
 *
 * @param err - anything thrown or returned by supabase-js: a PostgREST or auth error, a fetch failure, or our own timeout.
 * @param online - navigator.onLine. False always wins, because nothing else can be known then.
 */
export function problemOf(err: unknown, online = true): Problem {
  if (!online) return "offline";
  const { status, message = "", name = "", ...rest } = fields(err);
  const code = String(rest.code ?? ""); // a browser's own errors have a number here
  // The database says 42501 with or without a session. Only the 401 tells that the session is gone.
  if (status === 401 || EXPIRED.includes(code) || name === "AuthSessionMissingError") return "expired";
  if (status === 429 || code.startsWith("over_")) return "busy";
  if (REFUSED.includes(code) || status === 403) return "refused";
  if (code === FULL) return "full";
  if (SLOW.includes(code) || status === 504 || name === "TimeoutError" || name === "AbortError") return "slow";
  if (status === 0 || name === "AuthRetryableFetchError" || /failed to fetch|fetch failed|networkerror|load failed/i.test(message)) return "offline";
  return "failed";
}

/** Throws a supabase-js error with its HTTP status, which the library keeps next to the error. */
export function check(res: { error: { message: string; code?: string } | null; status: number }): void {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code, status: res.status });
}

/**
 * Logs the technical side of a failure for whoever is debugging.
 * The message is left out unless it is about access or setup, since other database messages can quote saved values.
 */
export function logProblem(what: string, err: unknown): void {
  const { code, status, message, name } = fields(err);
  console.warn(`[jubeline] ${what}`, { name, code, status, detail: code && REFUSED.includes(code) ? message : undefined });
}

export const isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;
