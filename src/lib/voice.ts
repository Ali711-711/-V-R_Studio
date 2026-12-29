import type { Track } from "../types/studio";
import { end, newClip, ordered, tick, track } from "./timeline.ts";

export type Speech = {
  language: "en" | "ar";
  style: "energy" | "deep" | "warm";
  text: string;
  voice?: string;
};
export function validSpeech(input: Speech) {
  return (
    input &&
    ["en", "ar"].includes(input.language) &&
    ["energy", "deep", "warm"].includes(input.style) &&
    (input.voice === undefined ||
      (typeof input.voice === "string" &&
        input.voice.startsWith(input.language + "-") &&
        /^(ar|en)-[A-Z]{2}-[A-Za-z0-9]{1,55}Neural$/.test(input.voice))) &&
    typeof input.text === "string" &&
    !!input.text.trim() &&
    input.text.length <= 1000 &&
    !input.text.includes("\0")
  );
}
export function draft(language: Speech["language"], style: Speech["style"], product: string) {
  const name = product.trim().slice(0, 60) || (language === "ar" ? "منتجنا" : "our new release");
  return (
    language === "ar"
      ? {
          energy: "جاهز للانطلاق؟ جرّب " + name + " اليوم، وعيش الحماس في كل لحظة!",
          deep: "كل قصة تبدأ بلحظة. اكتشف " + name + "، واجعل اللحظة لك.",
          warm: "تستحق شيئاً يبهج يومك. تعرّف على " + name + " وشاركه مع من تحب.",
        }
      : {
          energy: "Ready to go? Try " + name + " today and feel the rush!",
          deep: "Every story begins with a moment. Discover " + name + ". Make it yours.",
          warm:
            "A little something to brighten your day. Meet " +
            name +
            " and share it with someone you love.",
        }
  )[style];
}
// Never split existing narration or silently cut off the last word.
export function addNarration(
  rows: Track[],
  asset: string,
  length: number,
  time: number,
  duration: number,
  id: string,
) {
  const a = rows.find((r) => r.id === "A1");
  if (!a || a.locked || a.hidden || a.muted) throw Error("Unlock, show and unmute A1 first.");
  if (!Number.isFinite(length) || length <= 0) throw Error("Audio unavailable.");
  const size = tick(Math.ceil(length * 30) / 30);
  const reference = a.clips.filter((c) => c.id.startsWith("ref-"));
  let next = rows;
  if (reference.length) {
    if (rows.length >= 24) throw Error("Make room for the reference mix first.");
    let n = 2;
    while (rows.some((t) => t.id === "A" + n)) n++;
    next = [...rows, track("A" + n, "Reference", reference)];
  }
  const list = a.clips.filter((c) => !reference.includes(c));
  const gaps = [0, ...list.map(end)].map((s, i) => [s, list[i]?.start ?? duration]);
  const pos = tick(time);
  const start = gaps.find(([s, e]) => s <= pos && tick(pos + size) <= e)
    ? pos
    : gaps.find(([s, e]) => tick(s + size) <= e)?.[0];
  if (start === undefined || list.length >= 128)
    throw Error("No space on A1. Shorten the script or extend the project.");
  const clip = newClip(id, start, size, { asset, shotType: "Voiceover" });
  return {
    tracks: next.map((r) =>
      r === a ? { ...r, name: "Voiceover", clips: ordered([...list, clip]) } : r,
    ),
    clip,
    moved: !!reference.length,
  };
}
