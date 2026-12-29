import type { Clip } from "../types/studio";

export const looks = {
  original: { name: "Original", filter: "none", tint: "transparent", accent: "#c0c5db" },
  cinema: {
    name: "Cinematic Dark",
    filter: "contrast(1.19) saturate(.74) brightness(.83)",
    tint: "linear-gradient(155deg,#0b465036,transparent 60%,#0a152880)",
    accent: "#77d9d5",
  },
  energy: {
    name: "Energy Commercial",
    filter: "contrast(1.22) saturate(1.55) brightness(1.06)",
    tint: "linear-gradient(130deg,#ff522132,transparent 48%,#ffad001c)",
    accent: "#ffd659",
  },
  film: {
    name: "Warm Film",
    filter: "sepia(.42) saturate(1.12) contrast(.96)",
    tint: "linear-gradient(#ff994c28,#63321126)",
    accent: "#ffc79d",
  },
  neon: {
    name: "Neon Cyber",
    filter: "hue-rotate(-28deg) saturate(1.65) contrast(1.16)",
    tint: "linear-gradient(125deg,#07bcef3b, transparent 54%,#ff17e23d)",
    accent: "#40f6ff",
  },
  minimal: {
    name: "Clean Minimal",
    filter: "grayscale(.85) brightness(1.13)",
    tint: "linear-gradient(100deg,#e5f1ff17,transparent)",
    accent: "#eef2ff",
  },
};
export type Look = keyof typeof looks;
export const animations = {
  "pop-hook": "Pop-in Hook",
  "kinetic-slide": "Kinetic Slide",
  typewriter: "Typewriter",
  "glowing-title": "Glowing Title",
  "tpl-glass-lower-third": "Lower Third",
};
export const mixLevel = (clip: Pick<Clip, "volume" | "gainDb">, master = 1) =>
  master * clip.volume * Math.pow(10, (clip.gainDb ?? 0) / 20);
export function peakDb(samples: Float32Array) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  return Math.max(-60, 20 * Math.log10(peak));
}
export function typeLine(text: string, progress: number) {
  const letters = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)];
  return letters
    .slice(0, Math.ceil(letters.length * Math.min(1, Math.max(0, progress))))
    .map((l) => l.segment)
    .join("");
}
