import { describe, expect, it } from "vitest";
import { allRows, rowsPerRequest } from "./all-rows";

const table = (count: number) => Array.from({ length: count }, (_, number) => number);

describe("allRows", () => {
  it.each([0, 1, rowsPerRequest - 1, rowsPerRequest, rowsPerRequest + 1, 2 * rowsPerRequest + 5])(
    "answers with all %i rows, each once",
    async (count) => {
      const rows = table(count);
      const answer = await allRows(async (from, to) => ({ data: rows.slice(from, to + 1), error: null }));
      expect(answer).toEqual({ data: rows, error: null });
    },
  );

  it("never passes off a part as the whole", async () => {
    const answer = await allRows<number, string>(async (from) =>
      from === 0 ? { data: table(rowsPerRequest), error: null } : { data: null, error: "TEST" },
    );
    expect(answer).toEqual({ data: null, error: "TEST" });
  });
});
