"use client";

import { VersionList } from "@/components/pages/version-list";
import type { SavedVersion } from "@/lib/pages/read";
import { type Area, areas } from "@/lib/research/area";
import { send } from "./send";

export function ItemVersions({ area, id, versions }: { area: Area; id: string; versions: readonly SavedVersion[] }) {
  return (
    <VersionList
      versions={versions}
      editor={`${areas[area].home}/${id}`}
      what="item"
      onRestore={(from, opened) => send(area, { do: "restore", id, opened, from })}
    />
  );
}
