"use client";

import React, { useRef, useState } from "react";
import {
  Clapperboard,
  Film,
  Image as ImageIcon,
  Layers,
  Plus,
  Sparkles,
  Link2,
  X,
  Camera,
  Shuffle,
  Trash2,
  Play,
  Upload,
  Wand2,
} from "lucide-react";
import type {
  AspectRatio,
  Clip,
  BeatSpec,
  CameraMoveSpec,
  ReferenceMedia,
  SeedFrame,
} from "@/types/studio";

import { imageParts } from "@/lib/knowledge/planning";
import type { StylePack } from "@/types/studio";
import { end } from "@/lib/timeline";
import { fitBeats, clock } from "@/lib/timing";

interface CreateStudioTabProps {
  launch: React.ReactNode;
  stylePack?: StylePack;
  removeStyle: () => void;
  videoFile: File | null;
  openAnalyzer: () => void;
  cameraPinned: boolean;
  onCameraPin: (pinned: boolean) => void;
  onPromptEdit: (before: string) => void;
  resetEdits: () => void;
  aspectRatio: AspectRatio;
  durationSec: number;
  autoEnhance: boolean;
  ideaPrompt: string;
  setIdeaPrompt: (val: string) => void;
  selectedCameraId: string;
  setSelectedCameraId: (id: string) => void;
  beats: Clip[];
  locked: boolean;
  playhead: number;
  setBeats: (beats: BeatSpec[]) => void;
  reference: ReferenceMedia | null;
  seed: SeedFrame | null;
  savedMedia: { reference?: string | null; seed?: string | null };
  loading: boolean;
  loadReference: (input: string | File | null) => void;
  loadSeed: (file: File | null) => void;
  seekBeat: (time: number) => void;
  cameraDictionary: CameraMoveSpec[];

  onNotify: (msg: string) => void;
}

const SURPRISE_IDEAS = [
  "A sleek matte-black wireless headphone levitating over dark obsidian water ripples, catching electric violet rim light as precision sound waves pulse outward",
  "Fast-paced SaaS product launch reel showing a glowing dark-mode analytics dashboard morphing into 3D floating metric cards with kinetic headline callouts",
  "Luxury watch macro commercial in a rain-slicked Tokyo neon alley, slow-motion water droplets bouncing off brushed titanium",
  "Minimalist skincare bottle emerging from frosted obsidian glass with soft golden hour caustics and crisp editorial typography",
];

