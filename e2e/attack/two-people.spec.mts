import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { lit, queryRows } from "../../scripts/local-supabase.mts";
import { createPerson, fakeContact, heading, newVisitor, ownerPage, removePeople } from "../accounts/people.mts";
import { button } from "../cms/pages.mts";
import { addItem, address, removeResearch, status } from "../research/items.mts";

/* Two members of staff, each in their own browser, at work on the same thing. */

const clean = async () => {
  await removeResearch();
  await removePeople();
};
test.beforeAll(clean);
test.afterAll(clean);

type Answer = { status: number; result: string };
const ask = (page: Page, path: string, body: unknown): Promise<Answer> =>
  page.evaluate(
    async ([to, text]) => {
      const answer = await fetch(to, { method: "POST", headers: { "content-type": "application/json" }, body: text });
      return { status: answer.status, result: ((await answer.json()) as { result: string }).result };
    },
    [path, JSON.stringify(body)] as const,
  );
const newest = (id: string) =>
  queryRows<{ id: string }>(
    `select id from public.revisions where publication_id = ${lit(id)} order by number desc limit 1`,
  )[0]?.id;
const draft = (title: string) => ({
  title, summary: "E2E summary", date: "2020-01-31", category: "", tags: [], cover: null, titleNe: "", summaryNe: "", fileId: null,
  body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: title }] }] }, bodyNe: null,
});

test("of two who save or publish one article, one wins and the other is told", async ({ browser }) => {
  const one = await ownerPage(browser, await createPerson("owner"));
  const two = await ownerPage(browser, await createPerson("employee"));
  const id = await addItem(one, "E2E shared", address("shared"), "/admin/research/new?kind=article");
  await two.goto("/admin/research");
  for (const act of ["save", "publish"]) {
    const opened = newest(id);
    const title = (who: string) => `E2E ${act} by ${who} ${randomUUID().slice(0, 6)}`;
    const answers = await Promise.all(
      [one, two].map((page, index) =>
        ask(page, "/admin/research/request", { do: act, id, opened, item: draft(title(String(index))) }),
      ),
    );
    expect(answers.map(({ result }) => result).sort(), act).toEqual(["done", "saved-elsewhere"]);
  }
});

test("an article that one publishes while another makes it exclusive is never public and exclusive at once", async ({ browser }) => {
  const one = await ownerPage(browser, await createPerson("owner"));
  const two = await ownerPage(browser, await createPerson("employee"));
  const visitor = await newVisitor(browser);
  await two.goto("/admin/research");
  for (let round = 0; round < 6; round++) {
    const slug = address("moved");
    const id = await addItem(one, `E2E moved ${round}`, slug, "/admin/research/new?kind=article");
    const publish = () => ask(one, "/admin/research/request", { do: "publish", id, opened: newest(id), item: draft(`E2E moved ${round}`) });
    const move = () => ask(two, "/admin/research/request", { do: "switch", id, confirmed: true });
    const answers = await Promise.all(round % 2 ? [publish(), move()] : [move(), publish()]);
    expect(answers.map(({ result }) => result)).not.toContain("problems");
    const [row] = queryRows<{ visibility: string; status: string }>(
      `select visibility, status from public.publications where id = ${lit(id)}`,
    );
    // Whoever came first, it ends on the exclusive side, as a draft for nobody.
    expect(row).toEqual({ visibility: "selected", status: "draft" });
    expect(await status(visitor, `/insights/${slug}`)).toBe(404);
    expect(await status(visitor, `/documents/${slug}`)).toBe(404);
  }
});

test("details of a person that somebody else changed are not put back by an old screen", async ({ browser }) => {
  const manager = await createPerson("owner");
  const one = await ownerPage(browser, manager);
  const two = await ownerPage(browser, await createPerson("superadmin"));
  const people = [
    { person: await createPerson("investor"), at: "/investors", first: "Email", column: "email", other: "Mobile number", value: fakeContact().phone },
    { person: await createPerson("employee"), at: "/admin/staff", first: "Username", column: "username", other: "Name", value: "E2E Person 000001" },
  ];
  for (const { person, at, first, column, other, value } of people) {
    const path = `${at}/${person.id}`;
    await one.goto(path, { waitUntil: "networkidle" });
    await two.goto(path, { waitUntil: "networkidle" });
    const changed = column === "email" ? fakeContact().email : `e2e${randomUUID().replaceAll("-", "").slice(0, 20)}`;
    await one.getByLabel(first, { exact: true }).fill(changed);
    await button(one, "Save").click();
    await expect(one.getByText("Saved.", { exact: true })).toBeVisible();

    // The second screen still holds the old value.
    await two.getByLabel(other, { exact: true }).fill(value);
    await button(two, "Save").click();
    await expect(two.getByText(/^Somebody else changed these details/)).toBeVisible();
    // What was typed is still there, and nothing was saved.
    await expect(two.getByLabel(other, { exact: true })).toHaveValue(value);
    const stored = () =>
      queryRows<{ changed: string; full_name: string; phone: string | null }>(
        `select ${column} as changed, full_name, phone from public.profiles where id = ${lit(person.id)}`,
      )[0];
    expect(stored()?.changed).toBe(changed);

    await two.reload({ waitUntil: "networkidle" });
    await two.getByLabel(other, { exact: true }).fill(value);
    await button(two, "Save").click();
    await expect(two.getByText("Saved.", { exact: true })).toBeVisible();
    expect(stored()?.changed).toBe(changed);
    expect([stored()?.full_name, stored()?.phone]).toContain(value);
    // And once more from the same screen.
    await two.getByLabel("Name", { exact: true }).fill("E2E Person 000002");
    await button(two, "Save").click();
    await expect(heading(two, "E2E Person 000002")).toBeVisible();
  }
});
