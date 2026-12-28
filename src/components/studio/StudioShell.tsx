"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Boxes,
  Clapperboard,
  FolderKanban,
  ScanSearch,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  CAMERA_DICTIONARY,
  INITIAL_PROJECTS,
  INITIAL_REFERENCE_ANALYSES,
  INITIAL_SKILL_PACKS,
  MOTION_TEMPLATES,
} from "@/lib/knowledge/seed-data";
import type {
  AspectRatio,
  BeatSpec,
  CameraMoveSpec,
  EngineId,
  LocalSkillEntry,
  MotionTemplate,
  PipelineStage,
  ReferenceAnalysis,
  Resolution,
  SkillPack,
  StudioProject,
  StudioTab,
  SystemDependency,
} from "@/types/studio";
import { CreateStudioTab } from "./CreateStudioTab";
import { ReferenceAnalyzerTab } from "./ReferenceAnalyzerTab";
import { SkillsEvolutionLabTab } from "./SkillsEvolutionLabTab";
import { TemplateLibraryHubTab } from "./TemplateLibraryHubTab";
import { ProjectsQueueTab } from "./ProjectsQueueTab";
import { MasterPreviewPanel } from "./MasterPreviewPanel";

const NAV_ITEMS: Array<{ id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "create", label: "Create Studio", icon: Clapperboard },
  { id: "analyzer", label: "Reference Analyzer", icon: ScanSearch },
  { id: "skills", label: "Skills & Evolution Lab", icon: Sparkles },
  { id: "templates", label: "Template & Library Hub", icon: Boxes },
  { id: "projects", label: "Projects & Render Queue", icon: FolderKanban },
];

