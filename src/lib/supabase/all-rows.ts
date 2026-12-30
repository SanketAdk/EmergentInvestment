/** The data API answers with at most this many rows (max_rows in supabase/config.jsonc). */
export const rowsPerRequest = 1000;

type Answer<Row, Problem> = { data: Row[] | null; error: Problem | null };

/**
 * Every row, however many there are. `read` must have a fixed order, down to the
 * id, or a row could be missed between two requests.
 */
export async function allRows<Row, Problem>(
  read: (from: number, to: number) => PromiseLike<Answer<Row, Problem>>,
): Promise<Answer<Row, Problem>> {
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + rowsPerRequest - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if ((data ?? []).length < rowsPerRequest) return { data: rows, error: null };
  }
}
