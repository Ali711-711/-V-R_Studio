import { NextResponse } from "next/server";
import { clock } from "@/lib/timing";
import { getKnowledge } from "@/lib/knowledge/store";
import { applyRhythm, imageParts } from "@/lib/knowledge/planning";
import type { VideoPromptParts } from "@/types/studio";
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
      cameraPinned?: boolean;
      styleId?: string;
      action?: string;
      mode?: "video" | "image";
    };

    const rawIdea = typeof body?.idea === "string" ? body.idea.trim() : "";
    if (!rawIdea) {
      return NextResponse.json({ error: "Please enter a video idea or prompt first." }, { status: 400 });
    }

    if (
      (body.durationSec !== undefined && !Number.isFinite(body.durationSec)) ||
      (body.aspectRatio && !["9:16", "16:9", "1:1", "4:5"].includes(body.aspectRatio))
    ) {
      return NextResponse.json({ error: "Invalid studio settings." }, { status: 400 });
    }
    const aspectRatio: AspectRatio = body.aspectRatio || "9:16";
    const durationSec = Math.max(4, Math.min(60, body.durationSec || 15));
    const knowledge = await getKnowledge();
    const cameras = knowledge.cameras;
    const preferred = body.useLocalSkills !== false ? knowledge.preferred : null;
    const cameraId =
      body.cameraPinned === false || !body.cameraId
        ? (preferred?.cameraId ?? body.cameraId)
        : body.cameraId;
    const camera = cameras.find((c) => c.id === cameraId) ?? cameras[0];
    const style = knowledge.styles.find((p) => p.id === body.styleId);
    const dna = style?.dna;

    const localSkills = body.useLocalSkills !== false ? await getLocalSkills() : [];
    const activeSkills = localSkills.filter(
      (s) =>
        s.enabled &&
        (s.category === "video-motion" ||
          s.category === "image-design" ||
          s.category === "copy-creative"),
    );
    // Use bounded, built-in directions by category. No local markdown is executed.
    const directions = {
      "video-motion": "ease into the camera move and hold the final frame",
      "image-design": "separate foreground and background with directional rim light",
      "copy-creative": "leave uncluttered space for a headline overlay",
    };
    const hints = [
      ...new Set(activeSkills.map((skill) => directions[skill.category as keyof typeof directions])),
    ];

    const video: VideoPromptParts = {
      subject: rawIdea,
      action:
        typeof body.action === "string" && body.action.trim()
          ? body.action.trim()
          : "reveal the main subject in a single clear action",
      camera: camera.promptToken,
      style: dna
        ? `cinematic ${aspectRatio} framing, ${dna.lighting} light, palette ${dna.palette.join(" ")}, ${dna.motion ?? "steady framing"}`
        : `cinematic ${aspectRatio} framing, obsidian and indigo color grade`,
      mood: preferred?.mood || "dramatic studio atmosphere",
    };
    const parts =
      body.mode === "image"
        ? imageParts(rawIdea, "commercial photography", "soft key light", aspectRatio, dna)
        : video;
    const enhancedPrompt = Object.values(parts).join(", ");
    const beatCount = durationSec <= 8 ? 3 : 4;
    const perBeat = Number((durationSec / beatCount).toFixed(1));
    const beats: BeatSpec[] = Array.from({ length: beatCount }, (_, idx) => {
      const start = Number((idx * perBeat).toFixed(1));
      const end = idx === beatCount - 1 ? durationSec : Number(((idx + 1) * perBeat).toFixed(1));
      const cam = cameras[(idx + (body.cameraId ? 0 : 1)) % cameras.length];
      const shotLabels = [
        "Hook / Visual Slam",
        "Core Subject Action",
        "Detail / Feature Orbit",
        "Brand Reveal & CTA",
      ];
      const transitions = ["Beat Flash Cut", "Whip Pan", "Smooth Scale Morph", "Clean Iris Fade"];
      const overlays = [
        rawIdea.split(" ").slice(0, 4).join(" ").toUpperCase(),
        "PRECISION MOTION",
        "A CLOSER LOOK",
        "V&R STUDIO",
      ];

      return {
        id: `beat-${Date.now()}-${idx + 1}`,
        beatNumber: idx + 1,
        timecode: `${clock(start)} – ${clock(end)}`,
        durationSec: Number((end - start).toFixed(1)),
        shotType: shotLabels[idx] || `Beat ${idx + 1}`,
        cameraMove: idx === 0 ? camera.name : cam.name,
        transition: (idx === 0 && preferred?.transition) || transitions[idx] || "Cross Dissolve",
        overlayText: overlays[idx] || "V&R STUDIO",
        audioCue: idx === 0 ? "Impact riser + beat drop" : "Rhythmic pulse sync",
        easingCurve: idx === 0 ? camera.easingCurve : cam.easingCurve,
      };
    });

    return NextResponse.json({
      enhancedPrompt: [enhancedPrompt, ...hints].join(", "),
      beats: applyRhythm(beats, durationSec, dna),
      parts,
      cameraId: camera.id,
      learnedPattern: preferred
        ? [camera.id === preferred.cameraId ? camera.name : "", preferred.transition, preferred.mood]
            .filter(Boolean)
            .join(" · ")
        : null,
      appliedSkills: activeSkills.map((skill) => skill.name).slice(0, 6),
      formulaUsed:
        body.mode === "image"
          ? "Subject + Setting + Style + Lighting + Composition + Technical (image/SKILL.md)"
          : "Subject + Action + Camera + Style + Mood (video/SKILL.md)",
    });
  } catch (err) {
    return NextResponse.json({ error: "Failed to enhance prompt" }, { status: 500 });
  }
}
