import { Notice } from "@/components/notice";
import { megabytes, warnFromBytes } from "@/lib/research/pdf-rules";

/** Nothing when the space could not be read. */
export function StorageNotice({ used }: { used: number | null }) {
  if (used === null) return null;
  if (used <= warnFromBytes) {
    return <p className="text-small text-muted">Files use {megabytes(used)} of 1,000 MB.</p>;
  }
  return (
    <Notice tone="error" title={`Storage is almost full: ${megabytes(used)} of 1,000 MB.`}>
      <p>
        When it is full, no PDF or image can be added. Delete an item that you no longer need: that
        also removes the older PDFs in its history. Files still in use stay as they are.
      </p>
    </Notice>
  );
}
