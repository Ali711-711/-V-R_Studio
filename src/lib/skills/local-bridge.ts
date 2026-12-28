import "server-only";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import type { LocalSkillEntry } from "@/types/studio";
import { readJsonFile, updateJsonFile } from "@/lib/storage/json-store";

const SKILL_STATE_FILE = "local-skills-state.json";

interface SkillFrontmatter {
  name?: string;
  description?: string;
  version?: string;
}

function parseFrontmatter(markdown: string): SkillFrontmatter {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const block = match[1];
  const result: SkillFrontmatter = {};

  const nameMatch = block.match(/^name:\s*["']?(.+?)["']?\s*$/m);
  if (nameMatch) result.name = nameMatch[1].trim();

  const descMatch = block.match(/^description:\s*["']?(.+?)["']?\s*$/m);
  if (descMatch) result.description = descMatch[1].trim();

  const verMatch = block.match(/^\s*version:\s*["']?(.+?)["']?\s*$/m);
  if (verMatch) result.version = verMatch[1].trim();

  for (const key of ["name", "description", "version"] as const) {
    if (
      /(?:api[_ -]?key|password|secret|access[_ -]?token)\s*[:=]|(?:sk-|ghp_|github_pat_)[a-zA-Z0-9_-]{12,}/i.test(
        result[key] ?? "",
      )
    )
      delete result[key];
  }
  return result;
}

function categorizeSkill(name: string, description: string): LocalSkillEntry["category"] {
  const text = `${name} ${description}`.toLowerCase();
  if (text.includes("video") || text.includes("motion") || text.includes("remotion")) {
    return "video-motion";
  }
  if (
    text.includes("image") ||
    text.includes("figma") ||
    text.includes("canva") ||
    text.includes("mobbin") ||
    text.includes("design")
  ) {
    return "image-design";
  }
  if (
    text.includes("copy") ||
    text.includes("ad-creative") ||
    text.includes("social") ||
    text.includes("email")
  ) {
    return "copy-creative";
  }
  if (
    text.includes("review") ||
    text.includes("skill") ||
    text.includes("code") ||
    text.includes("mcp")
  ) {
    return "engineering";
  }
  return "growth-strategy";
}

async function scanSkillRoot(
  rootDir: string,
  source: LocalSkillEntry["source"],
  enabledMap: Record<string, boolean>,
): Promise<LocalSkillEntry[]> {
  const entries: LocalSkillEntry[] = [];
  try {
    // Refuse redirected roots, junctions, skill directories and file links.
    if (path.relative(rootDir, await fs.realpath(rootDir)) !== "") return [];
    const dirItems = await fs.readdir(rootDir, { withFileTypes: true });
    for (const item of dirItems) {
      if (!item.isDirectory()) continue;
      const skillFile = path.join(rootDir, item.name, "SKILL.md");
      try {
        if (!(await fs.lstat(skillFile)).isFile()) continue;
        const handle = await fs.open(skillFile, "r");
        let meta: SkillFrontmatter = {};
        try {
          // Bound all reads and never return markdown bodies to the browser.
          const header = Buffer.alloc(8192);
          const { bytesRead } = await handle.read(header, 0, header.length, 0);
          meta = parseFrontmatter(header.toString("utf8", 0, bytesRead).replace(/^\uFEFF/, ""));
        } finally {
          await handle.close();
        }
        const name = meta.name || item.name;
        const id = `${source}:${item.name}`;
        const description = meta.description || `Local skill discovered at ${item.name}/SKILL.md`;
        const category = categorizeSkill(name, description);

        const defaultEnabled =
          category === "video-motion" ||
          category === "image-design" ||
          category === "copy-creative" ||
          name === "review-agent";

        entries.push({
          id,
          name,
          source,
          path: `${item.name}/SKILL.md`,
          description,
          category,
          enabled: enabledMap[id] ?? enabledMap[`${source}:${name}`] ?? defaultEnabled,
          version: meta.version,
        });
      } catch {
        // Directory without SKILL.md — skip silently
      }
    }
  } catch {
    // Root directory not present on this machine — skip silently
  }
  return entries;
}

export async function getLocalSkills(): Promise<LocalSkillEntry[]> {
  const home = os.homedir();
  const enabledMap = await readJsonFile<Record<string, boolean>>(SKILL_STATE_FILE, {});

  const roots: Array<{ dir: string; source: LocalSkillEntry["source"] }> = [
    { dir: path.join(home, ".agents", "skills"), source: "agents-skills" },
    { dir: path.join(home, ".codex", "skills", ".system"), source: "codex-system" },
  ];

  // Gemini plugin settings and credentials are outside the scan.
  const plugins = path.join(home, ".gemini", "config", "plugins");
  roots.push({ dir: plugins, source: "plugin-skill" });
  const batches = await Promise.all(roots.map((r) => scanSkillRoot(r.dir, r.source, enabledMap)));

  const all = batches.flat();
  const priorityOrder: Record<LocalSkillEntry["category"], number> = {
    "video-motion": 0,
    "image-design": 1,
    "copy-creative": 2,
    engineering: 3,
    "growth-strategy": 4,
  };

  return all.sort((a, b) => {
    const catDiff = priorityOrder[a.category] - priorityOrder[b.category];
    if (catDiff !== 0) return catDiff;
    return a.name.localeCompare(b.name);
  });
}

export async function setLocalSkillEnabled(
  skillId: string,
  enabled: boolean,
): Promise<Record<string, boolean>> {
  return updateJsonFile<Record<string, boolean>>(SKILL_STATE_FILE, {}, (state) => ({
    ...state,
    [skillId]: enabled,
  }));
}
