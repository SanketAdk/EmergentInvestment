import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/admin/images/request/route";
import { GET, HEAD } from "@/app/files/[id]/route";
import { staffGate } from "@/lib/auth/session";
import { copyForInvestor } from "@/lib/pdf-copies/give";
import { userClient } from "@/lib/supabase/user-client";
import { countDownload } from "@/lib/traffic/count";
import { runImageRequest } from "./upload";

const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after }));
vi.mock("@/lib/auth/session", () => ({ staffGate: vi.fn() }));
vi.mock("@/lib/supabase/user-client", () => ({ userClient: vi.fn() }));
vi.mock("@/lib/pdf-copies/give", () => ({ copyForInvestor: vi.fn() }));
vi.mock("@/lib/traffic/count", () => ({ countDownload: vi.fn() }));
vi.mock("./upload", () => ({ runImageRequest: vi.fn() }));
vi.mock("./clean-up", () => ({ cleanUpImages: vi.fn() }));

type Gate = Awaited<ReturnType<typeof staffGate>>;
const gate = vi.mocked(staffGate);
const run = vi.mocked(runImageRequest);
const refusedSteps = ["login", "code", "password", "setup", "unavailable"];

beforeEach(() => {
  vi.resetAllMocks();
  gate.mockResolvedValue({ step: "ready" } as Gate);
});

describe("adding an image", () => {
  const finish = { do: "finish", name: `${randomUUID()}.png`, alt: "TEST", decorative: false };
  const ask = (body: unknown, origin = "http://localhost:3000") =>
    POST(
      new Request("http://localhost:3000/admin/images/request", {
        method: "POST",
        headers: { host: "localhost:3000", origin },
        body: JSON.stringify(body),
      }),
    );

  it("runs the owner's request, and cleans up only after an image was added", async () => {
    run.mockResolvedValue({ result: "ready", address: "https://example.com", name: "x" });
    expect((await ask({ do: "start", type: "image/png" })).status).toBe(200);
    expect(after).not.toHaveBeenCalled();
    run.mockResolvedValue({ result: "added", id: randomUUID() });
    expect((await ask(finish)).status).toBe(200);
    expect(after).toHaveBeenCalledOnce();
  });

  it.each(refusedSteps)("refuses at the step %j", async (step) => {
    gate.mockResolvedValue({ step } as Gate);
    expect((await ask(finish)).status).toBe(step === "unavailable" ? 503 : 401);
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses another site, other kinds of files, and names that we did not make", async () => {
    expect((await ask(finish, "https://evil.example.com")).status).toBe(403);
    for (const wrong of [
      null,
      { do: "start", type: "image/svg+xml" },
      { ...finish, name: "../other.png" },
      { ...finish, name: `${randomUUID()}.svg` },
      { ...finish, alt: "  " },
    ]) {
      expect((await ask(wrong)).status, JSON.stringify(wrong)).toBe(400);
    }
    expect(run).not.toHaveBeenCalled();
  });
});

