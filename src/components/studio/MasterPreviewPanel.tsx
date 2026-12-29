"use client";

import React, { useEffect, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { MeterBus, MonitorTap, MixMeter } from "./MixMeter";
import { StudioMovie } from "@/motion/StudioMovie";
import { fps, frames, dimensions, end } from "@/lib/timeline";

import { clock } from "@/lib/timing";
import {
  CheckCircle2,
  Columns2,
  Pause,
  Play,
  MonitorPlay,
  SkipBack,
  SkipForward,
  Upload,
} from "lucide-react";
import type {
  AspectRatio,
  Clip,
  Edit,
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
  scrub: (time: number) => void;
  beats: Clip[];
  edit: Edit;
  setMaster: (v: number) => void;
  onTime: (time: number) => void;
  uploading: boolean;
  reference: ReferenceMedia | null;
  seed: SeedFrame | null;
  seek: { time: number };
  onCompareEmpty: (input: File) => void;
  settings: () => void;
}

const STAGES: Array<{ id: PipelineStage; label: string }> = [
  { id: "analyze", label: "Analyze" },
  { id: "plan", label: "Plan" },
  { id: "design", label: "Design" },
  { id: "render", label: "Edit / Render" },
];

function PreviewMovie({ edit }: { edit: Edit }) {
  return (
    <>
      <MonitorTap />
      <StudioMovie edit={edit} />
    </>
  );
}
export function MasterPreviewPanel({
  aspectRatio,
  durationSec,
  resolution,
  engine,
  scrub,
  beats,
  edit,
  setMaster,
  onTime,
  uploading,
  reference,
  seed,
  seek,
  onCompareEmpty,
  settings,
}: MasterPreviewPanelProps) {
  const { tr } = useLanguage();

  const [bus, setBus] = useState<GainNode | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [compareRef, setCompareRef] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const position = useRef(0);
  const [stage, setStage] = useState<PipelineStage | null>(null);

  const movie = useRef<PlayerRef>(null);
  const total = frames(durationSec);
  function jump(seconds: number) {
    const n = Math.max(0, Math.min(total - 1, frames(seconds)));
    movie.current?.pause();
    movie.current?.seekTo(n);
    position.current = n / fps;
    setTime(n / fps);
    onTime(n / fps);
  }
  useEffect(() => {
    jump(seek.time);
  }, [seek, total]);
  useEffect(() => {
    const p = movie.current;
    if (!p) return;
    const frame = ({ detail }: { detail: { frame: number } }) => {
      const t = detail.frame / fps;
      position.current = t;
      setTime(t);
      onTime(t);
    };
    const play = () => setIsPlaying(true),
      pause = () => setIsPlaying(false);
    p.addEventListener("frameupdate", frame);
    p.addEventListener("play", play);
    p.addEventListener("pause", pause);
    return () => {
      p.removeEventListener("frameupdate", frame);
      p.removeEventListener("play", play);
      p.removeEventListener("pause", pause);
    };
  }, [onTime]);
  const props = React.useMemo(() => ({ edit }), [edit]);

  useEffect(() => {
    const video = player.current;
    if (!video || !reference) return;
    const sync = () => {
      video.currentTime = position.current % reference.durationSec;
      if (isPlaying) video.play().catch(() => video.pause());
      else video.pause();
    };
    if (video.readyState) sync();
    else video.onloadedmetadata = sync;
    return () => {
      video.onloadedmetadata = null;
    };
  }, [isPlaying, compareRef, reference, isPlaying ? null : time]);

  const starts = beats.map((c) => c.start);
  const current = beats.find((c) => c.start <= time && time < end(c));
  const [w, h] = aspectRatio.split(":").map(Number);
  const detail = {
    idle: "",
    done: "",
    analyze: reference
      ? `${reference.width} × ${reference.height} · ${reference.durationSec.toFixed(1)}s of reference footage. Open Reference Analyzer to extract Style DNA.`
      : "Add a reference to inspect video dimensions and duration.",
    plan: `${beats.length} beats · ${durationSec}s total. Edit the storyboard in Create Studio.`,
    design: `${seed?.name || "Sample artwork"} · ${current?.cameraMove ?? "No shots"} · ${current?.transition ?? ""}`,
    render: `MP4 renders locally with Remotion and FFmpeg at ${resolution}, 30 fps. The JSON spec retains the selected engine (${engine}).`,
  };

  return (
    <aside className="preview">
      <div className="viewer-head">
        <button onClick={settings} disabled={uploading} dir="ltr">
          {aspectRatio} · {resolution}
        </button>{" "}
        <button
          className="compare"
          role="switch"
          aria-checked={compareRef}
          onClick={() => setCompareRef(!compareRef)}
        >
          <Columns2 /> {tr("Compare Reference")} <span />
        </button>
      </div>{" "}
      <div className={compareRef ? "monitor split" : "monitor"}>
        <div
          className="frame"
          dir="ltr"
          style={{
            aspectRatio: w / h,
            width: `min(100%, var(--frame-height) * ${w / h})`,
          }}
        >
          <MeterBus.Provider value={setBus}>
            <Player
              ref={movie}
              component={PreviewMovie}
              inputProps={props}
              durationInFrames={total}
              fps={fps}
              compositionWidth={dimensions(edit).width}
              compositionHeight={dimensions(edit).height}
              loop
              controls={false}
              clickToPlay={false}
              style={{ width: "100%", height: "100%" }}
              errorFallback={() => (
                <div style={{ color: "white", fontSize: 55 }}>
                  {tr("Preview unavailable. Check imported media.")}{" "}
                </div>
              )}
            />
          </MeterBus.Provider>
        </div>
        {compareRef &&
          (reference ? (
            <video
              ref={player}
              src={reference.src}
              muted
              loop
              playsInline
              aria-label={tr("Reference video")}
            />
          ) : (
            <button className="add-ref" onClick={() => file.current?.click()}>
              <Upload />
              {tr("Add reference")}{" "}
            </button>
          ))}
        <input
          hidden
          type="file"
          accept="video/*"
          ref={file}
          aria-label={tr("Compare video")}
          onChange={(e) => {
            if (e.target.files?.[0]) onCompareEmpty(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </div>
      <div className="playbar" dir="ltr">
        <button
          aria-label={tr("Previous beat")}
          onClick={() => scrub(starts.filter((s) => s < time - 0.05).at(-1) ?? starts.at(-1) ?? 0)}
        >
          <SkipBack />
        </button>
        <button
          className="play"
          aria-label={isPlaying ? tr("Pause Preview") : tr("Play Preview")}
          onClick={() => {
            if (isPlaying) movie.current?.pause();
            else movie.current?.play();
          }}
        >
          {isPlaying ? <Pause /> : <Play />}
        </button>
        <button
          aria-label={tr("Next beat")}
          onClick={() => scrub(starts.find((s) => s > time + 0.01) ?? 0)}
        >
          <SkipForward />
        </button>
        <span>
          {clock(time)} <small>/ {clock(durationSec)}</small>
        </span>
      </div>
      <div className="scrub" dir="ltr">
        {beats.map((beat) => (
          <span
            key={beat.id}
            style={{
              position: "absolute",
              left: (100 * beat.start) / durationSec + "%",
              width: "calc(" + (100 * beat.durationSec) / durationSec + "% - 2px)",
              height: 5,
            }}
          />
        ))}
        <input
          type="range"
          min={0}
          max={durationSec}
          step={0.01}
          value={time}
          aria-label={tr("Seek preview")}
          onChange={(e) => scrub(Number(e.target.value))}
          style={{
            background: `linear-gradient(to right,#9980ff ${(time / durationSec) * 100}%,transparent 0)`,
          }}
        />
      </div>
      <MixMeter bus={bus} playing={isPlaying} master={edit.master ?? 1} change={setMaster} />
      <details className="pipeline">
        <summary>{tr("Studio pipeline")}</summary>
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
              {tr(label)}
            </button>
          ))}
        </div>
        {stage && <p className="mt-3 text-xs text-slate-300">{detail[stage]}</p>}
      </details>
    </aside>
  );
}

import { useLanguage } from "./language";
