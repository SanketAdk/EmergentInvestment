import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChangePasswordForm } from "./auth/change-password-form";
import { LoginForm } from "./auth/login-form";
import { PasswordField } from "./password-field";

describe("PasswordField", () => {
  const html = renderToStaticMarkup(
    <PasswordField
      name="next"
      label="New password"
      hint="At least 12"
      error="Too short"
      autoComplete="new-password"
      required
    />,
  );

  it("is hidden at first, and has its label, hint and error", () => {
    expect(html).toContain('type="password"');
    expect(html).toContain('for="next"');
    expect(html).toContain('aria-describedby="next-hint next-message"');
    expect(html).toContain('aria-invalid="true"');
  });

  it("tells password managers what it is, and keeps spelling services away", () => {
    expect(html).toContain('autoComplete="new-password"');
    expect(html).toContain('name="next"');
    expect(html).toContain('spellCheck="false"');
  });

  it("has no button that does nothing where scripts do not run", () => {
    expect(html).not.toContain("<button");
  });
});

describe("password fields", () => {
  it("are hidden at first in every form", () => {
    const count = (html: string) => html.split('type="password"').length - 1;
    expect(count(renderToStaticMarkup(<LoginForm />))).toBe(1);
    expect(count(renderToStaticMarkup(<LoginForm area="/admin" />))).toBe(1);
    expect(count(renderToStaticMarkup(<ChangePasswordForm temporary />))).toBe(3);
    expect(count(renderToStaticMarkup(<ChangePasswordForm area="/admin" />))).toBe(3);
  });

  it("are made with the shared component only", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter(
      (file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"),
    );
    const own = files.filter((file) => /type=\{?["']password/.test(readFileSync(join("src", file), "utf8")));
    expect(files.length).toBeGreaterThan(100);
    expect(own).toEqual([]);
  });
});
