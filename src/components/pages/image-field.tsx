"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { privateFile } from "@/lib/images/private-file";
import type { ImageUse } from "@/lib/rich-text/schema";
import { DescriptionFields, ImageUpload } from "./image-upload";

type Props = {
  id: string;
  value: ImageUse | null;
  onChange: (image: ImageUse | null) => void;
  error?: string;
};

/** The one image of a section. */
export function ImageField({ id, value, onChange, error }: Props) {
  const [replacing, setReplacing] = useState(false);
  const isChoosing = !value || replacing;
  return (
    <fieldset className="max-w-text border-2 border-control p-4">
      <legend className="px-2 font-bold">Image</legend>
      {value ? (
        <div className="mb-4 space-y-4">
          {/* A private file behind a short link, which next/image has no use for. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={privateFile(value.mediaId)}
            alt={value.decorative ? "" : value.alt}
            className="max-h-64 max-w-full border border-line"
          />
          <DescriptionFields
            id={id}
            alt={value.alt}
            decorative={value.decorative}
            error={error}
            onChange={(words) => onChange({ ...value, ...words })}
          />
          {isChoosing ? null : (
            <div className="flex flex-wrap gap-2">
              <Button size="small" variant="outline" onClick={() => setReplacing(true)}>
                Choose another image
              </Button>
              <Button size="small" variant="outline" onClick={() => onChange(null)}>
                Remove image
              </Button>
            </div>
          )}
        </div>
      ) : null}
      {isChoosing ? (
        <ImageUpload
          id={`${id}-new`}
          error={value ? undefined : error}
          onAdd={(image) => {
            setReplacing(false);
            onChange(image);
          }}
          onCancel={value ? () => setReplacing(false) : undefined}
        />
      ) : null}
    </fieldset>
  );
}
