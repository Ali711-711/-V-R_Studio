import { useCallback, useEffect, useRef, useState } from "react";
import type { Knowledge, ReferenceMedia, StyleDNA } from "@/types/studio";

export function useKnowledge(
  file: File | null,
  media: ReferenceMedia | null,
  notify: (msg: string) => void,
) {
  const [knowledge, setKnowledge] = useState<Knowledge | null>(null);
  const [report, setReport] = useState<StyleDNA | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savingPack, setSavingPack] = useState(false);
  const job = useRef(0);
  const source = file || media?.src;
  useEffect(() => {
    job.current++;
    setReport(null);
    setBusy(false);
    setError("");
  }, [source]);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/knowledge", { cache: "no-store" });
      if (!res.ok) throw Error();
      setKnowledge(await res.json());
    } catch {
      notify("Knowledge store unavailable. Check the data folder.");
    }
  }, [notify]);
  useEffect(() => {
    refresh();
  }, [refresh]);

  async function extract(signal?: AbortSignal) {
    if (!file && !media) return;
    const ticket = ++job.current;
    setBusy(true);
    setError("");
    setReport(null);
    try {
      let video = file;
      if (!video && media) {
        // Remote URLs are fetched only by the browser, subject to its CORS policy.
        const response = await fetch(media.src, { credentials: "omit", signal });
        if (!response.ok || !response.body) throw Error("Download blocked. Choose a local video file.");
        const reader = response.body.getReader();
        let size = 0;
        const parts: ArrayBuffer[] = [];
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 256 * 1024 * 1024) {
            await reader.cancel();
            throw Error("Upload limit is 256 MiB.");
          }
          parts.push(value.slice().buffer);
        }
        const ext = response.headers.get("Content-Type")?.includes("webm")
          ? "webm"
          : response.headers.get("Content-Type")?.includes("quicktime")
            ? "mov"
            : "mp4";
        video = new File(
          parts,
          /\.(webm|mp4|mov)$/i.test(media.filename) ? media.filename : `reference.${ext}`,
        );
      }
      if (!video || ticket !== job.current) return;
      const res = await fetch("/api/reference", {
        method: "POST",
        headers: {
          "x-video-name": encodeURIComponent(video.name),
          "Content-Type": "application/octet-stream",
        },
        body: video,
        signal,
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Could not analyze this video.");
      if (ticket === job.current) {
        setReport(data);
        return data as StyleDNA;
      }
    } catch (err) {
      if (ticket === job.current)
        setError(
          err instanceof TypeError
            ? "Could not transfer video. Check the connection or upload a local file."
            : err instanceof Error
              ? err.message
              : "Extraction failed.",
        );
    } finally {
      if (ticket === job.current) setBusy(false);
    }
  }
  async function savePack(name: string) {
    if (!report || !name.trim()) return;
    setSavingPack(true);
    try {
      const res = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: report.id, name }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      setKnowledge(data);
      notify("Skill pack saved in Skills & Evolution Lab.");
    } catch {
      notify("Could not save this pack. Check local storage.");
    } finally {
      setSavingPack(false);
    }
  }
  return { knowledge, report, refresh, busy, error, extract, savePack, savingPack };
}
export type KnowledgeState = ReturnType<typeof useKnowledge>;
