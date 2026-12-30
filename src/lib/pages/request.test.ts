import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/admin/pages/request/route";
import { staffGate } from "@/lib/auth/session";
import { runCommand } from "./run-command";

vi.mock("@/lib/auth/session", () => ({ staffGate: vi.fn() }));
vi.mock("./run-command", () => ({ runCommand: vi.fn() }));

const gate = vi.mocked(staffGate);
const run = vi.mocked(runCommand);
const save = { do: "save", id: randomUUID(), opened: randomUUID(), page: {} };

const ask = (body: unknown, origin: string | null = "http://localhost:3000") =>
  POST(
    new Request("http://localhost:3000/admin/pages/request", {
      method: "POST",
      headers: { host: "localhost:3000", ...(origin ? { origin } : {}) },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(() => {
  gate.mockReset();
  run.mockReset();
  gate.mockResolvedValue({ step: "ready" } as Awaited<ReturnType<typeof staffGate>>);
  run.mockResolvedValue({ result: "done", message: "TEST" });
});

describe("the request handler of the page screens", () => {
  it("runs the owner's request", async () => {
    const response = await ask(save);
    expect(response.status).toBe(200);
    expect(run).toHaveBeenCalledExactlyOnceWith(save);
  });

  it.each(["login", "code", "password", "setup"])(
    "at the step %j it answers that the owner is logged out, and never redirects",
    async (step) => {
      gate.mockResolvedValue({ step } as Awaited<ReturnType<typeof staffGate>>);
      const response = await ask(save);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ result: "signed-out" });
      expect(run).not.toHaveBeenCalled();
    },
  );

  it("does not call a failed check a log out", async () => {
    gate.mockResolvedValue({ step: "unavailable" });
    const response = await ask(save);
    expect(response.status).toBe(503);
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses another site, before anything else", async () => {
    for (const origin of ["https://evil.example.com", "null", null]) {
      expect((await ask(save, origin)).status).toBe(403);
    }
    expect(gate).not.toHaveBeenCalled();
  });

  it("refuses what it does not know", async () => {
    for (const body of ["not json", {}, { do: "drop" }, { ...save, id: "1" }]) {
      expect((await ask(body)).status).toBe(400);
    }
    expect(run).not.toHaveBeenCalled();
  });

  it("puts a new page in the menu unless the owner says no", async () => {
    const add = { do: "add", title: "TEST", address: "test" };
    await ask(add);
    expect(run).toHaveBeenLastCalledWith({ ...add, inMenu: true });
    await ask({ ...add, inMenu: false });
    expect(run).toHaveBeenLastCalledWith({ ...add, inMenu: false });
  });

  it("puts a missing title beside its field", async () => {
    const response = await ask({ do: "add", title: " ", address: "x" });
    expect(await response.json()).toEqual({
      result: "problems",
      problems: { title: "Enter a title." },
    });
  });
});
