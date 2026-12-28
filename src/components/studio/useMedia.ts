import { useEffect, useRef, useState } from "react";
import type { AspectRatio, ReferenceMedia, SeedFrame } from "@/types/studio";

function closestRatio(width: number, height: number): AspectRatio {
  const ratios = { "9:16": 9 / 16, "4:5": 0.8, "1:1": 1, "16:9": 16 / 9 };
  const distance = (key: AspectRatio) => Math.abs(ratios[key] - width / height);
  return (Object.keys(ratios) as AspectRatio[]).sort((a, b) => distance(a) - distance(b))[0];
}

export function useMedia(notify: (message: string) => void) {
  const [reference, setReference] = useState<ReferenceMedia | null>(null);
  const [seed, setSeed] = useState<SeedFrame | null>(null);
  const [loading, setLoading] = useState(false);
  const videoJob = useRef(0);
  const imageJob = useRef(0);

  useEffect(
    () => () => {
      if (reference?.src.startsWith("blob:")) URL.revokeObjectURL(reference.src);
    },
    [reference],
  );
  useEffect(
    () => () => {
      if (seed) URL.revokeObjectURL(seed.src);
    },
    [seed],
  );

  function loadReference(input: File | string | null) {
    const job = ++videoJob.current;
    setLoading(false);
    if (!input) return setReference(null);
    let src: string;
    let filename: string;
    if (typeof input === "string") {
      try {
        const url = new URL(input);
        if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw Error();
        src = url.href;
        filename = url.pathname.split("/").pop() || url.hostname;
      } catch {
        return notify("Enter a direct HTTP or HTTPS video link.");
      }
    } else {
      src = URL.createObjectURL(input);
      filename = input.name;
    }
    setLoading(true);
    const video = document.createElement("video");
    video.preload = "metadata";
    const timeout = window.setTimeout(() => finish(false), 15000);
    function finish(success: boolean) {
      clearTimeout(timeout);
      video.onloadedmetadata = video.onerror = null;
      const { videoWidth: width, videoHeight: height, duration } = video;
      video.removeAttribute("src");
      video.load();
      const valid = success && width && height && Number.isFinite(duration) && duration > 0;
      if ((!valid || job !== videoJob.current) && src.startsWith("blob:")) URL.revokeObjectURL(src);
      if (job !== videoJob.current) return;
      setLoading(false);
      if (!valid) return notify("Couldn't open video. Use a playable file or a direct media link.");
      setReference({
        filename,
        src,
        width,
        height,
        durationSec: duration,
        aspectRatio: closestRatio(width, height),
      });
      notify("Reference loaded. Compare it in Master Preview.");
    }
    video.onloadedmetadata = () => finish(true);
    video.onerror = () => finish(false);
    video.src = src;
  }

  async function loadSeed(file: File | null) {
    const job = ++imageJob.current;
    if (!file) return setSeed(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
      return notify("Use a PNG, JPG or WebP image.");
    const src = URL.createObjectURL(file);
    const image = new Image();
    image.src = src;
    try {
      await image.decode();
      if (job === imageJob.current) setSeed({ src, name: file.name });
      else URL.revokeObjectURL(src);
    } catch {
      URL.revokeObjectURL(src);
      notify("Could not read that image.");
    }
  }
  return { reference, seed, loadReference, loadSeed, loading };
}
