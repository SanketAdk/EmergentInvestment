type Props = { className?: string };

/**
 * A redraw traced from logo.png, not the original artwork.
 * Replace it when the owner supplies a vector file.
 * It takes the text colour, so it works in black and in white.
 */
export function GemMark({ className }: Props) {
  return (
    <svg
      viewBox="0 0 864 775"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M0 178 156 8l56 170Z" />
      <path d="M177 0h223L234 165Z" />
      <path d="M432 6l176 172H256Z" />
      <path d="M687 0H464l166 165Z" />
      <path d="M864 178 708 8l-56 170Z" />
      <path d="M0 202h222l158 526Z" />
      <path d="M252 202h360L432 775Z" />
      <path d="M864 202H642L484 728Z" />
    </svg>
  );
}
