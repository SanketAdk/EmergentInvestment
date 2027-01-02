import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  changeProfile,
  lit,
  queryRows,
  randomPassword,
  runSql,
  visitorClient,
} from "../../scripts/local-supabase.mts";
import {
  admin,
  type Client,
  createItems,
  createPerson,
  type Person,
  removeTestData,
  type Role,
  signIn,
  signInWithAuthenticator,
} from "./fixtures";

/* Who may do what, for every role: tables, functions, and other accounts. */

const refused = "42501";
const noSuchAccount = "EI404";
const noPlace = "EI430";

const staffRoles = ["superadmin", "owner", "employee"] as const;
const people = {} as Record<Role, Person>;
const outsiders = [
  "visitor",
  "investor",
  "superadmin without the code",
  "owner without the code",
  "employee without the code",
  "disabled employee",
  "employee on a temporary password",
] as const;
const everyone = [...outsiders, ...staffRoles] as const;
type Who = (typeof everyone)[number];
const clients = {} as Record<Who, Client>;

/** A login without a profile, as the server makes one. */
async function newLogin(): Promise<string> {
  const id = randomUUID();
  const { error } = await admin.auth.admin.createUser({
    id,
    email: `${id}@logins.emergentinvestment.com`,
    password: randomPassword(),
    email_confirm: true,
    app_metadata: { access_test: true },
  });
  if (error) throw error;
  return id;
}

const newUsername = () => `t${randomUUID().replaceAll("-", "").slice(0, 20)}`;
const row = (id: string) =>
  queryRows<Record<string, unknown>>(`select * from public.profiles where id = ${lit(id)}`)[0];

beforeAll(async () => {
  removeTestData();
  for (const role of [...staffRoles, "investor"] as const) people[role] = await createPerson(role);
  createItems(people.investor);
  runSql(`
    insert into public.messages (name, email, subject, body)
    values ('TEST', 'test@example.com', 'access-test', 'x');
    insert into public.media (path, alt, mime_type, width, height)
    values (gen_random_uuid() || '.png', 'TEST access roles', 'image/png', 1, 1);
    insert into public.activity_log (action) values ('access-test-roles');
    insert into public.item_people (item_id, created_by) values ('00000000-0000-4000-8000-00000000e5e5', 'TEST');
  `);
  clients.visitor = visitorClient();
  clients.investor = (await signIn(people.investor)).reader;
  for (const role of staffRoles) {
    clients[role] = (await signInWithAuthenticator(people[role])).reader;
    clients[`${role} without the code`] = (await signIn(people[role])).reader;
  }
  const disabled = await createPerson("employee");
  clients["disabled employee"] = (await signInWithAuthenticator(disabled)).reader;
  changeProfile(disabled.id, { status: "disabled" });
  const temporary = await createPerson("employee");
  clients["employee on a temporary password"] = (await signInWithAuthenticator(temporary)).reader;
  changeProfile(temporary.id, { must_change_password: true });
}, 120_000);

afterAll(() => {
  runSql("delete from public.messages where subject = 'access-test';");
  runSql("delete from public.item_people where item_id = '00000000-0000-4000-8000-00000000e5e5';");
  removeTestData();
});

