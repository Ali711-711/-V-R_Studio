import type { BeatSpec } from "@/types/studio";

export function clock(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return (
    String(Math.floor(tenths / 600)).padStart(2, "0") +
    ":" +
    ((tenths % 600) / 10).toFixed(1).padStart(4, "0")
  );
}

// Round cumulative boundaries rather than individual lengths to avoid drift.
export function fitBeats(beats: BeatSpec[], duration: number) {
  const total = beats.reduce((sum, beat) => sum + beat.durationSec, 0);
  const ticks = Math.round(duration * 10);
  let elapsed = 0;
  let end = 0;
  return beats.map((beat, i) => {
    const start = end;
    elapsed += beat.durationSec;
    // Leave at least one tenth for each remaining shot.
    const latest = ticks - (beats.length - i - 1);
    end = Math.max(start + 1, Math.min(latest, Math.round((elapsed / total) * ticks)));
    return {
      ...beat,
      beatNumber: i + 1,
      durationSec: (end - start) / 10,
      timecode: `${clock(start / 10)} – ${clock(end / 10)}`,
    };
  });
}
