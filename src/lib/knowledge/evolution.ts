import type { StudioProject } from "@/types/studio";

export type Feedback = {
  id: string;
  cameraId: string;
  transition: string;
  styleId?: string;
  rating: StudioProject["rating"];
  bookmarked: boolean;
  promptEdit?: { before: string; after: string };
  updatedAt: string;
};

export function remember(rows: Feedback[], project: StudioProject): Feedback[] {
  const entry: Feedback = {
    id: project.id,
    cameraId: project.cameraId ?? "",
    transition: project.beats[0]?.transition ?? "",
    styleId: project.styleId,
    rating: project.rating,
    bookmarked: project.savedAsSkill,
    promptEdit:
      project.promptBeforeEdit && project.promptBeforeEdit !== project.prompt
        ? { before: project.promptBeforeEdit, after: project.prompt }
        : undefined,
    updatedAt: new Date().toISOString(),
  };
  // One current vote per snapshot. Repeated clicks cannot inflate maturity.
  return [entry, ...rows.filter((row) => row.id !== entry.id)];
}

export function score(rows: Feedback[]) {
  let positive = 0,
    negative = 0;
  for (const row of rows) {
    if (row.rating === "approved") positive += 2;
    if (row.rating === "needs-tweak") negative += 2;
    if (row.bookmarked) positive++;
  }
  // Neutral prior. With no votes there is no confidence to report.
  const confidence =
    positive + negative ? Math.round((100 * (positive + 1)) / (positive + negative + 2)) : 0;
  return { confidence, points: Math.max(0, positive - negative) };
}

export function summarize(rows: Feedback[]) {
  const { points, confidence } = score(rows);
  const patterns = new Map<string, Feedback[]>();
  for (const row of rows) {
    if (!row.cameraId || !row.transition) continue;
    const key = JSON.stringify([row.cameraId, row.transition, row.styleId]);
    const group = patterns.get(key) ?? [];
    group.push(row);
    patterns.set(key, group);
  }
  // Only reuse known descriptive words added by the editor, never their script.
  const moods = [
    "cinematic",
    "dreamy",
    "playful",
    "moody",
    "warm",
    "calm",
    "energetic",
    "dramatic",
    "minimalist",
    "serene",
    "tense",
  ];
  function learnedMood(group: Feedback[]) {
    const edits = group.filter((r) => r.promptEdit && r.rating === "approved");
    return moods.find((word) =>
      edits.some(
        ({ promptEdit: e }) =>
          e?.after.toLowerCase().split(/\W+/).includes(word) &&
          !e.before.toLowerCase().split(/\W+/).includes(word),
      ),
    );
  }
  const preferred =
    Array.from(patterns.values())
      .map((group) => ({
        mood: learnedMood(group),
        cameraId: group[0].cameraId,
        transition: group[0].transition,
        styleId: group[0].styleId,
        confidence: score(group).confidence,
      }))
      .filter((p) => p.confidence > 50)
      .sort((a, b) => b.confidence - a.confidence)[0] ?? null;
  return {
    points,
    confidence,
    preferred,
    level: 1 + [1, 4, 8, 14].filter((n) => points >= n).length,
    reviewed: rows.filter((r) => r.rating || r.bookmarked).length,
    edits: rows.filter((r) => r.promptEdit).length,
  };
}