describe.each(everyone)("tables, as %s", (who) => {
  const isStaff = (staffRoles as readonly string[]).includes(who);
  const isManager = who === "superadmin" || who === "owner";

  test("reads the private tables only as staff, and the record only as a manager", async () => {
    const mayRead: Record<string, boolean> = {
      publication_access: isStaff,
      revisions: isStaff,
      messages: isStaff,
      pdf_files: isStaff,
      activity_log: isManager,
      item_people: isManager,
    };
    for (const [table, may] of Object.entries(mayRead)) {
      const { data } = await clients[who].from(table).select("*").limit(5);
      if (may && table !== "pdf_files") expect(data?.length, table).toBeGreaterThan(0);
      if (!may) expect(data ?? [], table).toEqual([]);
    }
    const image = await clients[who].from("media").select("id").eq("alt", "TEST access roles");
    expect(image.data).toHaveLength(isStaff ? 1 : 0);
  });

  test("reads exactly the accounts they look after", async () => {
    const { data } = await clients[who].from("profiles").select("role");
    const roles = [...new Set((data ?? []).map(({ role }) => role as string))].sort();
    if (isManager) expect(roles).toEqual(["employee", "investor", "owner", "superadmin"]);
    else if (who === "employee") {
      // Investors, and of the staff only themselves.
      expect(roles).toEqual(["employee", "investor"]);
      expect(data?.filter(({ role }) => role === "employee")).toHaveLength(1);
    } else expect((data ?? []).length).toBeLessThanOrEqual(1);
  });

  test("never writes to an account directly", async () => {
    const id = people.investor.id;
    const added = await clients[who]
      .from("profiles")
      .insert({ id: randomUUID(), role: "employee", full_name: "x", username: newUsername() });
    expect(added.error?.code).toBe(refused);
    const changed = await clients[who].from("profiles").update({ role: "superadmin" }).eq("id", id);
    expect(changed.error?.code).toBe(refused);
    const deleted = await clients[who].from("profiles").delete().eq("id", id);
    expect(deleted.error?.code).toBe(refused);
  });
});

/** Every function a browser session could reach, with an id that does not exist. */
const nobody = randomUUID();
const content = { title: "x", sections: [] };
const forStaff: Record<string, Record<string, unknown>> = {
  save_page_draft: { target_page: nobody, opened_revision: nobody, new_content: content },
  publish_page: { target_page: nobody, opened_revision: nobody },
  unpublish_page: { target_page: nobody },
  create_page: { new_slug: "home", new_title: "x" },
  save_menu: { opened: "2000-01-01", new_menu: {}, page_labels: {}, removed_pages: [] },
  create_publication: { new_kind: "none", new_visibility: "public", new_slug: "x", new_content: content },
  save_publication_draft: { target_publication: nobody, opened_revision: nobody, new_content: content },
  publish_publication: { target_publication: nobody, opened_revision: nobody },
  unpublish_publication: { target_publication: nobody },
  set_publication_address: { target_publication: nobody, new_slug: "x" },
  set_publication_readers: {
    target_publication: nobody, opened_everyone: false, opened_investors: [],
    new_everyone: false, new_investors: [],
  },
  move_publication: { target_publication: nobody, to_public: true },
  exclusive_image_uses: { images: [] },
  image_uses: {},
  storage_used: {},
  add_investor: { new_id: nobody, new_name: "x", new_email: null, new_phone: null },
  edit_investor: { target: nobody, new_name: "x", new_email: null, new_phone: null },
  edit_staff: { target: nobody, new_name: "x", new_username: "xxx" },
  is_email_confirmed: { target: nobody },
  start_email_change: { target: nobody, new_email: "x@example.com", change_id: nobody, code_hash: "x" },
  finish_email_change: { change_id: nobody, code_hash: "x" },
  create_pdf_password: { item: nobody, new_sealed: "x" },
  has_pdf_password: { item: nobody },
  read_pdf_password: { item: nobody, purpose: "shown" },
  change_pdf_password: { item: nobody, new_sealed: "x" },
  find_pdf_copy: { copy_number: "x" },
  set_account_status: { target: nobody, new_status: "active" },
  begin_reset: { target: nobody, remove_authenticators: false },
  finish_reset: { target: nobody },
  delete_account: { target: nobody },
  record_unfinished_reset: { target: nobody },
};
const forManagers: Record<string, Record<string, unknown>> = {
  add_staff: {
    new_id: nobody, new_role: "employee", new_name: "x", new_username: "1", new_email: null,
  },
};
const forSuperadmin: Record<string, Record<string, unknown>> = {
  hand_over_ownership: { old_owner: nobody, new_owner: nobody, old_owner_username: null },
};
const forServer: Record<string, Record<string, unknown>> = {
  end_sessions: { user_id: nobody },
  begin_login_attempt: { account_hash: "x", ip_hash: "x" },
  clear_login_attempts: { account_hash: "x", ip_hash: "x" },
  take_pdf_copy: { copy: nobody },
  finish_pdf_copy: { copy: nobody, worked: true },
  note_identity_checked: { person: nobody, session: nobody },
  start_recovery: { by_kind: "email", by_value: "x", token_hash: "x" },
  guess_recovery: { token_hash: "x" },
  use_recovery: { token_hash: "x", used_device: "x" },
  finish_recovery: { token_hash: "x", worked: true },
  find_login: { by_kind: "id", by_value: nobody },
  password_was_changed: { target: nobody },
  create_superadmin: { new_id: nobody, new_name: "x", new_username: "xxx", new_email: null },
  reset_manager: { target: nobody, remove_authenticators: true, is_second: false },
};

