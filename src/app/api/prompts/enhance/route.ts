import { NextResponse } from "next/server";
import { CAMERA_DICTIONARY } from "@/lib/knowledge/seed-data";
import { getLocalSkills } from "@/lib/skills/local-bridge";
import type { AspectRatio, BeatSpec } from "@/types/studio";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      idea?: string;
      aspectRatio?: AspectRatio;
      durationSec?: number;
      cameraId?: string;
      useLocalSkills?: boolean;
      mode?: "video" | "image";
    };

    const rawIdea = (body.idea || "").trim();
    if (!rawIdea) {
      return NextResponse.json(
        { error: "Please enter a video idea or prompt first." },
        { status: 400 }
      );
    }

    const aspectRatio: AspectRatio = body.aspectRatio || "9:16";
    const durationSec = Math.max(4, Math.min(60, body.durationSec || 15));
    const camera =
      CAMERA_DICTIONARY.find((c) => c.id === body.cameraId) || CAMERA_DICTIONARY[0];

    const localSkills = body.useLocalSkills !== false ? await getLocalSkills() : [];
    const activeSkills = localSkills
      .filter((s) => s.enabled && (s.category === "video-motion" || s.category === "image-design" || s.category === "copy-creative"))
      .map((s) => s.name);

    const enhancedPrompt =
      body.mode === "image"
        ? `${rawIdea}, clean dark obsidian studio environment, dramatic electric-violet rim lighting with soft key fill, ${aspectRatio} framing, shallow depth of field, 4K commercial photography`
        : `${rawIdea}, ${camera.promptToken}, obsidian & indigo cinematic color grading, crisp programmatic kinetic typography overlay (safe-zone aligned for ${aspectRatio}), high-contrast studio mood, 60fps`;

    const beatCount = durationSec <= 8 ? 3 : 4;
    const perBeat = Number((durationSec / beatCount).toFixed(1));
    const beats: BeatSpec[] = Array.from({ length: beatCount }, (_, idx) => {
      const start = Number((idx * perBeat).toFixed(1));
      const end = idx === beatCount - 1 ? durationSec : Number(((idx + 1) * perBeat).toFixed(1));
      const cam = CAMERA_DICTIONARY[(idx + (body.cameraId ? 0 : 1)) % CAMERA_DICTIONARY.length];
      const shotLabels = ["Hook / Visual Slam", "Core Subject Action", "Detail / Feature Orbit", "Brand Reveal & CTA"];
      const transitions = ["Beat Flash Cut", "Whip Pan", "Smooth Scale Morph", "Clean Iris Fade"];
      const overlays = [
        rawIdea.split(" ").slice(0, 4).join(" ").toUpperCase(),
        "PRECISION MOTION",
        "STYLE DNA MATCHED",
        "V&R STUDIO",
      ];

      return {
        id: `beat-${Date.now()}-${idx + 1}`,
        beatNumber: idx + 1,
        timecode: `00:${start.toFixed(1).padStart(4, "0")} – 00:${end.toFixed(1).padStart(4, "0")}`,
        durationSec: Number((end - start).toFixed(1)),
        shotType: shotLabels[idx] || `Beat ${idx + 1}`,
        cameraMove: idx === 0 ? camera.name : cam.name,
        transition: transitions[idx] || "Cross Dissolve",
        overlayText: overlays[idx] || "V&R STUDIO",
        audioCue: idx === 0 ? "Impact riser + beat drop" : "Rhythmic pulse sync",
        easingCurve: cam.easingCurve,
      };
    });

    return NextResponse.json({
      enhancedPrompt,
      beats,
      appliedSkills: activeSkills.slice(0, 6),
      formulaUsed:
        body.mode === "image"
          ? "Subject + Setting + Style + Lighting + Composition + Technical (image/SKILL.md)"
          : "Subject + Action + Camera + Style + Mood (video/SKILL.md)",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to enhance prompt" },
      { status: 500 }
    );
  }
}
