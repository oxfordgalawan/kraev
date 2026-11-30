"use client";

/**
 * From Uiverse.io by SelfMadeSystem - https://uiverse.io/SelfMadeSystem/pretty-treefrog-77
 * MIT License, Copyright (c) SelfMadeSystem (SelfMadeSystem)
 */
import { Fragment, useId } from "react";
import { cn } from "@/lib/utils";

const LETTERS: {
  id: string;
  d: string;
  gradient: "b" | "c" | "d";
  variant: "dash" | "spin";
}[] = [
  {
    id: "k",
    gradient: "b",
    variant: "dash",
    d: "M 14 8 L 14 56 M 14 32 L 48 10 M 14 32 L 48 54",
  },
  {
    id: "r",
    gradient: "c",
    variant: "dash",
    d: "M 14 8 L 14 56 M 14 8 L 38 8 Q 52 8 52 22 Q 52 34 34 36 L 52 56",
  },
  {
    id: "a",
    gradient: "c",
    variant: "spin",
    d: "M 32 12 L 52 54 M 12 54 L 52 54 M 20 40 L 44 40",
  },
  {
    id: "e",
    gradient: "d",
    variant: "dash",
    d: "M 14 8 L 14 56 M 14 8 L 50 8 M 14 32 L 44 32 M 14 56 L 50 56",
  },
  {
    id: "v",
    gradient: "b",
    variant: "dash",
    d: "M 10 10 L 32 56 L 54 10",
  },
];

type KraevBrandLoaderProps = {
  className?: string;
  /** CSS length multiplier for glyphs (default 0.45). */
  scale?: number;
};

export function KraevBrandLoader({ className, scale = 0.45 }: KraevBrandLoaderProps) {
  const uid = useId().replace(/:/g, "");
  const gid = (suffix: string) => `kraev-brand-${suffix}-${uid}`;
  const url = (suffix: string) => `url(#${gid(suffix)})`;

  return (
    <>
      <style>{`
        .kraev-brand-loader {
          display: flex;
          align-items: center;
          margin: 0.25em 0;
          font-size: 1rem;
        }
        .kraev-brand-loader-hidden {
          position: absolute;
          height: 0;
          width: 0;
          overflow: hidden;
        }
        .kraev-brand-glyph {
          display: inline-block;
          flex-shrink: 0;
          width: calc(4rem * var(--kraev-loader-scale, ${scale}));
          height: calc(4rem * var(--kraev-loader-scale, ${scale}));
        }
        .kraev-brand-gap {
          width: 0.35em;
          flex-shrink: 0;
        }
        .kraev-brand-dash {
          animation: kraev-brand-dash-array 2s ease-in-out infinite,
            kraev-brand-dash-offset 2s linear infinite;
        }
        .kraev-brand-spin {
          animation: kraev-brand-spin-dash-array 2s ease-in-out infinite,
            kraev-brand-spin-rotate 8s ease-in-out infinite,
            kraev-brand-dash-offset 2s linear infinite;
          transform-origin: center;
        }
        @keyframes kraev-brand-dash-array {
          0% { stroke-dasharray: 0 1 359 0; }
          50% { stroke-dasharray: 0 359 1 0; }
          100% { stroke-dasharray: 359 1 0 0; }
        }
        @keyframes kraev-brand-spin-dash-array {
          0% { stroke-dasharray: 270 90; }
          50% { stroke-dasharray: 0 360; }
          100% { stroke-dasharray: 270 90; }
        }
        @keyframes kraev-brand-dash-offset {
          0% { stroke-dashoffset: 365; }
          100% { stroke-dashoffset: 5; }
        }
        @keyframes kraev-brand-spin-rotate {
          0% { rotate: 0deg; }
          12.5%, 25% { rotate: 270deg; }
          37.5%, 50% { rotate: 540deg; }
          62.5%, 75% { rotate: 810deg; }
          87.5%, 100% { rotate: 1080deg; }
        }
        @media (prefers-reduced-motion: reduce) {
          .kraev-brand-dash,
          .kraev-brand-spin {
            animation: none;
            stroke-dasharray: 120 240;
            stroke-dashoffset: 0;
          }
        }
      `}</style>
      <div
        role="status"
        className={cn("kraev-brand-loader", className)}
        style={{ ["--kraev-loader-scale" as string]: scale }}
      >
        <svg className="kraev-brand-loader-hidden" aria-hidden="true">
          <defs xmlns="http://www.w3.org/2000/svg">
            <linearGradient id={gid("b")} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={2}>
              <stop stopColor="#0a0a0a" />
              <stop stopColor="#c62828" offset={1} />
            </linearGradient>
            <linearGradient id={gid("c")} gradientUnits="userSpaceOnUse" x1={0} y1={64} x2={0} y2={0}>
              <stop stopColor="#c62828" />
              <stop stopColor="#0a0a0a" offset={1} />
              <animateTransform
                attributeName="gradientTransform"
                type="rotate"
                values="0 32 32;-270 32 32;-270 32 32;-540 32 32;-540 32 32;-810 32 32;-810 32 32;-1080 32 32;-1080 32 32"
                keyTimes="0; 0.125; 0.25; 0.375; 0.5; 0.625; 0.75; 0.875; 1"
                keySplines=".42,0,.58,1;.42,0,.58,1;.42,0,.58,1;.42,0,.58,1;.42,0,.58,1;.42,0,.58,1;.42,0,.58,1;.42,0,.58,1"
                dur="8s"
                repeatCount="indefinite"
              />
            </linearGradient>
            <linearGradient id={gid("d")} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={2}>
              <stop stopColor="#0a0a0a" />
              <stop stopColor="#c62828" offset={1} />
            </linearGradient>
          </defs>
        </svg>
        {LETTERS.map((letter, index) => (
          <Fragment key={letter.id}>
            {index > 0 ? <span className="kraev-brand-gap" aria-hidden="true" /> : null}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 64 64"
              className="kraev-brand-glyph"
              aria-hidden="true"
            >
              <path
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeWidth={letter.variant === "spin" ? 10 : 8}
                stroke={url(letter.gradient)}
                d={letter.d}
                pathLength={360}
                className={letter.variant === "spin" ? "kraev-brand-spin" : "kraev-brand-dash"}
              />
            </svg>
          </Fragment>
        ))}
        <span className="sr-only">Loading</span>
      </div>
    </>
  );
}