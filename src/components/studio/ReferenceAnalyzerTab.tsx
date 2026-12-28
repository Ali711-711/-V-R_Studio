"use client";

import React from "react";
import { Activity, Camera, Copy, Film, Music, Palette, Scissors, Type } from "lucide-react";
import type { ReferenceAnalysis } from "@/types/studio";

interface ReferenceAnalyzerTabProps {
  analysis: ReferenceAnalysis;
  onApplyToCreate: (analysis: ReferenceAnalysis) => void;
  onNotify: (msg: string) => void;
}

export function ReferenceAnalyzerTab({
  analysis,
  onApplyToCreate,
  onNotify,
}: ReferenceAnalyzerTabProps) {
  const copyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex);
    onNotify(`Copied swatch ${hex}`);
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#151B2E]/90 p-5">
        <div>
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-white">
              {analysis.filename}
            </h2>
            <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
              {analysis.mode === "ffprobe-real"
                ? "FFprobe Verified"
                : "Metadata Preview (FFmpeg optional)"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Extracted Style DNA • {analysis.durationSec}s @ {analysis.fps}fps •{" "}
            {analysis.aspectRatio}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onApplyToCreate(analysis)}
          className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:from-indigo-500 hover:to-violet-500"
        >
          Use This Style DNA in Create Studio
        </button>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#151B2E]/90 p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Scissors className="h-3.5 w-3.5 text-indigo-400" />
            Detected Cuts
          </div>
          <p className="mt-1.5 text-2xl font-bold text-white">{analysis.cutCount}</p>
          <p className="text-[11px] text-slate-400">
            Avg {analysis.avgCutLengthSec}s / shot
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#151B2E]/90 p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Music className="h-3.5 w-3.5 text-violet-400" />
            Pacing Rhythm
          </div>
          <p className="mt-1.5 text-2xl font-bold text-white">{analysis.bpm} BPM</p>
          <p className="text-[11px] text-slate-400">{analysis.audioEnergy}</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#151B2E]/90 p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            Frame Rate
          </div>
          <p className="mt-1.5 text-2xl font-bold text-white">{analysis.fps} fps</p>
          <p className="text-[11px] text-slate-400">{analysis.aspectRatio} Canvas</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#151B2E]/90 p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Camera className="h-3.5 w-3.5 text-sky-400" />
            Camera Moves
          </div>
          <p className="mt-1.5 text-2xl font-bold text-white">
            {analysis.cameraProfile.length}
          </p>
          <p className="text-[11px] text-slate-400">Primary motion rigs</p>
        </div>
      </div>

      {/* Color Palette & Signature Moves */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
          <div className="mb-3 flex items-center gap-2">
            <Palette className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">Extracted Color Palette</h3>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {analysis.palette.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => copyHex(hex)}
                className="group flex flex-col items-center rounded-xl border border-white/10 bg-[#0F1424] p-2 transition hover:border-indigo-500/50"
              >
                <span
                  className="h-10 w-full rounded-lg border border-white/10"
                  style={{ backgroundColor: hex }}
                />
                <span className="mt-1.5 flex items-center gap-1 font-mono text-[10px] text-slate-300">
                  {hex}
                  <Copy className="h-2.5 w-2.5 opacity-0 transition group-hover:opacity-100" />
                </span>
              </button>
            ))}
          </div>

          <div className="mt-4 border-t border-white/10 pt-3">
            <div className="mb-2 flex items-center gap-2">
              <Type className="h-4 w-4 text-violet-400" />
              <h4 className="text-xs font-semibold text-white">
                Typography & Motion-Graphics Cues
              </h4>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {analysis.typographyCues.map((cue) => (
                <span
                  key={cue}
                  className="rounded-lg border border-white/10 bg-[#0F1424] px-2.5 py-1 text-xs text-slate-300"
                >
                  {cue}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
          <h3 className="mb-3 text-sm font-semibold text-white">
            Signature Edit Moves (Beat Anatomy)
          </h3>
          <ul className="space-y-2">
            {analysis.signatureMoves.map((move, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#0F1424] p-3 text-xs text-slate-200"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-[11px] font-bold text-indigo-300">
                  {i + 1}
                </span>
                <span>{move}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
