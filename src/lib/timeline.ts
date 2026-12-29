import type { BeatSpec, Clip, Edit, Track } from "../types/studio";

import { looks, animations } from "./polish.ts";
export const fps = 30;
export const tick = (t: number) => Number((Math.round(t * fps) / fps).toFixed(6));
export const end = (c: Clip) => tick(c.start + c.durationSec);
export const video = (id: string) => id.startsWith("V");
export const frames = (sec: number) => Math.round(sec * fps);
export const graphics: Record<string, string> = {
  plain: "Headline",
  title: "Title card",
  "tpl-kinetic-slam": "Kinetic slam",
  ...animations,
  "tpl-caption-karaoke": "Active word",
  "tpl-parallax-ui-card": "Tilt card",
  glow: "Light leak",
};
export const transitions = [
  "Cut",
  "Beat Flash Cut",
  "Whip Pan Left",
  "Smooth Morph",
  "Iris Fade",
  "Cross Dissolve",
];
export function dimensions({ resolution, aspectRatio }: Pick<Edit, "resolution" | "aspectRatio">) {
  const side = resolution === "4K" ? 2160 : resolution === "1080p" ? 1080 : 720;
  const [w, h] = aspectRatio.split(":").map(Number);
  return {
    width: Math.round((side * w) / Math.min(w, h) / 2) * 2,
    height: Math.round((side * h) / Math.min(w, h) / 2) * 2,
  };
}
function stamp(s: number) {
  if (s * 10 === Math.round(s * 10))
    return String(Math.floor(s / 60)).padStart(2, "0") + ":" + (s % 60).toFixed(1).padStart(4, "0");
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + (s % 60).toFixed(3).padStart(6, "0");
}
export function ordered(clips: Clip[]): Clip[] {
  return [...clips]
    .sort((a, b) => a.start - b.start)
    .map((c, i) => ({
      ...c,
      beatNumber: i + 1,
      timecode: stamp(c.start) + " – " + stamp(end(c)),
    }));
}
export function shots(beats: BeatSpec[], pack = false) {
  let cursor = 0;
  return ordered(
    beats.map((b) => {
      const clip = {
        volume: 1,
        offset: 0,
        graphic: "plain",
        start: cursor,
        ...b,
      };
      if (pack || clip.start === undefined) clip.start = cursor;
      cursor = end(clip);
      return clip;
    }),
  );
}
export function track(id: string, name: string, clips: Clip[] = []): Track {
  return { id, name, clips, locked: false, hidden: false, muted: false };
}
export function newClip(
  id: string,
  start: number,
  durationSec: number,
  fields: Partial<Clip> = {},
): Clip {
  return {
    id,
    beatNumber: 1,
    timecode: "",
    start,
    durationSec,
    volume: 1,
    offset: 0,
    shotType: "New shot",
    graphic: "plain",
    cameraMove: "Cinematic Dolly-In",
    transition: "Cut",
    overlayText: "",
    audioCue: "",
    easingCurve: "linear",
    ...fields,
  };
}
export function initialTracks(beats: BeatSpec[], demo = false) {
  return [
    track(
      "V3",
      "Overlays",
      demo
        ? ordered([
            newClip("lower", 3, 3, {
              shotType: "Lower third",
              graphic: "tpl-glass-lower-third",
              overlayText: "MISSION   /   01",
            }),
          ])
        : [],
    ),
    track(
      "V2",
      "B-roll",
      demo
        ? ordered([
            newClip("flare", 6.6, 1.4, {
              shotType: "Light leak",
              graphic: "glow",
            }),
          ])
        : [],
    ),
    track("V1", "Main shots", shots(beats)),
    track("A1", "Voiceover"),
    track(
      "A2",
      "Music",
      demo
        ? ordered([
            newClip("theme", 0, 15, {
              shotType: "Orbital pulse",
              asset: "pulse.wav",
              volume: 0.48,
            }),
          ])
        : [],
    ),
    track(
      "A3",
      "SFX",
      demo
        ? ordered([
            newClip("hit", 2.5, 1.5, {
              shotType: "Impact",
              asset: "impact.wav",
              volume: 0.7,
            }),
          ])
        : [],
    ),
  ];
}
export function bounds(list: Clip[], i: number, duration: number) {
  return [i ? end(list[i - 1]) : 0, list[i + 1]?.start ?? duration];
}
export function trim(
  list: Clip[],
  i: number,
  mode: "left" | "right" | "move",
  value: number,
  duration: number,
) {
  const c = list[i],
    [lo, hi] = bounds(list, i, duration);
  const clamp = (min: number, max: number) => tick(Math.max(min, Math.min(max, value)));
  const start =
    mode === "left"
      ? clamp(lo, end(c) - 1 / fps)
      : mode === "move"
        ? clamp(lo, hi - c.durationSec)
        : c.start;
  const stop = mode === "right" ? clamp(start + 1 / fps, hi) : end(c);
  const next = {
    ...c,
    start,
    durationSec: mode === "move" ? c.durationSec : tick(stop - start),
    offset:
      mode === "left" ? Math.max(0, tick(c.offset + (start - c.start) * (c.speed ?? 1))) : c.offset,
  };
  return ordered(list.map((item) => (item === c ? next : item)));
}
export function split(list: Clip[], i: number, t: number, id: string) {
  const c = list[i],
    at = tick(t);
  if (at <= c.start || at >= end(c)) return list;
  const left = tick(at - c.start);
  return ordered([
    ...list.filter((item) => item !== c),
    { ...c, durationSec: left },
    {
      ...c,
      id,
      start: at,
      durationSec: tick(end(c) - at),
      offset: tick(c.offset + left * (c.speed ?? 1)),
      transition: "Cut",
    },
  ]);
}
// Reorder inside the selected interval, preserving its length and the intervening gaps.
export function reorder(list: Clip[], from: number, to: number) {
  if (to < 0 || to >= list.length || from === to) return list;
  const result = list.slice();
  result.splice(to, 0, ...result.splice(from, 1));
  let pos = 0;
  return ordered(
    result.map((c, i) => {
      pos = tick(pos + list[i].start - (i ? end(list[i - 1]) : 0));
      const start = pos;
      pos = tick(pos + c.durationSec);
      return { ...c, start };
    }),
  );
}
export function insert(list: Clip[], clip: Clip, duration: number, after?: string) {
  // Prefer free space at or after the cursor. Fall back to sharing a shot's time.
  const gaps = Array.from({ length: list.length + 1 }, (_, i) => [
    i ? end(list[i - 1]) : 0,
    list[i]?.start ?? duration,
  ]).filter(([start, stop]) => stop > start);
  if (gaps.length) {
    const [lo, hi] = gaps.find(([, stop]) => stop > clip.start) ?? gaps[0];
    const start = clip.start < hi ? Math.max(lo, clip.start) : lo;
    return ordered([
      ...list,
      {
        ...clip,
        start,
        durationSec: Math.min(clip.durationSec, tick(hi - start)),
      },
    ]);
  }
  const c = list.find((c) => (after ? c.id === after : c.start <= clip.start && end(c) > clip.start));
  if (!c || frames(c.durationSec) < 2) return list;
  const size = tick(Math.min(clip.durationSec, c.durationSec / 2));
  return ordered([
    ...list.filter((item) => item !== c),
    { ...c, durationSec: tick(c.durationSec - size) },
    { ...clip, start: tick(end(c) - size), durationSec: size },
  ]);
}
export function resize(tracks: Track[], old: number, duration: number) {
  return tracks.map((t) => {
    if (t.clips.length > frames(duration)) throw Error("Too many clips to shorten this edit.");
    let cursor = 0;
    return {
      ...t,
      clips: ordered(
        t.clips.map((c, i) => {
          const latest = frames(duration) - (t.clips.length - i);
          const start = Math.min(
            latest,
            Math.max(cursor, Math.round((c.start * frames(duration)) / old)),
          );
          cursor = Math.min(
            latest + 1,
            Math.max(start + 1, Math.round((end(c) * frames(duration)) / old)),
          );
          return {
            ...c,
            start: tick(start / fps),
            durationSec: tick((cursor - start) / fps),
          };
        }),
      ),
    };
  });
}

