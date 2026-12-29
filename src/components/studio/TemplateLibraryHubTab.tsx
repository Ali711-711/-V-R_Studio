"use client";

import React, { useState } from "react";
import { Boxes, Camera, Sparkles } from "lucide-react";
import type { CameraMoveSpec, MotionTemplate } from "@/types/studio";

interface TemplateLibraryHubTabProps {
  templates: MotionTemplate[];
  cameraDictionary: CameraMoveSpec[];
  onApplyTemplate: (tpl: MotionTemplate) => void;
  onApplyCamera: (cam: CameraMoveSpec) => void;
}

export function TemplateLibraryHubTab({
  templates,
  cameraDictionary,
  onApplyTemplate,
  onApplyCamera,
}: TemplateLibraryHubTabProps) {
  const { tr } = useLanguage();

  const [filter, setFilter] = useState<string>("All");
  const categories = [
    "All",
    "Kinetic Type",
    "HUD & Callouts",
    "Camera Rig",
    "Transitions",
    "Product Reveal",
  ];

  const visibleTemplates = filter === "All" ? templates : templates.filter((t) => t.category === filter);

  return (
    <div className="space-y-6">
      {/* Motion Templates */}
      <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">
              {tr("Motion Graphics & Remotion Template Hub")}
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  filter === cat
                    ? "bg-indigo-600 text-white"
                    : "border border-white/10 bg-[#0F1424] text-slate-300 hover:text-white"
                }`}
              >
                {tr(cat)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 @[590px]:grid-cols-2">
          {visibleTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0F1424] p-4"
            >
              <div>
                <div className="flex flex-wrap gap-y-2 items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-white">{tr(tpl.name)}</h3>
                  <span className="rounded bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                    {tr("Remotion")}{" "}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">{tr(tpl.description)}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-400">
                  <span className="rounded bg-white/5 px-1.5 py-0.5">{tpl.durationSec}s</span>
                  <span className="rounded bg-white/5 px-1.5 py-0.5">
                    {tr("origin:")} {tpl.transformOrigin}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onApplyTemplate(tpl)}
                className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 py-1.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/20"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {["tpl-orbit-rig", "tpl-whip-zoom-cut"].includes(tpl.id)
                  ? tr("Apply to V1 shot")
                  : tr("Add to V3")}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Camera Dictionary */}
      <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Camera className="h-4 w-4 text-violet-400" />
          <h2 className="text-sm font-semibold text-white">
            {tr("Higgsfield-Style Camera Control Dictionary")}{" "}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 @[590px]:grid-cols-2">
          {cameraDictionary.map((cam) => (
            <div key={cam.id} className="rounded-xl border border-white/10 bg-[#0F1424] p-3.5">
              <div className="flex flex-wrap gap-y-2 items-center justify-between">
                <span className="text-xs font-semibold text-white">{tr(cam.name)}</span>
                <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-200">
                  {tr(cam.precisionLevel)}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">{tr(cam.promptToken)}</p>
              <div className="mt-3 flex flex-wrap gap-y-2 items-center justify-between">
                <span className="font-mono text-[10px] text-slate-500">{cam.easingCurve}</span>
                <button
                  type="button"
                  onClick={() => onApplyCamera(cam)}
                  className="rounded-lg bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-indigo-600 hover:text-white"
                >
                  {tr("Apply to V1 shot")}{" "}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useLanguage } from "./language";