export function CreateStudioTab({
  launch,
  stylePack,
  removeStyle,
  videoFile,
  openAnalyzer,
  cameraPinned,
  onCameraPin,
  onPromptEdit,
  resetEdits,
  aspectRatio,
  durationSec,
  autoEnhance,
  ideaPrompt,
  setIdeaPrompt,
  selectedCameraId,
  setSelectedCameraId,
  beats,
  locked,
  playhead,
  setBeats,
  reference,
  seed,
  savedMedia,
  loading,
  loadReference,
  loadSeed,
  seekBeat,
  cameraDictionary,
  onNotify,
}: CreateStudioTabProps) {
  const { tr } = useLanguage();

  const videoInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [refUrl, setRefUrl] = useState("");
  const [assetTab, setAssetTab] = useState<"upload" | "ai-image">("upload");
  const [linkMode, setLinkMode] = useState(false);
  const [imgSubject, setImgSubject] = useState(
    "Matte obsidian studio desk with floating holographic timeline",
  );
  const [imgLighting, setImgLighting] = useState("Electric indigo rim light + soft key fill");
  const [imgStyle, setImgStyle] = useState("Commercial product photography, 35mm anamorphic");

  const [isEnhancing, setIsEnhancing] = useState(false);
  const [appliedSkills, setAppliedSkills] = useState<string[]>([]);
  const [formulaUsed, setFormulaUsed] = useState<string | null>(null);

  const handleSurpriseMe = () => {
    const next = SURPRISE_IDEAS[Math.floor(Math.random() * SURPRISE_IDEAS.length)];
    resetEdits();
    setIdeaPrompt(
      next === ideaPrompt
        ? SURPRISE_IDEAS[(SURPRISE_IDEAS.indexOf(next) + 1) % SURPRISE_IDEAS.length]
        : next,
    );
    onNotify("Loaded a cinematic prompt preset.");
  };

  const handleEnhancePrompt = async () => {
    if (!ideaPrompt.trim()) {
      onNotify("Enter a video idea first before enhancing.");
      return;
    }
    setIsEnhancing(true);
    try {
      const res = await fetch("/api/prompts/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: ideaPrompt,
          aspectRatio,
          durationSec,
          cameraId: selectedCameraId,
          cameraPinned,
          styleId: stylePack?.id,
          useLocalSkills: autoEnhance,
          mode: "video",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Enhancement failed");
      resetEdits();
      setIdeaPrompt(data.enhancedPrompt);
      setSelectedCameraId(data.cameraId);
      setBeats(fitBeats(data.beats, durationSec));
      seekBeat(0);
      setAppliedSkills(data.appliedSkills || []);
      setFormulaUsed(
        [data.formulaUsed, data.learnedPattern && "Learned · " + data.learnedPattern]
          .filter(Boolean)
          .join(" · "),
      );
      onNotify(`Enhanced prompt & generated ${data.beats.length}-beat storyboard.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to enhance prompt");
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleComposeImagePrompt = () => {
    if (!imgSubject.trim()) return onNotify("Enter an image subject.");
    resetEdits();
    const composed = Object.values(
      imageParts(imgSubject, imgStyle, imgLighting, aspectRatio, stylePack?.dna),
    ).join(", ");
    setIdeaPrompt(composed);
    onNotify("Composed structured image-to-video seed prompt (image/SKILL.md).");
  };

  const handleAddBeat = () => {
    if (beats.length >= 16) return onNotify("The storyboard supports up to 16 beats.");
    const nextNum = beats.length + 1;
    const newBeat: BeatSpec = {
      id: `beat-${Date.now()}`,
      beatNumber: nextNum,
      timecode: "",
      durationSec: durationSec / nextNum,
      shotType: "Custom Beat",
      cameraMove: cameraDictionary.find((c) => c.id === selectedCameraId)?.name || "Cinematic Dolly-In",
      transition: "Beat Flash Cut",
      overlayText: "NEW CALLOUT",
      audioCue: "Percussive hit",
      easingCurve: "cubic-bezier(0.22, 1, 0.36, 1)",
    };
    setBeats(fitBeats([...beats, newBeat], durationSec).map((b) => ({ ...b, start: undefined })));
  };

  function drop(e: React.DragEvent, receiver: (file: File) => void) {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) receiver(file);
  }

  return (
    <div className="create">
      {stylePack && (
        <div className="card row wrap">
          <h3>
            <Sparkles />
            {stylePack.name}
          </h3>
          <div className="flex gap-1">
            {stylePack.dna.palette.map((color) => (
              <span
                key={color}
                style={{ backgroundColor: color }}
                className="size-6 rounded border border-white/20"
              />
            ))}
          </div>
          <button className="text-btn" onClick={removeStyle}>
            {tr("Detach style")}{" "}
          </button>
        </div>
      )}
      <div className="sources">
        <section className="card">
          <div className="row">
            <h3>
              <Film />
              {tr("Reference video")}{" "}
            </h3>
            <button className="text-btn" onClick={() => setLinkMode(!linkMode)}>
              {linkMode ? (
                <>
                  <Upload />
                  {tr("File")}{" "}
                </>
              ) : (
                <>
                  <Link2 />
                  {tr("Link")}{" "}
                </>
              )}
            </button>
          </div>
          <input
            ref={videoInputRef}
            type="file"
            hidden
            accept="video/*"
            aria-label={tr("Upload reference video")}
            onChange={(e) => {
              if (e.target.files?.[0]) loadReference(e.target.files[0]);
              e.target.value = "";
            }}
          />
          {linkMode ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                loadReference(refUrl.trim());
                setLinkMode(false);
              }}
            >
              <input
                required
                type="url"
                placeholder={tr("Direct video URL")}
                aria-label={tr("Direct video URL")}
                value={refUrl}
                onChange={(e) => setRefUrl(e.target.value)}
              />
              <button className="sub-action">{tr("Load video link")}</button>
            </form>
          ) : (
            <button
              className="drop"
              onClick={() => videoInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => drop(e, loadReference)}
            >
              <Upload />
              <strong>
                {loading
                  ? tr("Opening video…")
                  : videoFile?.name || reference?.filename || tr("Upload or drop video")}
              </strong>
              <small>
                {reference
                  ? `${reference.width} × ${reference.height} · ${reference.durationSec.toFixed(1)}s`
                  : videoFile
                    ? tr("Use server extraction")
                    : savedMedia.reference
                      ? "Relink " + savedMedia.reference
                      : "MP4, MOV, WebM"}
              </small>
            </button>
          )}
          {(reference || videoFile) && (
            <button className="text-btn mt-2" onClick={openAnalyzer}>
              <Sparkles />
              {tr("Reference Analyzer")}{" "}
            </button>
          )}
          {(reference || videoFile || savedMedia.reference || loading) && (
            <button className="text-btn mt-2" onClick={() => loadReference(null)}>
              <X />
              {tr("Remove reference")}{" "}
            </button>
          )}
        </section>
        <section className="card">
          <div className="row">
            <h3>
              <ImageIcon />
              {tr("Product / seed frame")}{" "}
            </h3>
            <button
              className="text-btn"
              onClick={() => setAssetTab(assetTab === "upload" ? "ai-image" : "upload")}
            >
              {assetTab === "upload" ? (
                <>
                  <Sparkles />
                  {tr("Prompt")}{" "}
                </>
              ) : (
                <>
                  <Upload />
                  {tr("File")}{" "}
                </>
              )}
            </button>
          </div>
          <input
            ref={imageInputRef}
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label={tr("Upload seed frame")}
            onChange={(e) => {
              if (e.target.files?.[0]) loadSeed(e.target.files[0]);
              e.target.value = "";
            }}
          />
          {assetTab === "upload" ? (
            <button
              className="drop"
              onClick={() => imageInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => drop(e, loadSeed)}
            >
              {seed ? <img src={seed.src} alt="" className="h-10 rounded" /> : <ImageIcon />}
              <strong>{seed?.name || tr("Upload or drop image")}</strong>
              <small>
                {seed
                  ? tr("Click to replace")
                  : savedMedia.seed
                    ? "Relink " + savedMedia.seed
                    : "PNG, JPG, WebP"}
              </small>
            </button>
          ) : (
            <div className="stack">
              <input
                aria-label={tr("Subject")}
                value={imgSubject}
                onChange={(e) => setImgSubject(e.target.value)}
              />
              <input
                aria-label={tr("Lighting")}
                value={imgLighting}
                onChange={(e) => setImgLighting(e.target.value)}
              />
              <input
                aria-label={tr("Style")}
                value={imgStyle}
                onChange={(e) => setImgStyle(e.target.value)}
              />
              <button className="sub-action" onClick={handleComposeImagePrompt}>
                {tr("Apply image prompt")}{" "}
              </button>
            </div>
          )}
          {(seed || savedMedia.seed) && (
            <button className="text-btn mt-2" onClick={() => loadSeed(null)}>
              <X />
              {tr("Remove seed")}{" "}
            </button>
          )}
        </section>
      </div>
      <section className="card">
        <div className="row">
          <h3>
            <Clapperboard />
            {tr("Video idea & script")}{" "}
          </h3>
          <button className="text-btn" onClick={handleSurpriseMe}>
            <Shuffle />
            {tr("Surprise me")}{" "}
          </button>
        </div>
        <textarea
          aria-label={tr("Video idea")}
          rows={3}
          placeholder={tr("Describe your subject, action, camera, style and mood…")}
          value={ideaPrompt}
          onChange={(e) => {
            onPromptEdit(ideaPrompt);
            setIdeaPrompt(e.target.value);
          }}
        />
        <div className="row wrap">
          <label className="camera">
            <Camera />
            <select
              value={selectedCameraId}
              aria-label={tr("Camera Rig Preset")}
              onChange={(e) => {
                onCameraPin(true);
                setSelectedCameraId(e.target.value);
              }}
            >
              {cameraDictionary.map((c) => (
                <option key={c.id} value={c.id}>
                  {tr(c.name)}
                </option>
              ))}
            </select>
          </label>
          <button className="action" disabled={isEnhancing || locked} onClick={handleEnhancePrompt}>
            <Wand2 />
            {isEnhancing ? tr("Enhancing…") : tr("Enhance prompt")}
          </button>
        </div>
        {cameraPinned && autoEnhance && (
          <button className="text-btn mt-2" onClick={() => onCameraPin(false)}>
            {tr("Allow learned camera choices")}{" "}
          </button>
        )}
        {formulaUsed && (
          <p className="mt-3 text-xs text-slate-400">
            {formulaUsed}
            {appliedSkills.length > 0 && " · " + appliedSkills.join(", ")}
          </p>
        )}
      </section>
      {launch}
      <section className="card board">
        <div className="row">
          <h3>
            <Layers />
            {tr("Storyboard")}{" "}
            <span>
              {beats.length} {tr("beats")}
            </span>
          </h3>
          <button className="text-btn" disabled={locked} onClick={handleAddBeat}>
            <Plus />
            {tr("Add beat")}{" "}
          </button>
        </div>
        <div className="beat headings">
          <span>{tr("Shot")}</span>
          <span>{tr("Camera")}</span>
          <span>{tr("Overlay text")}</span>
        </div>
        {beats.map((beat, idx) => {
          const start = beat.start;
          return (
            <div className="beat" data-active={playhead >= start && playhead < end(beat)} key={beat.id}>
              <button
                className="shot"
                title={beat.timecode + " · " + beat.transition}
                onClick={() => seekBeat(start)}
              >
                <span className="thumb">
                  {beat.graphic === "director-action" ? (
                    <span className="grid h-full place-items-center bg-indigo-950">
                      <Film size={16} />
                    </span>
                  ) : beat.asset && /\.(mp4|webm)$/.test(beat.asset) ? (
                    <video muted preload="metadata" src={"/api/media?id=" + beat.asset} />
                  ) : (
                    <img
                      src={beat.asset ? "/api/media?id=" + beat.asset : seed?.src || "/eclipse.png"}
                      alt=""
                      style={{ objectPosition: "50% " + [50, 93, 65, 35][idx % 4] + "%" }}
                    />
                  )}
                  <Play />
                </span>
                <span>
                  {tr(beat.shotType)}
                  <small>
                    {clock(start)} · {beat.durationSec}s
                  </small>
                </span>
              </button>
              <span className="rig" title={beat.transition}>
                {tr(beat.cameraMove)}
              </span>
              <input
                aria-label={`Beat ${idx + 1} overlay`}
                disabled={locked}
                value={beat.overlayText}
                onChange={(e) => {
                  const next = [...beats];
                  next[idx] = { ...beat, overlayText: e.target.value };
                  setBeats(next);
                }}
              />
              {beats.length > 1 && (
                <button
                  disabled={locked}
                  className="remove"
                  aria-label={`Remove beat ${idx + 1}`}
                  onClick={() => {
                    setBeats(beats.filter((b) => b.id !== beat.id));
                    seekBeat(0);
                  }}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}

import { useLanguage } from "./language";
