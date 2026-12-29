"use client";

import { type MouseEvent, type ReactNode } from "react";

/** Links in the preview do nothing: other pages refuse to open in a frame. */
export function StillLinks({ children }: { children: ReactNode }) {
  function onClickCapture(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest("a")) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
  return (
    <div onClickCapture={onClickCapture} className="flex flex-1 flex-col">
      {children}
    </div>
  );
}
