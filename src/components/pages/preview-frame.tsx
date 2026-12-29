"use client";

import { useState } from "react";
import { Button } from "@/components/button";

const widths = [
  { name: "Phone", width: 375 },
  { name: "Desktop", width: 1280 },
] as const;

/** The real page in a frame, because its layout follows the width of its window. */
export function PreviewFrame({ address }: { address: string }) {
  const [width, setWidth] = useState<number>(widths[1].width);
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Width of the preview" className="flex flex-wrap gap-2">
        {widths.map((option) => (
          <Button
            key={option.name}
            size="small"
            variant={option.width === width ? "solid" : "outline"}
            aria-pressed={option.width === width}
            onClick={() => setWidth(option.width)}
          >
            {option.name}
          </Button>
        ))}
      </div>
      {/* On a small screen the desktop width scrolls sideways by itself. */}
      <div className="overflow-x-auto">
        <iframe
          src={address}
          title="Preview of the page"
          style={{ width }}
          className="h-[80vh] max-w-none border-2 border-ink"
        />
      </div>
    </div>
  );
}
