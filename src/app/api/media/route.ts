import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { formats, sendFile } from "@/lib/media/files";
import { assetKey } from "@/lib/timeline";
export const runtime = "nodejs";
const root = path.resolve("data/media");
export function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!assetKey(id)) return new Response(null, { status: 404 });
  return sendFile(request, path.join(["impact.wav", "pulse.wav"].includes(id) ? "public" : root, id));
}
export async function POST(request: Request) {
  const ext = request.headers.get("x-media-format") ?? "";
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    !Object.hasOwn(formats, ext) ||
    !request.body
  )
    return Response.json(
      { error: "Use an image, MP4, WebM, MP3, WAV, M4A or Ogg file." },
      { status: 415 },
    );
  const id = randomUUID() + "." + ext;
  const file = path.join(root, id);
  await fs.mkdir(root, { recursive: true });
  const fd = await fs.open(file, "wx+", 0o600);
  let keep = false;
  try {
    const reader = request.body.getReader();
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 256 * 1024 * 1024) {
        await reader.cancel();
        return Response.json({ error: "Media limit is 256 MiB." }, { status: 413 });
      }
      await fd.writeFile(value);
    }
    const b = Buffer.alloc(64);
    await fd.read(b, 0, b.length, 0);
    const tag = (pos: number) => b.toString("latin1", pos, pos + 4);
    const ok: Record<string, boolean> = {
      jpg: b.readUInt16BE(0) === 0xffd8,
      png: b.readUInt32BE(0) === 0x89504e47,
      webp: tag(0) === "RIFF" && tag(8) === "WEBP",
      mp4: tag(4) === "ftyp",
      m4a: tag(4) === "ftyp",
      webm: b.readUInt32BE(0) === 0x1a45dfa3 && b.includes("webm"),
      wav: tag(0) === "RIFF" && tag(8) === "WAVE",
      mp3: tag(0).startsWith("ID3") || (b.readUInt16BE(0) & 0xffe0) === 0xffe0,
      ogg: tag(0) === "OggS",
    };
    if (!ok[ext] || size < 32)
      return Response.json({ error: "The file header does not match its format." }, { status: 415 });
    keep = true;
    return Response.json({ id }, { status: 201 });
  } finally {
    await fd.close();
    if (!keep) await fs.unlink(file).catch(() => {});
  }
}
