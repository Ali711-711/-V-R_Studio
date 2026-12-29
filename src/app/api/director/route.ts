import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { assetKey } from "@/lib/timeline";
import { readJsonFile, updateJsonFile } from "@/lib/storage/json-store";
import { getKnowledge } from "@/lib/knowledge/store";
import { configured } from "@/lib/providers/adapters";
import { GoogleError, selectGoogleModel } from "@/lib/providers/google";
import { describeShots } from "@/lib/providers/vision";
import { config } from "@/lib/providers/server";
import { planShots } from "@/lib/director/plan";
import type { StyleDNA } from "@/types/studio";
export const runtime = "nodejs";
export async function GET() {
  return Response.json(configured(await config()), { headers: { "Cache-Control": "no-store" } });
}
const fail = (error: string) => Response.json({ error }, { status: 422 });
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    !req.headers.get("content-type")?.startsWith("application/json") ||
    !b ||
    typeof b.analysisId !== "string" ||
    !/^[\da-f-]{36}$/.test(b.analysisId) ||
    !assetKey(b.product) ||
    !/(jpg|png|webp)$/.test(b.product) ||
    typeof b.goal !== "string" ||
    !b.goal.trim() ||
    b.goal.length > 1000 ||
    [b.brand, b.oldBrand].some((v) => v !== undefined && (typeof v !== "string" || v.length > 60))
  )
    return fail("Provide a measured reference, product image and goal.");
  const dna = await readJsonFile<StyleDNA | null>("uploads/" + b.analysisId + ".json", null);
  if (!dna || dna.id !== b.analysisId) return fail("Reference not found. Extract it again.");
  const media = path.resolve("data/media");
  if (!(await fs.stat(path.join(media, b.product)).catch(() => null)))
    return fail("Reattach the product image.");
  const pack = b.packId ? (await getKnowledge()).external.find((p) => p.id === b.packId) : undefined;
  if (b.packId && !pack) return fail("Choose an existing skill pack.");
  const id = randomUUID();
  let plan;
  try {
    plan = planShots(dna, {
      id,
      goal: b.goal.trim(),
      oldBrand: b.oldBrand,
      brand: b.brand,
      product: b.product,
      pack,
    });
  } catch (e) {
    return fail((e as Error).message);
  }
  if (b.vision === true) {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) return fail("Gemini is unavailable. Disable visual planning or configure GEMINI_API_KEY.");
    try {
      plan = await describeShots(plan, {
        key,
        model: await selectGoogleModel("gemini", key, req.signal, b.geminiModel),
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(300000)]),
        send: fetch,
        read: async (name) => {
          if (!assetKey(name) || !name.endsWith(".jpg")) throw Error();
          return fs.readFile(path.join(media, name));
        },
      });
    } catch (e) {
      return fail(
        e instanceof GoogleError
          ? e.message
          : "Frame analysis failed locally. Check the reference samples and try again.",
      );
    }
  }
  if (dna.hasAudio && b.keepAudio !== false) {
    const file = path.resolve("data/uploads", dna.id + path.extname(dna.filename).toLowerCase());
    const audio = randomUUID() + ".wav";
    const out = path.join(media, audio);
    try {
      await promisify(execFile)(
        "ffmpeg",
        [
          "-v",
          "error",
          "-nostdin",
          "-protocol_whitelist",
          "file",
          "-format_whitelist",
          "mov,matroska,webm",
          "-i",
          file,
          "-t",
          String(plan.durationSec),
          "-map",
          "0:a:0",
          "-vn",
          "-ar",
          "48000",
          "-ac",
          "2",
          "-c:a",
          "pcm_s16le",
          out,
        ],
        { timeout: 45000, windowsHide: true, signal: req.signal },
      );
      plan.audio = audio;
    } catch {
      await fs.unlink(out).catch(() => {});
      return fail(
        "Could not extract the reference mix. Reattach the video or turn off Keep reference audio.",
      );
    }
  }
  await updateJsonFile("director/" + id + ".json", plan, () => plan);
  return Response.json(plan, { status: 201 });
}
