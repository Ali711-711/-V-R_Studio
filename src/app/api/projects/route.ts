import { validPlan } from "@/lib/director/plan";
import { validEdit } from "@/lib/timeline";
import type { Edit } from "@/types/studio";
import { getKnowledge, recordFeedback } from "@/lib/knowledge/store";
import { NextResponse } from "next/server";
import { readJsonFile, updateJsonFile } from "@/lib/storage/json-store";
import { INITIAL_PROJECTS } from "@/lib/knowledge/seed-data";
import type { StudioProject } from "@/types/studio";

const PROJECTS_FILE = "projects.json";

export async function GET() {
  const projects = await readJsonFile<StudioProject[]>(PROJECTS_FILE, INITIAL_PROJECTS);
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<StudioProject>;
    if (
      !body ||
      (body.director !== undefined && !validPlan(body.director)) ||
      ((body.tracks !== undefined || body.seedAsset !== undefined) && !validEdit(body as Edit)) ||
      typeof body.prompt !== "string" ||
      (!body.prompt.trim() && !body.tracks) ||
      (!body.tracks && (body.master !== undefined || body.theme !== undefined)) ||
      (body.title !== undefined && typeof body.title !== "string") ||
      !["9:16", "16:9", "1:1", "4:5"].includes(body.aspectRatio ?? "9:16") ||
      !["720p", "1080p", "4K"].includes(body.resolution ?? "1080p") ||
      !["remotion-local", "veo-gemini", "runway-gen4", "kling-4", "comfyui-local"].includes(
        body.engine ?? "remotion-local",
      ) ||
      (body.durationSec !== undefined &&
        (!Number.isFinite(body.durationSec) || body.durationSec < 4 || body.durationSec > 60)) ||
      [body.seedName, body.referenceName, body.cameraId].some(
        (v) => v != null && typeof v !== "string",
      ) ||
      (body.beats !== undefined &&
        (!Array.isArray(body.beats) ||
          body.beats.some(
            (b) =>
              !b ||
              !Number.isFinite(b.durationSec) ||
              b.durationSec <= 0 ||
              !Number.isInteger(b.beatNumber) ||
              [
                b.id,
                b.timecode,
                b.cameraMove,
                b.shotType,
                b.transition,
                b.overlayText,
                b.audioCue,
                b.easingCurve,
              ].some((value) => typeof value !== "string"),
          )))
    ) {
      return NextResponse.json({ error: "Check the prompt, settings and beats." }, { status: 400 });
    }

    if (
      (body.styleId !== undefined &&
        !(await getKnowledge()).styles.some((pack) => pack.id === body.styleId)) ||
      (body.promptBeforeEdit !== undefined && typeof body.promptBeforeEdit !== "string")
    ) {
      return NextResponse.json({ error: "Invalid style or edit." }, { status: 400 });
    }
    const newProject: StudioProject = {
      master: body.master,
      theme: body.theme,
      updatedAt: new Date().toISOString(),
      styleId: body.styleId,
      director: body.director,
      promptBeforeEdit: body.promptBeforeEdit,
      id: `proj-${crypto.randomUUID()}`,
      title: body.title?.trim() || "Untitled Studio Cut",
      aspectRatio: body.aspectRatio || "9:16",
      durationSec: body.durationSec || 15,
      resolution: body.resolution || "1080p",
      engine: body.engine || "remotion-local",
      status: "Planned",
      autoEnhance: body.autoEnhance !== false,
      cameraId: body.cameraId,
      seedName: body.seedName ?? null,
      createdAt: new Date().toISOString(),
      prompt: body.prompt || "",
      referenceName: body.referenceName ?? null,
      tracks: body.tracks,
      seedAsset: body.seedAsset,
      beats: body.tracks?.find((t) => t.id === "V1")?.clips ?? body.beats ?? [],
      rating: null,
      savedAsSkill: false,
    };

    const updated = await updateJsonFile(PROJECTS_FILE, INITIAL_PROJECTS, (projects) => [
      newProject,
      ...projects,
    ]);
    await recordFeedback(newProject);
    return NextResponse.json({ project: newProject, projects: updated }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "Failed to save project" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id?: string;
      rating?: StudioProject["rating"];
      savedAsSkill?: boolean;
      status?: StudioProject["status"];
    };
    const { id, rating, savedAsSkill } = body;
    if (
      typeof id !== "string" ||
      (rating !== "approved" &&
        rating !== "needs-tweak" &&
        !(savedAsSkill !== undefined && rating == null)) ||
      (savedAsSkill !== undefined && typeof savedAsSkill !== "boolean")
    ) {
      return NextResponse.json({ error: "Invalid project feedback" }, { status: 400 });
    }
    const updated = await updateJsonFile(PROJECTS_FILE, INITIAL_PROJECTS, (projects) =>
      projects.map(
        (p): StudioProject =>
          p.id !== id
            ? p
            : {
                ...p,
                rating: savedAsSkill !== undefined ? p.rating : (rating ?? null),
                savedAsSkill: savedAsSkill ?? p.savedAsSkill,
                status:
                  savedAsSkill !== undefined
                    ? p.status
                    : rating === "approved"
                      ? "Approved"
                      : "Needs Tweak",
              },
      ),
    );
    if (!updated.some((p) => p.id === id)) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    await recordFeedback(updated.find((p) => p.id === id)!);
    return NextResponse.json({ projects: updated });
  } catch (err) {
    return NextResponse.json({ error: "Failed to update project" }, { status: 500 });
  }
}
