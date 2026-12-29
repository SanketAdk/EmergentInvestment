import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as change } from "@/app/admin/research/request/route";
import { POST as upload } from "@/app/admin/research/upload/route";
import { POST as changeExclusive } from "@/app/investors/research/request/route";
import { POST as uploadExclusive } from "@/app/investors/research/upload/route";
import { ownerGate } from "@/lib/auth/session";
import { runPdfRequest } from "./pdf-upload";
import { runCommand } from "./run-command";

const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after }));
vi.mock("@/lib/auth/session", () => ({ ownerGate: vi.fn() }));
vi.mock("./run-command", () => ({ runCommand: vi.fn() }));
vi.mock("./pdf-upload", () => ({ runPdfRequest: vi.fn() }));
vi.mock("./clean-up-pdfs", () => ({ cleanUpPdfs: vi.fn() }));

type Gate = Awaited<ReturnType<typeof ownerGate>>;
const gate = vi.mocked(ownerGate);
const run = vi.mocked(runCommand);
const runPdf = vi.mocked(runPdfRequest);

const ask = (post: (request: Request) => Promise<Response>, body: unknown, origin = "http://localhost:3000") =>
  post(
    new Request("http://localhost:3000/admin/research/x", {
      method: "POST",
      headers: { host: "localhost:3000", origin },
      body: JSON.stringify(body),
    }),
  );

const save = { do: "save", id: randomUUID(), opened: randomUUID(), item: {} };
const start = { do: "start", item: randomUUID() };
const all = [
  { name: "public changes", post: change, body: save, area: "public" },
  { name: "public uploads", post: upload, body: start, area: "public" },
  { name: "exclusive changes", post: changeExclusive, body: save, area: "exclusive" },
  { name: "exclusive uploads", post: uploadExclusive, body: start, area: "exclusive" },
];

beforeEach(() => {
  vi.resetAllMocks();
  gate.mockResolvedValue({ step: "ready" } as Gate);
  run.mockResolvedValue({ result: "done", message: "TEST" });
  runPdf.mockResolvedValue({ result: "ready", address: "https://example.com", path: "x" });
});

describe.each(all)("the request handler for $name", ({ post, body, area }) => {
  const ran = () => run.mock.calls.length + runPdf.mock.calls.length;

  it("runs the owner's request, always for its own area", async () => {
    expect((await ask(post, { ...body, area: "other" })).status).toBe(200);
    expect(ran()).toBe(1);
    expect([...run.mock.calls, ...runPdf.mock.calls][0]?.[0]).toBe(area);
  });

  it.each(["login", "code", "password", "setup", "unavailable"])(
    "refuses at the step %j, and never redirects",
    async (step) => {
      gate.mockResolvedValue({ step } as Gate);
      expect((await ask(post, body)).status).toBe(step === "unavailable" ? 503 : 401);
      expect(ran()).toBe(0);
    },
  );

  it("refuses another site, and what it does not know", async () => {
    expect((await ask(post, body, "https://evil.example.com")).status).toBe(403);
    for (const wrong of [null, {}, { do: "drop" }, { ...body, id: "1", item: 1 }]) {
      expect((await ask(post, wrong)).status).toBe(400);
    }
    expect(ran()).toBe(0);
  });
});

it("cleans up only after a PDF was added", async () => {
  await ask(upload, start);
  expect(after).not.toHaveBeenCalled();
  runPdf.mockResolvedValue({ result: "added", file: { id: "x", name: "x", bytes: 1 } });
  await ask(upload, start);
  expect(after).toHaveBeenCalledOnce();
});
