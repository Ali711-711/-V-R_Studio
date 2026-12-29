"use client";

import { GoogleModels } from "./GoogleModels";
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

import type { Knowledge, StylePack } from "@/types/studio";
interface SkillsEvolutionLabTabProps {
  knowledge: Knowledge | null;
  applyStyle: (pack: StylePack) => void;
  openAnalyzer: () => void;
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
  refreshPacks: () => Promise<void>;
  usePack: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function SkillsEvolutionLabTab({
  knowledge,
  applyStyle,
  openAnalyzer,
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
  refreshPacks,
  usePack,
  onNotify,
}: SkillsEvolutionLabTabProps) {
  const { tr } = useLanguage();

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

  const [reading, setReading] = useState(false);
  const [issue, setIssue] = useState("");
  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReading(true);
    setIssue("");
    try {
      const res = await fetch("/api/skills/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: importName, source: importSource }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      await refreshPacks();
      setImportName("");
      setImportSource("");
      setShowImporter(false);
      onNotify("Saved " + data.pack.name + " to the local knowledge store.");
    } catch (e) {
      setIssue(e instanceof Error ? e.message : "Unable to read source.");
    } finally {
      setReading(false);
    }
  };
  return (
    <div className="space-y-6">
      {/* Maturity Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-[#151B2E] via-[#181D36] to-[#1D1738] p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              {tr("Local workspace")}{" "}
            </span>
          </div>
          <h2 className="mt-1 text-lg font-bold text-white">{tr("Skills & Evolution Lab")}</h2>
          <p className="mt-0.5 text-xs text-slate-300">
            {enabledCount} {tr("of")} {localSkills.length} {tr("local skills active •")}{" "}
            {knowledge?.external?.length ?? 0} {tr("imported packs •")} {readyDeps}/{dependencies.length}{" "}
            {tr("system tools ready")}{" "}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowImporter((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
        >
          <Download className="h-3.5 w-3.5" />
          {tr("Import skill pack")}{" "}
        </button>
      </div>

      <GoogleModels />
      {showImporter && (
        <form className="director card" onSubmit={handleImportSubmit}>
          <h3>
            <Download />
            {tr("External skill importer")}{" "}
          </h3>
          <fieldset disabled={reading}>
            <label>
              {tr("Skill pack name")}{" "}
              <input
                required
                maxLength={80}
                value={importName}
                onChange={(e) => setImportName(e.target.value)}
                placeholder={tr("Orbit launch")}
              />
            </label>
            <label>
              {tr("Guide, snippet or public HTTPS link")}{" "}
              <textarea
                required
                rows={4}
                maxLength={50000}
                value={importSource}
                onChange={(e) => setImportSource(e.target.value)}
                placeholder={tr("Paste a GitHub repo, documentation URL, easing curve or camera guide…")}
              />
            </label>
            <p>
              {tr(
                "Reads the public README, document or pasted text. Only recognized settings and source attribution are saved. No scripts run. Reusing a name updates that pack.",
              )}{" "}
            </p>
            <div className="buttons">
              <button type="button" className="sub-action" onClick={() => setShowImporter(false)}>
                {tr("Cancel")}{" "}
              </button>
              <button className="action" type="submit">
                {reading ? tr("Reading source…") : tr("Parse & save pack")}
              </button>
            </div>
          </fieldset>
          {issue && <div role="alert">{issue}</div>}
        </form>
      )}
      {knowledge?.external?.map((pack) => (
        <section key={pack.id} className="card director">
          <div className="row wrap">
            <h3>
              <Sparkles />
              {pack.name}
            </h3>
            <button className="text-btn" onClick={() => usePack(pack.id)}>
              {tr("Use in Director")}{" "}
            </button>
          </div>
          <p>
            {pack.source} · {new Date(pack.savedAt).toLocaleDateString()}
          </p>
          <div className="pack-tokens">
            {[
              ...pack.tools,
              ...pack.cameras,
              ...pack.transitions,
              ...pack.lighting,
              ...pack.curves,
              ...pack.graphics,
              ...pack.durations.map((d) => d + "s"),
            ].map((v, i) => (
              <span key={i}>{v}</span>
            ))}
          </div>
        </section>
      ))}
      {knowledge && (
        <section className="card space-y-4">
          <div className="row wrap">
            <h3>
              <Sparkles />
              {tr("Level")} {knowledge.level} · {knowledge.confidence}
              {tr("% confidence")}{" "}
            </h3>
            <span className="text-xs text-slate-300">
              {knowledge.reviewed} {tr("reviewed ·")} {knowledge.edits} {tr("prompt edits")}{" "}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <span
                key={n}
                className={`h-1.5 rounded-full ${n <= knowledge.level ? "bg-indigo-400" : "bg-white/10"}`}
              />
            ))}
          </div>
          <p className="text-xs text-slate-400">
            {knowledge.points} {tr("points ·")}{" "}
            {knowledge.level === 5
              ? tr("Highest level")
              : `${tr("Next level at")} ${[1, 4, 8, 14][knowledge.level - 1]}`}{" "}
            {tr("· Approval +2, bookmark +1, needs tweak −2.")}{" "}
          </p>
          {knowledge.preferred && (
            <p className="text-sm text-indigo-200">
              {tr("Preferred ·")}{" "}
              {knowledge.cameras.find((c) => c.id === knowledge.preferred?.cameraId)?.name} ·{" "}
              {knowledge.preferred.transition} {knowledge.preferred.mood}
            </p>
          )}
          <div className="row wrap">
            <h3>
              {tr("Saved Style DNA")} <span>{knowledge.styles.length}</span>
            </h3>
            <button className="text-btn" onClick={openAnalyzer}>
              {tr("Open analyzer")}{" "}
            </button>
          </div>
          {!knowledge.styles.length && (
            <p className="text-sm text-slate-400">
              {tr("Extract a reference and save its style to reuse it here.")}{" "}
            </p>
          )}
          {knowledge.styles.map((pack) => (
            <div key={pack.id} className="rounded-xl bg-[#0b1020] p-4 space-y-3">
              <div className="row wrap">
                <strong>{tr(pack.name)}</strong>
                <span className="text-xs text-slate-300">
                  {pack.confidence}
                  {tr("% confidence")}
                </span>
              </div>
              <div className="flex gap-1">
                {pack.dna.palette.map((color) => (
                  <div
                    key={color}
                    className="h-6 flex-1 rounded border border-white/10"
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                ))}
              </div>
              <div className="row wrap">
                <span className="text-xs text-slate-300">
                  {pack.dna.shots.length} {tr("shots ·")} {pack.dna.lighting}{" "}
                  {pack.dna.bpm && `· ${pack.dna.bpm} BPM`}
                </span>
                <button className="sub-action" onClick={() => applyStyle(pack)}>
                  {tr("Apply to Create Studio")}{" "}
                </button>
              </div>
              <details className="text-xs text-slate-400">
                <summary className="cursor-pointer">{tr("Signature cues")}</summary>
                {pack.dna.signatureMoves.map((move) => (
                  <p key={move} className="mt-2">
                    {move}
                  </p>
                ))}
              </details>
            </div>
          ))}
          <details className="text-xs text-slate-300">
            <summary className="cursor-pointer">
              {knowledge.motion.length} {tr("motion skills ·")} {knowledge.cameras.length}{" "}
              {tr("camera moves ·")} {knowledge.recipes.length} {tr("editing recipes")}{" "}
            </summary>
            <p className="my-3">
              {tr(
                "Find motion skills and camera moves in Template & Library Hub. Copy a video filter below for FFmpeg.",
              )}{" "}
            </p>
            {knowledge.recipes.map((recipe) => (
              <button
                key={recipe.id}
                className="block text-left my-3"
                onClick={() => copyCommand(recipe.filter)}
              >
                <Copy className="inline size-3" /> {recipe.name}
                <code className="block text-indigo-300">{recipe.filter}</code>
              </button>
            ))}
          </details>
        </section>
      )}
      {/* Imported Local Skills & Agents Bridge */}
      <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">{tr("Local Skills & Agents Bridge")}</h3>
              <p className="text-[11px] text-slate-400">
                {tr("Read-only metadata from local Agents, Codex and Gemini skill folders.")}{" "}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button className="text-btn" disabled={toggling} onClick={rescanSkills}>
              <RefreshCw />
              {tr("Rescan skills")}{" "}
            </button>
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr("Filter local skills...")}
                className="rounded-lg border border-white/10 bg-[#0A0D18] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label={tr("Filter local skill category")}
              className="rounded-lg border border-white/10 bg-[#0A0D18] px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">
                {tr("All Categories (")}
                {localSkills.length})
              </option>
              <option value="video-motion">{tr("Video & Motion")}</option>
              <option value="image-design">{tr("Image & Design")}</option>
              <option value="copy-creative">{tr("Copy & Creative")}</option>
              <option value="engineering">{tr("Engineering & QA")}</option>
              <option value="growth-strategy">{tr("Growth & Strategy")}</option>
            </select>
          </div>
        </div>

