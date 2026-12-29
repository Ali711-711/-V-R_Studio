import type { AspectRatio } from "@/types/studio";

export const SAMPLE_FPS = 8;
export const FRAME_BYTES = 144 * 80 * 3;

export function closestRatio(width: number, height: number): AspectRatio {
  const keys: AspectRatio[] = ["9:16", "4:5", "1:1", "16:9"];
  const distance = (key: string) => {
    const [w, h] = key.split(":").map(Number);
    return Math.abs(w / h - width / height);
  };
  return keys.sort((a, b) => distance(a) - distance(b))[0];
}

// Use the mean color of each occupied 4-bit RGB bin. Suppress near-duplicate swatches.
export function measureFrames(data: Buffer) {
  const bins = new Map<number, number[]>();
  let luma = 0,
    change = 0;
  const frameCount = Math.floor(data.length / FRAME_BYTES);
  if (!frameCount) throw Error("No frames");
  for (let i = 0; i < frameCount * FRAME_BYTES; i += 12) {
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    const key = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4);
    let bin = bins.get(key);
    if (!bin) {
      bin = [0, 0, 0, 0];
      bins.set(key, bin);
    }
    bin[0] += r;
    bin[1] += g;
    bin[2] += b;
    bin[3]++;
    luma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (i >= FRAME_BYTES)
      for (let c = 0; c < 3; c++) change += Math.abs(data[i + c] - data[i + c - FRAME_BYTES]);
  }
  const samples = FRAME_BYTES / 12;
  const brightness = Math.round((100 * luma) / (255 * samples * frameCount));
  const diff = change / (3 * samples * (frameCount - 1));
  const colors: number[][] = [];
  for (const bin of [...bins.values()].sort((a, b) => b[3] - a[3])) {
    const rgb = bin.slice(0, 3).map((n) => Math.round(n / bin[3]));
    if (colors.every((other) => Math.hypot(...rgb.map((n, i) => n - other[i])) > 38)) colors.push(rgb);
    if (colors.length >= 5) break;
  }
  return {
    frameCount,
    brightness,
    lighting: brightness < 32 ? "Low key" : brightness > 67 ? "High key" : "Mid key",
    motion:
      frameCount < 2
        ? null
        : diff < 3
          ? "Low frame change"
          : diff < 14
            ? "Moderate frame change"
            : "High frame change",
    palette: colors.map(
      (rgb) =>
        "#" +
        rgb
          .map((n) => n.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase(),
    ),
  };
}

export function pacing(times: number[], length: number) {
  const cuts: number[] = [];
  for (const t of [...times].sort((a, b) => a - b)) {
    if (t > 0 && t < length && t - (cuts.at(-1) ?? -1) >= 0.12) cuts.push(Number(t.toFixed(3)));
  }
  const shots = [...cuts, length].map((t, i) => Number((t - (cuts[i - 1] ?? 0)).toFixed(3)));
  return { cuts, shots, avgShotSec: Number((length / shots.length).toFixed(2)) };
}
export function rmsDb(samples: Buffer) {
  let power = 0;
  for (let i = 0; i + 1 < samples.length; i += 2) power += (samples.readInt16LE(i) / 32768) ** 2;
  return power ? Number((10 * Math.log10(power / (samples.length / 2))).toFixed(1)) : null;
}

// Weight transient peaks by their gain over the last window. No synthetic tempo
// when a clip lacks audible transients.
export function accents(pcm: Buffer) {
  const peaks: { at: number; gain: number }[] = [];
  let previous = -90;
  for (let i = 0; i < pcm.length; i += 640) {
    const db = rmsDb(pcm.subarray(i, i + 640)) ?? -90;
    if (db > -34 && db - previous > 6) {
      const at = i / 32000,
        gain = db - previous;
      const last = peaks.at(-1);
      if (!last || at - last.at >= 0.22) peaks.push({ at, gain });
      else if (gain > last.gain) Object.assign(last, { at, gain });
    }
    previous = db;
  }
  return peaks.map((p) => p.at);
}
export function sceneSamples(rgb: Buffer, pcm: Buffer | null, cuts: number[], duration: number) {
  const count = Math.floor(rgb.length / FRAME_BYTES);
  return [...cuts, duration].map((end, i) => {
    const start = cuts[i - 1] ?? 0;
    const a = Math.min(count - 1, Math.round(start * SAMPLE_FPS));
    const b = Math.max(a + 1, Math.min(count, Math.round(end * SAMPLE_FPS)));
    const m = measureFrames(rgb.subarray(a * FRAME_BYTES, b * FRAME_BYTES));
    return {
      start,
      end,
      lighting: m.lighting,
      motion: m.motion ?? "Insufficient frames",
      color: m.palette[0],
      rmsDb: pcm
        ? rmsDb(pcm.subarray(Math.round(start * 16000) * 2, Math.round(end * 16000) * 2))
        : null,
    };
  });
}
