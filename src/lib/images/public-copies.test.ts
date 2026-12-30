import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { userClient } from "@/lib/supabase/user-client";
import { removeUnusedCopies } from "./public-copies";

vi.mock("@/lib/supabase/user-client", () => ({ userClient: vi.fn() }));

const image = { id: randomUUID(), path: "TEST.webp" };
const section = (hidden: boolean) => ({
  id: randomUUID(),
  type: "text-image",
  version: 1,
  hidden,
  theme: "light",
  arrangement: "image-left",
  content: {
    heading: "TEST",
    body: { type: "doc", content: [] },
    image: { mediaId: image.id, alt: "TEST", decorative: false },
  },
});

const remove = vi.fn();
const exists = vi.fn();
const mark = vi.fn();

const copy = vi.fn();

/** Answers like the database, with these live pages. */
const site = (...pages: unknown[][]) => siteThatChanges(pages, pages);

/** `after` are the live pages from the second time that somebody looks. */
function siteThatChanges(before: unknown[][], after: unknown[][]) {
  let looked = 0;
  const live = () => ((looked += 1) === 1 ? before : after).map((sections) => ({ sections }));
  const rows: Record<string, unknown[]> = {
    media: [image],
    site_settings: [],
  };
  const from = (table: string) => {
    return {
      select: () => {
        const answer = Promise.resolve({ data: table === "pages" ? live() : rows[table], error: null });
        const query = Object.assign(answer, { eq: () => query, in: () => query });
        return query;
      },
      update: (change: unknown) => ({
        eq: (_column: string, id: string) => mark(change, id),
        in: (_column: string, ids: string[]) => mark(change, ...ids),
      }),
    };
  };
  vi.mocked(userClient).mockResolvedValue({
    from,
    storage: { from: () => ({ remove, exists, copy }) },
  } as unknown as Awaited<ReturnType<typeof userClient>>);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  remove.mockResolvedValue({ data: [{}], error: null });
  exists.mockResolvedValue({ data: false });
  mark.mockResolvedValue({ error: null });
  copy.mockResolvedValue({ error: null });
});

describe("removeUnusedCopies", () => {
  it("removes a copy that no live page shows, then marks the image as private", async () => {
    site([section(true)]);
    expect(await removeUnusedCopies()).toBe(true);
    expect(remove).toHaveBeenCalledExactlyOnceWith([image.path]);
    expect(mark).toHaveBeenCalledExactlyOnceWith({ visibility: "private" }, image.id);
  });

  it("keeps a copy that any live page shows, or that a damaged section may show", async () => {
    site([section(true)], [section(false)]);
    expect(await removeUnusedCopies()).toBe(true);
    site([{ ...section(false), type: "no-such-type" }]);
    expect(await removeUnusedCopies()).toBe(true);
    expect(remove).not.toHaveBeenCalled();
  });

  it("says so when a copy is left, and does not mark it as private", async () => {
    site([]);
    remove.mockResolvedValue({ data: null, error: new Error("TEST") });
    expect(await removeUnusedCopies()).toBe(false);
    // The storage service refuses without an error.
    remove.mockResolvedValue({ data: [], error: null });
    exists.mockResolvedValue({ data: true });
    expect(await removeUnusedCopies()).toBe(false);
    expect(mark).not.toHaveBeenCalled();
  });

  it("finishes the work when the file was gone already", async () => {
    site([]);
    remove.mockResolvedValue({ data: [], error: null });
    expect(await removeUnusedCopies()).toBe(true);
    expect(mark).toHaveBeenCalledOnce();
  });

  it("puts a copy back when a page with that image was published in the meantime", async () => {
    siteThatChanges([], [[section(false)]]);
    expect(await removeUnusedCopies()).toBe(true);
    expect(remove).toHaveBeenCalledOnce();
    expect(copy).toHaveBeenCalledExactlyOnceWith(image.path, image.path, { destinationBucket: "public-images" });
    expect(mark).toHaveBeenLastCalledWith({ visibility: "public" }, image.id);
  });
});
