export type Refusal = "locked" | "damaged" | "slow" | "large";

/** A PDF of which no copy can be made. The reason is safe to log. */
export class PdfRefused extends Error {
  override name = "PdfRefused";
  /** For safeReason(). */
  get code(): string {
    return this.reason;
  }
  constructor(readonly reason: Refusal) {
    super(`The PDF cannot be copied: ${reason}`);
  }
}
