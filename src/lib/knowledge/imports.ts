import type { ExternalPack } from "../../types/studio";
export function documentationUrl(url: string) {
  const u = new URL(url);
  if (u.search || u.username || u.password || u.port || u.protocol !== "https:")
    throw Error("Use a public HTTPS documentation URL without query parameters.");
  u.hash = "";
  if (u.hostname === "github.com") {
    const [owner, name, mode, ref, ...file] = u.pathname.split("/").filter(Boolean);
    if (!owner || !name) throw Error("Paste a repository or file link.");
    if (!mode || (mode === "blob" && ref && file.length))
      return (
        "https://raw.githubusercontent.com/" +
        owner +
        "/" +
        name.replace(/\.git$/, "") +
        "/" +
        (mode ? [ref, ...file].join("/") : "HEAD/README.md")
      );
  }
  return u.href;
}
export function parseGuide(name: string, source: string, raw: string): ExternalPack {
  const text = raw
    .replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]{1,600}>/g, " ")
    .replace(/&(?:nbsp|quot|amp);/g, " ")
    .replace(/\s+/g, " ");
  const values = (rules: Record<string, RegExp>) =>
    Object.entries(rules)
      .filter(([, pattern]) => pattern.test(text))
      .map(([s]) => s);
  const tools = [
    "Remotion",
    "Motion Canvas",
    "GSAP",
    "Lottie",
    "Three.js",
    "Higgsfield",
    "Veo",
    "Kling",
    "Runway",
    "FFmpeg",
    "easings.net",
  ].filter((tool) =>
    (text + " " + source)
      .toLowerCase()
      .replace(/\s/g, "")
      .includes(tool.toLowerCase().replace(/\s/g, "")),
  );
  const cameras = values({
    "Cinematic Dolly-In": /dolly[ -]?in|push[ -]?in/i,
    "Dolly Out": /dolly[ -]?out|pull[ -]?back/i,
    "FPV 180° Orbit": /\borbit\b|\bfpv\b/i,
    "Whip Crash-Zoom": /crash[ -]?zoom/i,
    "Whip Pan": /whip[ -]?pan/i,
    "Jib Crane Reveal": /crane|jib rise/i,
    "Slow Pan": /slow pan/i,
    "Handheld Micro-Shake": /micro[ -]?shake|handheld/i,
    "Locked Static": /locked[ -]?off|static camera/i,
  });
  const transitions = values({
    "Beat Flash Cut": /flash cut/i,
    "Whip Pan Left": /whip[ -]?pan/i,
    "Iris Fade": /iris fade/i,
    "Cross Dissolve": /cross[ -]?dissolve|crossfade/i,
    "Smooth Morph": /morph/i,
  });
  const lighting = values({
    "Rim light": /rim light/i,
    "Low key": /low[ -]?key/i,
    "High key": /high[ -]?key/i,
    "Golden hour": /golden hour/i,
    Neon: /neon/i,
  });
  const graphics = values({
    "Lower third": /lower[ -]?third/i,
    "Kinetic type": /kinetic|text animation/i,
    "Title card": /title card/i,
    Captions: /captions/i,
  });
  const curves = new Set<string>();
  for (const m of text.matchAll(/cubic-bezier\s*\(([-.\d, ]{7,90})\)/gi)) {
    const n = m[1].split(",").map(Number);
    if (
      n.length === 4 &&
      n.every((v, i) => Number.isFinite(v) && (i % 2 ? Math.abs(v) <= 5 : v >= 0 && v <= 1))
    )
      curves.add("cubic-bezier(" + n.join(",") + ")");
  }
  for (const m of text.matchAll(
    /\b(?:ease(?:-in-out|-out|-in)|ease(?:InOut|In|Out)(?:Quad|Cubic|Quart|Quint|Sine|Expo|Back|Elastic|Bounce|Circ)|(?:power[1-4]|expo|sine|back|bounce|elastic)\.(?:inOut|in|out))\b/gi,
  ))
    curves.add(m[0]);
  const durations = Array.from(
    new Set(
      Array.from(
        text.matchAll(/\b(\d{1,4}(?:\.\d+)?)\s*(ms|s|seconds?)\b/gi),
        (m) => Number(m[1]) / (m[2].toLowerCase() === "ms" ? 1000 : 1),
      ).filter((n) => n > 0 && n <= 60),
    ),
  ).slice(0, 10);
  if (
    !cameras.length &&
    !curves.size &&
    !transitions.length &&
    !lighting.length &&
    !graphics.length &&
    !tools.length &&
    !durations.length
  )
    throw Error("No recognized motion or camera settings. Paste a more specific guide.");
  return {
    id: crypto.randomUUID(),
    name,
    source,
    savedAt: new Date().toISOString(),
    tools,
    cameras,
    curves: [...curves].slice(0, 16),
    transitions,
    lighting,
    graphics,
    durations,
  };
}
