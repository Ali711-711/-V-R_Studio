"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Boxes,
  Clapperboard,
  FolderKanban,
  ScanSearch,
  Sparkles,
  SlidersHorizontal,
  Layers3,
  ChevronRight,
  Pencil,
  Save,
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

import { fitBeats } from "@/lib/timing";
import { useKnowledge } from "./useKnowledge";
import { Analyzer } from "./StyleReport";
import { applyRhythm } from "@/lib/knowledge/planning";
import type { StylePack } from "@/types/studio";
import { useMedia } from "./useMedia";

const NAV_ITEMS: Array<{
  id: StudioTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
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
  const [title, setTitle] = useState("Beyond Orbit");
  const [ideaPrompt, setIdeaPrompt] = useState(
    "A lone astronaut stands on a jagged ridge beneath a violet eclipse. Slowly push toward the horizon as light spills across the mountains. Cinematic, atmospheric, and vast.",
  );
  const [styleId, setStyleId] = useState<string>();
  const [cameraPinned, setCameraPinned] = useState(false);
  const [promptBeforeEdit, setPromptBeforeEdit] = useState<string>();
  const [selectedCameraId, setSelectedCameraId] = useState(CAMERA_DICTIONARY[0].id);
  const [beats, setBeats] = useState<BeatSpec[]>(() =>
    INITIAL_PROJECTS[0].beats.map((beat, index) => ({
      ...beat,
      overlayText: ["Beyond Orbit", "Into the Unknown", "A New Horizon", "Beyond Orbit"][index],
      shotType: ["Opening wide", "Subject reveal", "Orbital sweep", "Title card"][index],
    })),
  );
  const [seek, setSeek] = useState({ time: 0 });
  const [healthStatus, setHealthStatus] = useState("Scanning tools…");
  const [platform, setPlatform] = useState("");
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [skillStatus, setSkillStatus] = useState("Scanning skills…");
  const [savedMedia, setSavedMedia] = useState<{ reference?: string | null; seed?: string | null }>({});

  function changeDuration(seconds: number) {
    setDurationSec(seconds);
    setBeats((prev) => fitBeats(prev, seconds));
    setSeek({ time: 0 });
  }

  // Server-backed State
  const [localSkills, setLocalSkills] = useState<LocalSkillEntry[]>([]);
  const [dependencies, setDependencies] = useState<SystemDependency[]>([]);
  const [projects, setProjects] = useState<StudioProject[]>(INITIAL_PROJECTS);
  const [skillPacks, setSkillPacks] = useState<SkillPack[]>(INITIAL_SKILL_PACKS);

  // Preview & Toast State

  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const { reference, videoFile, seed, loadReference, loadSeed, loading } = useMedia(notify);
  const lab = useKnowledge(videoFile, reference, notify);
  const knowledge = lab.knowledge;
  const activeStyle = knowledge?.styles.find((p) => p.id === styleId);
  const cameras = knowledge?.cameras ?? CAMERA_DICTIONARY;
  const referenceName = videoFile?.name ?? reference?.filename ?? savedMedia.reference ?? null;
  const seedName = seed?.name ?? savedMedia.seed ?? null;

  const fetchHealth = useCallback(async () => {
    setHealthStatus("Scanning tools…");
    try {
      const res = await fetch("/api/system/health");
      if (!res.ok) throw Error();
      const data = await res.json();
      setDependencies(data.dependencies);
      setPlatform(data.platform);
      setHealthStatus("");
    } catch {
      setHealthStatus("Scan failed. Retry in Setup.");
    }
  }, []);

  const fetchSkills = useCallback(async () => {
    setSkillStatus("Scanning skills…");
    try {
      const res = await fetch("/api/skills/local");
      if (!res.ok) throw Error();
      setLocalSkills((await res.json()).skills);
      setSkillStatus("");
    } catch {
      setSkillStatus("Scan failed. Retry the local scan.");
    }
  }, []);

  useEffect(() => {
    fetchSkills();
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => {
        if (!Array.isArray(d.projects)) throw Error();
        setProjects(d.projects);
      })
      .catch(() => notify("Could not read the local queue."));
    fetchHealth();
  }, [fetchHealth, fetchSkills, notify]);

  const handleToggleSkill = async (id: string, enabled: boolean) => {
    setToggling(true);
    try {
      const res = await fetch("/api/skills/local", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, enabled }),
      });
      if (!res.ok) throw Error();
      setLocalSkills((await res.json()).skills);
    } catch {
      notify("Could not save this skill setting.");
    } finally {
      setToggling(false);
    }
  };

  const handleSaveProject = async () => {
    if (!ideaPrompt.trim()) return notify("Enter a video idea before saving.");
    setSaving(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          cameraId: selectedCameraId,
          styleId,
          promptBeforeEdit,
          autoEnhance,
          seedName,
          aspectRatio,
          durationSec,
          resolution,
          engine,
          prompt: ideaPrompt,
          referenceName,
          beats,
          status: "Planned",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.projects) throw Error();
      setProjects(data.projects);
      await lab.refresh();
      notify("Saved project to local queue (/data/projects.json).");
    } catch {
      notify("Failed to save project.");
    } finally {
      setSaving(false);
    }
  };

  const handleRateProject = async (
    id: string,
    rating: "approved" | "needs-tweak" | null,
    saveAsSkill?: boolean,
  ) => {
    try {
      const res = await fetch("/api/projects", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, rating, savedAsSkill: saveAsSkill }),
      });
      const data = await res.json();
      if (!res.ok || !data.projects) throw Error();
      setProjects(data.projects);
      await lab.refresh();
      notify(saveAsSkill !== undefined ? "Updated bookmark." : `Marked project as ${rating}.`);
    } catch {
      notify("Failed to update rating.");
    }
  };

  const handleExportSpec = () => {
    const payload = {
      studio: "V&R Studio",
      exportedAt: new Date().toISOString(),
      settings: { aspectRatio, durationSec, resolution, engine, autoEnhance },
      prompt: ideaPrompt,
      title,
      cameraId: selectedCameraId,
      seedName,
      referenceName,
      styleDNA: activeStyle?.dna,
      referenceMetadata: reference && {
        width: reference.width,
        height: reference.height,
        durationSec: reference.durationSec,
      },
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
    setIdeaPrompt((prev) => [prev, `featuring ${tpl.name} (${tpl.engine})`].filter(Boolean).join(", "));
    setActiveTab("create");
    notify(`Applied template: ${tpl.name}`);
  };

  const handleApplyCamera = (cam: CameraMoveSpec) => {
    setCameraPinned(true);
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
    notify(`Bookmarked for this session: ${name}`);
  };

  function applyStyle(pack: StylePack) {
    const dna = pack.dna;
    const duration = Math.min(60, Math.max(4, Math.round(dna.sampledSec)));
    setDurationSec(duration);
    if (dna.aspectRatio) setAspectRatio(dna.aspectRatio);
    setStyleId(pack.id);
    setBeats((prev) => applyRhythm(prev.length ? prev : INITIAL_PROJECTS[0].beats, duration, dna));
    setSeek({ time: 0 });
    setActiveTab("create");
    notify("Applied the shot rhythm. Enhance the prompt to include lighting and color.");
  }
  const activeSkills = localSkills.filter((skill) => skill.enabled).length;
  const readyToolsCount = dependencies.filter((d) => d.installed).length;

  return (
    <div className="studio">
      <header className="mast">
        <div className="brand">
          <svg viewBox="0 0 40 40" width="37" height="37" aria-hidden="true">
            <defs>
              <linearGradient id="brand" x2="1" y2="1">
                <stop stopColor="#a5a5ff" />
                <stop offset="1" stopColor="#7035ff" />
              </linearGradient>
            </defs>
            <path fill="url(#brand)" d="M0 5h9l11 21L31 5h9L23 36h-6z" />
            <path fill="#d0caff" d="M14 5h12l-6 12z" />
          </svg>
          <h1>
            V&amp;R <span>Studio</span>
          </h1>
        </div>
        <nav className="tabs" aria-label="Studio Modes">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
              >
                <Icon className="size-[17px]" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>
      <div className="workspace">
        <aside className="rail">
          <div>
            <h2 className="section-name">
              <SlidersHorizontal /> Project settings
            </h2>
            {/* Quick Project Controls */}
            <div className="settings">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Aspect Ratio
                </label>
                <div className="grid grid-cols-4 gap-1.5 ratios">
                  {(["9:16", "16:9", "1:1", "4:5"] as AspectRatio[]).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      aria-pressed={aspectRatio === ar}
                      onClick={() => setAspectRatio(ar)}
                      className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                        aspectRatio === ar
                          ? "border-indigo-500 bg-indigo-500/20 text-white"
                          : "border-white/10 bg-[#151B2E] text-slate-400 hover:text-white"
                      }`}
                    >
                      <span
                        style={{
                          aspectRatio: ar.replace(":", "/"),
                          ...(ar === "16:9" ? { width: 21 } : { height: 19 }),
                        }}
                      />
                      {ar}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Duration
                  </label>
                  <select
                    value={durationSec}
                    onChange={(e) => changeDuration(Number(e.target.value))}
                    aria-label="Duration"
                    className="w-full rounded-lg border border-white/10 bg-[#151B2E] px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  >
                    {![8, 15, 30, 45, 60].includes(durationSec) && (
                      <option value={durationSec}>{durationSec} sec</option>
                    )}
                    <option value={8}>8 sec</option>
                    <option value={15}>15 sec</option>
                    <option value={30}>30 sec</option>
                    <option value={45}>45 sec</option>
                    <option value={60}>60 sec</option>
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
                    <option value="720p">720p</option>
                    <option value="1080p">1080p</option>
                    <option value="4K">4K</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Target engine
                </label>
                <select
                  value={engine}
                  onChange={(e) => setEngine(e.target.value as EngineId)}
                  aria-label="Engine Provider"
                  className="w-full rounded-lg border border-white/10 bg-[#151B2E] px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="remotion-local">Remotion + FFmpeg</option>
                  <option value="veo-gemini">Google Veo 3.1 / Gemini</option>
                  <option value="runway-gen4">Runway Gen-4.5</option>
                  <option value="kling-4">Kling 4.0</option>
                  <option value="comfyui-local">ComfyUI (Local)</option>
                </select>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#151B2E] px-3 py-2">
                <span className="text-xs font-medium text-slate-200">
                  Auto-Enhance with Learned Skills
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-label="Auto-Enhance with Learned Skills"
                  aria-checked={autoEnhance}
                  onClick={() => setAutoEnhance((v) => !v)}
                  className={`relative inline-flex shrink-0 h-5 w-9 items-center rounded-full transition ${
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

          <div className="rail-bottom">
            <button className="summary" onClick={() => setActiveTab("skills")}>
              <Layers3 />
              <span>
                Skill maturity<small>{activeSkills} local skills active</small>
              </span>
              <b>Lv. {knowledge?.level ?? 1}</b>
            </button>
            <button
              className="summary"
              onClick={() => {
                setActiveTab("skills");
                requestAnimationFrame(() =>
                  document.getElementById("setup")?.scrollIntoView({ block: "start" }),
                );
              }}
            >
              <Activity />
              <span>
                System Health
                <small>
                  {healthStatus || `${readyToolsCount}/${dependencies.length} tools detected`}
                </small>
              </span>
              <ChevronRight />
            </button>
          </div>
        </aside>
        <main className="@container">
          {activeTab === "create" && (
            <div className="project-title">
              <label>
                <input
                  aria-label="Project name"
                  maxLength={80}
                  value={title}
                  placeholder="Untitled Studio Cut"
                  style={{ width: Math.max(5, title.length || 18) + "ch" }}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <Pencil />
              </label>
              <button className="sub-action" onClick={handleSaveProject} disabled={saving}>
                <Save />
                {saving ? "Saving…" : "Save to Queue"}
              </button>
            </div>
          )}
          {activeTab === "create" && (
            <CreateStudioTab
              stylePack={activeStyle}
              removeStyle={() => setStyleId(undefined)}
              videoFile={videoFile}
              openAnalyzer={() => setActiveTab("analyzer")}
              cameraPinned={cameraPinned}
              onCameraPin={setCameraPinned}
              onPromptEdit={(value) => setPromptBeforeEdit((prev) => prev ?? value)}
              resetEdits={() => setPromptBeforeEdit(undefined)}
              aspectRatio={aspectRatio}
              durationSec={durationSec}
              autoEnhance={autoEnhance}
              ideaPrompt={ideaPrompt}
              setIdeaPrompt={setIdeaPrompt}
              selectedCameraId={selectedCameraId}
              setSelectedCameraId={setSelectedCameraId}
              beats={beats}
              setBeats={setBeats}
              reference={reference}
              loading={loading}
              seed={seed}
              savedMedia={savedMedia}
              loadReference={(input) => {
                setSavedMedia((m) => ({ ...m, reference: null }));
                loadReference(input);
              }}
              loadSeed={(file) => {
                setSavedMedia((m) => ({ ...m, seed: null }));
                loadSeed(file);
              }}
              seekBeat={(time) => setSeek({ time })}
              cameraDictionary={cameras}
              onNotify={notify}
            />
          )}

          {activeTab === "analyzer" && (
            <div className="space-y-5">
              <Analyzer
                lab={lab}
                file={videoFile}
                media={reference}
                loading={loading}
                onChoose={loadReference}
                onApply={applyStyle}
                onViewLab={() => setActiveTab("skills")}
                onNotify={notify}
              />
              {reference && !lab.report && (
                <button
                  className="sub-action"
                  onClick={() => {
                    setAspectRatio(reference.aspectRatio);
                    changeDuration(Math.max(4, Math.min(60, Math.round(reference.durationSec))));
                    setActiveTab("create");
                  }}
                >
                  Apply canvas and {Math.max(4, Math.min(60, Math.round(reference.durationSec)))}s
                  duration
                </button>
              )}
              {!videoFile && !reference && (
                <details className="card">
                  <summary className="cursor-pointer text-sm">View sample analysis</summary>
                  <ReferenceAnalyzerTab
                    analysis={INITIAL_REFERENCE_ANALYSES[0]}
                    onNotify={notify}
                    onApplyToCreate={(ref) => {
                      setAspectRatio(ref.aspectRatio);
                      changeDuration(ref.durationSec);
                      setActiveTab("create");
                    }}
                  />
                </details>
              )}
            </div>
          )}

          {activeTab === "skills" && (
            <SkillsEvolutionLabTab
              knowledge={knowledge}
              applyStyle={applyStyle}
              openAnalyzer={() => setActiveTab("analyzer")}
              localSkills={localSkills}
              platform={platform}
              healthStatus={healthStatus}
              skillStatus={skillStatus}
              rescanSkills={fetchSkills}
              toggling={toggling}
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
              templates={knowledge?.motion ?? MOTION_TEMPLATES}
              cameraDictionary={cameras}
              onApplyTemplate={handleApplyTemplate}
              onApplyCamera={handleApplyCamera}
            />
          )}

          {activeTab === "projects" && (
            <ProjectsQueueTab
              projects={projects}
              onLoadProject={(proj) => {
                setTitle(proj.title);
                setStyleId(proj.styleId);
                setCameraPinned(Boolean(proj.cameraId));
                setPromptBeforeEdit(undefined);
                setSelectedCameraId(proj.cameraId || CAMERA_DICTIONARY[0].id);
                setAutoEnhance(proj.autoEnhance ?? true);
                setSeek({ time: 0 });
                if ((videoFile?.name ?? reference?.filename) !== proj.referenceName) loadReference(null);
                if (seed?.name !== proj.seedName) loadSeed(null);
                setSavedMedia({ reference: proj.referenceName, seed: proj.seedName });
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
          reference={reference}
          seed={seed}
          seek={seek}
          onCompareEmpty={loadReference}
          onExportSpec={handleExportSpec}
        />
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 max-w-[90vw] break-words z-50 rounded-xl border border-indigo-500/40 bg-[#151B2E] px-4 py-2.5 text-xs font-medium text-white shadow-xl shadow-black/50"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
