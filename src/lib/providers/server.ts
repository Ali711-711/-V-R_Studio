import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID, randomInt } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import sharp from "sharp";
import { adapter, localEndpoint, pause, type ProviderConfig } from "./adapters";
import { configuredModels, selectGoogleModel } from "./google";
import { download } from "./download";
import { frames } from "@/lib/timeline";
import { promptFor } from "@/lib/director/plan";
import type { EngineId, Direction, DirectorPlan } from "@/types/studio";

const run = promisify(execFile);
const media = path.resolve("data/media");
const max = 256 * 1024 ** 2;
export async function config(): Promise<ProviderConfig> {
  const env = process.env;
  const result: ProviderConfig = {
    gemini: env.GEMINI_API_KEY?.trim(),
    veoModel: configuredModels(env).veo,
    runway: env.RUNWAY_API_KEY,
    runwayModel: env.RUNWAY_MODEL || "gen4.5",
    klingKey: env.KLING_ACCESS_KEY,
    klingSecret: env.KLING_SECRET_KEY,
    klingModel: env.KLING_MODEL || "kling-v2-6",
  };
  if (env.COMFYUI_URL) {
    try {
      const workflow = async (role: string) => {
        const text = await fs.readFile(path.resolve("data/providers/comfy-" + role + ".json"), "utf8");
        if (
          !text.includes('"{{prompt}}"') ||
          !text.includes('"{{negative}}"') ||
          text.includes('"{{image}}"') !== (role === "hero")
        )
          throw Error();
        return JSON.parse(text);
      };
      result.comfy = localEndpoint(env.COMFYUI_URL);
      result.workflows = { hero: await workflow("hero"), action: await workflow("action") };
    } catch {
      /* Status exposes only the absence of a usable local workflow. */
    }
  }
  return result;
}
export async function generate(
  engine: EngineId,
  plan: DirectorPlan,
  s: Direction,
  signal: AbortSignal,
  model?: unknown,
) {
  const c = await config();
  if (engine === "veo-gemini" && c.gemini)
    c.veoModel = await selectGoogleModel("veo", c.gemini, signal, model);
  const client = adapter(engine, c, {
    send: fetch,
    delay: pause,
    file: (url, signal, key) => download(url, max, signal, key),
  });
  if (!client.configured || engine === "remotion-local") return { provider: "remotion-local" };
  const { positive, negative, lock } = promptFor(plan, s);
  const image = lock
    ? await sharp(path.join(media, plan.product))
        .rotate()
        .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#111525" })
        .jpeg({ quality: 92 })
        .toBuffer()
    : undefined;
  const { video, provider } = await client.generate(
    {
      prompt: positive,
      negative,
      image,
      portrait: plan.aspectRatio === "9:16" || plan.aspectRatio === "4:5",
      seconds: s.end - s.start,
      seed: randomInt(1, 2147483647),
    },
    signal,
  );
  if (!video?.length || video.length > max) throw Error();
  const asset = randomUUID() + ".mp4",
    input = path.join(media, asset + ".part"),
    target = path.join(media, asset);
  const args = [
    "-v",
    "error",
    "-protocol_whitelist",
    "file",
    "-format_whitelist",
    "mov,matroska,webm",
    "-i",
    input,
  ];
  const options = { timeout: 120000, windowsHide: true, signal };
  try {
    await fs.writeFile(input, video, { flag: "wx" });
    const { stdout } = await run(
      "ffprobe",
      [
        ...args,
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=duration:format=duration",
        "-of",
        "json",
      ],
      options,
    );
    const info = JSON.parse(stdout);
    const duration = Number(info.streams[0].duration) || Number(info.format.duration);
    if (!(duration > 0 && duration <= 300)) throw Error();
    const n = frames(s.end) - frames(s.start);
    await run(
      "ffmpeg",
      [
        "-nostdin",
        ...args,
        "-map",
        "0:v:0",
        "-an",
        "-vf",
        "setpts=(PTS-STARTPTS)*" +
          n / (duration * 30) +
          ",fps=30,tpad=stop_mode=clone:stop_duration=1,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-frames:v",
        String(n),
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "fast",
        "-movflags",
        "+faststart",
        target,
      ],
      options,
    );
    return { provider, asset };
  } catch (e) {
    await fs.unlink(target).catch(() => {});
    throw e;
  } finally {
    await fs.unlink(input).catch(() => {});
  }
}