export function assetKey(s: unknown): s is string {
  return (
    typeof s === "string" &&
    /^(?:pulse\.wav|impact\.wav|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:jpg|png|webp|mp4|webm|mp3|wav|m4a|ogg))$/.test(
      s,
    )
  );
}
export function validEdit(e: Edit) {
  if (
    !e ||
    (e.theme !== undefined && (typeof e.theme !== "string" || !Object.hasOwn(looks, e.theme))) ||
    (e.master !== undefined && (!Number.isFinite(e.master) || e.master < 0 || e.master > 1)) ||
    !Number.isFinite(e.durationSec) ||
    e.durationSec < 4 ||
    e.durationSec > 60 ||
    tick(e.durationSec) !== e.durationSec ||
    !["16:9", "9:16", "4:5", "1:1"].includes(e.aspectRatio) ||
    !["720p", "1080p", "4K"].includes(e.resolution) ||
    (e.seedAsset !== undefined && (!assetKey(e.seedAsset) || !/[.](png|jpg|webp)$/.test(e.seedAsset))) ||
    !Array.isArray(e.tracks) ||
    e.tracks.length > 24 ||
    !e.tracks.some((t) => t?.id === "V1")
  )
    return false;
  const ids = new Set<string>();
  const unique = (s: string) => typeof s === "string" && !!s && !ids.has(s) && !!ids.add(s);
  return e.tracks.every(
    (t) =>
      t &&
      unique(t.id) &&
      /^[VA][1-9]\d?$/.test(t.id) &&
      typeof t.name === "string" &&
      [t.muted, t.hidden, t.locked].every((v) => typeof v === "boolean") &&
      Array.isArray(t.clips) &&
      t.clips.length <= 128 &&
      t.clips.every(
        (c, i) =>
          c &&
          unique(c.id) &&
          [c.start, c.durationSec, c.offset].every(
            (n) => Number.isFinite(n) && tick(n) === n && n >= 0,
          ) &&
          c.offset <= 86400 &&
          (c.font === undefined || ["Cairo", "Tajawal", "Arial"].includes(c.font)) &&
          (c.textColor === undefined ||
            (typeof c.textColor === "string" && /^#[a-f0-9]{6}$/i.test(c.textColor))) &&
          [c.textX, c.textY].every(
            (v) => v === undefined || (Number.isFinite(v) && v >= 0 && v <= 100),
          ) &&
          (c.speed === undefined || (Number.isFinite(c.speed) && c.speed >= 0.5 && c.speed <= 2)) &&
          (c.textSize === undefined ||
            (Number.isFinite(c.textSize) && c.textSize >= 1 && c.textSize <= 25)) &&
          c.start >= (i ? end(t.clips[i - 1]) : 0) &&
          c.durationSec > 0 &&
          end(c) <= e.durationSec &&
          (c.gainDb === undefined || (Number.isFinite(c.gainDb) && c.gainDb >= -24 && c.gainDb <= 12)) &&
          Number.isFinite(c.volume) &&
          c.volume >= 0 &&
          c.volume <= 1 &&
          [
            c.graphic,
            c.shotType,
            c.overlayText,
            c.cameraMove,
            c.transition,
            c.audioCue,
            c.easingCurve,
          ].every((s) => typeof s === "string" && s.length <= 2048) &&
          (c.asset === undefined
            ? video(t.id)
            : assetKey(c.asset) && video(t.id) === /\.(png|jpg|webp|mp4|webm)$/.test(c.asset)),
      ),
  );
}

export function textPosition(c: Clip) {
  return (
    c.textY ??
    (["tpl-glass-lower-third", "tpl-caption-karaoke"].includes(c.graphic)
      ? 75
      : [
            "title",
            "tpl-parallax-ui-card",
            "tpl-kinetic-slam",
            "pop-hook",
            "kinetic-slide",
            "typewriter",
            "glowing-title",
          ].includes(c.graphic)
        ? 42
        : 13)
  );
}
export function textDirection(text: string) {
  const first = text.match(/\p{Letter}/u)?.[0] ?? "";
  return /[\u0590-\u08ff\ufb1d-\ufeff]/.test(first) ? "rtl" : "ltr";
}
