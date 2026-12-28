import { createReadStream, promises as fs } from "node:fs";
import { Readable } from "node:stream";
import path from "node:path";
export const formats: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
};
// Browsers seek using byte ranges, including during metadata loading.
export async function sendFile(request: Request, file: string, download = false) {
  const size = (await fs.stat(file).catch(() => null))?.size;
  if (!size) return new Response("File unavailable", { status: 404 });
  const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  const start = Number(range?.[1] || 0),
    end = Math.min(size - 1, Number(range?.[2] || size - 1));
  if (start > end)
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
  const headers = new Headers({
    "Content-Type": formats[path.extname(file).slice(1)],
    "Content-Length": String(end - start + 1),
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  if (download) headers.set("Content-Disposition", 'attachment; filename="studio-export.mp4"');
  if (range) headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, {
    status: range ? 206 : 200,
    headers,
  });
}
