"use client";

import React from "react";
import { BookmarkPlus, CheckCircle2, Clock, FolderKanban, ThumbsDown, ThumbsUp } from "lucide-react";
import type { StudioProject } from "@/types/studio";

interface ProjectsQueueTabProps {
  projects: StudioProject[];
  onLoadProject: (project: StudioProject) => void;
  onRateProject: (id: string, rating: "approved" | "needs-tweak" | null, saveAsSkill?: boolean) => void;
}

export function ProjectsQueueTab({ projects, onLoadProject, onRateProject }: ProjectsQueueTabProps) {
  const { tr } = useLanguage();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <FolderKanban className="h-4 w-4 text-indigo-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">{tr("Projects & Render Queue")} </h2>
            <p className="text-[11px] text-slate-400">
              {tr("Local snapshots · Tracks and imported media are stored on this device.")}{" "}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300">
          {projects.length} {tr("Projects")}{" "}
        </span>
      </div>

      <div className="space-y-3">
        {projects.map((proj) => (
          <div
            key={proj.id}
            className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4 transition hover:border-indigo-500/40"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-white">{proj.title}</h3>
                  {proj.id === "proj-starter-01" && (
                    <span className="text-xs text-slate-400">{tr("Sample")}</span>
                  )}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      proj.status === "Approved"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : proj.status === "Needs Tweak"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-indigo-500/15 text-indigo-300"
                    }`}
                  >
                    {tr(proj.status)}
                  </span>
                  {proj.savedAsSkill && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-medium text-violet-200">
                      <CheckCircle2 className="h-3 w-3" />
                      {tr("Bookmarked")}{" "}
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-400">{proj.prompt}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  <span>{proj.aspectRatio}</span>
                  <span>•</span>
                  <span>
                    {proj.durationSec}s @ {proj.resolution}
                  </span>
                  <span>•</span>
                  <span>
                    {proj.beats.length} {tr("beats")}
                  </span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(proj.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onLoadProject(proj)}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
                >
                  {tr("Open in Studio")}{" "}
                </button>
                <button
                  type="button"
                  onClick={() => onRateProject(proj.id, "approved")}
                  title={tr("Approve")}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    proj.rating === "approved"
                      ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                      : "border-white/10 bg-[#0F1424] text-slate-300 hover:text-white"
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  {tr("Approve")}{" "}
                </button>
                <button
                  type="button"
                  onClick={() => onRateProject(proj.id, "needs-tweak")}
                  title={tr("Needs Tweak")}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    proj.rating === "needs-tweak"
                      ? "border-amber-500/50 bg-amber-500/20 text-amber-200"
                      : "border-white/10 bg-[#0F1424] text-slate-300 hover:text-white"
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRateProject(proj.id, proj.rating, !proj.savedAsSkill)}
                  className="inline-flex items-center gap-1 rounded-lg border border-violet-500/30 bg-violet-500/15 px-2.5 py-1.5 text-xs font-medium text-violet-200 transition hover:bg-violet-500/25"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  {proj.savedAsSkill ? tr("Remove bookmark") : tr("Bookmark")}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useLanguage } from "./language";