export function StudioShell() {
  const [activeTab, setActiveTab] = useState<StudioTab>("create");

  // Left Rail Project Controls
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("9:16");
  const [durationSec, setDurationSec] = useState<number>(15);
  const [resolution, setResolution] = useState<Resolution>("1080p");
  const [engine, setEngine] = useState<EngineId>("remotion-local");
  const [autoEnhance, setAutoEnhance] = useState<boolean>(true);

  // Studio State
  const [ideaPrompt, setIdeaPrompt] = useState<string>(INITIAL_PROJECTS[0].prompt);
  const [selectedCameraId, setSelectedCameraId] = useState<string>(CAMERA_DICTIONARY[0].id);
  const [beats, setBeats] = useState<BeatSpec[]>(INITIAL_PROJECTS[0].beats);
  const [referenceName, setReferenceName] = useState<string | null>(null);
  const [activeReference, setActiveReference] = useState<ReferenceAnalysis>(
    INITIAL_REFERENCE_ANALYSES[0]
  );

  // Server-backed State
  const [localSkills, setLocalSkills] = useState<LocalSkillEntry[]>([]);
  const [dependencies, setDependencies] = useState<SystemDependency[]>([]);
  const [projects, setProjects] = useState<StudioProject[]>(INITIAL_PROJECTS);
  const [skillPacks, setSkillPacks] = useState<SkillPack[]>(INITIAL_SKILL_PACKS);

  // Preview & Toast State
  const [pipelineStage, setPipelineStage] = useState<PipelineStage>("idle");
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/system/health");
      if (res.ok) {
        const data = await res.json();
        setDependencies(data.dependencies || []);
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    fetch("/api/skills/local")
      .then((r) => r.json())
      .then((d) => setLocalSkills(d.skills || []))
      .catch(() => {});

    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.projects) && d.projects.length > 0) {
          setProjects(d.projects);
        }
      })
      .catch(() => {});

    fetchHealth();
  }, [fetchHealth]);

  const handleToggleSkill = async (id: string, enabled: boolean) => {
    setLocalSkills((prev) =>
      prev.map((s) => (s.id === id ? { ...s, enabled } : s))
    );
    try {
      const res = await fetch("/api/skills/local", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, enabled }),
      });
      if (res.ok) {
        const data = await res.json();
        setLocalSkills(data.skills || []);
        notify(`${enabled ? "Enabled" : "Disabled"} local skill.`);
      }
    } catch {
      notify("Could not persist skill toggle.");
    }
  };

  const handleReferenceUpload = (file: File) => {
    setReferenceName(file.name);
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const dur = Math.max(1, Math.round(video.duration || 15));
      const w = video.videoWidth || 1080;
      const h = video.videoHeight || 1920;
      const detectedAspect: AspectRatio =
        w === h ? "1:1" : w > h ? "16:9" : Math.abs(w / h - 0.8) < 0.08 ? "4:5" : "9:16";

      setActiveReference({
        ...INITIAL_REFERENCE_ANALYSES[0],
        id: `ref-${Date.now()}`,
        filename: file.name,
        durationSec: dur,
        aspectRatio: detectedAspect,
        analyzedAt: new Date().toISOString(),
        mode: "metadata-preview",
      });
      URL.revokeObjectURL(url);
      notify(`Loaded reference video: ${file.name} (${dur}s, ${detectedAspect})`);
    };
    video.src = url;
  };

  const handleSaveProject = async () => {
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: ideaPrompt.split(",")[0].slice(0, 42) || "Untitled Studio Cut",
          aspectRatio,
          durationSec,
          resolution,
          engine,
          prompt: ideaPrompt,
          referenceName,
          beats,
          status: "Ready to Render",
        }),
      });
      const data = await res.json();
      if (res.ok && data.projects) {
        setProjects(data.projects);
        notify("Saved project to local queue (/data/projects.json).");
      }
    } catch {
      notify("Failed to save project.");
    }
  };

  const handleRateProject = async (
    id: string,
    rating: "approved" | "needs-tweak",
    saveAsSkill = false
  ) => {
    try {
      const res = await fetch("/api/projects", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, rating, savedAsSkill: saveAsSkill }),
      });
      const data = await res.json();
      if (res.ok && data.projects) {
        setProjects(data.projects);
        notify(
          saveAsSkill
            ? "Saved project pattern into Feedback Memory!"
            : `Marked project as ${rating}.`
        );
      }
    } catch {
      notify("Failed to update rating.");
    }
  };

  const handleRunPipeline = () => {
    const order: PipelineStage[] = ["analyze", "plan", "design", "render", "done"];
    setPipelineStage("analyze");
    order.forEach((stage, i) => {
      setTimeout(() => {
        setPipelineStage(stage);
        if (stage === "done") {
          notify("Composition pipeline ready in Master Preview.");
        }
      }, (i + 1) * 550);
    });
  };

  const handleExportSpec = () => {
    const payload = {
      studio: "V&R Studio",
      exportedAt: new Date().toISOString(),
      settings: { aspectRatio, durationSec, resolution, engine, autoEnhance },
      prompt: ideaPrompt,
      referenceDNA: activeReference,
      beats,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vr-studio-spec-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Exported Edit Spec & Beat Sheet JSON.");
  };

  const handleApplyTemplate = (tpl: MotionTemplate) => {
    setIdeaPrompt((prev) => `${prev}, featuring ${tpl.name} (${tpl.engine})`);
    setActiveTab("create");
    notify(`Applied template: ${tpl.name}`);
  };

  const handleApplyCamera = (cam: CameraMoveSpec) => {
    setSelectedCameraId(cam.id);
    setActiveTab("create");
    notify(`Selected camera rig: ${cam.name}`);
  };

  const handleImportExternalSkill = (name: string, urlOrSnippet: string) => {
    const newPack: SkillPack = {
      id: `pack-ext-${Date.now()}`,
      name,
      level: 2,
      category: "motion",
      description: `Imported from ${urlOrSnippet}`,
      sourceLayer: "Layer 3: External Registry",
      itemsCount: 1,
      score: 80,
    };
    setSkillPacks((prev) => [newPack, ...prev]);
    notify(`Registered external skill pack: ${name}`);
  };

  const readyToolsCount = dependencies.filter((d) => d.installed).length;

  return (
    <div className="min-h-screen bg-[#0A0D18] text-slate-100">
      {/* Main 3-Column Studio Grid */}
      <div className="mx-auto grid min-h-screen max-w-[1680px] grid-cols-1 gap-4 p-3 lg:grid-cols-[270px_minmax(0,1fr)_340px] lg:p-4">
        {/* LEFT RAIL */}
        <aside className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0F1424]/95 p-4">
          <div className="space-y-5">
            {/* Brand */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-950/60">
                  <Zap className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h1 className="text-sm font-bold tracking-tight text-white">
                    V&amp;R Studio
                  </h1>
                  <span className="inline-block rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                    Lv.3 • Self-Evolving
                  </span>
                </div>
              </div>
            </div>

            {/* 5 Studio Tabs */}
            <nav className="space-y-1" aria-label="Studio Modes">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                      active
                        ? "bg-gradient-to-r from-indigo-600/90 to-violet-600/90 text-white shadow-md shadow-indigo-950/50"
                        : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Quick Project Controls */}
            <div className="space-y-3.5 border-t border-white/10 pt-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Aspect Ratio
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["9:16", "16:9", "1:1", "4:5"] as AspectRatio[]).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => setAspectRatio(ar)}
                      className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                        aspectRatio === ar
                          ? "border-indigo-500 bg-indigo-500/20 text-white"
                          : "border-white/10 bg-[#151B2E] text-slate-400 hover:text-white"
                      }`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Duration
                  </label>
                  <select
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    aria-label="Duration"
                    className="w-full rounded-lg border border-white/10 bg-[#151B2E] px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value={8}>8 sec</option>
                    <option value={15}>15 sec</option>
                    <option value={30}>30 sec</option>
                    <option value={45}>45 sec</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Resolution
                  </label>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value as Resolution)}
                    aria-label="Resolution"
                    className="w-full rounded-lg border border-white/10 bg-[#151B2E] px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="720p">720p HD</option>
                    <option value="1080p">1080p FHD</option>
                    <option value="4K">4K UHD</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Engine / Provider
                </label>
                <select
                  value={engine}
                  onChange={(e) => setEngine(e.target.value as EngineId)}
                  aria-label="Engine Provider"
                  className="w-full rounded-lg border border-white/10 bg-[#151B2E] px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="remotion-local">Remotion + FFmpeg (Local)</option>
                  <option value="veo-gemini">Google Veo 3.1 / Gemini</option>
                  <option value="runway-gen4">Runway Gen-4.5</option>
                  <option value="kling-4">Kling 4.0</option>
                  <option value="comfyui-local">ComfyUI (Local)</option>
                </select>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#151B2E] px-3 py-2">
                <span className="text-xs font-medium text-slate-200">
                  Auto-Enhance Skills
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoEnhance}
                  onClick={() => setAutoEnhance((v) => !v)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                    autoEnhance ? "bg-indigo-600" : "bg-slate-700"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                      autoEnhance ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* System Health Pill */}
          <button
            type="button"
            onClick={() => setActiveTab("skills")}
            className="mt-4 flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#151B2E] px-3 py-2.5 text-left transition hover:border-indigo-500/50"
          >
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              <div>
                <p className="text-xs font-semibold text-white">System Health</p>
                <p className="text-[10px] text-slate-400">
                  {dependencies.length > 0
                    ? `${readyToolsCount}/${dependencies.length} tools detected`
                    : "Scanning tools..."}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-medium text-indigo-300">Check</span>
          </button>
        </aside>

        {/* CENTER WORKSPACE */}
        <main className="min-w-0 rounded-2xl border border-white/10 bg-[#0F1424]/70 p-4 lg:p-5">
          {activeTab === "create" && (
            <CreateStudioTab
              aspectRatio={aspectRatio}
              durationSec={durationSec}
              engine={engine}
              autoEnhance={autoEnhance}
              ideaPrompt={ideaPrompt}
              setIdeaPrompt={setIdeaPrompt}
              selectedCameraId={selectedCameraId}
              setSelectedCameraId={setSelectedCameraId}
              beats={beats}
              setBeats={setBeats}
              referenceName={referenceName}
              onReferenceUpload={handleReferenceUpload}
              onExtractStyleDNA={() => setActiveTab("analyzer")}
              onSaveProject={handleSaveProject}
              cameraDictionary={CAMERA_DICTIONARY}
              activeReference={activeReference}
              onNotify={notify}
            />
          )}

          {activeTab === "analyzer" && (
            <ReferenceAnalyzerTab
              analysis={activeReference}
              onApplyToCreate={(ref) => {
                setAspectRatio(ref.aspectRatio);
                setDurationSec(ref.durationSec);
                setActiveTab("create");
                notify(`Applied ${ref.aspectRatio} / ${ref.durationSec}s DNA to Create Studio.`);
              }}
              onNotify={notify}
            />
          )}

          {activeTab === "skills" && (
            <SkillsEvolutionLabTab
              localSkills={localSkills}
              onToggleSkill={handleToggleSkill}
              dependencies={dependencies}
              onRefreshHealth={() => {
                fetchHealth();
                notify("Re-scanning local system tools...");
              }}
              skillPacks={skillPacks}
              onImportExternalSkill={handleImportExternalSkill}
              onNotify={notify}
            />
          )}

          {activeTab === "templates" && (
            <TemplateLibraryHubTab
              templates={MOTION_TEMPLATES}
              cameraDictionary={CAMERA_DICTIONARY}
              onApplyTemplate={handleApplyTemplate}
              onApplyCamera={handleApplyCamera}
            />
          )}

          {activeTab === "projects" && (
            <ProjectsQueueTab
              projects={projects}
              onLoadProject={(proj) => {
                setAspectRatio(proj.aspectRatio);
                setDurationSec(proj.durationSec);
                setResolution(proj.resolution);
                setEngine(proj.engine);
                setIdeaPrompt(proj.prompt);
                setBeats(proj.beats);
                setActiveTab("create");
                notify(`Loaded "${proj.title}" into Create Studio.`);
              }}
              onRateProject={handleRateProject}
            />
          )}
        </main>

        {/* RIGHT PANEL */}
        <MasterPreviewPanel
          aspectRatio={aspectRatio}
          durationSec={durationSec}
          resolution={resolution}
          engine={engine}
          beats={beats}
          reference={activeReference}
          pipelineStage={pipelineStage}
          onRunPipeline={handleRunPipeline}
          onExportSpec={handleExportSpec}
        />
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-indigo-500/40 bg-[#151B2E] px-4 py-2.5 text-xs font-medium text-white shadow-xl shadow-black/50">
          {toast}
        </div>
      )}
    </div>
  );
}
