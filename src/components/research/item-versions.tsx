"use client";

import { VersionList } from "@/components/pages/version-list";
import type { SavedVersion } from "@/lib/pages/read";
import { send } from "./send";

export function ItemVersions({ id, versions }: { id: string; versions: readonly SavedVersion[] }) {
  return (
    <VersionList
      versions={versions}
      editor={`/admin/research/${id}`}
      what="item"
      onRestore={(from, opened) => send({ do: "restore", id, opened, from })}
    />
  );
}
