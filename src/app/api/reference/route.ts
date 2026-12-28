import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { extract } from "@/lib/analysis/extract";
import { updateJsonFile } from "@/lib/storage/json-store";

export const runtime = "nodejs";
const maxBytes = 256 * 1024 * 1024;
let busy = false;
function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

// Raw binary POST avoids buffering a potentially large multipart body.
export async function POST(request: Request) {
  if (busy) return fail("Another extraction is running. Try again shortly.", 429);
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail("Use the local studio.", 403);
  let filename: string;
  try {
    filename = decodeURIComponent(request.headers.get("x-video-name") ?? "");
  } catch {
    return fail("Invalid filename.", 400);
  }
  const ext = path.extname(filename).toLowerCase();
  if (
    !request.body ||
    ![".mov", ".mp4", ".webm"].includes(ext) ||
    /[\\/\x00-\x1f]/.test(filename) ||
    filename.length > 255
  )
    return fail("Choose an MP4, MOV or WebM file.", 415);
  if (Number(request.headers.get("content-length")) > maxBytes)
    return fail("Upload limit is 256 MiB.", 413);
  const id = randomUUID();
  const dir = path.join(process.cwd(), "data", "uploads");
  const file = path.join(dir, id + ext);
  busy = true;
  let keep = false;
  try {
    await fs.mkdir(dir, { recursive: true });
    const handle = await fs.open(file, "wx+", 0o600);
    try {
      const reader = request.body.getReader();
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > maxBytes) {
          await reader.cancel();
          return fail("Upload limit is 256 MiB.", 413);
        }
        await handle.writeFile(value);
      }
      const header = Buffer.alloc(64);
      await handle.read(header, 0, 64, 0);
      const match =
        ext === ".webm"
          ? header.readUInt32BE(0) === 0x1a45dfa3 && header.includes("webm")
          : ["ftyp", "moov", "wide", "free", "mdat"].includes(header.toString("ascii", 4, 8));
      if (size < 32 || !match) return fail("Container does not match the file extension.", 415);
    } finally {
      await handle.close();
    }
    const dna = await extract(file, id, filename);
    if (!dna.frameCount && !dna.width && !dna.diagnostics.some((s) => s.includes("not found")))
      return fail("No readable video stream. Check the file and codec.", 422);
    await updateJsonFile(`uploads/${id}.json`, dna, () => dna);
    keep = true;
    return Response.json(dna);
  } catch {
    return fail("Could not process the reference. Check local storage and retry.", 500);
  } finally {
    busy = false;
    if (!keep) await fs.unlink(file).catch(() => {});
  }
}
