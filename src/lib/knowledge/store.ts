import "server-only";
import { readJsonFile, updateJsonFile } from "@/lib/storage/json-store";
import { CAMERA_DICTIONARY, MOTION_TEMPLATES } from "./seed-data";
import { RECIPES } from "./recipes";
import { remember, score, summarize, type Feedback } from "./evolution";
import type { ExternalPack, Knowledge, StudioProject, StylePack, StyleDNA } from "@/types/studio";

export const EXTERNAL = "knowledge/motion_skills/external.json";
const STYLES = "knowledge/style_dna/packs.json";
const FEEDBACK = "knowledge/feedback_memory/projects.json";

async function collection<T>(key: string, initial: T[]) {
  const existing = await readJsonFile<T[] | null>(key, null);
  if (existing !== null) {
    if (!Array.isArray(existing)) throw Error("Invalid knowledge collection");
    return existing;
  }
  return updateJsonFile(key, initial, (entries) => entries);
}

export async function getKnowledge(): Promise<Knowledge> {
  const [styles, rows, cameras, motion, recipes, external] = await Promise.all([
    collection<StylePack>(STYLES, []),
    collection<Feedback>(FEEDBACK, []),
    collection("knowledge/camera_dictionary/moves.json", CAMERA_DICTIONARY),
    collection("knowledge/motion_skills/templates.json", MOTION_TEMPLATES),
    collection("knowledge/editing_recipes/filters.json", RECIPES),
    collection<ExternalPack>(EXTERNAL, []),
  ]);
  return {
    ...summarize(rows),
    cameras,
    motion,
    recipes,
    external,
    styles: styles.map((pack) => ({
      ...pack,
      confidence: score(rows.filter((r) => r.styleId === pack.id)).confidence,
    })),
  };
}

export async function savePack(dna: StyleDNA, name: string) {
  const entry: StylePack = { id: dna.id, dna, name, savedAt: new Date().toISOString() };
  await updateJsonFile<StylePack[]>(STYLES, [], (list) =>
    list.some((p) => p.id === entry.id) ? list : [entry, ...list],
  );
}

export async function recordFeedback(project: StudioProject) {
  await updateJsonFile<Feedback[]>(FEEDBACK, [], (rows) => remember(rows, project));
}
