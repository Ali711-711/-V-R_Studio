// Server-side Google Developer API transport. Only GoogleError messages may
// cross the route boundary. Never forward an exception, full response or URL.
export const googleBase = "https://generativelanguage.googleapis.com/v1beta/";
export class GoogleError extends Error {}
export type Purpose = "gemini" | "veo";
export type Catalog = Record<Purpose, string[]>;
const setting = { gemini: "GEMINI_MODEL", veo: "VEO_MODEL" };
const method = { gemini: "generateContent", veo: "predictLongRunning" };
const idPattern = /^(gemini|veo)-[a-z0-9][a-z0-9._-]{0,110}$/i;

export function normalize(value: unknown, kind: Purpose) {
  if (typeof value !== "string") return "";
  const id = value.trim().replace(/^models\//, "");
  return idPattern.exec(id)?.[1] === kind ? id : "";
}

function clean(text: unknown, key: string) {
  if (typeof text !== "string") return "";
  let value = text;
  for (const secret of [key, encodeURIComponent(key)])
    if (secret) value = value.replaceAll(secret, "[redacted]");
  return value
    .replace(/(?:https?|gs):\/\/[^\s<>"]+/gi, "[link]")
    .replace(
      /(?:authorization|x-goog-api-key|api[_ -]?key|access_token|token|signature|key)\s*["']?\s*[:=]\s*["']?(?:Bearer\s+)?[^\s"',;&]+/gi,
      "[redacted]",
    )
    .replace(/Bearer\s+\S+|AIza[\w-]+|ya29\.[\w.-]+|[\w+/=-]{55,}/gi, "[redacted]")
    .replace(/\b[\w.+-]+@[\w.-]+\.\w+\b/g, "[email]")
    .replace(/\b(projects?[\s/:]+|consumer\s+)(?:\d+|[a-z\d-]{6,})\b/gi, "$1[redacted]")
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 420);
}
const codeName = (s: unknown) => (typeof s === "string" && /^[A-Z][A-Z_0-9]{1,55}$/.test(s) ? s : "");
export function googleFailure(context: string, key: string, error: unknown, http?: number) {
  const e = error as { message?: unknown; status?: unknown; code?: unknown; details?: unknown };
  const details = Array.isArray(e?.details) ? e.details : [];
  const status = codeName(e?.status);
  const reason = details.map((d) => codeName(d?.reason)).find(Boolean);
  const retry = details
    .map((d) => d?.retryDelay)
    .find((t) => typeof t === "string" && /^\d{1,6}(\.\d+)?s$/.test(t));
  const message = clean(e?.message, key);
  const code = http
    ? "HTTP " + http
    : typeof e?.code === "number"
      ? "operation code " + e.code
      : "Operation failed";
  const info = [code, status, reason, message].filter(Boolean).join(" · ");
  let hint = "";
  if (/API_KEY|api key|UNAUTHENTICATED|HTTP 401/i.test(info))
    hint = "Check GEMINI_API_KEY and its API restrictions.";
  else if (/quota|billing|RESOURCE_EXHAUSTED|HTTP 429|operation code 8\b/i.test(info))
    hint = "Check the project’s billing tier, model quota and rate limits.";
  else if (/HTTP 404|NOT_FOUND|operation code 5\b/.test(info))
    hint = "Refresh Google models in Skills & Setup. Check model access and API version.";
  else if (/HTTP 403|PERMISSION_DENIED|operation code 7\b/.test(info))
    hint = "Check API access, key restrictions, region and billing.";
  else if (http && http >= 500) hint = "Google may be unavailable. Check the job before retrying.";
  const safe = [context, info, hint, retry ? "Retry after " + retry + "." : ""]
    .filter(Boolean)
    .join(" · ");
  return new GoogleError(key ? safe.replaceAll(key, "[redacted]") : safe);
}

// Use the API key header only. No automatic retries of generation requests.
export async function googleJson(
  send: typeof fetch,
  path: string,
  key: string,
  signal: AbortSignal,
  context: string,
  body?: object,
) {
  let r: Response;
  try {
    r = await send(googleBase + path, {
      signal,
      method: body ? "POST" : "GET",
      redirect: "error",
      cache: "no-store",
      headers: { "x-goog-api-key": key, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    if (signal.aborted) throw new GoogleError(context + " · Request cancelled or timed out.");
    throw new GoogleError(
      context + " · Could not reach Google. Check your internet connection and proxy.",
    );
  }
  const data = await r.json().catch(() => null);
  if (!r.ok || data?.error) throw googleFailure(context, key, data?.error, r.ok ? undefined : r.status);
  if (!data || typeof data !== "object")
    throw new GoogleError(context + " · Google returned an unreadable response.");
  return data;
}

export async function listModels(
  key: string,
  signal: AbortSignal,
  send: typeof fetch = fetch,
): Promise<Catalog> {
  const catalog: Catalog = { gemini: [], veo: [] };
  const seen = new Set<string>();
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  let token = "";
  do {
    if (seen.has(token) || seen.size >= 30)
      throw new GoogleError("Google returned an incomplete model list. Refresh in Skills & Setup.");
    seen.add(token);
    const query = new URLSearchParams({ pageSize: "1000" });
    if (token) query.set("pageToken", token);
    const page = await googleJson(send, "models?" + query, key, timeout, "Google ListModels");
    if (page.models !== undefined && !Array.isArray(page.models))
      throw new GoogleError("Invalid Google model list.");
    for (const item of page.models ?? []) {
      for (const kind of ["gemini", "veo"] as const) {
        const id = normalize(item?.name, kind);
        if (
          !id ||
          id.includes(key) ||
          !Array.isArray(item?.supportedGenerationMethods) ||
          !item.supportedGenerationMethods.includes(method[kind])
        )
          continue;
        // Image-only, speech, embedding, and live models cannot return our shot JSON.
        if (
          kind === "gemini" &&
          /(?:^|[-.])(tts|audio|live|image|embedding|robotics|computer-use|deep-research)(?:[-.]|$)/i.test(
            id,
          )
        )
          continue;
        if (!catalog[kind].includes(id)) catalog[kind].push(id);
      }
    }
    token = typeof page.nextPageToken === "string" ? page.nextPageToken : "";
  } while (token);
  return catalog;
}

export function preferred(kind: Purpose, models: string[]) {
  // Prefer stable models, then general Flash for planning and standard Veo for video.
  const rank = (id: string) =>
    Number(/preview|experimental|-exp\b/i.test(id)) * 4 +
    (kind === "gemini"
      ? /-flash(?:-|$)/.test(id)
        ? Number(id.includes("lite"))
        : 2
      : Number(/fast|lite/.test(id)));
  return (
    [...models].sort((a, b) => rank(a) - rank(b) || b.localeCompare(a, "en", { numeric: true }))[0] ?? ""
  );
}

export function configuredModels(env: NodeJS.ProcessEnv = process.env) {
  return {
    gemini: env.GEMINI_MODEL?.trim() || env.GEMINI_PLANNER_MODEL?.trim() || "",
    veo: env.VEO_MODEL?.trim() || "",
  };
}
export function resolveModel(kind: Purpose, models: string[], value: unknown, key: string) {
  const model = normalize(value, kind);
  if (value && (!model || model.includes(key)))
    throw new GoogleError("Invalid " + setting[kind] + " ID. Choose a Google model in Skills & Setup.");
  if (!models.length)
    throw new GoogleError(
      "Google lists no " +
        kind +
        " models supporting " +
        method[kind] +
        " for this key. Check model access, region and billing in Google AI Studio.",
    );
  if (model && !models.includes(model))
    throw new GoogleError(
      model +
        " · Not listed for " +
        method[kind] +
        " with this key. Choose an available " +
        setting[kind] +
        " in Skills & Setup. No generation request sent.",
    );
  return model || preferred(kind, models);
}
export async function selectGoogleModel(
  kind: Purpose,
  key: string,
  signal: AbortSignal,
  override?: unknown,
) {
  const models = await listModels(key, signal);
  return resolveModel(kind, models[kind], override || configuredModels()[kind], key);
}