        <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
          {(!filteredSkills.length || skillStatus) && (
            <p className="text-xs text-slate-400">
              {tr(
                skillStatus ||
                  (localSkills.length
                    ? "No skills match this filter."
                    : "No local skills found on this server."),
              )}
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
            <h3 className="text-sm font-semibold text-white">{tr("System Health & Setup Checklist")}</h3>
          </div>
          <button
            type="button"
            disabled={healthStatus.startsWith("Scanning")}
            onClick={onRefreshHealth}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0F1424] px-3 py-1.5 text-xs text-slate-200 transition hover:border-indigo-500/50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tr("Re-scan Tools")}{" "}
          </button>
        </div>

        <p className="mb-3 text-xs text-slate-400">
          {tr(healthStatus) ||
            `${tr("Detected on the studio server")} (${platform}). ${tr("Commands are for Windows PowerShell.")}`}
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
                  <span className="text-xs font-semibold text-white">{tr(dep.name)}</span>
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
                        : dep.version || tr("Ready")
                      : dep.id === "comfyui"
                        ? tr("Offline")
                        : tr("Missing")}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{tr(dep.requiredFor)}</p>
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
                  {tr("Copy Install")}{" "}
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
          <h3 className="text-sm font-semibold text-white">{tr("Starter packs · example scores")}</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 @[620px]:grid-cols-2">
          {skillPacks.map((pack) => (
            <div key={pack.id} className="rounded-xl border border-white/10 bg-[#0F1424] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">{tr(pack.name)}</span>
                <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                  {tr("Lv.")}
                  {pack.level} • {pack.score}%
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{tr(pack.description)}</p>
              <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>{tr(pack.sourceLayer)}</span>
                <span>
                  {pack.itemsCount} {tr("recipes")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useLanguage } from "./language";
