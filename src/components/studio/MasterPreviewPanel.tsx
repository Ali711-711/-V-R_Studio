"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  Columns2,
  Download,
  Pause,
  Play,
  Sparkles,
} from "lucide-react";
import type {
  AspectRatio,
  BeatSpec,
  EngineId,
  PipelineStage,
  ReferenceAnalysis,
  Resolution,
} from "@/types/studio";

interface MasterPreviewPanelProps {
  aspectRatio: AspectRatio;
  durationSec: number;
  resolution: Resolution;
  engine: EngineId;
  beats: BeatSpec[];
  reference: ReferenceAnalysis;
  pipelineStage: PipelineStage;
  onRunPipeline: () => void;
  onExportSpec: () => void;
}

const ASPECT_CLASS: Record<AspectRatio, string> = {
  "9:16": "aspect-[9/16] max-h-[340px] mx-auto",
  "16:9": "aspect-video w-full",
  "1:1": "aspect-square max-h-[300px] mx-auto",
  "4:5": "aspect-[4/5] max-h-[320px] mx-auto",
};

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
  pipelineStage,
  onRunPipeline,
  onExportSpec,
}: MasterPreviewPanelProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [compareRef, setCompareRef] = useState(false);

  const safeBeats = beats.length > 0 ? beats : [];
  const currentBeat = safeBeats[activeIndex % Math.max(1, safeBeats.length)];

  useEffect(() => {
    if (!isPlaying || safeBeats.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % safeBeats.length);
    }, 2600);
    return () => clearInterval(timer);
  }, [isPlaying, safeBeats.length]);

  const stageOrder: PipelineStage[] = ["idle", "analyze", "plan", "design", "render", "done"];
  const currentStageIdx = stageOrder.indexOf(pipelineStage);

  return (
    <aside className="flex h-full flex-col justify-between rounded-2xl border border-white/10 bg-[#0F1424]/95 p-4">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Master Preview</h2>
            <p className="text-[11px] text-slate-400">
              {aspectRatio} • {resolution} • {durationSec}s
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCompareRef((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              compareRef
                ? "border-indigo-500 bg-indigo-600/20 text-indigo-200"
                : "border-white/10 bg-[#151B2E] text-slate-300 hover:text-white"
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Compare Ref
          </button>
        </div>

        {/* Live Animated Composition Canvas */}
        <div className="rounded-xl border border-white/10 bg-[#0A0D18] p-3">
          <div className={compareRef ? "grid grid-cols-2 gap-2" : ""}>
            <div
              className={`relative overflow-hidden rounded-xl border border-indigo-500/30 bg-gradient-to-br from-[#0E1326] via-[#171C3A] to-[#231545] ${
                compareRef ? "aspect-[9/16]" : ASPECT_CLASS[aspectRatio]
              }`}
            >
              {/* Ambient Glow */}
              <div className="pointer-events-none absolute -top-12 left-1/2 h-32 w-32 -translate-x-1/2 rounded-full bg-indigo-500/25 blur-2xl" />

              <AnimatePresence mode="wait">
                {currentBeat ? (
                  <motion.div
                    key={currentBeat.id}
                    initial={{ opacity: 0, scale: 0.94, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 1.04, y: -8 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: "50% 50%" }}
                    className="flex h-full flex-col justify-between p-3.5"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-indigo-300">
                        BEAT {currentBeat.beatNumber}/{safeBeats.length}
                      </span>
                      <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                        {currentBeat.cameraMove}
                      </span>
                    </div>

                    <div className="my-auto text-center">
                      <p className="text-[10px] uppercase tracking-widest text-indigo-300/80">
                        {currentBeat.shotType}
                      </p>
                      <h3 className="mt-1 text-base font-extrabold tracking-tight text-white drop-shadow">
                        {currentBeat.overlayText}
                      </h3>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-300/80">
                      <span>{currentBeat.transition}</span>
                      <span className="font-mono">{currentBeat.timecode}</span>
                    </div>
                  </motion.div>
                ) : (
                  <div className="flex h-full items-center justify-center p-4 text-center text-xs text-slate-400">
                    Add or enhance beats to preview motion composition
                  </div>
                )}
              </AnimatePresence>
            </div>

            {compareRef && (
              <div className="flex aspect-[9/16] flex-col justify-between rounded-xl border border-white/10 bg-[#151B2E] p-3">
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 w-fit">
                  REF DNA
                </span>
                <div className="space-y-1.5 text-[11px]">
                  <p className="font-semibold text-white truncate">{reference.filename}</p>
                  <p className="text-slate-400">{reference.bpm} BPM • {reference.cutCount} cuts</p>
                  <div className="flex gap-1 pt-1">
                    {reference.palette.map((c) => (
                      <span
                        key={c}
                        className="h-3 w-3 rounded-full border border-white/20"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <span className="text-[10px] text-indigo-300">
                  {reference.audioEnergy}
                </span>
              </div>
            )}
          </div>

          {/* Playback & Beat Scrubber */}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? "Pause Preview" : "Play Preview"}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white transition hover:bg-indigo-500"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <div className="flex flex-1 gap-1">
              {safeBeats.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setActiveIndex(i);
                    setIsPlaying(false);
                  }}
                  title={`Beat ${b.beatNumber}: ${b.shotType}`}
                  className={`h-2 flex-1 rounded-full transition ${
                    i === activeIndex % Math.max(1, safeBeats.length)
                      ? "bg-indigo-500"
                      : "bg-white/15 hover:bg-white/30"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Pipeline Stages */}
        <div className="rounded-xl border border-white/10 bg-[#151B2E]/90 p-3">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-200">Studio Pipeline</span>
            <span className="text-slate-400">Est. ~12s ({engine})</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {STAGES.map((stage) => {
              const sIdx = stageOrder.indexOf(stage.id);
              const isDone = currentStageIdx > sIdx || pipelineStage === "done";
              const isActive = pipelineStage === stage.id;
              return (
                <div
                  key={stage.id}
                  className={`rounded-lg border px-2 py-1.5 text-center text-[10px] font-medium transition ${
                    isDone
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : isActive
                        ? "border-indigo-500 bg-indigo-500/20 text-indigo-200 animate-pulse"
                        : "border-white/10 bg-[#0A0D18] text-slate-400"
                  }`}
                >
                  {isDone && <CheckCircle2 className="mx-auto mb-0.5 h-3 w-3" />}
                  {stage.label}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Action Controls */}
      <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={onRunPipeline}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-950/50 transition hover:from-indigo-500 hover:to-violet-500"
        >
          <Sparkles className="h-4 w-4" />
          Run Pipeline Simulation
        </button>

        <button
          type="button"
          onClick={onExportSpec}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#151B2E] py-2 text-xs font-medium text-slate-200 transition hover:border-indigo-500/50 hover:text-white"
        >
          <Download className="h-3.5 w-3.5" />
          Export Beat Sheet & Edit Spec (.json)
        </button>
      </div>
    </aside>
  );
}