describe("opening a private file", () => {
  const open = (id: string) =>
    GET(new Request("http://localhost:3000/files/x"), { params: Promise.resolve({ id }) });
  const sign = vi.fn();
  const rpc = vi.fn();
  const bucket = vi.fn(() => ({ createSignedUrl: sign }));
  type Rows = { publications?: unknown; media?: unknown; pdf_files?: unknown };
  /** Answers like the database: only the rows that this person may read. */
  function found(rows: Rows) {
    const from = (table: keyof Rows) => {
      const query: Record<string, () => unknown> = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
      };
      return query;
    };
    vi.mocked(userClient).mockResolvedValue({
      from,
      rpc,
      storage: { from: bucket },
    } as unknown as Awaited<ReturnType<typeof userClient>>);
  }
  const signed = { data: { signedUrl: "https://example.com/signed" }, error: null };
  beforeEach(() => {
    bucket.mockReturnValue({ createSignedUrl: sign });
    rpc.mockResolvedValue({ error: null });
  });

  it("records what staff open before there is a link, and gives none without a record", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    found({ media: { path: "TEST.png" } });
    sign.mockResolvedValue(signed);
    const id = randomUUID();
    expect((await open(id)).status).toBe(302);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("record_file_opened", { opened: id });
    rpc.mockResolvedValue({ error: { code: "XX000" } });
    expect((await open(id)).status).toBe(404);
    // Perhaps staff, but that cannot be checked now.
    gate.mockResolvedValue({ step: "unavailable" } as Gate);
    expect((await open(id)).status).toBe(404);
    expect(sign).toHaveBeenCalledOnce();
  });

  it("sends to a link that works for 60 seconds, and stores nothing", async () => {
    found({ media: { path: "TEST.png" } });
    sign.mockResolvedValue(signed);
    const response = await open(randomUUID());
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://example.com/signed");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(bucket).toHaveBeenCalledExactlyOnceWith("private-files");
    expect(sign).toHaveBeenCalledExactlyOnceWith("TEST.png", 60, undefined);
  });

  it("sends a PDF as a download named after its title, to a visitor too", async () => {
    gate.mockResolvedValue({ step: "login" } as Gate);
    found({ publications: { title: "TEST: Banks / Nepal", visibility: "public", file_path: "TEST.pdf" } });
    sign.mockResolvedValue(signed);
    expect((await open(randomUUID())).status).toBe(302);
    expect(bucket).toHaveBeenCalledExactlyOnceWith("private-pdfs");
    expect(sign).toHaveBeenCalledExactlyOnceWith("TEST.pdf", 60, {
      download: "TEST Banks Nepal.pdf",
    });
    // Counted after the answer, and not when staff open it.
    expect(after).toHaveBeenCalledOnce();
    after.mock.calls[0]?.[0]();
    expect(countDownload).toHaveBeenCalledOnce();
    gate.mockResolvedValue({ step: "ready" } as Gate);
    expect((await open(randomUUID())).status).toBe(302);
    expect(after).toHaveBeenCalledOnce();
  });

  describe("the PDF of an exclusive item", () => {
    const copy = vi.mocked(copyForInvestor);
    const give = (visibility: unknown) =>
      found({ publications: { title: "TEST", slug: "test", visibility, file_path: "TEST.pdf" } });
    beforeEach(() => {
      gate.mockResolvedValue({ step: "login" } as Gate);
      sign.mockResolvedValue(signed);
      copy.mockResolvedValue({ copy: Buffer.from("TEST copy") });
    });

    // An unknown value counts as exclusive too.
    it.each(["selected", "investors", undefined])("is a copy for a reader, never a link (%s)", async (visibility) => {
      give(visibility);
      const response = await open(randomUUID());
      expect(response.status).toBe(200);
      expect(await response.text()).toBe("TEST copy");
      expect(Object.fromEntries(response.headers)).toMatchObject({
        "cache-control": "private, no-store",
        "content-disposition": expect.stringMatching(/^attachment; filename="TEST\.pdf"/),
        "content-length": "9",
        "x-content-type-options": "nosniff",
      });
      expect(sign).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledOnce();
    });

    it("goes back to the page with a reason, without a file or a count, when there is no copy", async () => {
      give("selected");
      copy.mockResolvedValue({ problem: "failed" });
      const response = await open(randomUUID());
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe("/portal/research/test?copy=failed");
      expect(await response.text()).toBe("");
      copy.mockResolvedValue("not theirs");
      expect((await open(randomUUID())).status).toBe(404);
      expect(sign).not.toHaveBeenCalled();
      expect(after).not.toHaveBeenCalled();
    });

    it("makes no copy for a request that only asks whether it is there", async () => {
      give("selected");
      const params = Promise.resolve({ id: randomUUID() });
      expect((await HEAD(new Request("http://localhost:3000/files/x"), { params })).status).toBe(200);
      expect(copy).not.toHaveBeenCalled();
      expect(sign).not.toHaveBeenCalled();
    });

    it("is the original for staff only", async () => {
      give("selected");
      gate.mockResolvedValue({ step: "ready" } as Gate);
      expect((await open(randomUUID())).status).toBe(302);
      expect(copy).not.toHaveBeenCalled();
    });
  });

  it("opens an uploaded PDF by its own id for the owner only", async () => {
    found({ pdf_files: { path: "TEST.pdf", publications: { title: "TEST" } } });
    sign.mockResolvedValue(signed);
    expect((await open(randomUUID())).status).toBe(302);
    for (const step of refusedSteps) {
      gate.mockResolvedValue({ step } as Gate);
      expect((await open(randomUUID())).status, step).toBe(404);
    }
    expect(sign).toHaveBeenCalledOnce();
  });

  it("gives the same answer to every refusal", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const answers: Response[] = [await open("not-an-id")];
    found({});
    answers.push(await open(randomUUID()));
    // An item without a file.
    found({ publications: { title: "TEST", file_path: null } });
    answers.push(await open(randomUUID()));
    expect(sign).not.toHaveBeenCalled();
    // The storage service says no.
    found({ media: { path: "TEST.png" } });
    sign.mockResolvedValue({ data: null, error: new Error("TEST") });
    answers.push(await open(randomUUID()));
    found({ publications: { title: "TEST", visibility: "public", file_path: "TEST.pdf" } });
    answers.push(await open(randomUUID()));
    for (const answer of answers) {
      expect(answer.status).toBe(404);
      expect(await answer.text()).toBe("Not found");
    }
  });
});