// send_message is for visitors, and start_pdf_copy for investors: see
// pdf-copies.test.ts. The others are in activity.test.ts and dashboard.test.ts.
const withOwnTests = [
  "send_message", "record_own_change", "record_file_opened",
  "record_visit", "record_download", "record_login", "traffic_report",
  "start_pdf_copy",
];

test("the lists above hold every function there is", () => {
  const rows = queryRows<{ name: string }>(`
    select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proowner = 'postgres'::regrole
  `);
  const listed = [forStaff, forManagers, forSuperadmin, forServer].flatMap(Object.keys);
  expect([...listed, ...withOwnTests].sort()).toEqual(rows.map(({ name }) => name).sort());
});

describe.each(everyone)("functions, as %s", (who) => {
  const isStaff = (staffRoles as readonly string[]).includes(who);
  test("runs exactly those of their role", async () => {
    const groups = [
      [forStaff, isStaff],
      [forManagers, who === "superadmin" || who === "owner"],
      [forSuperadmin, who === "superadmin"],
      [forServer, false],
    ] as const;
    for (const [group, may] of groups) {
      for (const [name, args] of Object.entries(group)) {
        const { error } = await clients[who].rpc(name, args);
        // Allowed calls fail later, because they name nothing that exists.
        if (may) expect(error?.code, name).not.toBe(refused);
        else expect(error?.code, name).toBe(refused);
      }
    }
  });
});

