"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import { LoggedOut } from "@/components/pages/logged-out";
import { suggestAddress } from "@/lib/pages/address";
import { type Area, areas, readingPath } from "@/lib/research/area";
import type { Reply } from "@/lib/research/commands";
import { type ItemKind } from "@/lib/research/kinds";
import { send } from "./send";

export function AddItemForm({ area, kind }: { area: Area; kind: ItemKind }) {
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
    const answer = await send(area, {
      do: "add",
      kind,
      title: String(form.get("title") ?? ""),
      address: String(form.get("address") ?? ""),
    });
    if (answer.result === "done" && answer.id) {
      // A full page load, as for a new page of the site: Back must ask before leaving.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`${areas[area].home}/${answer.id}`);
      return;
    }
    setReply(answer);
    setWorking(false);
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      {reply?.result === "signed-out" ? <LoggedOut then="press “Continue” again" /> : null}
      {reply?.result === "failed" ? <Notice tone="error" title={reply.message} /> : null}
      <FormField
        name="title"
        label="Title"
        maxLength={200}
        onChange={(event) => {
          if (!isOwnAddress) setAddress(suggestAddress(event.target.value));
        }}
        error={problems.title}
        required
      />
      <FormField
        name="address"
        label="Address"
        hint={`The last part of its address, after ${readingPath(area, kind, "")}. It is suggested from the title, and you can change it.`}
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
      <Button type="submit" working={working} disabled={!hydrated}>
        Continue
      </Button>
    </form>
  );
}
