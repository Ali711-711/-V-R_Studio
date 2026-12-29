import { looks, typeLine, mixLevel, type Look } from "../lib/polish";
import { DirectorPlate } from "./DirectorPlate";
import React from "react";
import {
  AbsoluteFill,
  Html5Audio,
  Img,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  getRemotionEnvironment,
} from "remotion";
import type { Edit, Clip } from "../types/studio";
import { Fonts } from "./Fonts";
import { frames, video, textDirection, textPosition } from "../lib/timeline";

const clamp = (n: number) => Math.max(0, Math.min(n, 1));
function camera(name: string, p: number, f: number) {
  const ease = p * p * (3 - 2 * p);
  if (/Static/i.test(name)) return "none";
  if (/crash/i.test(name)) return "scale(" + (1 + 0.38 * (1 - Math.exp(-p * 12))) + ")";
  if (/orbit/i.test(name))
    return (
      "scale(1.32) translateX(" +
      -9 * Math.cos(Math.PI * p) +
      "%) rotate(" +
      6 * Math.sin(Math.PI * p) +
      "deg)"
    );
  if (/crane/i.test(name)) return "scale(1.3) translateY(" + (-10 + 20 * ease) + "%)";
  if (/shake|drift/i.test(name)) {
    const rate = /shake/i.test(name) ? 1.5 : 0.09;
    return "scale(1.07) translate(" + Math.sin(f * rate) + "%," + Math.cos(f * rate * 0.7) + "%)";
  }
  if (/pan/i.test(name))
    return (
      "scale(1.34) translateX(" + (12 - 24 * (/whip/i.test(name) ? clamp((p - 0.4) * 5) : ease)) + "%)"
    );
  return "scale(" + (1 + 0.23 * (/out/i.test(name) ? 1 - ease : ease)) + ")";
}
function source(key?: string) {
  if (getRemotionEnvironment().isRendering) return staticFile(key || "eclipse.png");
  return key ? "/api/media?id=" + key : "/eclipse.png";
}

