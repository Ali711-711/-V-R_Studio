import { getKnowledge, savePack } from "@/lib/knowledge/store";
import { readJsonFile } from "@/lib/storage/json-store";
import type { StyleDNA } from "@/types/studio";

export async function GET() {
  return Response.json(await getKnowledge(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (
    typeof body?.id !== "string" ||
    !/^[0-9a-f-]{36}$/.test(body.id) ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.length > 80
  )
    return Response.json({ error: "Provide an analysis ID and a pack name." }, { status: 400 });
  // Never trust a browser-supplied palette, metric or filesystem path.
  const dna = await readJsonFile<StyleDNA | null>(`uploads/${body.id}.json`, null);
  if (!dna?.frameCount || dna.id !== body.id)
    return Response.json({ error: "Extract video frames before saving a pack." }, { status: 422 });
  await savePack(dna, body.name.trim());
  return GET();
}
