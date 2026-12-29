import Image from "next/image";
import type { ImageUse } from "@/lib/rich-text/schema";

/** Where the file of each image is, by media id. Made on the server. */
export type ImageSources = Readonly<
  Record<string, { src: string; width: number; height: number }>
>;

type Props = { image: ImageUse; sources: ImageSources; className?: string };

/** Shows nothing when the image is missing, so the text around it stays readable. */
export function ContentImage({ image, sources, className = "" }: Props) {
  const source = Object.hasOwn(sources, image.mediaId) ? sources[image.mediaId] : undefined;
  if (!source) return null;
  return (
    <Image
      src={source.src}
      width={source.width}
      height={source.height}
      alt={image.decorative ? "" : image.alt}
      // Already resized in the owner's browser, so the image service is not needed.
      unoptimized
      className={`h-auto max-w-full ${className}`}
    />
  );
}
