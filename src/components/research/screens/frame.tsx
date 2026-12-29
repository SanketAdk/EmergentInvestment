import { notFound } from "next/navigation";
import { z } from "zod";
import { StillLinks } from "@/components/pages/still-links";
import { PrivateShell, portalMenu } from "@/components/private-shell";
import { portalList, ReadingView } from "@/components/research/reading-view";
import { LiveHeaderOrLogin } from "@/components/site-header";
import { SiteShell } from "@/components/site-shell";
import { ownerGate } from "@/lib/auth/session";
import { privateImages } from "@/lib/images/draft-images";
import { privateFile } from "@/lib/images/private-file";
import type { Area } from "@/lib/research/area";
import { imagesOf, readStored } from "@/lib/research/draft";
import { itemPath, kinds } from "@/lib/research/kinds";
import { findItem, findVersion } from "@/lib/research/read";
import { site } from "@/lib/site";

type Props = {
  area: Area;
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string | string[] }>;
};

/** Only what the preview shows in its frame: a saved version, drawn as its readers would see it. */
export async function FrameScreen({ area, params, searchParams }: Props) {
  // Not requireOwner(): the login page refuses to open in a frame.
  const gate = await ownerGate();
  if (gate.step !== "ready") {
    return <p className="p-8 font-bold">You have been logged out. Log in again to see the preview.</p>;
  }
  const id = z.uuid().safeParse((await params).id);
  const version = z.uuid().optional().safeParse((await searchParams).version);
  // An item of the other area is not found here, whatever the version.
  const item = id.success && version.success ? await findItem(area, id.data) : null;
  if (!item || !version.success) notFound();
  const saved = version.data ? await findVersion(item.id, version.data) : item;
  if (!saved) notFound();

  const draft = readStored(saved.content);
  const view = {
    ...draft,
    images: await privateImages(imagesOf(draft).map(({ mediaId }) => mediaId)),
    pdfHref: draft.fileId ? privateFile(draft.fileId) : undefined,
  };
  if (area === "exclusive") {
    return (
      <StillLinks>
        <PrivateShell area="Investor portal" menu={portalMenu} current="/portal">
          <ReadingView {...view} list={portalList} />
        </PrivateShell>
      </StillLinks>
    );
  }
  const { list, all } = kinds[item.kind];
  return (
    <StillLinks>
      <SiteShell header={<LiveHeaderOrLogin />}>
        <div className="mx-auto max-w-page px-gutter py-section">
          <ReadingView
            {...view}
            list={{ href: list, label: all }}
            shareAddress={`${site.url}${itemPath(item.kind, item.slug)}`}
          />
        </div>
      </SiteShell>
    </StillLinks>
  );
}
