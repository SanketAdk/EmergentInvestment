import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { changeProfile, visitorClient } from "../../scripts/local-supabase.mts";
import {
  type Client,
  type ItemName,
  createItems,
  createPerson,
  itemNames,
  listTitles,
  removeTestData,
  signIn,
  signInWithAuthenticator,
  titlesOf,
} from "./fixtures";

const matrix = {
  visitor: ["public"],
  "investor with a grant": ["public", "investors", "selected"],
  "investor without a grant": ["public", "investors"],
  "disabled investor": ["public"],
  "investor on a temporary password": ["public"],
  "superadmin without the authenticator step": ["public"],
  "superadmin with the authenticator step": itemNames,
  "owner without the authenticator step": ["public"],
  "owner with the authenticator step": itemNames,
  "employee without the authenticator step": ["public"],
  "employee with the authenticator step": itemNames,
} satisfies Record<string, readonly ItemName[]>;
type Who = keyof typeof matrix;
const everyone = Object.keys(matrix) as Who[];

const clients = {} as Record<Who, Client>;
const seen: Record<string, Record<string, string>> = {};
let ids: Record<ItemName, string>;

beforeAll(async () => {
  removeTestData();
  const granted = await createPerson("investor");
  const notGranted = await createPerson("investor");
  // Signed in while active, then disabled: the token itself is still valid.
  const disabled = await createPerson("investor");
  const temporary = await createPerson("investor", { mustChange: true });
  ids = createItems(granted);

  clients.visitor = visitorClient();
  clients["investor with a grant"] = (await signIn(granted)).reader;
  clients["investor without a grant"] = (await signIn(notGranted)).reader;
  clients["disabled investor"] = (await signIn(disabled)).reader;
  clients["investor on a temporary password"] = (await signIn(temporary)).reader;
  for (const role of ["superadmin", "owner", "employee"] as const) {
    const person = await createPerson(role);
    clients[`${role} with the authenticator step`] = (await signInWithAuthenticator(person)).reader;
    clients[`${role} without the authenticator step`] = (await signIn(person)).reader;
  }

  changeProfile(disabled.id, { status: "disabled" });
});

afterAll(() => {
  removeTestData();
  console.table(seen);
});

describe.each(everyone)("%s", (who) => {
  test("lists exactly the items they may read", async () => {
    expect(await listTitles(clients[who])).toEqual(titlesOf(matrix[who]));
  });

  test("opens each of those by its id, and no other", async () => {
    const opened: ItemName[] = [];
    for (const name of itemNames) {
      const { data, error } = await clients[who]
        .from("publications")
        .select("title, body, file_path")
        .eq("id", ids[name]);
      expect(error).toBeNull();
      if (data?.length) opened.push(name);
    }
    seen[who] = Object.fromEntries(
      itemNames.map((name) => [name, opened.includes(name) ? "yes" : "-"]),
    );
    expect(opened.sort()).toEqual([...matrix[who]].sort());
  });
});
