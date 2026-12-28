"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
  XCircle,
} from "lucide-react";
import type { LocalSkillEntry, SkillPack, SystemDependency } from "@/types/studio";

interface SkillsEvolutionLabTabProps {
  localSkills: LocalSkillEntry[];
  platform: string;
  healthStatus: string;
  skillStatus: string;
  rescanSkills: () => void;
  toggling: boolean;
  onToggleSkill: (id: string, enabled: boolean) => void;
  dependencies: SystemDependency[];
  onRefreshHealth: () => void;
  skillPacks: SkillPack[];
  onImportExternalSkill: (name: string, urlOrSnippet: string) => void;
  onNotify: (msg: string) => void;
}

export function SkillsEvolutionLabTab({
  localSkills,
  platform,
  healthStatus,
  skillStatus,
  rescanSkills,
  toggling,
  onToggleSkill,
  dependencies,
  onRefreshHealth,
  skillPacks,
  onImportExternalSkill,
  onNotify,
}: SkillsEvolutionLabTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showImporter, setShowImporter] = useState(false);
  const [importName, setImportName] = useState("");
  const [importSource, setImportSource] = useState("");

  const filteredSkills = localSkills.filter((skill) => {
    const matchesSearch =
      skill.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      skill.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat = categoryFilter === "all" || skill.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  const enabledCount = localSkills.filter((s) => s.enabled).length;
  const readyDeps = dependencies.filter((d) => d.installed).length;

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      onNotify(`Copied install command: ${cmd}`);
    } catch {
      onNotify(`Clipboard unavailable. Select and copy: ${cmd}`);
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importName.trim() || !importSource.trim()) return;
    onImportExternalSkill(importName.trim(), importSource.trim());
    setImportName("");
    setImportSource("");
    setShowImporter(false);
  };

  return (
    <div className="space-y-6">
      {/* Maturity Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-[#151B2E] via-[#181D36] to-[#1D1738] p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              Local workspace
            </span>
          </div>
          <h2 className="mt-1 text-lg font-bold text-white">Skills & Evolution Lab</h2>
          <p className="mt-0.5 text-xs text-slate-300">
            {enabledCount} of {localSkills.length} local skills active • {skillPacks.length} starter and
            session packs • {readyDeps}/{dependencies.length} system tools ready
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowImporter((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
        >
          <Download className="h-3.5 w-3.5" />
          Add session pack
        </button>
      </div>

      {showImporter && (
        <form
          onSubmit={handleImportSubmit}
          className="rounded-2xl border border-violet-500/40 bg-[#151B2E] p-4 space-y-3"
        >
          <h3 className="text-sm font-semibold text-white">
            Bookmark a snippet or link for this session
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={importName}
              onChange={(e) => setImportName(e.target.value)}
              placeholder="Skill Pack Name (e.g. GSAP Elastic Text)"
              className="rounded-lg border border-white/10 bg-[#0A0D18] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="text"
              required
              value={importSource}
              onChange={(e) => setImportSource(e.target.value)}
              placeholder="URL or CSS/Prompt snippet..."
              className="rounded-lg border border-white/10 bg-[#0A0D18] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImporter(false)}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Add to session
            </button>
          </div>
        </form>
      )}

      {/* Imported Local Skills & Agents Bridge */}
      <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Local Skills & Agents Bridge</h3>
              <p className="text-[11px] text-slate-400">
                Read-only metadata from local Agents, Codex and Gemini skill folders.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button className="text-btn" disabled={toggling} onClick={rescanSkills}>
              <RefreshCw />
              Rescan skills
            </button>
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter local skills..."
                className="rounded-lg border border-white/10 bg-[#0A0D18] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter local skill category"
              className="rounded-lg border border-white/10 bg-[#0A0D18] px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Categories ({localSkills.length})</option>
              <option value="video-motion">Video & Motion</option>
              <option value="image-design">Image & Design</option>
              <option value="copy-creative">Copy & Creative</option>
              <option value="engineering">Engineering & QA</option>
              <option value="growth-strategy">Growth & Strategy</option>
            </select>
          </div>
        </div>

        <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
          {(!filteredSkills.length || skillStatus) && (
            <p className="text-xs text-slate-400">
              {skillStatus ||
                (localSkills.length
                  ? "No skills match this filter."
                  : "No local skills found on this server.")}
            </p>
          )}
          {filteredSkills.map((skill) => (
            <div
              key={skill.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0F1424] px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-white">{skill.name}</span>
                  <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400">
                    {skill.category}
                  </span>
                  {skill.version && <span className="text-[10px] text-slate-500">v{skill.version}</span>}
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-400">{skill.description}</p>
              </div>

              <button
                type="button"
                role="switch"
                disabled={toggling || !!skillStatus}
                aria-label={skill.name}
                aria-checked={skill.enabled}
                onClick={() => onToggleSkill(skill.id, !skill.enabled)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                  skill.enabled ? "bg-indigo-600" : "bg-slate-700"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                    skill.enabled ? "translate-x-4.5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </div>
      {/* System Health & Setup Checklist */}
      <div id="setup" className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Wrench className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">System Health & Setup Checklist</h3>
          </div>
          <button
            type="button"
            disabled={healthStatus.startsWith("Scanning")}
            onClick={onRefreshHealth}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0F1424] px-3 py-1.5 text-xs text-slate-200 transition hover:border-indigo-500/50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Re-scan Tools
          </button>
        </div>

        <p className="mb-3 text-xs text-slate-400">
          {healthStatus ||
            `Detected on the studio server (${platform}). Commands are for Windows PowerShell.`}
        </p>
        <div className="grid grid-cols-1 gap-2.5">
          {dependencies.map((dep) => (
            <div
              key={dep.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0F1424] p-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {dep.installed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-amber-400" />
                  )}
                  <span className="text-xs font-semibold text-white">{dep.name}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      dep.installed
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {dep.installed
                      ? dep.version?.split(" ")[0] === "ffmpeg" || dep.version?.startsWith("ffprobe")
                        ? dep.version.split(" ")[2]
                        : dep.version || "Ready"
                      : dep.id === "comfyui"
                        ? "Offline"
                        : "Missing"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{dep.requiredFor}</p>
                {!dep.installed && (
                  <code className="block select-all text-xs text-indigo-200">{dep.installCommand}</code>
                )}
              </div>

              {!dep.installed && (
                <button
                  type="button"
                  onClick={() => copyCommand(dep.installCommand)}
                  title={dep.installCommand}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 font-mono text-[10px] text-amber-200 transition hover:bg-amber-500/20"
                >
                  <Copy className="h-3 w-3" />
                  Copy Install
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Learned V&R Skill Packs */}
      <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Cpu className="h-4 w-4 text-violet-400" />
          <h3 className="text-sm font-semibold text-white">Starter & session packs · example scores</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 @[620px]:grid-cols-2">
          {skillPacks.map((pack) => (
            <div key={pack.id} className="rounded-xl border border-white/10 bg-[#0F1424] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">{pack.name}</span>
                <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                  Lv.{pack.level} • {pack.score}%
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{pack.description}</p>
              <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>{pack.sourceLayer}</span>
                <span>{pack.itemsCount} recipes</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
