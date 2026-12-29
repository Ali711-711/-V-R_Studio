import React from "react";
import { AbsoluteFill, Easing, Img } from "remotion";
import type { Clip } from "../types/studio";

function curve(name: string) {
  const args = name
    .match(/^cubic-bezier\(([-\d., ]+)\)$/)?.[1]
    .split(",")
    .map(Number);
  if (
    args?.length === 4 &&
    args.every((n, i) => Number.isFinite(n) && (i % 2 ? Math.abs(n) <= 5 : n >= 0 && n <= 1))
  )
    return Easing.bezier(args[0], args[1], args[2], args[3]);
  const ease = /bounce/i.test(name)
    ? Easing.bounce
    : /sine/i.test(name)
      ? Easing.sin
      : /back/i.test(name)
        ? Easing.back(1.4)
        : /elastic/i.test(name)
          ? Easing.elastic(1)
          : /expo/i.test(name)
            ? Easing.exp
            : Easing.cubic;
  return /in.?out/i.test(name) ? Easing.inOut(ease) : /out/i.test(name) ? Easing.out(ease) : ease;
}
export function DirectorPlate({
  clip,
  p,
  image,
  move,
}: {
  clip: Clip;
  p: number;
  image?: string;
  move: string;
}) {
  const color = /^#[a-f0-9]{6}$/i.test(clip.accent ?? "") ? clip.accent : "#986aff";
  const n = clip.variant ?? 0;
  const t = curve(clip.easingCurve)(p);
  return (
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(ellipse at " +
          (32 + 32 * t) +
          "% 45%, " +
          color +
          ", #131429 55%, #060810 84%)",
        overflow: "hidden",
      }}
    >
      <AbsoluteFill style={{ transform: image ? "none" : move }}>
        <svg viewBox="0 0 900 900" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
          <g
            transform={
              "translate(" +
              (450 + 75 * Math.sin((p + n) * 3)) +
              " " +
              (450 + 45 * Math.cos(5 * p)) +
              ") rotate(" +
              (n * 49 + t * 50) +
              ")"
            }
            fill="none"
          >
            {Array.from({ length: 18 }, (_, i) => {
              const depth = (i / 18 + p * 0.8) % 1;
              const r = 40 + depth ** 3 * 910;
              return (
                <ellipse
                  key={i}
                  rx={r}
                  ry={r * 0.82}
                  stroke={i % 4 === 0 ? "#f0e9ff" : color}
                  strokeWidth={depth ** 2 * 6 + 0.6}
                  opacity={image ? 0.12 : depth * 0.78}
                  transform={"rotate(" + i * 5 + ")"}
                />
              );
            })}
            {Array.from({ length: 64 }, (_, i) => {
              const d = (((i * 37) % 67) / 67 + p * ((i % 4) + 1)) % 1;
              const x = 18 + d * d * 820;
              return (
                <path
                  key={i}
                  d={"M" + x + " 0h" + (5 + 70 * d * d)}
                  transform={"rotate(" + i * 137.5 + ")"}
                  stroke={i % 3 ? "white" : color}
                  strokeWidth={0.5 + d * 3}
                  opacity={image ? 0.18 : d * 0.88}
                />
              );
            })}
          </g>
        </svg>
      </AbsoluteFill>
      {image && (
        <>
          <AbsoluteFill
            style={{ transform: "scale(.68) rotate(" + (n % 2 ? 1 : -1) * (1 - t) * 7 + "deg) " + move }}
          >
            <Img
              src={image}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
                filter: "drop-shadow(0 16px 30px #0009)",
              }}
            />
          </AbsoluteFill>
          <AbsoluteFill
            style={{
              background: "linear-gradient(115deg,transparent 43%,#ffffff28 50%,transparent 57%)",
              transform: "translateX(" + (-110 + t * 220) + "%)",
            }}
          />
        </>
      )}
    </AbsoluteFill>
  );
}
