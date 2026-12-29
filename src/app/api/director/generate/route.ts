import { readJsonFile } from "@/lib/storage/json-store";
import { engines } from "@/lib/providers/adapters";
import { GoogleError } from "@/lib/providers/google";
import { generate } from "@/lib/providers/server";
import type { DirectorPlan } from "@/types/studio";
export const runtime = "nodejs";
const fail = (error: string, status = 422) => Response.json({ error }, { status });
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    !req.headers.get("content-type")?.startsWith("application/json") ||
    !b ||
    typeof b.planId !== "string" ||
    !/^[a-f0-9-]{36}$/.test(b.planId) ||
    !engines.includes(b.engine) ||
    !b.shot
  )
    return fail("Invalid generation request.");
  const plan = await readJsonFile<DirectorPlan | null>("director/" + b.planId + ".json", null);
  const base = plan?.shots.find((s) => s.id === b.shot.id);
  if (!plan || !base) return fail("Plan missing. Analyze the reference again.");
  const { action, role, camera, lighting, text } = b.shot;
  if (
    !["Action", "Hero", "Close-up"].includes(role) ||
    [action, camera, lighting].some((v) => typeof v !== "string" || !v.trim() || v.length > 500) ||
    typeof text !== "string" ||
    text.length > 180
  )
    return fail("Check shot direction and text.");
  if (plan.oldBrand && text.toLowerCase().includes(plan.oldBrand.toLowerCase()))
    return fail("Remove the original brand from the title.");
  const engine = b.remote === true ? b.engine : "remotion-local";
  const timeout = AbortSignal.timeout(18 * 60 * 1000);
  try {
    const result = await generate(
      engine,
      plan,
      { ...base, action, role, camera, lighting, text },
      AbortSignal.any([req.signal, timeout]),
      b.veoModel,
    );
    return Response.json(result);
  } catch (e) {
    if (e instanceof GoogleError) return fail(e.message, 502);
    const status = (e as Error).message.match(/^Provider HTTP (\d{3})$/)?.[1];
    const message = timeout.aborted
      ? "Provider timed out. Check the remote job before retrying."
      : status
        ? "Provider HTTP " + status + ". Check credentials, model access and credits."
        : "Generation failed. Check the provider job, model or workflow, FFmpeg and ffprobe.";
    return fail(message, 502);
  }
}
