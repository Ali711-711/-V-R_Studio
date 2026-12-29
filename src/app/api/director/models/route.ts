import {
  configuredModels,
  GoogleError,
  listModels,
  normalize,
  preferred,
  type Purpose,
} from "@/lib/providers/google";

export const runtime = "nodejs";
const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(req: Request) {
  if (req.headers.get("sec-fetch-site") === "cross-site")
    return reply({ error: "Invalid request." }, 403);
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return reply({ error: "Set GEMINI_API_KEY in .env.local and restart the studio." }, 503);
  try {
    const models = await listModels(key, req.signal);
    const env = configuredModels();
    function describe(kind: Purpose) {
      const options = models[kind];
      const id = normalize(env[kind], kind);
      // Return only IDs from Google's validated catalog, never raw environment values.
      const invalid = !!env[kind] && !options.includes(id);
      return { options, invalid, defaultId: invalid ? "" : id || preferred(kind, options) };
    }
    return reply({ gemini: describe("gemini"), veo: describe("veo") });
  } catch (e) {
    return reply(
      { error: e instanceof GoogleError ? e.message : "Could not read Google’s model list." },
      502,
    );
  }
}
