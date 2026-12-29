import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/admin/images/request/route";
import { GET } from "@/app/files/[id]/route";
import { ownerGate } from "@/lib/auth/session";
import { userClient } from "@/lib/supabase/user-client";
import { runImageRequest } from "./upload";

const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after }));
vi.mock("@/lib/auth/session", () => ({ ownerGate: vi.fn() }));
vi.mock("@/lib/supabase/user-client", () => ({ userClient: vi.fn() }));
vi.mock("./upload", () => ({ runImageRequest: vi.fn() }));
vi.mock("./clean-up", () => ({ cleanUpImages: vi.fn() }));

type Gate = Awaited<ReturnType<typeof ownerGate>>;
const gate = vi.mocked(ownerGate);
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
  function found(row: { path: string } | null) {
    const query: Record<string, () => unknown> = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: row, error: null }),
    };
    vi.mocked(userClient).mockResolvedValue({
      from: () => query,
      storage: { from: () => ({ createSignedUrl: sign }) },
    } as unknown as Awaited<ReturnType<typeof userClient>>);
  }

  it("sends the owner to a link that works for 60 seconds, and stores nothing", async () => {
    found({ path: "TEST.png" });
    sign.mockResolvedValue({ data: { signedUrl: "https://example.com/signed" }, error: null });
    const response = await open(randomUUID());
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://example.com/signed");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(sign).toHaveBeenCalledExactlyOnceWith("TEST.png", 60);
  });

  it("gives the same answer to every refusal", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const answers: Response[] = [await open("not-an-id")];
    found(null);
    answers.push(await open(randomUUID()));
    found({ path: "TEST.png" });
    sign.mockResolvedValue({ data: null, error: new Error("TEST") });
    answers.push(await open(randomUUID()));
    sign.mockClear();
    for (const step of refusedSteps) {
      gate.mockResolvedValue({ step } as Gate);
      answers.push(await open(randomUUID()));
    }
    expect(sign).not.toHaveBeenCalled();
    for (const answer of answers) {
      expect(answer.status).toBe(404);
      expect(await answer.text()).toBe("Not found");
    }
  });
});
