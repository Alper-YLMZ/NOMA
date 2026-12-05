import { useId } from "react";

/** The same ribbon geometry as the Windows mark, with theme driven gradients. */
export function BrandMark({ className = "", title = "" }) {
  const id = useId().replaceAll(":", "");
  const back = `${id}-back`;
  const right = `${id}-right`;
  const front = `${id}-front`;
  return (
    <svg
      className={`brand-mark ${className}`.trim()}
      viewBox="0 0 1024 640"
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={back} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--logo-back-0)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-back-1)" }} />
        </linearGradient>
        <linearGradient id={right} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" style={{ stopColor: "var(--logo-right-0)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-right-1)" }} />
        </linearGradient>
        <linearGradient id={front} x1="0.5" y1="0" x2="0.2" y2="1">
          <stop offset="0" style={{ stopColor: "var(--logo-front-0)" }} />
          <stop offset="0.48" style={{ stopColor: "var(--logo-front-1)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-front-2)" }} />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${back})`}
        d="M278 81 C382 -2 529 -8 660 32 C557 16 488 65 437 170 L357 333 L235 283 Z"
      />
      <path
        fill={`url(#${right})`}
        d="M430 26 C550 -1 688 20 776 115 C890 238 943 467 1010 600 C933 630 860 643 796 628 C725 611 696 556 668 466 L588 221 C550 108 497 48 430 26 Z"
      />
      <path
        fill={`url(#${front})`}
        d="M14 600 C69 456 115 256 216 135 C286 49 370 17 450 28 C499 35 542 49 570 74 C503 54 462 99 423 190 L318 486 C290 565 268 612 207 629 C143 646 65 631 14 600 Z"
      />
    </svg>
  );
}
