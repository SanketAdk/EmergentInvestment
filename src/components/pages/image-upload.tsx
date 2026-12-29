"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { CheckField, FormField } from "@/components/form-field";
import { useHydrated } from "@/components/investors/hydrated";
import type { ImageUse } from "@/lib/rich-text/schema";
import { describeImage } from "@/sections/define";
import { LoggedOut } from "./logged-out";
import { acceptedTypes, uploadImage } from "./upload-image";

type DescriptionProps = {
  id: string;
  alt: string;
  decorative: boolean;
  error?: string;
  onChange: (next: { alt: string; decorative: boolean }) => void;
};

/** What the image shows, in words, or that it needs none. */
export function DescriptionFields({ id, alt, decorative, error, onChange }: DescriptionProps) {
  return (
    <>
      <FormField
        id={`${id}-alt`}
        name={`${id}-alt`}
        label="Description of the image"
        hint="Say what it shows, for people who cannot see it."
        maxLength={500}
        value={alt}
        disabled={decorative}
        onChange={(event) => onChange({ alt: event.target.value, decorative })}
        error={error}
      />
      <CheckField
        id={`${id}-decorative`}
        label="Decorative: it only looks nice and needs no description"
        checked={decorative}
        onChange={(event) => onChange({ alt, decorative: event.target.checked })}
      />
    </>
  );
}

type Props = {
  id: string;
  /** That an image is still needed here. */
  error?: string;
  onAdd: (image: ImageUse) => void;
  onCancel?: () => void;
};

/** Chooses, describes and uploads one image. */
export function ImageUpload({ id, error, onAdd, onCancel }: Props) {
  const hydrated = useHydrated();
  const [file, setFile] = useState<File | null>(null);
  const [words, setWords] = useState({ alt: "", decorative: false });
  const [working, setWorking] = useState(false);
  const [wrong, setWrong] = useState<{ file?: string; alt?: string }>({});
  const [signedOut, setSignedOut] = useState(false);

  async function add() {
    setSignedOut(false);
    const alt = words.decorative ? "" : words.alt.trim();
    const missing = {
      file: file ? undefined : "Choose an image first.",
      alt: words.decorative || alt ? undefined : describeImage,
    };
    setWrong(missing);
    if (!file || missing.alt) return;
    setWorking(true);
    const answer = await uploadImage(file, { alt, decorative: words.decorative });
    setWorking(false);
    if ("image" in answer) onAdd(answer.image);
    else if ("signedOut" in answer) setSignedOut(true);
    else setWrong({ file: answer.error });
  }

  return (
    <div className="space-y-4">
      <FormField
        id={`${id}-file`}
        name={`${id}-file`}
        type="file"
        accept={acceptedTypes}
        label="Image file"
        hint="JPEG, PNG or WebP. A large image is made smaller by itself."
        disabled={!hydrated || working}
        onChange={(event) => {
          setFile(event.target.files?.[0] ?? null);
          setWrong({});
        }}
        error={wrong.file ?? error}
      />
      <DescriptionFields id={id} {...words} error={wrong.alt} onChange={setWords} />
      {signedOut ? <LoggedOut then="press “Add image” again" /> : null}
      <div className="flex flex-wrap gap-2">
        <Button size="small" working={working} disabled={!hydrated || working} onClick={add}>
          Add image
        </Button>
        {onCancel ? (
          <Button size="small" variant="outline" disabled={working} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
}
