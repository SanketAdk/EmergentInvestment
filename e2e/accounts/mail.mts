import { createServer, type Server } from "node:http";

/*
 * Catches every email of the site under test, on this computer. The address is
 * in playwright.config.mts. Nothing is ever passed on.
 */

export type Mail = { to: string; subject: string; text: string };

const port = 3097;
let server: Server | undefined;
const caught: Mail[] = [];

export const startMail = () =>
  new Promise<void>((resolve, reject) => {
    server = createServer((request, response) => {
      const parts: Buffer[] = [];
      request.on("data", (part: Buffer) => parts.push(part));
      request.on("end", () => {
        caught.push(JSON.parse(Buffer.concat(parts).toString("utf8")) as Mail);
        response.end("{}");
      });
    });
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });

export const stopMail = () =>
  new Promise<void>((resolve) => {
    server?.close(() => resolve());
    server?.closeAllConnections();
  });

export const mailTo = (to: string): Mail[] => caught.filter((mail) => mail.to === to);
export const allMail = (): readonly Mail[] => caught;

/** The next email to this address after the first `seen` ones. */
export async function nextMail(to: string, seen = 0): Promise<Mail> {
  for (let tries = 0; tries < 100; tries++) {
    const mail = mailTo(to)[seen];
    if (mail) return mail;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("No email arrived");
}

export function codeIn({ text }: Mail): string {
  const code = /^Your code is (\d{6,10})$/m.exec(text)?.[1];
  if (!code) throw new Error("There is no code in this email");
  return code;
}