describe("accounts of others", () => {
  const mayTouch: Record<(typeof staffRoles)[number], Role[]> = {
    superadmin: ["owner", "employee", "investor"],
    owner: ["employee", "investor"],
    employee: ["investor"],
  };

  test.each(staffRoles)("%s changes exactly those below them, and never themselves", async (caller) => {
    for (const role of [...staffRoles, "investor"] as const) {
      // Never the caller, so that the case of one's own rank is a different person.
      const target = await createPerson(role);
      const before = row(target.id);
      const calls = [
        ["set_account_status", { target: target.id, new_status: "disabled" }],
        ["set_account_status", { target: target.id, new_status: "active" }],
        ["begin_reset", { target: target.id, remove_authenticators: true }],
        ["finish_reset", { target: target.id }],
        role === "investor"
          ? ["edit_investor", { target: target.id, new_name: "New", new_email: target.loginEmail, new_phone: null }]
          : ["edit_staff", { target: target.id, new_name: "New", new_username: newUsername() }],
        ["delete_account", { target: target.id }],
      ] as const;
      for (const [name, args] of calls) {
        const { error } = await clients[caller].rpc(name as string, args as Record<string, unknown>);
        const expected = mayTouch[caller].includes(role) ? undefined : noSuchAccount;
        expect(error?.code, `${name} on ${role}`).toBe(expected);
      }
      expect(row(target.id)).toEqual(mayTouch[caller].includes(role) ? undefined : before);
    }

    const own = people[caller].id;
    const before = row(own);
    for (const [name, args] of [
      ["set_account_status", { target: own, new_status: "disabled" }],
      ["begin_reset", { target: own, remove_authenticators: true }],
      ["edit_staff", { target: own, new_name: "New", new_username: newUsername() }],
      ["edit_investor", { target: own, new_name: "New", new_email: null, new_phone: null }],
      ["delete_account", { target: own }],
    ] as const) {
      expect((await clients[caller].rpc(name, args)).error?.code, name).toBe(noSuchAccount);
    }
    expect(row(own)).toEqual(before);
  });

  test("the two ways to edit do not reach the other kind of account", async () => {
    const employee = await createPerson("employee");
    const asInvestor = await clients.superadmin.rpc("edit_investor", {
      target: employee.id, new_name: "x", new_email: "x@example.com", new_phone: null,
    });
    expect(asInvestor.error?.code).toBe(noSuchAccount);
    const asStaff = await clients.superadmin.rpc("edit_staff", {
      target: people.investor.id, new_name: "x", new_username: newUsername(),
    });
    expect(asStaff.error?.code).toBe(noSuchAccount);
  });

  test("nobody makes a role that is not theirs to give", async () => {
    const attempts: [(typeof staffRoles)[number], string][] = [
      ["employee", "employee"], ["employee", "owner"], ["employee", "superadmin"],
      ["owner", "owner"], ["owner", "superadmin"], ["owner", "investor"],
      ["superadmin", "superadmin"], ["superadmin", "investor"], ["superadmin", "nonsense"],
    ];
    for (const [caller, role] of attempts) {
      const id = await newLogin();
      const { error } = await clients[caller].rpc("add_staff", {
        new_id: id, new_role: role, new_name: "x", new_username: newUsername(), new_email: null,
      });
      expect(error?.code, `${caller} makes ${role}`).toBe(refused);
      expect(row(id)).toBeUndefined();
    }
  });

  test("disabling, a reset and the end of an account close open sessions at once", async () => {
    for (const [name, args] of [
      ["set_account_status", { new_status: "disabled" }],
      ["begin_reset", { remove_authenticators: false }],
      ["delete_account", {}],
    ] as const) {
      const person = await createPerson("employee");
      const { reader } = await signInWithAuthenticator(person);
      expect((await reader.from("messages").select("id")).data?.length).toBeGreaterThan(0);
      const { error } = await clients.owner.rpc(name, { target: person.id, ...args });
      expect(error).toBeNull();
      expect((await reader.from("messages").select("id")).data, name).toEqual([]);
      expect(queryRows(`select id from auth.sessions where user_id = ${lit(person.id)}`)).toEqual([]);
    }
  });

  test("a reset removes the authenticators only if asked", async () => {
    const person = await createPerson("employee");
    await signInWithAuthenticator(person);
    const factors = () =>
      queryRows(`select id from auth.mfa_factors where user_id = ${lit(person.id)}`).length;
    await clients.owner.rpc("begin_reset", { target: person.id, remove_authenticators: false });
    expect(factors()).toBe(1);
    expect(row(person.id)?.must_change_password).toBe(true);
    await clients.owner.rpc("begin_reset", { target: person.id, remove_authenticators: true });
    expect(factors()).toBe(0);
  });

  test("the secret key alone cannot make or change an account", async () => {
    const added = await admin
      .from("profiles")
      .insert({ id: await newLogin(), role: "owner", full_name: "x", username: newUsername() });
    expect(added.error?.code).toBe(refused);
    const changed = await admin.from("profiles").update({ role: "owner" }).eq("id", people.investor.id);
    expect(changed.error?.code).toBe(refused);
    for (const name of ["add_staff", "hand_over_ownership", "delete_account", "begin_reset"]) {
      const args = { ...forStaff, ...forManagers, ...forSuperadmin }[name];
      expect((await admin.rpc(name, args)).error?.code, name).toBe(refused);
    }
    // The terminal resets a superadmin or an owner, and nobody else.
    for (const role of ["employee", "investor"] as const) {
      const { error } = await admin.rpc("reset_manager", {
        target: people[role].id, remove_authenticators: true, is_second: false,
      });
      expect(error?.code).toBe(noSuchAccount);
    }
  });
});

