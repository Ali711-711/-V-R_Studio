import type { AspectRatio, ImagePromptParts, StyleDNA, BeatSpec } from "@/types/studio";
import { fitBeats } from "../timing";

export function imageParts(
  subject: string,
  style: string,
  lighting: string,
  ratio: AspectRatio,
  dna?: StyleDNA,
): ImagePromptParts {
  return {
    subject,
    setting: "studio environment",
    style: [style, dna?.palette.join(" ")].filter(Boolean).join(" · "),
    lighting: [lighting, dna?.lighting].filter(Boolean).join(" · "),
    composition: `${ratio} composition with clear margins`,
    technical: "4K sharp focus",
  };
}

// A long reference is grouped into at most 16 consecutive shots. Only timing
// is transferred. Keep the project's own imagery, text and audio directions.
export function applyRhythm(base: BeatSpec[], duration: number, dna?: StyleDNA) {
  if (!dna?.shots.length || !base.length) return fitBeats(base, duration);
  const count = Math.min(16, dna.shots.length);
  const beats = Array.from({ length: count }, (_, i) => {
    const boundary = (n: number) => Math.floor((n * dna.shots.length) / count);
    const beat = base[i % base.length];
    return {
      ...beat,
      id: `shot-${i + 1}`,
      durationSec: dna.shots.slice(boundary(i), boundary(i + 1)).reduce((a, b) => a + b, 0),
      audioCue: dna.bpm ? `Pulse at ${dna.bpm} BPM` : beat.audioCue,
      overlayText: i < base.length ? beat.overlayText : "",
    };
  });
  return fitBeats(beats, duration);
}
