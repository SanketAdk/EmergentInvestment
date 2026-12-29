"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { CheckField, FormField } from "@/components/form-field";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import { suggestAddress } from "@/lib/pages/address";
import type { Reply } from "@/lib/pages/commands";
import { LoggedOut } from "./logged-out";
import { send } from "./send";

export function AddPageForm() {
  const hydrated = useHydrated();
  const [working, setWorking] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const [address, setAddress] = useState("");
  // From then on the title no longer changes it.
  const [isOwnAddress, setIsOwnAddress] = useState(false);
  const problems = reply?.result === "problems" ? reply.problems : {};

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setWorking(true);
    const answer = await send({
      do: "add",
      title: String(form.get("title") ?? ""),
      address: String(form.get("address") ?? ""),
      inMenu: form.get("inMenu") === "on",
    });
    if (answer.result === "done" && answer.id) {
      // The full page load is needed. After router.push() the browser's Back button
      // would leave the editor without asking, and unsaved changes would be lost.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/admin/pages/${answer.id}`);
      return;
    }
    setReply(answer);
    setWorking(false);
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      {reply?.result === "signed-out" ? <LoggedOut then="press “Add page” again" /> : null}
      {reply?.result === "failed" ? <Notice tone="error" title={reply.message} /> : null}
      <FormField
        name="title"
        label="Title"
        maxLength={120}
        onChange={(event) => {
          if (!isOwnAddress) setAddress(suggestAddress(event.target.value));
        }}
        error={problems.title}
        required
      />
      <FormField
        name="address"
        label="Address"
        hint="The part after the first slash. It is suggested from the title, and you can change it."
        value={address}
        onChange={(event) => {
          setAddress(event.target.value);
          setIsOwnAddress(true);
        }}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        error={problems.address}
        required
      />
      <CheckField
        id="inMenu"
        name="inMenu"
        label="Show in the menu when it is published"
        defaultChecked
      />
      <Button type="submit" working={working} disabled={!hydrated}>
        Add page
      </Button>
    </form>
  );
}
