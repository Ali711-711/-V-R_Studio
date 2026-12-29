import React, { useEffect, useState } from "react";
import type { Clip } from "@/types/studio";
type Peaks = { samples: number[]; duration: number };
const cache = new Map<string, Promise<Peaks>>();
// Draw the source envelope, including trims, playback speed and repeated music.
async function peaks(asset: string) {
  const res = await fetch("/api/media?id=" + asset);
  if (!res.ok || Number(res.headers.get("content-length")) > 16000000) throw Error();
  const buffer = await new OfflineAudioContext(1, 1, 12000).decodeAudioData(await res.arrayBuffer());
  const channel = buffer.getChannelData(0);
  const samples: number[] = [];
  for (let i = 0; i < channel.length; i += 180) {
    let peak = 0;
    for (let j = i; j < Math.min(i + 180, channel.length); j++)
      peak = Math.max(peak, Math.abs(channel[j]));
    samples.push(peak);
  }
  return { samples, duration: buffer.duration };
}
export const Wave = React.memo(function Wave({ clip: c }: { clip: Clip }) {
  const [data, set] = useState<Peaks>();
  useEffect(() => {
    if (!c.asset) return;
    const key = c.asset;
    let alive = true;
    if (!cache.has(key)) {
      if (cache.size >= 48) cache.delete(cache.keys().next().value!);
      cache.set(key, peaks(key));
    }
    cache
      .get(key)!
      .then((d) => {
        if (alive) set(d);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [c.asset]);
  if (!data) return null;
  const n = Math.max(10, Math.ceil(c.durationSec * 32));
  const bars = Array.from({ length: n }, (_, i) => {
    const t = c.offset + (i * c.durationSec * (c.speed ?? 1)) / n;
    const j = Math.floor(
      ((c.asset === "pulse.wav" ? t % data.duration : t) * data.samples.length) / data.duration,
    );
    const h = Math.sqrt((data.samples[j] || 0) * c.volume) * 11;
    return "M" + i + " " + (10 - h) + "v" + 2 * h;
  });
  return (
    <svg className="wave" aria-hidden viewBox={"0 0 " + n + " 20"} preserveAspectRatio="none">
      <path d={bars.join(" ")} stroke="currentColor" strokeWidth=".64" />
    </svg>
  );
});
