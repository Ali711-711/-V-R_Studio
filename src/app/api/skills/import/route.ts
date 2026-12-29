import { parseGuide, documentationUrl } from "@/lib/knowledge/imports";
import { download } from "@/lib/providers/download";
import { updateJsonFile } from "@/lib/storage/json-store";
import { EXTERNAL } from "@/lib/knowledge/store";
import type { ExternalPack } from "@/types/studio";
export const runtime = "nodejs";
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const error = (error: string) => Response.json({ error }, { status: 422 });
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    !req.headers.get("content-type")?.startsWith("application/json") ||
    typeof body?.name !== "string" ||
    !body.name.trim() ||
    body.name.length > 80 ||
    typeof body.source !== "string" ||
    body.source.length > 50000
  )
    return error("Enter a pack name and up to 50,000 characters.");
  let raw = body.source.trim(),
    source = "Pasted guide";
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https:\/\//i.test(raw) && /^[\w+.-]+:\/\//.test(raw))
    return error("Only public HTTPS links are supported.");
  if (/^https:\/\//i.test(raw)) {
    try {
      if (raw.length > 2048) throw Error();
      const url = documentationUrl(raw);
      source = new URL(raw).origin + new URL(raw).pathname;
      raw = (await download(url, 2 * 1024 * 1024, AbortSignal.timeout(15000))).toString("utf8");
      if (!raw.trim() || raw.includes("\0")) throw Error();
    } catch {
      return error(
        "Could not retrieve a public HTTPS guide or repository README. Remove query parameters or paste the relevant text.",
      );
    }
  }
  let pack;
  try {
    pack = parseGuide(body.name.trim(), source, raw);
  } catch {
    return error("No supported camera, lighting, animation, easing or timing cues found.");
  }
  await updateJsonFile<ExternalPack[]>(EXTERNAL, [], (list) => [
    pack,
    ...list.filter((p) => p.name !== pack.name),
  ]);
  return Response.json({ pack }, { status: 201 });
}
