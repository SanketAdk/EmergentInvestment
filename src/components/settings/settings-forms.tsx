"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/button";
import { FormField, TextAreaField } from "@/components/form-field";
import { useHydrated } from "@/components/accounts/hydrated";
import { Notice } from "@/components/notice";
import { useAskBeforeLeaving } from "@/components/pages/ask-before-leaving";
import { ImageUpload } from "@/components/pages/image-upload";
import { LoggedOut } from "@/components/pages/logged-out";
import { SiteCheck } from "@/components/pages/site-check";
import { privateFile } from "@/lib/images/private-file";
import {
  type Group,
  settingsAddress,
  type SettingsInput,
  type SettingsReply,
  type StoredSettings,
} from "@/lib/settings/commands";

async function send(request: SettingsInput): Promise<SettingsReply> {
  try {
    const response = await fetch(settingsAddress, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    return (await response.json()) as SettingsReply;
  } catch {
    return {
      result: "failed",
      message: "There was no clear answer. Check your connection and try again.",
    };
  }
}

type Fields<Value> = {
  value: Value;
  set: (change: Partial<Value>) => void;
  problems: Record<string, string>;
};
type GroupProps<Name extends Group> = {
  name: Name;
  title: string;
  about: string;
  stored: StoredSettings[Name];
  children: (fields: Fields<StoredSettings[Name]["value"]>) => ReactNode;
};

/** Each group is saved by itself. Every answer leaves what was typed on the screen. */
function SettingsGroup<Name extends Group>({ name, title, about, stored, children }: GroupProps<Name>) {
  const hydrated = useHydrated();
  const [value, setValue] = useState(stored.value);
  const [saved, setSaved] = useState(() => JSON.stringify(stored.value));
  const [opened, setOpened] = useState(stored.opened);
  const [working, setWorking] = useState(false);
  const [answer, setAnswer] = useState<{ round: number; reply: SettingsReply } | null>(null);
  const unsaved = JSON.stringify(value) !== saved;
  useAskBeforeLeaving(unsaved);
  const reply = working ? undefined : answer?.reply;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setWorking(true);
    const next = await send({ group: name, opened, value });
    if (next.result === "done") {
      setOpened(next.opened);
      setSaved(JSON.stringify(value));
    }
    setAnswer((last) => ({ round: (last?.round ?? 0) + 1, reply: next }));
    setWorking(false);
  }

  return (
    <section aria-labelledby={`${name}-title`} className="border-t-2 border-ink pt-6">
      <h2 id={`${name}-title`} className="text-title font-bold">
        {title}
      </h2>
      <p className="mt-1 max-w-text">{about}</p>
      <form onSubmit={submit} noValidate data-stays-here className="mt-6 space-y-6">
        {reply?.result === "done" ? (
          <SiteCheck key={answer?.round} reply={reply} />
        ) : reply?.result === "signed-out" ? (
          <LoggedOut then="press “Save” again" />
        ) : reply?.result === "failed" ? (
          <Notice tone="error" title={reply.message} />
        ) : reply?.result === "problems" ? (
          <Notice tone="error" title="Nothing was saved. Look at the messages below." />
        ) : null}
        <fieldset disabled={!hydrated || working} className="min-w-0 space-y-6">
          <legend className="sr-only">{title}</legend>
          {children({
            value,
            set: (change) => setValue((before) => ({ ...before, ...change })),
            problems: reply?.result === "problems" ? reply.problems : {},
          })}
        </fieldset>
        <div className="flex flex-wrap items-center gap-4">
          <Button
            type="submit"
            aria-label={`Save: ${title}`}
            working={working}
            disabled={!hydrated || !unsaved}
          >
            Save
          </Button>
          {unsaved ? <p className="text-small font-bold">This change is not saved.</p> : null}
        </div>
      </form>
    </section>
  );
}

const optional = "Leave it empty to hide the icon.";

