import { lit, queryRows, runSql } from "../scripts/local-supabase.mts";
import { change, made } from "./made.mts";

/*
 * Failed logins of unknown accounts and the counters of attempts name nobody, so
 * nothing in them says that a test made them. What was added while the tests ran
 * is theirs. A run that was stopped is finished by the next one, up to its last
 * clean-up only: what Rabin did afterwards stays.
 */

const now = () =>
  queryRows<{ login: number; at: string }>(
    "select coalesce((select max(id) from public.login_records), 0)::int as login, now()::text as at",
  )[0] ?? { login: 0, at: "" };

/** Deletes what the run that is recorded added until now, or until `last`. */
function remove(run: { login: number; from: string }, last: { login: number; at: string }): void {
  const time = `between ${lit(run.from)} and ${lit(last.at)}`;
  runSql(`
    delete from public.login_records where account is null and id > ${run.login} and id <= ${last.login};
    delete from private.login_attempts where attempted_at ${time};
    delete from private.message_attempts where attempted_at ${time};
    delete from private.visit_limits
      where hour between date_trunc('hour', ${lit(run.from)}::timestamptz) and ${lit(last.at)}::timestamptz;
  `);
}

/** After each file. */
export function removeAttempts(): void {
  const { run } = made();
  if (!run) return;
  const last = now();
  remove(run, last);
  change({ run: { ...run, lastLogin: last.login, until: last.at } });
}

/** Before all tests. */
export function beginRun(): void {
  const { run } = made();
  if (run) remove(run, { login: run.lastLogin, at: run.until });
  const start = now();
  change({ run: { login: start.login, from: start.at, lastLogin: start.login, until: start.at } });
}

/** After all tests. */
export function endRun(): void {
  removeAttempts();
  change({ run: undefined });
}
