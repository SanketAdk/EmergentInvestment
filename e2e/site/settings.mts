import { lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { change, made, sqlList } from "../made.mts";

/** Call it before changing settings. A run that was stopped may have left older ones. */
export function keepSettings(...keys: string[]): void {
  restoreSettings();
  const rows = queryRows<{ key: string; value: unknown }>(
    `select key, value from public.site_settings where key in (${sqlList(keys)})`,
  );
  change({ settings: Object.fromEntries(rows.map(({ key, value }) => [key, value])) });
}

export function restoreSettings(): void {
  const { settings } = made();
  if (!settings) return;
  for (const [key, value] of Object.entries(settings)) {
    runSql(`update public.site_settings set value = ${lit(JSON.stringify(value))} where key = ${lit(key)};`);
  }
  change({ settings: undefined });
}

export function removeMessages(): void {
  runSql(`delete from public.messages where subject in (${sqlList(made().messages)});`);
  change({ messages: [] });
}