export function SettingsForms({ company, social, footer, portal, logo }: StoredSettings) {
  return (
    <div className="space-y-16">
      <SettingsGroup
        name="company"
        title="Company details"
        about="Shown in the contact section, in the footer and beside the login."
        stored={company}
      >
        {({ value, set, problems }) => (
          <>
            <FormField
              name="address"
              label="Address"
              value={value.address}
              onChange={(event) => set({ address: event.target.value })}
              error={problems.address}
            />
            <FormField
              name="phone"
              type="tel"
              label="Phone"
              value={value.phone}
              onChange={(event) => set({ phone: event.target.value })}
              error={problems.phone}
            />
            <FormField
              name="email"
              type="email"
              label="Email"
              value={value.email}
              onChange={(event) => set({ email: event.target.value })}
              error={problems.email}
            />
            <FormField
              name="mapLink"
              label="Link to the map"
              hint="In Google Maps, open the place, press Share and copy the link. Leave it empty to search for the address."
              value={value.mapLink}
              onChange={(event) => set({ mapLink: event.target.value })}
              error={problems.mapLink}
            />
          </>
        )}
      </SettingsGroup>
      <SettingsGroup
        name="social"
        title="Social links"
        about="Icons in the contact section and in the footer."
        stored={social}
      >
        {({ value, set, problems }) => (
          <>
            <FormField
              name="facebook"
              label="Facebook"
              hint={optional}
              value={value.facebook}
              onChange={(event) => set({ facebook: event.target.value })}
              error={problems.facebook}
            />
            <FormField
              name="linkedin"
              label="LinkedIn"
              hint={optional}
              value={value.linkedin}
              onChange={(event) => set({ linkedin: event.target.value })}
              error={problems.linkedin}
            />
            <FormField
              name="instagram"
              label="Instagram"
              hint={optional}
              value={value.instagram}
              onChange={(event) => set({ instagram: event.target.value })}
              error={problems.instagram}
            />
          </>
        )}
      </SettingsGroup>
      <SettingsGroup
        name="footer"
        title="Footer"
        about="A short line at the end of every public page. The pages “Disclaimer” and “Privacy” are linked there by themselves once you publish them."
        stored={footer}
      >
        {({ value, set, problems }) => (
          <FormField
            name="note"
            label="Line in the footer"
            hint="You may leave it empty."
            maxLength={300}
            value={value.note}
            onChange={(event) => set({ note: event.target.value })}
            error={problems.note}
          />
        )}
      </SettingsGroup>
      <SettingsGroup
        name="portal"
        title="Welcome text of the portal"
        about="At the top of the library. Only investors who are logged in see it."
        stored={portal}
      >
        {({ value, set, problems }) => (
          <TextAreaField
            name="welcome"
            id="welcome"
            label="Welcome text"
            hint="You may leave it empty."
            maxLength={3000}
            value={value.welcome}
            onChange={(event) => set({ welcome: event.target.value })}
            error={problems.welcome}
          />
        )}
      </SettingsGroup>
      <SettingsGroup
        name="logo"
        title="Logo"
        about="At the top and at the end of the public pages. Use a black logo on white or on nothing."
        stored={logo}
      >
        {({ value, set, problems }) => (
          <>
            {value.mediaId ? (
              <>
                {/* A private file behind a short link, which next/image has no use for. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={privateFile(value.mediaId)}
                  alt="The logo you chose"
                  className="max-h-24 max-w-full border border-line bg-white p-3"
                />
                <Button variant="outline" size="small" onClick={() => set({ mediaId: null })}>
                  Use the built-in logo
                </Button>
              </>
            ) : (
              <p>The built-in logo is used.</p>
            )}
            <ImageUpload
              id="logo-new"
              error={problems.mediaId}
              onAdd={({ mediaId }) => set({ mediaId })}
            />
          </>
        )}
      </SettingsGroup>
    </div>
  );
}
