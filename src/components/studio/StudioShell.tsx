"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Boxes,
  FolderKanban,
  ScanSearch,
  Sparkles,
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
  StudioProject,
  StudioTab,
  SystemDependency,
} from "@/types/studio";
import { Director, Launch, useDirector } from "./Director";
import { CreateStudioTab } from "./CreateStudioTab";
import { ReferenceAnalyzerTab } from "./ReferenceAnalyzerTab";
import { SkillsEvolutionLabTab } from "./SkillsEvolutionLabTab";
import { TemplateLibraryHubTab } from "./TemplateLibraryHubTab";
import { ProjectsQueueTab } from "./ProjectsQueueTab";
import { MasterPreviewPanel } from "./MasterPreviewPanel";

import { Timeline } from "./Timeline";
import { initialTracks, shots, resize, end, newClip, tick, insert } from "@/lib/timeline";
import { PanelsTopLeft } from "lucide-react";
import { useKnowledge } from "./useKnowledge";
import { Analyzer } from "./StyleReport";
import { applyRhythm } from "@/lib/knowledge/planning";
import type { StylePack } from "@/types/studio";
import { useMedia } from "./useMedia";

import {
  Undo2,
  Redo2,
  Ellipsis,
  PanelLeftClose,
  FolderOpen,
  Type,
  Music2,
  Wand2,
  Settings2,
  Film,
  Upload,
  Download,
  Plus,
  Languages,
} from "lucide-react";
import { ExportPanel } from "./ExportPanel";
import { Launcher, type Start } from "./Launcher";
import { Looks, TextStyles } from "./Presets";
import type { Look } from "@/lib/polish";
import { Voiceover } from "./Voiceover";
import { addNarration } from "@/lib/voice";
import { useHistory } from "./useHistory";
import { Language, translate } from "./language";
import type { Tools } from "./Timeline";
const items = [
  ["uploads", "Uploads", FolderOpen],
  ["director", "AI Director", Sparkles],
  ["text", "Text", Type],
  ["templates", "Templates", Boxes],
  ["audio", "Audio", Music2],
  ["effects", "Effects", Wand2],
  ["projects", "Projects", FolderKanban],
  ["skills", "Skills & Setup", Settings2],
] as const;
type Panel = (typeof items)[number][0] | "analyzer" | "board" | "settings" | "";
export function StudioShell() {
  const [panel, show] = useState<Panel>("uploads");
  const [inspect, inspecting] = useState(false);
  const [ar, language] = useState(false);
  const [menu, more] = useState(false);
  const tools = React.useRef<Tools>(null);
  const tr = ar ? translate : (s: string) => s;
  useEffect(() => {
    language(localStorage.getItem("vr-language") === "ar");
    if (matchMedia("(max-width: 900px)").matches) show("");
  }, []);
  useEffect(() => {
    document.documentElement.dir = ar ? "rtl" : "ltr";
    document.documentElement.lang = ar ? "ar" : "en";
  }, [ar]);
  function open(id: Panel) {
    show(id);
    inspecting(false);
    more(false);
  }
  function setActiveTab(tab: StudioTab) {
    open(tab === "create" ? "uploads" : tab);
  }
  function focusClip(value: boolean) {
    inspecting(value && matchMedia("(max-width: 900px)").matches);
    if (value && matchMedia("(max-width: 900px)").matches) show("");
  }
  // Project settings
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [durationSec, setDurationSec] = useState<number>(15);
  const [resolution, setResolution] = useState<Resolution>("1080p");
  const [engine, setEngine] = useState<EngineId>("remotion-local");
  const [autoEnhance, setAutoEnhance] = useState<boolean>(true);

  // Studio State
  const [title, setTitle] = useState("Beyond Orbit");
  const demoIdea =
    "A lone astronaut stands on a jagged ridge beneath a violet eclipse. Slowly push toward the horizon as light spills across the mountains. Cinematic, atmospheric, and vast.";
  const [ideaPrompt, setIdeaPrompt] = useState(demoIdea);
  const [styleId, setStyleId] = useState<string>();
  const [cameraPinned, setCameraPinned] = useState(false);
  const [promptBeforeEdit, setPromptBeforeEdit] = useState<string>();
  const [selectedCameraId, setSelectedCameraId] = useState(CAMERA_DICTIONARY[0].id);
  function demoTracks() {
    return initialTracks(
      INITIAL_PROJECTS[0].beats.map((beat, index) => ({
        ...beat,
        graphic: index === 3 ? "title" : "plain",
        overlayText: ["Beyond Orbit", "Into the Unknown", "A New Horizon", "Beyond Orbit"][index],
        shotType: ["Opening wide", "Subject reveal", "Orbital sweep", "Title card"][index],
      })),
      true,
    );
  }
  const [tracks, setTracks] = useState(demoTracks);
  const [master, setMaster] = useState(1);
  const [theme, setTheme] = useState<Look>("original");
  const [launch, launching] = useState<"splash" | "open" | null>("splash");
  const [session, setSession] = useState(0);
  function toggleLanguage() {
    localStorage.setItem("vr-language", ar ? "en" : "ar");
    language(!ar);
  }
  const main = tracks.find((t) => t.id === "V1")!;
  const beats = main.clips;
  const [selected, select] = useState("b1");
  const [time, setTime] = useState(0);
  function setBeats(next: BeatSpec[]) {
    if (main.locked) return notify("Unlock V1 to edit the storyboard.");
    const clips = shots(next);
    setTracks((prev) => prev.map((t) => (t.id === "V1" && !t.locked ? { ...t, clips } : t)));
    if (!clips.some((c) => c.id === selected)) select(clips[0]?.id || "");
  }
  function retime(seconds: number, replacement?: BeatSpec[]) {
    if (tracks.some((t) => t.locked && t.clips.length))
      return notify("Unlock populated tracks before changing duration.");
    try {
      const next = resize(tracks, durationSec, seconds);
      if (replacement) next.find((t) => t.id === "V1")!.clips = shots(replacement, true);
      setTracks(next);
      setDurationSec(seconds);
      setSeek({ time: 0 });
      return true;
    } catch (e) {
      notify((e as Error).message);
    }
  }

  function scrub(seconds: number) {
    const row = tracks.find((t) => t.clips.some((c) => c.id === selected)) || main;
    const hit = row.clips.find((c) => c.start <= seconds && seconds < end(c));
    if (hit) select(hit.id);
    setSeek({ time: seconds });
  }
  const [seek, setSeek] = useState({ time: 0 });
  const [healthStatus, setHealthStatus] = useState("Scanning tools…");
  const [platform, setPlatform] = useState("");
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [skillStatus, setSkillStatus] = useState("Scanning skills…");
  const [savedMedia, setSavedMedia] = useState<{
    reference?: string | null;
    seed?: string | null;
  }>({});

  function changeDuration(seconds: number) {
    retime(seconds);
  }

  // Server-backed State
  const [localSkills, setLocalSkills] = useState<LocalSkillEntry[]>([]);
  const [dependencies, setDependencies] = useState<SystemDependency[]>([]);
  const [projects, setProjects] = useState<StudioProject[]>(INITIAL_PROJECTS);

  // Preview & Toast State

  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const { reference, videoFile, seed, loadReference, loadSeed, loading, restoreSeed, uploading } =
    useMedia(notify);
  const lab = useKnowledge(videoFile, reference, notify);
  const knowledge = lab.knowledge;
  const activeStyle = knowledge?.styles.find((p) => p.id === styleId);
  const cameras = knowledge?.cameras ?? CAMERA_DICTIONARY;
  const referenceName = videoFile?.name ?? reference?.filename ?? savedMedia.reference ?? null;
  const seedName = seed?.name ?? savedMedia.seed ?? null;

  const edit = React.useMemo(
    () => ({
      tracks,
      theme,
      master,
      aspectRatio,
      durationSec,
      resolution,
      seedAsset: seed?.asset,
    }),
    [tracks, aspectRatio, durationSec, resolution, seed, master, theme],
  );
  const openDirector = () => open("director");
  const director = useDirector({
    lab,
    engine,
    goal: ideaPrompt,
    product: seed?.asset,
    tracks,
    open: openDirector,
    apply: (p, rows, id) => {
      if (!id || !main.clips.some((c) => c.id.startsWith(p.id + "-"))) {
        setDurationSec(p.durationSec);
        setAspectRatio(p.aspectRatio);
      }
      setTracks(rows);
      const target = rows.find((t) => t.id === "V1")!.clips.find((c) => c.id === (id || p.shots[0].id));
      select(target?.id || "");
      setSeek({
        time: target && id ? target.start + Math.min(0.5, target.durationSec / 2) : 0,
      });
    },
  });
  const linked = !!director.plan && beats.some((c) => c.id.startsWith(director.plan!.id + "-"));
  function setGoal(v: string) {
    director.reset();
    setIdeaPrompt(v);
  }
  function attachVideo(input: File | string | null) {
    director.reset();
    setSavedMedia((m) => ({ ...m, reference: null }));
    loadReference(input);
  }
  function attachProduct(file: File | null) {
    director.reset();
    setSavedMedia((m) => ({ ...m, seed: null }));
    loadSeed(file);
  }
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
    setSaving(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          theme,
          master,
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
          tracks,
          director: director.plan,
          seedAsset: seed?.asset,
          beats,
          status: "Planned",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.projects) throw Error();
      setProjects(data.projects);
      await lab.refresh();
      notify("Project saved.");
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
      settings: { aspectRatio, durationSec, resolution, engine, autoEnhance, theme, master },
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
      tracks,
      seedAsset: seed?.asset,
      fps: 30,
      director: director.plan,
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
    notify("Project JSON downloaded.");
  };

  function applyToShot(fields: Partial<BeatSpec>) {
    const shot = beats.find((c) => time >= c.start && time < end(c)) || beats[0];
    if (!shot || main.locked) return notify("Add a shot and unlock V1 first.");
    setBeats(beats.map((c) => (c === shot ? { ...c, ...fields } : c)));
    select(shot.id);
    setSeek({ time: shot.start });
    focusClip(true);
    return true;
  }
  const handleApplyTemplate = (tpl: Pick<MotionTemplate, "id" | "name" | "durationSec" | "easing">) => {
    if (tpl.id === "tpl-orbit-rig" || tpl.id === "tpl-whip-zoom-cut") {
      if (
        !applyToShot(
          tpl.id === "tpl-orbit-rig"
            ? { cameraMove: "FPV 180° Orbit" }
            : { transition: "Whip Pan Left", cameraMove: "Whip Crash-Zoom" },
        )
      )
        return;
    } else {
      const row = tracks.find((t) => t.id === "V3")!;
      if (!row || row.locked || row.clips.length >= 128)
        return notify("Make room on V3 and unlock it first.");
      const id = crypto.randomUUID();
      const c = newClip(id, Math.min(durationSec - 0.1, tick(time)), tick(tpl.durationSec), {
        graphic: tpl.id,
        overlayText: title || tr("New title"),
        shotType: tpl.name,
        cameraMove: "Locked Static",
        easingCurve: tpl.easing,
      });
      const clips = insert(row.clips, c, durationSec);
      const added = clips.find((c) => c.id === id);
      if (!added) return notify("Make room on V3 first.");
      setTracks(tracks.map((t) => (t === row ? { ...t, clips } : t)));
      select(id);
      setSeek({ time: added.start + Math.min(0.4, added.durationSec / 2) });
      focusClip(true);
    }
    notify("Applied " + tpl.name);
  };
  const handleApplyCamera = (cam: CameraMoveSpec) => {
    if (!applyToShot({ cameraMove: cam.name, easingCurve: cam.easingCurve })) return;
    setCameraPinned(true);
    setSelectedCameraId(cam.id);
    notify("Applied " + cam.name + " to the main shot.");
  };

  function applyStyle(pack: StylePack) {
    const dna = pack.dna;
    const duration = Math.min(60, Math.max(4, Math.round(dna.sampledSec)));
    if (!retime(duration, applyRhythm(beats.length ? beats : INITIAL_PROJECTS[0].beats, duration, dna)))
      return;
    if (dna.aspectRatio) setAspectRatio(dna.aspectRatio);
    setStyleId(pack.id);

    setSeek({ time: 0 });
    setActiveTab("create");
    notify("Applied the shot rhythm. Enhance the prompt to include lighting and color.");
  }
  const activeSkills = localSkills.filter((skill) => skill.enabled).length;
  const history = useHistory(
    { ...edit, title, selected, plan: director.plan },
    (s) => {
      setTracks(s.tracks);
      setTitle(s.title);
      setMaster(s.master ?? 1);
      setTheme(s.theme ?? "original");
      select(s.selected);
      setAspectRatio(s.aspectRatio);
      setDurationSec(s.durationSec);
      setResolution(s.resolution);
      if (s.plan !== director.plan) director.restore(s.plan);
      setSeek({ time: Math.min(time, s.durationSec - 1 / 30) });
    },
    director.busy,
  );
  function loadProject(proj: StudioProject) {
    launching(null);
    setSession((v) => v + 1);
    setMaster(proj.master ?? 1);
    setTheme(proj.theme ?? "original");
    director.restore(proj.director);
    history.clear();
    setTitle(proj.title);
    setStyleId(proj.styleId);
    setCameraPinned(Boolean(proj.cameraId));
    setPromptBeforeEdit(undefined);
    setSelectedCameraId(proj.cameraId || CAMERA_DICTIONARY[0].id);
    setAutoEnhance(proj.autoEnhance ?? true);
    setSeek({ time: 0 });
    if ((videoFile?.name ?? reference?.filename) !== proj.referenceName) loadReference(null);
    restoreSeed(proj.seedAsset, proj.seedName);
    setSavedMedia({
      reference: proj.referenceName,
      seed: proj.seedName,
    });
    setAspectRatio(proj.aspectRatio);
    setDurationSec(proj.durationSec);
    setResolution(proj.resolution);
    setEngine(proj.engine);
    setIdeaPrompt(proj.prompt);
    setTracks(proj.tracks ?? initialTracks(proj.beats));
    select(proj.beats[0]?.id || "");
    setActiveTab("create");

    if (matchMedia("(max-width: 900px)").matches) open("");
    if (proj.id) notify("Project loaded.");
  }
  function startProject(kind: Start) {
    const reel = kind === "reel",
      blank = kind === "blank";
    const tracks = blank ? initialTracks([]) : reel ? resize(demoTracks(), 15, 8) : demoTracks();
    if (reel) {
      const scenes = tracks.find((t) => t.id === "V1")!.clips;
      scenes.forEach((c, i) => {
        c.overlayText = (
          ar
            ? ["انطلق", "تخطَّ الحدود", "اصنع الفرق", "الآن"]
            : ["Pulse", "Go further", "Break free", "Now"]
        )[i];
        c.graphic = ["pop-hook", "kinetic-slide", "typewriter", "glowing-title"][i];
      });
      tracks.find((t) => t.id === "V3")!.clips = [];
    }
    loadProject({
      ...INITIAL_PROJECTS[0],
      id: "",
      title: blank ? tr("Untitled") : reel ? tr("Vertical Reel") : "Beyond Orbit",
      referenceName: null,
      aspectRatio: reel ? "9:16" : "16:9",
      durationSec: reel ? 8 : 15,
      theme: reel ? "neon" : "original",
      tracks,
      beats: tracks.find((t) => t.id === "V1")!.clips,
      prompt: blank || reel ? "" : demoIdea,
    });
  }
  function launchProjects() {
    more(false);
    setSeek({ time });
    launching("open");
  }
  function addAnimation(id: string, name: string) {
    const row = tracks.find((t) => t.id === "V3");
    const clip = row?.clips.find((c) => c.id === selected);
    if (row && clip && !clip.asset && clip.overlayText) {
      if (row.locked) return notify("Make room on V3 and unlock it first.");
      setTracks(
        tracks.map((t) =>
          t === row
            ? {
                ...t,
                clips: t.clips.map((c) => (c === clip ? { ...c, graphic: id, shotType: name } : c)),
              }
            : t,
        ),
      );
      setSeek({ time: clip.start + Math.min(0.5, clip.durationSec / 2) });
      focusClip(true);
    } else handleApplyTemplate({ id, name, durationSec: 3, easing: "ease-out" });
  }
  const shot = director.plan?.shots.find((c) => c.id === selected);
  const wide = ["projects", "skills", "analyzer", "board"].includes(panel);
  const name =
    items.find((i) => i[0] === panel)?.[1] ||
    (
      {
        settings: "Project settings",
        board: "Storyboard",
        analyzer: "Reference Analyzer",
      } as Record<string, string>
    )[panel];
  function save() {
    more(false);
    handleSaveProject();
  }
  function narrate(asset: string, duration: number) {
    try {
      const result = addNarration(tracks, asset, duration, time, durationSec, crypto.randomUUID());
      setTracks(result.tracks);
      select(result.clip.id);
      setSeek({ time: result.clip.start });
      notify(
        result.moved
          ? "Voiceover added. Reference mix moved to a separate track."
          : "Voiceover added to A1.",
      );
    } catch (e) {
      notify((e as Error).message);
    }
  }
  return (
    <Language.Provider value={{ ar, tr }}>
      {launch && (
        <Launcher
          splash={launch === "splash"}
          projects={projects}
          start={startProject}
          load={loadProject}
          close={() => launching(null)}
          toggle={toggleLanguage}
        />
      )}
      <div
        className={
          "workbench" +
          (panel ? " has-tools" : "") +
          (inspect ? " inspecting" : "") +
          (wide ? " expanded" : "")
        }
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (menu) more(false);
            else if (!director.busy) open("");
          }
        }}
      >
        <header className="topbar">
          <div className="identity">
            <div className="brand" dir="ltr">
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

            <label className="project-name">
              <input
                dir="auto"
                value={title}
                placeholder={tr("Untitled")}
                maxLength={80}
                aria-label={tr("Project name")}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Pencil />
            </label>
            <div className="history">
              <button
                aria-label={tr("Undo")}
                title={tr("Undo")}
                disabled={director.busy || !history.canUndo}
                onClick={history.undo}
              >
                <Undo2 />
              </button>
              <button
                aria-label={tr("Redo")}
                title={tr("Redo")}
                disabled={director.busy || !history.canRedo}
                onClick={history.redo}
              >
                <Redo2 />
              </button>
            </div>
          </div>
          <div className="mode-switch" inert={director.busy}>
            <button aria-pressed={panel === "director"} onClick={openDirector}>
              <Sparkles />
              {tr("AI Director")}{" "}
            </button>
            <button aria-pressed={panel !== "director"} onClick={() => open("uploads")}>
              <Film />
              {tr("Editor")}{" "}
            </button>
          </div>
          <div className="top-actions">
            <button
              className="language"
              aria-label={ar ? "English" : "العربية"}
              onClick={toggleLanguage}
            >
              <Languages />
              {ar ? "English" : "العربية"}
            </button>
            <button
              className="save"
              disabled={saving || director.busy || uploading}
              onClick={save}
              aria-label={tr("Save project")}
              title={tr("Save project")}
            >
              <Save />
            </button>
            <div className="overflow-menu">
              <button aria-label={tr("More")} aria-expanded={menu} onClick={() => more(!menu)}>
                <Ellipsis />
              </button>
              {menu && (
                <>
                  <button className="shield" aria-label={tr("Close menu")} onClick={() => more(false)} />
                  <div className="popup" inert={director.busy}>
                    <button disabled={saving || uploading} onClick={launchProjects}>
                      <FolderOpen />
                      {tr("Project launcher")}
                    </button>
                    <button onClick={() => open("settings")}>
                      <Settings2 />
                      {tr("Project settings")}{" "}
                    </button>
                    <button onClick={() => open("board")}>
                      <PanelsTopLeft />
                      {tr("Storyboard")}{" "}
                    </button>
                    <button onClick={() => open("analyzer")}>
                      <ScanSearch />
                      {tr("Reference Analyzer")}{" "}
                    </button>
                    <button disabled={saving || uploading} onClick={save}>
                      <Save />
                      {tr("Save project")}{" "}
                    </button>
                    <button
                      onClick={() => {
                        more(false);
                        handleExportSpec();
                      }}
                    >
                      <Download />
                      {tr("Export JSON")}{" "}
                    </button>
                  </div>
                </>
              )}
            </div>
            <ExportPanel edit={edit} disabled={uploading || director.busy} />
          </div>
        </header>
        <nav className="toolrail" aria-label={tr("Studio tools")} inert={director.busy}>
          {items.map(([id, label, Icon]) => (
            <button key={id} aria-pressed={id === panel} onClick={() => open(panel === id ? "" : id)}>
              <Icon />
              <span>{tr(label)}</span>
            </button>
          ))}
        </nav>
        <div hidden={!panel} className="drawer @container">
          <div className="drawer-head">
            <h2>{tr(name || "")}</h2>
            <button aria-label={tr("Collapse panel")} disabled={director.busy} onClick={() => open("")}>
              <PanelLeftClose />
            </button>
          </div>
          <div
            className="drawer-body"
            ref={React.useCallback(
              (node: HTMLDivElement | null) => {
                if (node) node.scrollTop = 0;
              },
              [panel],
            )}
          >
            {panel === "settings" && (
              <div className="settings">
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {tr("Aspect Ratio")}{" "}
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
                      {tr("Duration")}{" "}
                    </label>
                    <select
                      value={durationSec}
                      onChange={(e) => changeDuration(Number(e.target.value))}
                      aria-label={tr("Duration")}
                      className="w-full rounded-lg border border-white/10 bg-[#151B2E] px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      {![4, 8, 15, 30, 45, 60].includes(durationSec) && (
                        <option value={durationSec}>
                          {durationSec} {tr("sec")}
                        </option>
                      )}
                      <option value={4}>4 {tr("sec")}</option>
                      <option value={8}>8 {tr("sec")}</option>
                      <option value={15}>15 {tr("sec")}</option>
                      <option value={30}>30 {tr("sec")}</option>
                      <option value={45}>45 {tr("sec")}</option>
                      <option value={60}>60 {tr("sec")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {tr("Resolution")}{" "}
                    </label>
                    <select
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value as Resolution)}
                      aria-label={tr("Resolution")}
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
                    {tr("Video provider")}{" "}
                  </label>
                  <select
                    value={engine}
                    onChange={(e) => setEngine(e.target.value as EngineId)}
                    aria-label={tr("Engine Provider")}
                    className="w-full rounded-lg border border-white/10 bg-[#151B2E] px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="remotion-local">{tr("Remotion + FFmpeg")}</option>
                    <option value="veo-gemini">{tr("Google Veo / Gemini")}</option>
                    <option value="runway-gen4">{tr("Runway Gen-4.5")}</option>
                    <option value="kling-4">{tr("Kling Video")}</option>
                    <option value="comfyui-local">{tr("ComfyUI (Local)")}</option>
                  </select>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#151B2E] px-3 py-2">
                  <span className="text-xs font-medium text-slate-200">
                    {tr("Auto-Enhance with Learned Skills")}{" "}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-label={tr("Auto-Enhance with Learned Skills")}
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
            )}
            {panel === "uploads" && (
              <>
                <button className="import-media" onClick={() => tools.current?.choose("V1")}>
                  <Upload />
                  {tr("Import media")}
                  <small>{tr("MP4 · WebM · JPG · PNG · WebP")}</small>
                </button>
                <div className="row bin-label">
                  <h3>{tr("Project media")}</h3>
                  <button className="text-btn" onClick={() => open("board")}>
                    <PanelsTopLeft />
                    {tr("Storyboard")}{" "}
                  </button>
                </div>
                <div className="bin">
                  {beats.map((c, i) => (
                    <button
                      key={c.id}
                      aria-pressed={selected === c.id}
                      onClick={() => {
                        select(c.id);
                        setSeek({
                          time: c.start + Math.min(0.5, c.durationSec / 2),
                        });
                      }}
                    >
                      <div>
                        {c.asset && /\.(webm|mp4)$/.test(c.asset) ? (
                          <video
                            preload="metadata"
                            muted
                            src={"/api/media?id=" + c.asset + "#t=" + c.offset}
                          />
                        ) : c.graphic === "director-action" ? (
                          <Film />
                        ) : c.graphic === "title" ? (
                          <strong dir="auto">{c.overlayText}</strong>
                        ) : (
                          <img
                            style={{
                              objectPosition: ["50% 50%", "50% 84%", "50% 26%"][i % 3],
                            }}
                            src={c.asset ? "/api/media?id=" + c.asset : seed?.src || "/eclipse.png"}
                            alt=""
                          />
                        )}
                        <small>{+c.durationSec.toFixed(2)}s</small>
                      </div>
                      <span>{tr(c.shotType)}</span>
                    </button>
                  ))}
                </div>
                <button className="link-row" onClick={() => open("analyzer")}>
                  <ScanSearch />
                  {tr("Analyze reference")} <ChevronRight />
                </button>
                <button className="link-row" onClick={() => open("settings")}>
                  <Settings2 />
                  {tr("Project settings")} <ChevronRight />
                </button>
              </>
            )}
            {panel === "director" && (
              <>
                {" "}
                <Director
                  d={director}
                  cameras={cameras}
                  packs={knowledge?.external ?? []}
                  goal={ideaPrompt === demoIdea && !director.plan ? "" : ideaPrompt}
                  onGoal={setGoal}
                  seed={seed}
                  reference={referenceName}
                  attachVideo={attachVideo}
                  attachProduct={attachProduct}
                  loading={loading || uploading || lab.busy}
                  linked={linked}
                  seek={(shot) => {
                    const c = beats.find((c) => c.id === shot.id);
                    if (c) {
                      select(c.id);
                      setSeek({
                        time: c.start + Math.min(0.5, c.durationSec / 2),
                      });
                    }
                  }}
                  timeline={() => open("")}
                />
                <button className="link-row" disabled={director.busy} onClick={() => open("settings")}>
                  <Settings2 />
                  {tr("Video provider")} <ChevronRight />
                </button>
                <button disabled={director.busy} className="link-row" onClick={() => open("analyzer")}>
                  <ScanSearch />
                  {tr("Analyze reference")} <ChevronRight />
                </button>
              </>
            )}
            {panel === "text" && (
              <div className="stack">
                <button className="action" onClick={() => tools.current?.quick("V3")}>
                  <Plus />
                  {tr("Add Text")}{" "}
                </button>
                <TextStyles apply={addAnimation} />
                {(knowledge?.motion ?? MOTION_TEMPLATES)
                  .filter((t) => /slam|caption/.test(t.id))
                  .map((t) => (
                    <button
                      key={t.id}
                      className={"preset " + t.id}
                      onClick={() => handleApplyTemplate(t)}
                    >
                      {tr(t.name)}
                      <Plus />
                    </button>
                  ))}
              </div>
            )}
            {panel === "effects" && (
              <div className="stack">
                <Looks value={theme} change={setTheme} />
                <button className="preset flare" onClick={() => tools.current?.quick("V2")}>
                  {tr("Light leak")} <Plus />
                </button>
                {cameras.map((cam) => (
                  <button key={cam.id} className="link-row" onClick={() => handleApplyCamera(cam)}>
                    <Film />
                    {tr(cam.name)}
                    <Plus />
                  </button>
                ))}
              </div>
            )}
            <div hidden={panel !== "audio"}>
              <Voiceover
                key={session}
                product={director.plan?.brand || director.inferred.brand || title}
                insert={narrate}
              />
              <button className="link-row" onClick={() => tools.current?.choose("A1")}>
                <Upload />
                {tr("Import voiceover")}{" "}
              </button>
              <button className="link-row" onClick={() => tools.current?.choose("A2")}>
                <Music2 />
                {tr("Import music")}{" "}
              </button>
              <button className="link-row" onClick={() => tools.current?.quick("A3")}>
                <Plus />
                {tr("Add sound effect")}{" "}
              </button>
            </div>
            {panel === "board" && (
              <CreateStudioTab
                launch={
                  <Launch
                    d={director}
                    ready={
                      !!(
                        seed?.asset &&
                        (reference || videoFile || director.plan) &&
                        ideaPrompt.trim() &&
                        !uploading &&
                        !loading &&
                        !lab.busy
                      )
                    }
                    open={openDirector}
                  />
                }
                locked={main.locked}
                playhead={time}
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
                setIdeaPrompt={setGoal}
                selectedCameraId={selectedCameraId}
                setSelectedCameraId={setSelectedCameraId}
                beats={beats}
                setBeats={setBeats}
                reference={reference}
                loading={loading}
                seed={seed}
                savedMedia={savedMedia}
                loadReference={attachVideo}
                loadSeed={attachProduct}
                seekBeat={(time) => {
                  setSeek({ time });
                  select(beats.find((c) => c.start === time)?.id || "");
                }}
                cameraDictionary={cameras}
                onNotify={notify}
              />
            )}
            {panel === "skills" && (
              <div className="row maturity">
                <Layers3 />
                {tr("Skill maturity ·")} {activeSkills} {tr("active skills")}
                <b>
                  {tr("Level")} {knowledge?.level ?? 1}
                </b>
              </div>
            )}
            {panel === "analyzer" && (
              <div className="space-y-5">
                <Analyzer
                  lab={lab}
                  file={videoFile}
                  media={reference}
                  loading={loading}
                  onChoose={attachVideo}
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
                    {tr("Apply canvas and")}{" "}
                    {Math.max(4, Math.min(60, Math.round(reference.durationSec)))}
                    {tr("s duration")}{" "}
                  </button>
                )}
                {!videoFile && !reference && (
                  <details className="card">
                    <summary className="cursor-pointer text-sm">{tr("View sample analysis")} </summary>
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

            {panel === "skills" && (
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
                skillPacks={INITIAL_SKILL_PACKS}
                refreshPacks={lab.refresh}
                usePack={(id) => {
                  director.packInput(id);
                  openDirector();
                }}
                onNotify={notify}
              />
            )}

            {panel === "templates" && (
              <>
                <Looks value={theme} change={setTheme} />
                <TextStyles apply={addAnimation} />
                <TemplateLibraryHubTab
                  templates={knowledge?.motion ?? MOTION_TEMPLATES}
                  cameraDictionary={cameras}
                  onApplyTemplate={handleApplyTemplate}
                  onApplyCamera={handleApplyCamera}
                />
              </>
            )}

            {panel === "projects" && (
              <>
                <button className="link-row" onClick={launchProjects}>
                  <Plus />
                  {tr("New Project")}
                  <ChevronRight />
                </button>
                <ProjectsQueueTab
                  projects={projects}
                  onLoadProject={loadProject}
                  onRateProject={handleRateProject}
                />
              </>
            )}
          </div>
        </div>
        <MasterPreviewPanel
          key={"preview-" + session}
          setMaster={setMaster}
          scrub={scrub}
          edit={edit}
          onTime={setTime}
          uploading={uploading || director.busy}
          aspectRatio={aspectRatio}
          durationSec={durationSec}
          resolution={resolution}
          engine={engine}
          beats={beats}
          reference={reference}
          seed={seed}
          seek={seek}
          onCompareEmpty={(file) => {
            if (!director.busy) attachVideo(file);
          }}
          settings={() => open("settings")}
        />
        <Timeline
          key={"timeline-" + session}
          tools={tools}
          inspect={focusClip}
          busy={director.busy}
          regenerate={
            shot
              ? () => {
                  openDirector();
                  director.run("one", shot.id);
                }
              : undefined
          }
          tracks={tracks}
          update={setTracks}
          time={time}
          duration={durationSec}
          select={select}
          selected={selected}
          cameras={cameras}
          notify={notify}
          seed={seed?.src}
          seek={(time) => setSeek({ time })}
          scrub={scrub}
        />
        {/* Toast Notification */}
        {toast && (
          <div
            role="status"
            className="fixed bottom-4 right-4 max-w-[90vw] break-words z-50 rounded-xl border border-indigo-500/40 bg-[#151B2E] px-4 py-2.5 text-xs font-medium text-white shadow-xl shadow-black/50"
          >
            {tr(toast)}
          </div>
        )}
      </div>
    </Language.Provider>
  );
}
