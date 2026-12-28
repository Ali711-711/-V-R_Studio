"use client";

import React from "react";
import { Activity, Camera, Copy, Film, Music, Palette, Scissors, Type } from "lucide-react";
import type { ReferenceAnalysis, ReferenceMedia } from "@/types/studio";

interface ReferenceAnalyzerTabProps {
  analysis: ReferenceAnalysis;
  media: ReferenceMedia | null;
  onChoose: () => void;
  onApplyToCreate: (analysis: ReferenceAnalysis | ReferenceMedia) => void;
  onNotify: (msg: string) => void;
}

export function ReferenceAnalyzerTab({
  analysis,
  media,
  onChoose,
  onApplyToCreate,
  onNotify,
}: ReferenceAnalyzerTabProps) {
  const copyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      onNotify(`Copied swatch ${hex}`);
    } catch {
      onNotify(`Copy this color manually: ${hex}`);
    }
  };

  if (media)
    return (
      <section className="card space-y-4 text-sm">
        <h3>
          <Film />
          {media.filename}
        </h3>
        <video controls src={media.src} className="max-h-80 w-full rounded-lg bg-black" />
        <p>
          {media.width} × {media.height} · {media.durationSec.toFixed(2)}s · Closest canvas{" "}
          {media.aspectRatio}
        </p>
        <p className="text-slate-400">
          Browser metadata only. Scene cuts, tempo, color and motion analysis are planned for Phase 2.
        </p>
        <button className="action" onClick={() => onApplyToCreate(media)}>
          Apply canvas and {Math.max(4, Math.min(60, Math.round(media.durationSec)))}s duration
        </button>
      </section>
    );

  return (
    <div className="space-y-5">
      <section className="card row wrap">
        <h3>Reference Analyzer</h3>
        <button className="sub-action" onClick={onChoose}>
          Add video in Create Studio
        </button>
        <p className="text-sm text-slate-400">
          Sample report below. Upload a video to inspect its dimensions and duration.
        </p>
      </section>
      {/* Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#151B2E]/90 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Film className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-white">{analysis.filename}</h2>
            <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
              Example
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Sample style • {analysis.durationSec}s @ {analysis.fps}fps • {analysis.aspectRatio}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onApplyToCreate(analysis)}
          className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:from-indigo-500 hover:to-violet-500"
        >
          Apply sample size and duration
        </button>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 @[640px]:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#151B2E]/90 p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Scissors className="h-3.5 w-3.5 text-indigo-400" />
            Detected Cuts
          </div>
          <p className="mt-1.5 text-2xl font-bold text-white">{analysis.cutCount}</p>
          <p className="text-[11px] text-slate-400">Avg {analysis.avgCutLengthSec}s / shot</p>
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
          <p className="mt-1.5 text-2xl font-bold text-white">{analysis.cameraProfile.length}</p>
          <p className="text-[11px] text-slate-400">Primary motion rigs</p>
        </div>
      </div>

      {/* Color Palette & Signature Moves */}
      <div className="grid grid-cols-1 gap-4 @[680px]:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Palette className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">Extracted Color Palette</h3>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(54px,1fr))] gap-2">
            {analysis.palette.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => copyHex(hex)}
                className="group relative flex flex-col items-center rounded-xl border border-white/10 bg-[#0F1424] p-1 transition hover:border-indigo-500/50"
              >
                <span
                  className="h-10 w-full rounded-lg border border-white/10"
                  style={{ backgroundColor: hex }}
                />
                <span className="my-1 whitespace-nowrap font-mono text-[10px] text-slate-300">
                  {hex}
                  <Copy className="absolute top-4 left-1/2 size-5 -translate-x-1/2 rounded bg-black/70 p-1 text-white opacity-0 transition group-hover:opacity-100" />
                </span>
              </button>
            ))}
          </div>

          <div className="mt-4 border-t border-white/10 pt-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Type className="h-4 w-4 text-violet-400" />
              <h4 className="text-xs font-semibold text-white">Typography & Motion-Graphics Cues</h4>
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
          <h3 className="mb-3 text-sm font-semibold text-white">Signature Edit Moves (Beat Anatomy)</h3>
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
