import { afterEach, describe, expect, it, vi } from "vitest";
import { emailOwner } from "./email";
import { checkMessage } from "./message";

const good = {
  name: "TEST Visitor",
  email: "test@example.com",
  subject: "TEST subject",
  message: "TEST line one\r\nTEST line two",
};

describe("a message", () => {
  it("is taken as plain text, without characters that cannot be seen", () => {
    const read = checkMessage({ ...good, name: " TEST\r\nBcc: x@example.com\u0000 ", extra: 1 });
    expect(read).toEqual({
      message: {
        name: "TEST Bcc: x@example.com",
        email: "test@example.com",
        subject: "TEST subject",
        message: "TEST line one\nTEST line two",
      },
    });
  });

  it("says what is wrong with each field", () => {
    const read = checkMessage({ name: " \n", email: "a@b\nBcc: c@example.com", subject: "x".repeat(151), message: "" });
    expect("problems" in read && Object.keys(read.problems).sort()).toEqual([
      "email", "message", "name", "subject",
    ]);
    for (const raw of [null, "text", [], { ...good, message: { a: 1 } }]) {
      expect("problems" in checkMessage(raw)).toBe(true);
    }
  });
});

describe("the email to the owner", () => {
  const key = "FAKE-key";
  const settings = (value: string) => {
    vi.stubEnv("RESEND_API_KEY", value);
    vi.stubEnv("CONTACT_EMAIL_FROM", "site@example.com");
    vi.stubEnv("CONTACT_EMAIL_TO", "owner@example.com");
  };
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("goes to the owner only, and a reply goes to the visitor", async () => {
    settings(key);
    const send = vi.fn<typeof fetch>(async () => new Response("{}"));
    vi.stubGlobal("fetch", send);
    expect(await emailOwner(good)).toBe("sent");
    const request = send.mock.calls[0]?.[1];
    const body = JSON.parse(String(request?.body));
    expect(body).toMatchObject({
      from: "site@example.com",
      to: "owner@example.com",
      reply_to: "test@example.com",
      subject: "Message from the website: TEST subject",
    });
    expect(Object.keys(body).sort()).toEqual(["from", "reply_to", "subject", "text", "to"]);
  });

  it("is not sent without a key", async () => {
    settings("");
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    expect(await emailOwner(good)).toBe("off");
    expect(send).not.toHaveBeenCalled();
  });

  it("never throws, and never writes the message or the key to the log", async () => {
    settings(key);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("TEST subject", { status: 422 }));
    expect(await emailOwner(good)).toBe("failed");
    vi.stubGlobal("fetch", async () => {
      throw new Error(`TEST subject ${key}`);
    });
    expect(await emailOwner(good)).toBe("failed");
    const logged = JSON.stringify(log.mock.calls);
    expect(log).toHaveBeenCalledTimes(2);
    for (const secret of ["TEST subject", "test@example.com", key]) expect(logged).not.toContain(secret);
  });
});
