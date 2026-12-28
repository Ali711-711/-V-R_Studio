import { upload } from "./upload";
import { useEffect, useRef, useState } from "react";
import type { ReferenceMedia, SeedFrame } from "@/types/studio";

import { closestRatio } from "@/lib/analysis/measure";

export function useMedia(notify: (message: string) => void) {
  const [reference, setReference] = useState<ReferenceMedia | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [seed, setSeed] = useState<SeedFrame | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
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
      if (seed?.src.startsWith("blob:")) URL.revokeObjectURL(seed.src);
    },
    [seed],
  );

  function loadReference(input: File | string | null) {
    const job = ++videoJob.current;
    setLoading(false);
    if (!input) {
      setVideoFile(null);
      return setReference(null);
    }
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
      if (!/\.(mov|mp4|webm)$/i.test(input.name) || input.size > 256 * 1024 * 1024)
        return notify("Choose an MP4, MOV or WebM up to 256 MiB.");
      src = URL.createObjectURL(input);
      filename = input.name;
    }
    setVideoFile(typeof input === "string" ? null : input);
    setReference(null);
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
      if (!valid)
        return notify(
          typeof input !== "string"
            ? "No browser preview. Try server extraction in Reference Analyzer."
            : "Could not preview this direct video link.",
        );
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
    setUploading(false);
    if (!file) return setSeed(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
      return notify("Use a PNG, JPG or WebP image.");
    const src = URL.createObjectURL(file);
    setUploading(true);
    const image = new Image();
    image.src = src;
    try {
      await image.decode();
      const asset = await upload(file);
      if (job === imageJob.current) setSeed({ src: "/api/media?id=" + asset, asset, name: file.name });
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not load seed.");
    } finally {
      URL.revokeObjectURL(src);
      if (job === imageJob.current) setUploading(false);
    }
  }
  function restoreSeed(asset?: string, name?: string | null) {
    imageJob.current++;
    setUploading(false);
    setSeed(asset ? { asset, name: name || "Seed", src: "/api/media?id=" + asset } : null);
  }
  return { reference, videoFile, seed, loadReference, loadSeed, loading, restoreSeed, uploading };
}
