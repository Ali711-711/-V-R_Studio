export type AspectRatio = "9:16" | "16:9" | "1:1" | "4:5";
export type Resolution = "720p" | "1080p" | "4K";
export type EngineId = "remotion-local" | "veo-gemini" | "runway-gen4" | "kling-4" | "comfyui-local";

export type StudioTab = "create" | "analyzer" | "skills" | "templates" | "projects";

export type PipelineStage = "idle" | "analyze" | "plan" | "design" | "render" | "done";

/**
 * Prompt anatomy aligned with local video/SKILL.md:
 * subject + action + camera + style + mood
 */
export interface VideoPromptParts {
  subject: string;
  action: string;
  camera: string;
  style: string;
  mood: string;
}

/**
 * Prompt anatomy aligned with local image/SKILL.md:
 * Subject + Setting + Style + Lighting + Composition + Technical
 */
export interface ImagePromptParts {
  subject: string;
  setting: string;
  style: string;
  lighting: string;
  composition: string;
  technical: string;
}

/**
 * Beat-sheet entry aligned with video/SKILL.md ("Reverse-Engineer a Viral Edit")
 */
export interface BeatSpec {
  id: string;
  beatNumber: number;
  timecode: string;
  durationSec: number;
  shotType: string;
  cameraMove: string;
  transition: string;
  overlayText: string;
  audioCue: string;
  easingCurve: string;
}

export interface CameraMoveSpec {
  id: string;
  name: string;
  category: "push-pull" | "orbit" | "tracking" | "whip-impact" | "aerial" | "pan" | "static";
  promptToken: string;
  easingCurve: string;
  defaultDurationSec: number;
  precisionLevel: "Higgsfield-Grade" | "Pro" | "Standard";
}

export interface LocalSkillEntry {
  id: string;
  name: string;
  source: "agents-skills" | "codex-system" | "plugin-skill";
  path: string;
  description: string;
  category: "video-motion" | "image-design" | "copy-creative" | "growth-strategy" | "engineering";
  enabled: boolean;
  version?: string;
}

export interface SystemDependency {
  id: string;
  name: string;
  category: "runtime" | "media-binary" | "python-media" | "local-ai";
  installed: boolean;
  version: string | null;
  path: string | null;
  requiredFor: string;
  installCommand: string;
}

export interface SkillPack {
  id: string;
  name: string;
  level: 1 | 2 | 3 | 4 | 5;
  category: "camera" | "motion" | "color" | "editing" | "prompt";
  description: string;
  sourceLayer: "Layer 1: Local Bridge" | "Layer 2: Internal Learning" | "Layer 3: External Registry";
  itemsCount: number;
  score: number;
}

export interface MotionTemplate {
  id: string;
  name: string;
  category: "Kinetic Type" | "HUD & Callouts" | "Camera Rig" | "Transitions" | "Product Reveal";
  engine: "Remotion" | "Framer Motion" | "FFmpeg Filter";
  easing: string;
  durationSec: number;
  tags: string[];
  description: string;
  transformOrigin: string;
}

export interface ReferenceAnalysis {
  id: string;
  filename: string;
  durationSec: number;
  fps: number;
  aspectRatio: AspectRatio;
  bpm: number;
  cutCount: number;
  avgCutLengthSec: number;
  palette: string[];
  cameraProfile: string[];
  signatureMoves: string[];
  typographyCues: string[];
  audioEnergy: "High-Impact" | "Dynamic Build" | "Ambient Minimal" | "Beat-Driven";
  analyzedAt: string;
  mode: "ffprobe-real" | "metadata-preview";
}

