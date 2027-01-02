"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";

/**
 * Google learns about a visitor only after the button is pressed: until then
 * there is no frame. The box has its full size from the start, so nothing moves.
 */
export function OfficeMap({ address }: { address: string }) {
  const [shown, setShown] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  // The button is gone, so the keyboard goes on in the map.
  useEffect(() => {
    if (shown) frame.current?.focus({ preventScroll: true });
  }, [shown]);
  return (
    <div className="my-4 aspect-4/3 w-full max-w-md border border-control">
      {shown ? (
        <iframe ref={frame} src={address} title="Map of our office" referrerPolicy="no-referrer" className="size-full" />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-4 p-5 text-center">
          <Button variant="outline" onClick={() => setShown(true)}>
            Show map
          </Button>
          <p className="text-small text-muted">Google can see your visit when you show the map.</p>
        </div>
      )}
    </div>
  );
}