// Everything here happens in a transaction that is undone. The people who are
// already there step aside in it, so it starts from nobody.
const undone = (sql: string) =>
  runSql(`
    begin;
    alter table public.profiles disable trigger profiles_limit_staff;
    delete from public.profiles where role <> 'investor';
    alter table public.profiles enable trigger profiles_limit_staff;
    create temporary table spare on commit drop as
      select gen_random_uuid() as id, n from generate_series(1, 6) n;
    insert into auth.users (id) select id from spare;
    create function pg_temp.make(role text, n int) returns void language sql as $f$
      insert into public.profiles (id, role, full_name, username)
      select s.id, make.role, 'x', 'limit-test-' || s.n from spare s where s.n = make.n;
    $f$;
    ${sql}
    rollback;
  `);
const make = (role: string, n: number) => `select pg_temp.make('${role}', ${n});`;

describe("the role of owner", () => {
  test("only the superadmin hands it over, and nothing changes without a username", async () => {
    const owner = await createPerson("owner");
    const employee = await createPerson("employee");
    runSql(`update public.profiles set username = null where id = ${lit(owner.id)};`);
    const args = { old_owner: owner.id, new_owner: employee.id };
    for (const who of ["owner", "employee"] as const) {
      const { error } = await clients[who].rpc("hand_over_ownership", {
        ...args, old_owner_username: newUsername(),
      });
      expect(error?.code).toBe(refused);
    }
    const without = await clients.superadmin.rpc("hand_over_ownership", {
      ...args, old_owner_username: null,
    });
    expect(without.error?.code).toBe("23514");
    expect([row(owner.id)?.role, row(employee.id)?.role]).toEqual(["owner", "employee"]);
  });

  test("it does not go to a disabled employee or to an investor", async () => {
    const owner = await createPerson("owner");
    const disabled = await createPerson("employee", { status: "disabled" });
    for (const id of [disabled.id, people.investor.id, people.superadmin.id]) {
      const { error } = await clients.superadmin.rpc("hand_over_ownership", {
        old_owner: owner.id, new_owner: id, old_owner_username: newUsername(),
      });
      expect(error?.code).toBe(noSuchAccount);
    }
    expect(row(owner.id)?.role).toBe("owner");
  });
});

