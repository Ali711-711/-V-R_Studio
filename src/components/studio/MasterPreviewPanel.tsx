"use client";

import React, { useEffect, useRef, useState } from "react";
import { clock } from "@/lib/timing";
import {
  CheckCircle2,
  Columns2,
  Download,
  Pause,
  Play,
  MonitorPlay,
  SkipBack,
  SkipForward,
  Upload,
} from "lucide-react";
import type {
  AspectRatio,
  BeatSpec,
  EngineId,
  PipelineStage,
  ReferenceMedia,
  SeedFrame,
  Resolution,
} from "@/types/studio";

interface MasterPreviewPanelProps {
  aspectRatio: AspectRatio;
  durationSec: number;
  resolution: Resolution;
  engine: EngineId;
  beats: BeatSpec[];
  reference: ReferenceMedia | null;
  seed: SeedFrame | null;
  seek: { time: number };
  onCompareEmpty: (input: File) => void;
  onExportSpec: () => void;
}

const STAGES: Array<{ id: PipelineStage; label: string }> = [
  { id: "analyze", label: "Analyze" },
  { id: "plan", label: "Plan" },
  { id: "design", label: "Design" },
  { id: "render", label: "Edit / Render" },
];

export function MasterPreviewPanel({
  aspectRatio,
  durationSec,
  resolution,
  engine,
  beats,
  reference,
  seed,
  seek,
  onCompareEmpty,
  onExportSpec,
}: MasterPreviewPanelProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [compareRef, setCompareRef] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const position = useRef(0);
  const [stage, setStage] = useState<PipelineStage | null>(null);

  function jump(seconds: number) {
    position.current = seconds;
    setIsPlaying(false);
    setTime(seconds);
  }
  useEffect(() => {
    jump(seek.time);
  }, [seek]);
  useEffect(() => {
    if (!isPlaying) return;
    const start = performance.now() - position.current * 1000;
    const timer = window.setInterval(() => {
      position.current = ((performance.now() - start) / 1000) % durationSec;
      setTime(position.current);
    }, 40);
    return () => clearInterval(timer);
  }, [durationSec, isPlaying]);

  useEffect(() => {
    const video = player.current;
    if (!video || !reference) return;
    const sync = () => {
      video.currentTime = position.current % reference.durationSec;
      if (isPlaying) video.play().catch(() => setIsPlaying(false));
      else video.pause();
    };
    if (video.readyState) sync();
    else video.onloadedmetadata = sync;
    return () => {
      video.onloadedmetadata = null;
    };
  }, [isPlaying, compareRef, reference, isPlaying ? null : time]);

  let elapsed = 0;
  const starts = beats.map((beat) => {
    const start = elapsed;
    elapsed += beat.durationSec;
    return start;
  });
  const index = Math.max(0, starts.filter((t) => t <= time + 0.0001).length - 1);
  const current = beats[index];
  const progress = current ? (time - starts[index]) / current.durationSec : 0;
  const [w, h] = aspectRatio.split(":").map(Number);
  const detail = {
    idle: "",
    done: "",
    analyze: reference
      ? `${reference.width} × ${reference.height} · ${reference.durationSec.toFixed(1)}s of reference footage. Open Reference Analyzer to extract Style DNA.`
      : "Add a reference to inspect video dimensions and duration.",
    plan: `${beats.length} beats · ${durationSec}s total. Edit the storyboard in Create Studio.`,
    design: `${seed?.name || "Sample artwork"} · ${current?.cameraMove ?? "No shots"} · ${current?.transition ?? ""}`,
    render: `Target: ${engine} at ${resolution}. Export the edit spec now. Video rendering is a later phase.`,
  };

  return (
    <aside className="preview">
      <div className="row">
        <h2 className="section-name">
          <MonitorPlay />
          Master Preview
        </h2>
        <span className="live">{seed ? "Seed" : "Sample"}</span>
      </div>
      <div className={compareRef ? "monitor split" : "monitor"}>
        <div
          className="frame"
          style={{ aspectRatio: w / h, width: `min(100%, var(--frame-height) * ${w / h})` }}
        >
          <img
            src={seed?.src || "/eclipse.png"}
            alt={seed?.name || "Sample eclipse artwork"}
            style={{ transform: `scale(${1 + (index % 2 ? 1 - progress : progress) * 0.13})` }}
          />
          {current && (
            <h3 style={{ opacity: Math.min(1, 0.55 + progress * 4 + (index === 0 ? 1 : 0)) }}>
              {current.overlayText}
            </h3>
          )}
        </div>
        {compareRef &&
          (reference ? (
            <video
              ref={player}
              src={reference.src}
              muted
              loop
              playsInline
              aria-label="Reference video"
            />
          ) : (
            <button className="add-ref" onClick={() => file.current?.click()}>
              <Upload />
              Add reference
            </button>
          ))}
        <input
          hidden
          type="file"
          accept="video/*"
          ref={file}
          aria-label="Compare video"
          onChange={(e) => {
            if (e.target.files?.[0]) onCompareEmpty(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </div>
      <div className="playbar">
        <button
          aria-label="Previous beat"
          onClick={() => jump(starts[(index + beats.length - 1) % beats.length] || 0)}
        >
          <SkipBack />
        </button>
        <button
          className="play"
          aria-label={isPlaying ? "Pause Preview" : "Play Preview"}
          onClick={() => {
            if (time >= durationSec) jump(0);
            setIsPlaying((v) => !v);
          }}
        >
          {isPlaying ? <Pause /> : <Play />}
        </button>
        <button aria-label="Next beat" onClick={() => jump(starts[(index + 1) % beats.length] || 0)}>
          <SkipForward />
        </button>
        <span>
          {clock(time)} <small>/ {clock(durationSec)}</small>
        </span>
      </div>
      <div className="scrub">
        {beats.map((beat) => (
          <span key={beat.id} style={{ flex: beat.durationSec }} />
        ))}
        <input
          type="range"
          min={0}
          max={durationSec}
          step={0.01}
          value={time}
          aria-label="Seek preview"
          onChange={(e) => jump(Number(e.target.value))}
          style={{
            background: `linear-gradient(to right,#9980ff ${(time / durationSec) * 100}%,transparent 0)`,
          }}
        />
      </div>
      <div className="row meta">
        <span>{aspectRatio}</span>
        <span>{resolution}</span>
        <span>{durationSec} sec</span>
      </div>
      <button
        className="compare"
        role="switch"
        aria-checked={compareRef}
        onClick={() => setCompareRef(!compareRef)}
      >
        <Columns2 /> Compare with Reference <span />
      </button>
      <div className="pipeline">
        <h3>Studio pipeline</h3>
        <div>
          {STAGES.map(({ id, label }, i) => (
            <button
              key={id}
              aria-expanded={stage === id}
              onClick={() => setStage(stage === id ? null : id)}
            >
              {(id === "analyze" && reference) || (id === "plan" && current) ? (
                <CheckCircle2 />
              ) : (
                <b>{i + 1}</b>
              )}
              {label}
            </button>
          ))}
        </div>
        {stage && <p className="mt-3 text-xs text-slate-300">{detail[stage]}</p>}
      </div>
      <button className="action w-full" onClick={onExportSpec}>
        <Download />
        Export edit spec <span>JSON</span>
      </button>
    </aside>
  );
}