export interface StudioProject {
  theme?: import("../lib/polish").Look;
  master?: number;
  updatedAt?: string;
  director?: DirectorPlan;
  tracks?: Track[];
  seedAsset?: string;
  styleId?: string;
  promptBeforeEdit?: string;
  id: string;
  title: string;
  aspectRatio: AspectRatio;
  durationSec: number;
  resolution: Resolution;
  engine: EngineId;
  status: "Draft" | "Planned" | "Ready to Render" | "Approved" | "Needs Tweak";
  createdAt: string;
  prompt: string;
  cameraId?: string;
  autoEnhance?: boolean;
  seedName?: string | null;
  referenceName: string | null;
  beats: BeatSpec[];
  rating: "approved" | "needs-tweak" | null;
  savedAsSkill: boolean;
}

export interface ReferenceMedia {
  filename: string;
  src: string;
  durationSec: number;
  width: number;
  height: number;
  aspectRatio: AspectRatio;
}

export interface SeedFrame {
  asset?: string;
  name: string;
  src: string;
}

export interface StyleDNA {
  scenes?: SceneSample[];
  accents?: number[];
  id: string;
  filename: string;
  analyzedAt: string;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  aspectRatio: AspectRatio | null;
  sampledSec: number;
  frameCount: number;
  palette: string[];
  lighting: string | null;
  brightness: number | null;
  motion: string | null;
  flowPx: number | null;
  cuts: number[] | null;
  shots: number[];
  avgShotSec: number | null;
  bpm: number | null;
  rmsDb: number | null;
  hasAudio: boolean | null;
  sources: string[];
  diagnostics: string[];
  signatureMoves: string[];
}
export interface StylePack {
  id: string;
  name: string;
  savedAt: string;
  dna: StyleDNA;
}
export interface Recipe {
  id: string;
  name: string;
  filter: string;
}
export interface Knowledge {
  external: ExternalPack[];
  styles: (StylePack & { confidence: number })[];
  cameras: CameraMoveSpec[];
  motion: MotionTemplate[];
  recipes: Recipe[];
  level: number;
  confidence: number;
  points: number;
  reviewed: number;
  edits: number;
  preferred: {
    mood?: string;
    cameraId: string;
    transition: string;
    confidence: number;
    styleId?: string;
  } | null;
}

export interface Clip extends BeatSpec {
  font?: "Cairo" | "Tajawal" | "Arial";
  textSize?: number;
  textY?: number;
  textX?: number;
  textColor?: string;
  speed?: number;
  accent?: string;
  variant?: number;
  start: number;
  volume: number;
  asset?: string;
  offset: number;
  graphic: string;
  gainDb?: number;
}
export interface Track {
  id: string;
  name: string;
  locked: boolean;
  muted: boolean;
  hidden: boolean;
  clips: Clip[];
}
export type Edit = {
  theme?: import("../lib/polish").Look;
  master?: number;
  tracks: Track[];
  seedAsset?: string;
  aspectRatio: AspectRatio;
  resolution: Resolution;
  durationSec: number;
};

export type ExternalPack = {
  id: string;
  name: string;
  source: string;
  savedAt: string;
  tools: string[];
  cameras: string[];
  curves: string[];
  transitions: string[];
  lighting: string[];
  durations: number[];
  graphics: string[];
};
export type SceneSample = {
  start: number;
  end: number;
  lighting: string;
  motion: string;
  color: string;
  rmsDb: number | null;
  thumbnail?: string;
};
export type Role = "Hero" | "Close-up" | "Action";
export type Direction = SceneSample & {
  id: string;
  role: Role;
  camera: string;
  transition: string;
  text: string;
  sfx: string;
  action: string;
  reason: string;
  negative: string;
  easing: string;
  revision: number;
  provider?: EngineId;
  asset?: string;
  dirty?: boolean;
};
export type DirectorPlan = {
  id: string;
  analysisId: string;
  goal: string;
  product: string;
  oldBrand: string;
  brand: string;
  aspectRatio: AspectRatio;
  durationSec: number;
  audio?: string;
  bpm: number | null;
  accents: number[];
  shots: Direction[];
  notes: string[];
  pack?: string;
  sources: string[];
};
