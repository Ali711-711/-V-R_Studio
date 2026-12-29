"use client";
import React, { useState, useEffect } from "react";
import { Mic, Wand2, Plus } from "lucide-react";
import { draft, type Speech } from "@/lib/voice";
import { useLanguage } from "./language";

export function Voiceover({
  product,
  insert,
}: {
  product: string;
  insert: (asset: string, duration: number) => void;
}) {
  const { ar, tr } = useLanguage();
  const [language, lang] = useState<Speech["language"]>(ar ? "ar" : "en");
  const [style, tone] = useState<Speech["style"]>("energy");
  const [text, script] = useState("");
  const [provider, choose] = useState("");
  const [ready, setReady] = useState<Record<string, boolean>>({});
  const [busy, work] = useState(false);
  const [error, fail] = useState("");
  const [id, preview] = useState("");
  const [duration, length] = useState(0);
  const names: Record<string, string> = {
    espeak: "eSpeak NG",
    edge: "Edge TTS",
    openai: "OpenAI",
    elevenlabs: "ElevenLabs",
  };
  useEffect(() => {
    fetch("/api/voiceover")
      .then((r) => r.json())
      .then((s) => {
        setReady(s);
        choose(Object.keys(names).find((k) => s[k]) || "");
      })
      .catch(() => fail("Speech provider unavailable. Check setup and restart."));
  }, []);
  function reset() {
    preview("");
    length(0);
    fail("");
  }
  async function generate() {
    reset();
    work(true);
    try {
      const r = await fetch("/api/voiceover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, style, text, provider }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      preview(data.id);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      work(false);
    }
  }
  return (
    <fieldset className="voice form" disabled={busy}>
      <h3>
        <Mic />
        {tr("Voiceover")}{" "}
      </h3>
      <label>
        {tr("Language")}{" "}
        <select
          aria-label={tr("Language")}
          value={language}
          onChange={(e) => {
            lang(e.target.value as Speech["language"]);
            reset();
          }}
        >
          <option value="ar">العربية</option>
          <option value="en">English</option>
        </select>
      </label>
      <label>
        {tr("Voice style")}{" "}
        <select
          aria-label={tr("Voice style")}
          value={style}
          onChange={(e) => {
            tone(e.target.value as Speech["style"]);
            reset();
          }}
        >
          <option value="energy">{tr("Energetic Ad")}</option>
          <option value="deep">{tr("Cinematic Deep")}</option>
          <option value="warm">{tr("Warm / Friendly")}</option>
        </select>
      </label>
      <label>
        {tr("Speech service")}{" "}
        <select
          aria-label={tr("Speech service")}
          value={provider}
          onChange={(e) => {
            choose(e.target.value);
            reset();
          }}
        >
          {!provider && <option value="">{tr("No voice service ready")}</option>}
          {Object.keys(names).map((k) => (
            <option value={k} key={k} disabled={!ready[k]}>
              {names[k]}
              {!ready[k] ? " · " + tr("Setup needed") : ""}
            </option>
          ))}
        </select>
      </label>
      <p>
        {tr(
          !provider
            ? "Set an API key in .env.local or install edge-tts or espeak-ng and restart."
            : provider === "espeak"
              ? "Offline computer voice."
              : provider === "edge"
                ? "Edge sends your script to Microsoft."
                : "Your script goes to the selected provider. Charges may apply.",
        )}
      </p>
      <label>
        {tr("Ad script")}{" "}
        <textarea
          dir="auto"
          rows={3}
          value={text}
          maxLength={1000}
          onChange={(e) => {
            script(e.target.value);
            reset();
          }}
        />
      </label>
      <button
        className="text-btn"
        onClick={() => {
          script(draft(language, style, product));
          reset();
        }}
      >
        <Wand2 />
        {tr("Draft a script")}{" "}
      </button>
      <button className="action" disabled={!provider || !text.trim()} onClick={generate}>
        <Mic />
        {tr(busy ? "Generating…" : "Generate voiceover")}
      </button>
      {error && <p role="alert">{tr(error)}</p>}
      {id && (
        <>
          <audio
            controls
            preload="auto"
            src={"/api/media?id=" + id}
            onLoadedMetadata={(e) => length(e.currentTarget.duration)}
            onError={() => fail("Audio unavailable.")}
          />
          <button className="sub-action" disabled={!duration} onClick={() => insert(id, duration)}>
            <Plus />
            {tr("Insert on A1")}{" "}
          </button>
        </>
      )}
    </fieldset>
  );
}
