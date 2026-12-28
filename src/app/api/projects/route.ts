import { NextResponse } from "next/server";
import { readJsonFile, writeJsonFile } from "@/lib/storage/json-store";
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
    const projects = await readJsonFile<StudioProject[]>(PROJECTS_FILE, INITIAL_PROJECTS);

    const newProject: StudioProject = {
      id: `proj-${Date.now()}`,
      title: body.title?.trim() || "Untitled Studio Cut",
      aspectRatio: body.aspectRatio || "9:16",
      durationSec: body.durationSec || 15,
      resolution: body.resolution || "1080p",
      engine: body.engine || "remotion-local",
      status: body.status || "Planned",
      createdAt: new Date().toISOString(),
      prompt: body.prompt || "",
      referenceName: body.referenceName ?? null,
      beats: body.beats || [],
      rating: null,
      savedAsSkill: false,
    };

    const updated = [newProject, ...projects];
    await writeJsonFile(PROJECTS_FILE, updated);
    return NextResponse.json({ project: newProject, projects: updated }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save project" },
      { status: 500 }
    );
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
    if (!body.id) {
      return NextResponse.json({ error: "Project id is required" }, { status: 400 });
    }

    const projects = await readJsonFile<StudioProject[]>(PROJECTS_FILE, INITIAL_PROJECTS);
    const updated = projects.map((p) => {
      if (p.id !== body.id) return p;
      return {
        ...p,
        rating: body.rating !== undefined ? body.rating : p.rating,
        savedAsSkill: body.savedAsSkill !== undefined ? body.savedAsSkill : p.savedAsSkill,
        status:
          body.status ??
          (body.rating === "approved"
            ? "Approved"
            : body.rating === "needs-tweak"
              ? "Needs Tweak"
              : p.status),
      };
    });

    await writeJsonFile(PROJECTS_FILE, updated);
    return NextResponse.json({ projects: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update project" },
      { status: 500 }
    );
  }
}
