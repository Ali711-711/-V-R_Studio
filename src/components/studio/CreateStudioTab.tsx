"use client";

import React, { useRef, useState } from "react";
import {
  Clapperboard,
  Film,
  Image as ImageIcon,
  Layers,
  Plus,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import type {
  AspectRatio,
  BeatSpec,
  CameraMoveSpec,
  EngineId,
  ReferenceAnalysis,
} from "@/types/studio";

interface CreateStudioTabProps {
  aspectRatio: AspectRatio;
  durationSec: number;
  engine: EngineId;
  autoEnhance: boolean;
  ideaPrompt: string;
  setIdeaPrompt: (val: string) => void;
  selectedCameraId: string;
  setSelectedCameraId: (id: string) => void;
  beats: BeatSpec[];
  setBeats: (beats: BeatSpec[]) => void;
  referenceName: string | null;
  onReferenceUpload: (file: File) => void;
  onExtractStyleDNA: () => void;
  onSaveProject: () => void;
  cameraDictionary: CameraMoveSpec[];
  activeReference: ReferenceAnalysis;
  onNotify: (msg: string) => void;
}

const SURPRISE_IDEAS = [
  "A sleek matte-black wireless headphone levitating over dark obsidian water ripples, catching electric violet rim light as precision sound waves pulse outward",
  "Fast-paced SaaS product launch reel showing a glowing dark-mode analytics dashboard morphing into 3D floating metric cards with kinetic headline callouts",
  "Luxury watch macro commercial in a rain-slicked Tokyo neon alley, slow-motion water droplets bouncing off brushed titanium",
  "Minimalist skincare bottle emerging from frosted obsidian glass with soft golden hour caustics and crisp editorial typography",
];

export function CreateStudioTab({
  aspectRatio,
  durationSec,
  engine,
  autoEnhance,
  ideaPrompt,
  setIdeaPrompt,
  selectedCameraId,
  setSelectedCameraId,
  beats,
  setBeats,
  referenceName,
  onReferenceUpload,
  onExtractStyleDNA,
  onSaveProject,
  cameraDictionary,
  activeReference,
  onNotify,
}: CreateStudioTabProps) {
  const videoInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [refUrl, setRefUrl] = useState("");
  const [assetTab, setAssetTab] = useState<"upload" | "ai-image">("upload");
  const [seedImagePreview, setSeedImagePreview] = useState<string | null>(null);
  const [seedImageName, setSeedImageName] = useState<string | null>(null);
  const [imgSubject, setImgSubject] = useState("Matte obsidian studio desk with floating holographic timeline");
  const [imgLighting, setImgLighting] = useState("Electric indigo rim light + soft key fill");
  const [imgStyle, setImgStyle] = useState("Commercial product photography, 35mm anamorphic");

  const [isEnhancing, setIsEnhancing] = useState(false);
  const [appliedSkills, setAppliedSkills] = useState<string[]>([]);
  const [formulaUsed, setFormulaUsed] = useState<string | null>(null);

  const handleVideoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onReferenceUpload(file);
    }
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSeedImageName(file.name);
    const url = URL.createObjectURL(file);
    setSeedImagePreview(url);
    onNotify(`Loaded seed frame: ${file.name}`);
  };

  const handleSurpriseMe = () => {
    const next =
      SURPRISE_IDEAS[Math.floor(Math.random() * SURPRISE_IDEAS.length)];
    setIdeaPrompt(next);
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
          useLocalSkills: autoEnhance,
          mode: "video",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Enhancement failed");
      setIdeaPrompt(data.enhancedPrompt);
      setBeats(data.beats);
      setAppliedSkills(data.appliedSkills || []);
      setFormulaUsed(data.formulaUsed || null);
      onNotify(`Enhanced prompt & generated ${data.beats.length}-beat storyboard.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to enhance prompt");
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleComposeImagePrompt = () => {
    const composed = `${imgSubject}, dark studio setting, ${imgStyle}, ${imgLighting}, ${aspectRatio} composition, 4K sharp focus`;
    setIdeaPrompt(composed);
    onNotify("Composed structured image-to-video seed prompt (image/SKILL.md).");
  };

  const handleAddBeat = () => {
    const nextNum = beats.length + 1;
    const newBeat: BeatSpec = {
      id: `beat-${Date.now()}`,
      beatNumber: nextNum,
      timecode: `00:${((nextNum - 1) * 3).toFixed(1).padStart(4, "0")} – 00:${(nextNum * 3).toFixed(1).padStart(4, "0")}`,
      durationSec: 3.0,
      shotType: "Custom Beat",
      cameraMove: cameraDictionary[0]?.name || "Cinematic Dolly-In",
      transition: "Beat Flash Cut",
      overlayText: "NEW CALLOUT",
      audioCue: "Percussive hit",
      easingCurve: "cubic-bezier(0.22, 1, 0.36, 1)",
    };
    setBeats([...beats, newBeat]);
  };

  return (
    <div className="space-y-5">
      {/* Top Row: Reference Dropzone + Seed Frame */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Reference Video Dropzone */}
        <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4 shadow-lg shadow-black/20">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">
                Reference Video (Style DNA)
              </h2>
            </div>
            <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
              {referenceName ? "Loaded" : "Starter DNA"}
            </span>
          </div>

          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/*"
            onChange={handleVideoFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="group flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#0F1424]/80 px-4 py-5 text-center transition hover:border-indigo-500/60 hover:bg-indigo-950/20"
          >
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 transition group-hover:scale-105">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-xs font-medium text-slate-200">
              {referenceName || "Drop or click to upload MP4 / MOV / WEBM"}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Active DNA: {activeReference.bpm} BPM • {activeReference.cutCount} cuts • {activeReference.aspectRatio}
            </p>
          </button>

          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={refUrl}
              onChange={(e) => setRefUrl(e.target.value)}
              placeholder="Or paste local path / reference URL..."
              className="flex-1 rounded-lg border border-white/10 bg-[#0A0D18] px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={onExtractStyleDNA}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/90 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Extract DNA
            </button>
          </div>
        </div>

        {/* Seed Frame / Asset Zone */}
        <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4 shadow-lg shadow-black/20">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-violet-400" />
              <h2 className="text-sm font-semibold text-white">
                Seed Frame / Visual Anchor
              </h2>
            </div>
            <div className="flex rounded-lg border border-white/10 bg-[#0A0D18] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setAssetTab("upload")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  assetTab === "upload"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Upload Image
              </button>
              <button
                type="button"
                onClick={() => setAssetTab("ai-image")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  assetTab === "ai-image"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                AI Image Prompt
              </button>
            </div>
          </div>

          {assetTab === "upload" ? (
            <>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="flex h-[124px] w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-white/15 bg-[#0F1424]/80 p-3 text-center transition hover:border-violet-500/60"
              >
                {seedImagePreview ? (
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={seedImagePreview}
                      alt="Seed frame"
                      className="h-24 w-24 rounded-lg object-cover border border-white/10"
                    />
                    <div className="text-left">
                      <p className="text-xs font-medium text-white">{seedImageName}</p>
                      <p className="text-[11px] text-slate-400">Click to replace seed frame</p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <ImageIcon className="mx-auto mb-1.5 h-5 w-5 text-violet-400" />
                    <p className="text-xs font-medium text-slate-200">
                      Upload a start frame, product UI, or keyframe
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      PNG, JPG, WEBP • Used for image-to-video & Remotion overlays
                    </p>
                  </div>
                )}
              </button>
            </>
          ) : (
            <div className="space-y-2">
              <input
                type="text"
                value={imgSubject}
                onChange={(e) => setImgSubject(e.target.value)}
                placeholder="Subject + Setting..."
                className="w-full rounded-lg border border-white/10 bg-[#0A0D18] px-3 py-1.5 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={imgLighting}
                  onChange={(e) => setImgLighting(e.target.value)}
                  placeholder="Lighting..."
                  className="rounded-lg border border-white/10 bg-[#0A0D18] px-3 py-1.5 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={imgStyle}
                  onChange={(e) => setImgStyle(e.target.value)}
                  placeholder="Style & Camera..."
                  className="rounded-lg border border-white/10 bg-[#0A0D18] px-3 py-1.5 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleComposeImagePrompt}
                className="w-full rounded-lg border border-violet-500/40 bg-violet-600/20 py-1.5 text-xs font-medium text-violet-200 transition hover:bg-violet-600/35"
              >
                Apply Structured Image Prompt to Director Box
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Video Idea & Cinematic Motion Prompt */}
      <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4 shadow-lg shadow-black/20">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clapperboard className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">
              Video Idea & Cinematic Motion Prompt
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedCameraId}
              onChange={(e) => setSelectedCameraId(e.target.value)}
              aria-label="Camera Rig Preset"
              className="rounded-lg border border-white/10 bg-[#0A0D18] px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              {cameraDictionary.map((cam) => (
                <option key={cam.id} value={cam.id}>
                  Rig: {cam.name} ({cam.precisionLevel})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSurpriseMe}
              className="rounded-lg border border-white/10 bg-[#0F1424] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/25 hover:text-white"
            >
              Surprise Me
            </button>
          </div>
        </div>

        <textarea
          rows={3}
          value={ideaPrompt}
          onChange={(e) => setIdeaPrompt(e.target.value)}
          placeholder="Describe your video idea (Subject + Action + Camera + Style + Mood)..."
          className="w-full rounded-xl border border-white/10 bg-[#0A0D18] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span>Engine: <strong className="text-slate-200">{engine}</strong></span>
            <span>•</span>
            <span>Target: <strong className="text-slate-200">{aspectRatio} / {durationSec}s</strong></span>
            {formulaUsed && (
              <>
                <span>•</span>
                <span className="text-indigo-300">{formulaUsed}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isEnhancing}
              onClick={handleEnhancePrompt}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-950/50 transition hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {isEnhancing
                ? "Enhancing..."
                : "Enhance Prompt using V&R + Local Skills"}
            </button>
            <button
              type="button"
              onClick={onSaveProject}
              className="rounded-xl border border-white/15 bg-[#0F1424] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-indigo-500/60 hover:text-white"
            >
              Save to Queue
            </button>
          </div>
        </div>

        {appliedSkills.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
            <span className="text-[11px] text-slate-400">Routed Local Skills:</span>
            {appliedSkills.map((skill) => (
              <span
                key={skill}
                className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-300"
              >
                {skill}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Shot-by-Shot Storyboard / Edit Plan */}
      <div className="rounded-2xl border border-white/10 bg-[#151B2E]/90 p-4 shadow-lg shadow-black/20">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-violet-400" />
            <h2 className="text-sm font-semibold text-white">
              Shot-by-Shot Storyboard & Beat Sheet
            </h2>
          </div>
          <button
            type="button"
            onClick={handleAddBeat}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0F1424] px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-indigo-500/50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Beat
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2 pr-3">#</th>
                <th className="pb-2 pr-3">Timecode</th>
                <th className="pb-2 pr-3">Shot Type</th>
                <th className="pb-2 pr-3">Camera Rig</th>
                <th className="pb-2 pr-3">Transition</th>
                <th className="pb-2 pr-3">Overlay Text</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {beats.map((beat, idx) => (
                <tr key={beat.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-3 font-semibold text-indigo-300">
                    {beat.beatNumber}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-300">
                    {beat.timecode}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-200">{beat.shotType}</td>
                  <td className="py-2.5 pr-3">
                    <span className="rounded-md bg-violet-500/15 px-2 py-0.5 text-[11px] text-violet-200">
                      {beat.cameraMove}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">{beat.transition}</td>
                  <td className="py-2.5 pr-3">
                    <input
                      type="text"
                      value={beat.overlayText}
                      onChange={(e) => {
                        const next = [...beats];
                        next[idx] = { ...beat, overlayText: e.target.value };
                        setBeats(next);
                      }}
                      className="w-full min-w-[140px] rounded border border-white/10 bg-[#0A0D18] px-2 py-1 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
