import type {
  Direction,
  DirectorPlan,
  ExternalPack,
  StyleDNA,
  Role,
  Track,
  EngineId,
  Clip,
} from "../../types/studio";
import { track, newClip, ordered, tick, frames } from "../timeline.ts";

export function brands(goal: string, old = "", brand = "") {
  const match = goal.match(
    /(?:replace|swap|change)\s+(?:all\s+)?(.{1,55}?)\s+(?:with|for|to)\s+([^.,;!\n]{1,55})/i,
  );
  const clean = (s: string) =>
    s
      .trim()
      .replace(/\s+(?:branding|logos?|labels?)$/i, "")
      .replace(/^["'“”]+|["'“”]+$/g, "");
  return { oldBrand: clean(old || match?.[1] || ""), brand: clean(brand || match?.[2] || "") };
}
export function exclusions(old: string) {
  return [
    old || "the original brand",
    "legacy logos, symbols, slogans and colors identifying the previous sponsor",
    "old branding on cans, packaging, clothing, jacket graphics, uniforms, patches, helmets, signage, shadows, glass and reflections",
    "watermarks, duplicate products, invented labels, subtitles and cuts within the shot",
  ].join("; ");
}
export function roleFields(role: Role, index: number, brand: string) {
  const action =
    role === "Action"
      ? [
          "Follow a fast subject accelerating through the environment. Keep the background moving and let the subject exit frame.",
          "Track a rapid change of direction with foreground parallax, streaks of light and airborne particles.",
          "Race alongside the subject through a burst of spray, then reveal the wider setting.",
        ][index % 3]
      : role === "Hero"
        ? "Reveal the full product with a sweeping light and moving background. Finish on the exact, legible front label."
        : "Glide across the packaging, showing texture and condensation. Pull focus onto the label.";
  return {
    role,
    action,
    camera:
      role === "Hero"
        ? "Cinematic Dolly-In"
        : role === "Close-up"
          ? "Slow Pan"
          : index % 2
            ? "Whip Pan"
            : "FPV 180° Orbit",
    text: role === "Action" ? "" : brand,
    sfx:
      role === "Action"
        ? "Air rush into impact"
        : role === "Close-up"
          ? "Detail accent"
          : "Product reveal hit",
  };
}
export function planShots(
  dna: StyleDNA,
  options: {
    id: string;
    goal: string;
    product: string;
    oldBrand?: string;
    brand?: string;
    pack?: ExternalPack;
    audio?: string;
  },
): DirectorPlan {
  const { goal, product, pack, id } = options;
  if (!dna.frameCount || !dna.cuts)
    throw Error("FFmpeg frame analysis is required. Install Gyan.FFmpeg and reanalyze.");
  if (!dna.scenes?.length || dna.scenes.length > 128)
    throw Error("Reanalyze a reference with up to 128 shots.");
  if ((dna.durationSec ?? dna.sampledSec) > 60 || dna.sampledSec < 4)
    throw Error("Choose a 4–60 second reference. No shots were truncated.");
  const { brand, oldBrand } = brands(goal, options.oldBrand, options.brand);
  if (brand && oldBrand && brand.toLowerCase() === oldBrand.toLowerCase())
    throw Error("Use different source and replacement brands.");
  const scenes = dna.scenes;
  if (scenes.some((s) => frames(s.end) <= frames(s.start)))
    throw Error("A shot is shorter than a timeline frame. Trim the reference and try again.");
  const shots = scenes.map((s, i): Direction => {
    const last = i === scenes.length - 1,
      fast = s.motion.startsWith("High") || s.end - s.start < 0.85;
    const role: Role = last
      ? "Hero"
      : fast || i % 2 === 1 || scenes.length === 2
        ? "Action"
        : "Close-up";
    const base = roleFields(role, i, brand);
    if (!base.text && role === "Hero") base.text = "Take the lead";
    const reason = last
      ? "Closing packshot"
      : fast
        ? "Rapid motion or short cut"
        : role === "Action"
          ? "Action beat"
          : "Detail beat";
    return {
      ...s,
      ...base,
      id: id + "-" + i,
      reason,
      revision: 0,
      lighting: [s.lighting, pack?.lighting[0]].filter(Boolean).join(" · "),
      camera: pack?.cameras.length ? pack.cameras[i % pack.cameras.length] : base.camera,
      transition:
        i === 0
          ? "Cut"
          : pack?.transitions.length
            ? pack.transitions[(i - 1) % pack.transitions.length]
            : fast
              ? "Whip Pan Left"
              : "Beat Flash Cut",
      easing: pack?.curves[0] || "cubic-bezier(0.22,1,0.36,1)",
      negative: exclusions(oldBrand),
    };
  });
  return {
    id,
    analysisId: dna.id,
    product,
    goal,
    brand,
    oldBrand,
    shots,
    aspectRatio: dna.aspectRatio ?? "16:9",
    durationSec: tick(dna.sampledSec),
    audio: options.audio,
    bpm: dna.bpm,
    accents: dna.accents ?? [],
    sources: dna.sources,
    notes: [...dna.diagnostics],
    pack: pack?.name,
  };
}
export function promptFor(
  plan: Pick<DirectorPlan, "brand" | "oldBrand" | "goal" | "aspectRatio">,
  s: Direction,
) {
  const hero = s.role !== "Action";
  const brand = plan.brand || "the supplied product";
  const positive = [
    "One continuous " +
      plan.aspectRatio +
      " commercial shot. " +
      (hero
        ? s.role + " of " + brand + ". Preserve the supplied product shape, artwork and typography."
        : "Dynamic action only. Unbranded clothing and props. No product insert or static packshot."),
    s.action,
    "Camera: " + s.camera + ". Lighting: " + s.lighting + ". Dominant tone " + s.color + ".",
    "High-energy cinematic realism. Keep titles out of the image. Leave room for post-production graphics.",
    "Creative brief: " + plan.goal.slice(0, 280),
  ].join(" ");
  const sanitized = plan.oldBrand
    ? positive.replace(
        new RegExp(plan.oldBrand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
        "the previous sponsor",
      )
    : positive;
  return { positive: sanitized, negative: exclusions(plan.oldBrand), lock: hero };
}

export type ShotOutput = { provider: EngineId; asset?: string };
export async function generateSequence(
  plan: DirectorPlan,
  ids: string[],
  run: (s: Direction) => Promise<ShotOutput>,
  progress: (plan: DirectorPlan, index: number) => void,
) {
  let latest = plan;
  for (const [i, id] of ids.entries()) {
    const s = latest.shots.find((c) => c.id === id);
    if (!s) throw Error("Unknown shot.");
    const result = await run(s);
    latest = {
      ...latest,
      shots: latest.shots.map((c) =>
        c.id !== id
          ? c
          : {
              ...c,
              asset: result.asset,
              provider: result.provider,
              revision: c.revision + 1,
              dirty: false,
            },
      ),
    };
    progress(latest, i);
  }
  return latest;
}
function range(s: Direction) {
  return [tick(s.start), tick(tick(s.end) - tick(s.start))];
}
function visual(plan: DirectorPlan, s: Direction) {
  const [start, duration] = range(s);
  const action = s.role === "Action";
  const local = !s.asset;
  return newClip(s.id, start, duration, {
    shotType: s.role + " · " + (local ? "Local" : "Video"),
    asset: s.asset ?? (action ? undefined : plan.product),
    graphic: local ? (action ? "director-action" : "director-hero") : "plain",
    cameraMove: s.camera,
    transition: s.transition,
    volume: 0,
    easingCurve: s.easing,
    audioCue: s.sfx,
    variant: s.revision,
    accent: s.color,
  });
}
function caption(s: Direction) {
  const [start, duration] = range(s);
  return newClip("text-" + s.id, start, duration, {
    overlayText: s.text,
    graphic: "tpl-glass-lower-third",
    shotType: s.text,
    cameraMove: "Locked Static",
  });
}
export function assemble(plan: DirectorPlan) {
  const { shots, durationSec: d } = plan;
  const grid = plan.accents.length
    ? plan.accents
    : plan.bpm
      ? Array.from({ length: Math.ceil((d * plan.bpm) / 60) }, (_, i) => (i * 60) / plan.bpm!)
      : [];
  const hits = shots.map((s) => {
    const [start, len] = range(s);
    const candidates = grid
      .filter((t) => t >= start && t < Math.min(start + 0.35, start + len))
      .sort((a, b) => a - b);
    const at = tick(candidates[0] ?? start);
    return { s, at: frames(at) >= frames(s.end) ? start : at };
  });
  return [
    track("V3", "Overlays", ordered(shots.filter((s) => s.text).map(caption))),
    track("V2", "B-roll"),
    track("V1", "Main shots", ordered(shots.map((s) => visual(plan, s)))),
    track(
      "A1",
      "Reference",
      plan.audio
        ? ordered([
            newClip("ref-" + plan.id, 0, d, {
              asset: plan.audio,
              shotType: "Reference mix",
              volume: 0.85,
            }),
          ])
        : [],
    ),
    track(
      "A2",
      "Music",
      plan.audio
        ? []
        : ordered([
            newClip("music-" + plan.id, 0, d, {
              asset: "pulse.wav",
              shotType: "Orbital pulse",
              volume: 0.35,
            }),
          ]),
    ),
    track(
      "A3",
      "SFX",
      ordered(
        hits.map(({ at, s }, i) =>
          newClip("hit-" + s.id, at, tick(Math.min(0.55, (hits[i + 1]?.at ?? d) - at)), {
            asset: "impact.wav",
            shotType: s.sfx,
            volume: 0.26,
          }),
        ),
      ),
    ),
  ];
}
// A retake updates only that shot and its linked title. Keep all manual trims,
// other assets, track controls, user-added tracks and the reference mix.
export function replaceShot(tracks: Track[], plan: DirectorPlan, id: string) {
  const shot = plan.shots.find((s) => s.id === id)!;
  const old = tracks.find((t) => t.id === "V1")?.clips.find((c) => c.id === id);
  if (!old) throw Error("The linked shot was deleted. Assemble the sequence again.");
  return tracks.map((t) => {
    if (!["V1", "V3", "A3"].includes(t.id)) return t;
    if (t.locked) throw Error("Unlock " + t.id + " before regenerating.");
    if (t.id === "A3")
      return {
        ...t,
        clips: t.clips.map((c) => (c.id === "hit-" + id ? { ...c, shotType: shot.sfx } : c)),
      };
    const next = t.id === "V1" ? visual(plan, shot) : caption(shot);
    const previous = t.clips.find((c) => c.id === next.id);
    const clips = t.clips.filter((c) => c.id !== next.id);
    if (t.id === "V3" && !shot.text) return { ...t, clips: ordered(clips) };
    const { start, durationSec } = previous ?? old;
    if (clips.some((c) => c.start < tick(start + durationSec) && tick(c.start + c.durationSec) > start))
      throw Error("Clear space for the linked title on V3.");
    const updated: Clip = { ...next, start, durationSec, offset: previous?.offset ?? 0 };
    return { ...t, clips: ordered([...clips, updated]) };
  });
}
export function validPlan(p: DirectorPlan) {
  return (
    p &&
    typeof p.id === "string" &&
    /^[0-9a-f-]{36}$/.test(p.id) &&
    [p.goal, p.brand, p.oldBrand, p.product].every((s) => typeof s === "string") &&
    Array.isArray(p.notes) &&
    Array.isArray(p.sources) &&
    Array.isArray(p.shots) &&
    p.shots.length > 0 &&
    p.shots.length <= 128 &&
    p.shots.every(
      (s) =>
        s &&
        ["Hero", "Action", "Close-up"].includes(s.role) &&
        [
          s.id,
          s.action,
          s.text,
          s.reason,
          s.camera,
          s.transition,
          s.sfx,
          s.lighting,
          s.motion,
          s.color,
          s.negative,
          s.easing,
        ].every((v) => typeof v === "string") &&
        Number.isFinite(s.start) &&
        Number.isFinite(s.end) &&
        s.end > s.start,
    )
  );
}
