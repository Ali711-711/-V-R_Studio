import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { speechAdapters, type VoiceService } from "@/lib/providers/tts";
import { edgeVoices } from "@/lib/providers/edge";
import { validSpeech } from "@/lib/voice";
export const runtime = "nodejs";
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("voices") === "edge") {
    if (req.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
    try {
      return Response.json({ voices: await edgeVoices() }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return Response.json(
        { error: "Voice list unavailable. Check Microsoft connectivity or use the built-in choices." },
        { status: 502 },
      );
    }
  }
  const states = await Promise.all(
    Object.entries(speechAdapters).map(async ([id, adapter]) => [id, await adapter.ready()]),
  );
  return Response.json(Object.fromEntries(states), {
    headers: { "Cache-Control": "no-store" },
  });
}
export async function POST(req: Request) {
  const error = (message: string, status: number) => Response.json({ error: message }, { status });
  if (
    !["same-origin", "none", null].includes(req.headers.get("sec-fetch-site")) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return error("Invalid request.", 403);
  const s = await req.json().catch(() => null);
  if (!validSpeech(s) || typeof s.provider !== "string" || !Object.hasOwn(speechAdapters, s.provider))
    return error("Check the voice and script.", 400);
  const adapter = speechAdapters[s.provider as VoiceService];
  if (!(await adapter.ready()))
    return error("Speech provider unavailable. Check setup and restart.", 503);
  try {
    const bytes = await adapter.speak(s);
    const wav = adapter.extension === "wav";
    if (
      bytes.length < 128 ||
      bytes.length > 32 * 1024 * 1024 ||
      !(wav
        ? bytes.toString("ascii", 0, 4) === "RIFF"
        : bytes.toString("ascii", 0, 3) === "ID3" || (bytes.readUInt16BE(0) & 0xffe0) === 0xffe0)
    )
      throw Error();
    const id = randomUUID() + "." + adapter.extension;
    const dir = path.resolve("data/media");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, id), bytes, { flag: "wx", mode: 0o600 });
    return Response.json({ id }, { status: 201 });
  } catch {
    return error("Speech failed. Check the selected service, network, voice and credits.", 502);
  }
}
