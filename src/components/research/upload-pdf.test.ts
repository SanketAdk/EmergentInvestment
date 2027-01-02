import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { problemWith, quietLimit, uploadPdf } from "./upload-pdf";

/** What the browser does while it sends, driven by hand. */
class FakeRequest {
  static last: FakeRequest;
  status = 0;
  upload: { onprogress?: (event: { loaded: number; total: number }) => void } = {};
  onloadend?: () => void;
  open = vi.fn();
  setRequestHeader = vi.fn();
  send = vi.fn();
  constructor() {
    FakeRequest.last = this;
  }
  abort() {
    this.end(0);
  }
  end(status: number) {
    this.status = status;
    this.onloadend?.();
  }
}

const server = vi.fn();
const file = new File(["%PDF-1.4 TEST"], "TEST.pdf");
const place = { result: "ready", address: "https://example.com/put", path: "TEST-path" };
const added = { result: "added", file: { id: "TEST", name: "TEST.pdf", bytes: 13 } };
const asked = () => server.mock.calls.map(([, init]) => JSON.parse(init.body).do);

function begin(sent?: string) {
  const control = new AbortController();
  const onProgress = vi.fn();
  const answer = uploadPdf({ area: "public", item: "TEST", file, sent, signal: control.signal, onProgress });
  return { control, onProgress, answer };
}
const sending = () => vi.waitFor(() => expect(FakeRequest.last?.send).toHaveBeenCalled());

beforeEach(() => {
  server.mockReset();
  FakeRequest.last = undefined as unknown as FakeRequest;
  vi.stubGlobal("XMLHttpRequest", FakeRequest);
  vi.stubGlobal("fetch", async (address: string, init: RequestInit) => ({
    json: async () => server(address, init),
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("uploading a PDF", () => {
  it("sends it straight to the given address and says how far it is", async () => {
    server.mockResolvedValueOnce(place).mockResolvedValueOnce(added);
    const { answer, onProgress } = begin();
    await sending();
    expect(FakeRequest.last.open).toHaveBeenCalledWith("PUT", place.address);
    FakeRequest.last.upload.onprogress?.({ loaded: 1, total: 4 });
    FakeRequest.last.end(200);
    expect(await answer).toEqual(added);
    expect(onProgress).toHaveBeenCalledWith(0.25);
  });

  it("says that it was interrupted, and starts again from the beginning", async () => {
    server.mockResolvedValueOnce(place);
    const { answer } = begin();
    await sending();
    FakeRequest.last.end(0);
    expect(await answer).toEqual({ result: "interrupted", sent: undefined });
  });

  it("gives up when nothing moves for a while, but not before", async () => {
    vi.useFakeTimers();
    server.mockResolvedValueOnce(place);
    const { answer } = begin();
    await sending();
    await vi.advanceTimersByTimeAsync(quietLimit - 1000);
    FakeRequest.last.upload.onprogress?.({ loaded: 1, total: 4 });
    await vi.advanceTimersByTimeAsync(quietLimit - 1000);
    let ended = false;
    void answer.then(() => (ended = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await answer).toMatchObject({ result: "interrupted" });
  });

  it("does not send the file again when only the last step was lost", async () => {
    server.mockResolvedValueOnce(place).mockRejectedValueOnce(new Error("TEST"));
    const first = begin();
    await sending();
    FakeRequest.last.end(200);
    const lost = await first.answer;
    expect(lost).toEqual({ result: "interrupted", sent: place.path });

    FakeRequest.last = undefined as unknown as FakeRequest;
    server.mockReset().mockResolvedValueOnce(added);
    expect(await begin(place.path).answer).toEqual(added);
    expect(asked()).toEqual(["finish"]);
    expect(FakeRequest.last).toBeUndefined();
  });

  it("stops when the owner cancels", async () => {
    server.mockResolvedValueOnce(place);
    const { answer, control } = begin();
    await sending();
    control.abort();
    expect(await answer).toEqual({ result: "cancelled" });
  });

  it("passes on a log-out and a refusal", async () => {
    server.mockResolvedValueOnce({ result: "signed-out" });
    expect(await begin().answer).toMatchObject({ result: "signed-out" });
    server.mockResolvedValueOnce({ result: "refused", message: "TEST" });
    expect(await begin("x").answer).toEqual({ result: "refused", message: "TEST" });
  });
});

it("refuses a file that is not a PDF or is too large before sending it", async () => {
  expect(await problemWith("public", file)).toBeNull();
  expect(await problemWith("public", new File(["<html>"], "x.pdf"))).toMatch(/not a PDF/);
  const large = { size: 51 * 1024 * 1024 } as File;
  expect(await problemWith("public", large)).toMatch(/larger than 50 MB/);
  const middle = { size: 21 * 1024 * 1024 } as File;
  expect(await problemWith("exclusive", middle)).toMatch(/larger than 20 MB/);
});
