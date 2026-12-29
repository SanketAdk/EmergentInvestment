import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FormField } from "./form-field";

describe("FormField", () => {
  it("ties the label to the field", () => {
    const html = renderToStaticMarkup(<FormField name="email" label="Email" />);
    expect(html).toContain('for="email"');
    expect(html).toContain('id="email"');
    expect(html).not.toContain("aria-invalid");
    expect(html).not.toContain("aria-describedby");
  });

  it("ties the hint and the error to the field", () => {
    const html = renderToStaticMarkup(
      <FormField name="email" label="Email" hint="Work email" error="Missing" />,
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="email-hint email-message"');
    expect(html).toContain('id="email-hint"');
    expect(html).toContain('id="email-message"');
    expect(html).toContain("Error: ");
  });

  it("does not call a success message an error", () => {
    const html = renderToStaticMarkup(
      <FormField name="email" label="Email" done="Saved" />,
    );
    expect(html).toContain("Saved");
    expect(html).not.toContain("Error: ");
    expect(html).not.toContain("aria-invalid");
  });
});