describe("the number of staff", () => {
  test("the limit is switched on", () => {
    expect(
      queryRows("select tgenabled as state from pg_trigger where tgname = 'profiles_limit_staff'"),
    ).toEqual([{ state: "O" }]);
  });

  test("three employees, one owner and one superadmin fit", () => {
    expect(() =>
      undone(
        make("employee", 1) + make("employee", 2) + make("employee", 3) +
          make("owner", 4) + make("superadmin", 5),
      ),
    ).not.toThrow();
  });

  test.each([
    ["a fourth employee", make("employee", 1) + make("employee", 2) + make("employee", 3) + make("employee", 4)],
    ["a second owner", make("owner", 1) + make("owner", 2)],
    ["a second superadmin", make("superadmin", 1) + make("superadmin", 2)],
    [
      "a fourth employee when one is disabled",
      `${make("employee", 1) + make("employee", 2) + make("employee", 3)}
       update public.profiles set status = 'disabled' where username = 'limit-test-1';${make("employee", 4)}`,
    ],
    [
      "a change of role to a full one",
      `${make("owner", 1) + make("employee", 2)}
       update public.profiles set role = 'owner' where username = 'limit-test-2';`,
    ],
  ])("refuses %s", (_name, sql) => {
    expect(() => undone(sql)).toThrow(/No place is free for this role/);
  });

  test("a handover works with a full house, in one step, and logs both out", () => {
    const answer = undone(`
      ${make("owner", 1) + make("employee", 2) + make("employee", 3) + make("employee", 4) + make("superadmin", 5)}
      update public.profiles set must_change_password = false;
      update public.profiles set username = null, email = 'limit-test@example.com'
        where username = 'limit-test-1';
      insert into auth.sessions (id, user_id, created_at, updated_at)
        select id, id, now(), now() from spare;
      select set_config('request.jwt.claims', json_build_object(
        'sub', id, 'session_id', id, 'aal', 'aal2', 'role', 'authenticated')::text, true) is null
        from spare where n = 5;
      select public.hand_over_ownership(
        (select id from spare where n = 1), (select id from spare where n = 2), 'limit-test-old'
      );
      select 'result ' || string_agg(p.role || ':' || p.username, ' ' order by p.username)
        from public.profiles p where p.username like 'limit-test-%';
      select 'open ' || string_agg(s.n::text, '' order by s.n)
        from spare s join auth.sessions o on o.user_id = s.id;
    `);
    expect(answer).toContain(
      "result owner:limit-test-2 employee:limit-test-3 employee:limit-test-4 " +
        "superadmin:limit-test-5 employee:limit-test-old",
    );
    // The two who changed places are logged out, and nobody else is.
    expect(answer).toContain("open 3456");
  });

  test("a swap works with a full house", () => {
    expect(() =>
      undone(`
        ${make("owner", 1) + make("employee", 2) + make("employee", 3) + make("employee", 4)}
        update public.profiles
        set role = case username when 'limit-test-1' then 'employee' else 'owner' end
        where username in ('limit-test-1', 'limit-test-2');
      `),
    ).not.toThrow();
  });

  test("two added at the same moment cannot both take the last place", async () => {
    const ids = queryRows(`
      select id from auth.users u where raw_app_meta_data ? 'access_test'
        and exists (select 1 from public.profiles p where p.id = u.id and p.role = 'employee')
    `) as { id: string }[];
    runSql(`delete from auth.users where id in (${ids.map(({ id }) => lit(id)).join(", ") || "null"});`);
    const count = () =>
      queryRows<{ n: number }>("select count(*)::int as n from public.profiles where role = 'employee'")[0]?.n ?? 0;
    const already = count();
    expect(already).toBeLessThanOrEqual(3);
    for (let n = already; n < 2; n++) await createPerson("employee");

    const logins = await Promise.all(Array.from({ length: 6 }, newLogin));
    const answers = await Promise.all(
      logins.map((id) =>
        clients.owner.rpc("add_staff", {
          new_id: id, new_role: "employee", new_name: "x", new_username: newUsername(), new_email: null,
        }),
      ),
    );
    const codes = answers.map(({ error }) => error?.code);
    expect(codes.filter((code) => code === undefined)).toHaveLength(3 - Math.max(already, 2));
    expect(codes.filter((code) => code && code !== noPlace)).toEqual([]);
    expect(count()).toBe(3);
  });
});

test("usernames are unique, tidy, and only for staff", async () => {
  const taken = row((await createPerson("employee")).id)?.username;
  const add = async (username: unknown) =>
    (
      await clients.owner.rpc("edit_staff", {
        target: (await createPerson("employee")).id, new_name: "x", new_username: username,
      })
    ).error?.code;
  expect(await add(taken)).toBe("23505");
  for (const bad of ["ab", "9771234567", "Upper", "with space", "a@b.cd", null, ""]) {
    expect(await add(bad), String(bad)).toBe("23514");
  }
  expect(() =>
    runSql(`update public.profiles set username = 'investor-name' where id = ${lit(people.investor.id)};`),
  ).toThrow(/profiles_way_to_sign_in/);
});