function Visual({
  c,
  main,
  seed,
  muted,
  theme,
  master,
}: {
  theme: Look;
  master: number;
  c: Clip;
  main: boolean;
  seed?: string;
  muted: boolean;
}) {
  const frame = useCurrentFrame(),
    { width, height } = useVideoConfig();
  const p = frame / Math.max(1, frames(c.durationSec) - 1);
  const unit = Math.min(width, height);
  const enter = 1 - Math.pow(1 - clamp(frame / Math.min(12, frames(c.durationSec) * 0.6)), 3);
  const move = camera(c.cameraMove, p, frame);
  const plate = c.graphic === "director-action" || c.graphic === "director-hero";
  const tilt = c.graphic === "tpl-parallax-ui-card";
  const lower = c.graphic === "tpl-glass-lower-third";
  const karaoke = c.graphic === "tpl-caption-karaoke";
  const arabic = /[\u0600-\u08ff]/.test(c.overlayText);
  const words = c.overlayText.trim().split(/\s+/);
  const size = Math.min(unit * 0.078, (width * 1.25) / Math.max(1, c.overlayText.length));
  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: move,
  };
  const volume = muted ? 0 : mixLevel(c, master);
  const look = looks[theme];
  const rtl = textDirection(c.overlayText) === "rtl";
  const pop = c.graphic === "pop-hook";
  const slide = c.graphic === "kinetic-slide";
  const glow = c.graphic === "glowing-title";
  const intro = clamp(frame / Math.min(16, frames(c.durationSec) * 0.55));
  const emphasis = 1 - Math.exp(-6 * intro) * Math.cos(10 * intro);
  const isVideo = c.asset && /\.(mp4|webm)$/.test(c.asset);
  const animate = /whip/i.test(c.transition);
  const morph = /morph/i.test(c.transition);
  const title = c.graphic === "title";
  const layer = !main && !c.asset && !tilt;
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        opacity: /dissolve/i.test(c.transition) ? enter : 1,
        clipPath: /iris/i.test(c.transition) ? "circle(" + enter * 80 + "% at center)" : undefined,
        transform: animate
          ? "translateX(" + (1 - enter) * 36 + "%) scale(" + (1 + 0.7 * (1 - enter)) + ")"
          : morph
            ? "scale(" + (1.4 - 0.4 * enter) + ")"
            : undefined,
        filter: morph || animate ? "blur(" + (1 - enter) * unit * 0.018 + "px)" : undefined,
      }}
    >
      <AbsoluteFill style={{ filter: look.filter }}>
        {plate && (
          <DirectorPlate
            clip={c}
            p={p}
            move={move}
            image={c.graphic === "director-hero" ? source(c.asset || seed) : undefined}
          />
        )}
        {!plate && (main || c.asset || tilt) && (
          <AbsoluteFill
            style={
              tilt
                ? {
                    inset: "15% 11%",
                    width: "78%",
                    height: "70%",
                    overflow: "hidden",
                    borderRadius: unit * 0.044,
                    border: "3px solid #c6b8ff",
                    boxShadow: "0 26px 60px #060620a0",
                    transform:
                      "perspective(" +
                      width +
                      "px) rotateY(" +
                      (-24 + 40 * p) +
                      "deg) scale(" +
                      (0.75 + enter * 0.25) +
                      ")",
                  }
                : { overflow: "hidden" }
            }
          >
            {isVideo ? (
              <OffthreadVideo
                useWebAudioApi
                allowAmplificationDuringRender
                src={source(c.asset)}
                playbackRate={c.speed ?? 1}
                trimBefore={frames(c.offset)}
                muted={volume === 0}
                volume={volume}
                style={style}
              />
            ) : (
              <Img src={source(c.asset || seed)} style={style} />
            )}
            {tilt && (
              <AbsoluteFill
                style={{
                  background: "linear-gradient(110deg,transparent 36%,#ffffff80,transparent 64%)",
                  transform: "translateX(" + (-100 + 200 * p) + "%)",
                }}
              />
            )}
          </AbsoluteFill>
        )}
        {c.graphic === "glow" && (
          <AbsoluteFill
            style={{
              background:
                "radial-gradient(ellipse at " +
                100 * p +
                "% 40%, #fff2e0, #fd7cdaac 22%, transparent 72%)",
              opacity: Math.sin(p * Math.PI),
            }}
          />
        )}
        {title && (
          <AbsoluteFill
            style={{
              background: "radial-gradient(ellipse at bottom,#463578,#101123 68%)",
            }}
          />
        )}
      </AbsoluteFill>
      {(main || title || c.asset) && theme !== "original" && (
        <AbsoluteFill style={{ background: look.tint }} />
      )}
      {c.overlayText && (
        <AbsoluteFill
          style={{
            transform: layer ? move : undefined,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <div
            dir={textDirection(c.overlayText)}
            style={{
              position: "absolute",
              top: textPosition(c) + "%",
              left: (c.textX ?? 50) - 44 + "%",
              width: "88%",
              boxSizing: "border-box",
              fontFamily: (c.font ?? (arabic ? "Cairo" : "Arial")) + ", Cairo, sans-serif",
              fontWeight: 700,
              lineHeight: arabic ? 1.5 : 1.2,
              textTransform: "uppercase",
              overflowWrap: "anywhere",
              fontSize: c.textSize ? (unit * c.textSize) / 100 : lower || karaoke ? unit * 0.046 : size,
              letterSpacing: arabic ? "normal" : lower || karaoke ? ".04em" : ".11em",
              textAlign: lower ? "start" : "center",
              textShadow: glow
                ? "0 0 " +
                  unit * (0.018 + 0.009 * Math.sin(frame * 0.16)) +
                  "px " +
                  look.accent +
                  ", 0 0 " +
                  unit * 0.06 +
                  "px " +
                  look.accent
                : "0 3px 18px #050519",
              opacity: pop || slide || glow ? enter : 1,
              color: c.textColor ?? "white",
              ...(lower
                ? {
                    background: "#101327de",
                    borderInlineStart: unit * 0.009 + "px solid " + look.accent,
                    padding: "4%",
                    backdropFilter: "blur(12px)",
                    clipPath: rtl
                      ? "inset(0 0 0 " + (100 - 100 * enter) + "%)"
                      : "inset(0 " + (100 - 100 * enter) + "% 0 0)",
                  }
                : {}),
              transform: pop
                ? "scale(" + (0.45 + 0.55 * emphasis) + ")"
                : slide
                  ? "translateX(" + (rtl ? 1 : -1) * 75 * (1 - enter) + "%)"
                  : "translateY(" + (1 - enter) * unit * 0.018 + "px)",
            }}
          >
            {c.graphic === "typewriter"
              ? typeLine(c.overlayText, frame / Math.max(1, Math.min(60, frames(c.durationSec) * 0.65)))
              : words.map((word, i) => {
                  const t = clamp(
                    (frame - i * Math.min(4, (frames(c.durationSec) * 0.6) / words.length)) / 7,
                  );
                  const active =
                    karaoke && i === Math.min(words.length - 1, Math.floor(p * words.length));
                  return (
                    <React.Fragment key={i}>
                      <span
                        style={{
                          display: "inline-block",
                          maxWidth: "100%",
                          background: active ? "#7036de" : "transparent",
                          borderRadius: unit * 0.01,
                          ...(c.graphic === "tpl-kinetic-slam"
                            ? {
                                opacity: t,
                                transform: "scale(" + (1 + 1.6 * (1 - t) * Math.cos(t * 5)) + ")",
                                filter: "blur(" + (1 - t) * unit * 0.01 + "px)",
                              }
                            : {}),
                        }}
                      >
                        {word}
                      </span>{" "}
                    </React.Fragment>
                  );
                })}
          </div>
        </AbsoluteFill>
      )}
      {c.start > 0 && /flash/i.test(c.transition) && (
        <AbsoluteFill style={{ background: "white", opacity: 0.85 * (1 - enter) }} />
      )}
    </AbsoluteFill>
  );
}
export function StudioMovie({ edit }: { edit: Edit }) {
  return (
    <AbsoluteFill style={{ backgroundColor: "#080b15", direction: "ltr" }}>
      <Fonts />
      {[...edit.tracks]
        .reverse()
        .filter((t) => !t.hidden)
        .map((t) =>
          t.clips.map((c) => (
            <Sequence
              key={c.id}
              from={frames(c.start)}
              durationInFrames={frames(c.durationSec)}
              name={c.shotType}
            >
              {video(t.id) ? (
                <Visual
                  c={c}
                  main={t.id === "V1"}
                  seed={edit.seedAsset}
                  muted={t.muted}
                  theme={edit.theme ?? "original"}
                  master={edit.master ?? 1}
                />
              ) : c.asset && !t.muted && c.volume > 0 ? (
                <Html5Audio
                  useWebAudioApi
                  allowAmplificationDuringRender
                  src={source(c.asset)}
                  volume={mixLevel(c, edit.master)}
                  playbackRate={c.speed ?? 1}
                  trimBefore={frames(c.offset)}
                  loop={c.asset === "pulse.wav"}
                />
              ) : null}
            </Sequence>
          )),
        )}
    </AbsoluteFill>
  );
}
