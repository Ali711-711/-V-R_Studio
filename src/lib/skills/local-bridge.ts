import { promises as fs } from "fs";
import os from "os";
import path from "path";
import type { LocalSkillEntry } from "@/types/studio";
import { readJsonFile, writeJsonFile } from "@/lib/storage/json-store";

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

  return result;
}

function categorizeSkill(name: string, description: string): LocalSkillEntry["category"] {
  const text = `${name} ${description}`.toLowerCase();
  if (text.includes("video") || text.includes("motion") || text.includes("remotion")) {
    return "video-motion";
  }
  if (text.includes("image") || text.includes("figma") || text.includes("canva") || text.includes("mobbin") || text.includes("design")) {
    return "image-design";
  }
  if (text.includes("copy") || text.includes("ad-creative") || text.includes("social") || text.includes("email")) {
    return "copy-creative";
  }
  if (text.includes("review") || text.includes("skill") || text.includes("code") || text.includes("mcp")) {
    return "engineering";
  }
  return "growth-strategy";
}

async function scanSkillRoot(
  rootDir: string,
  source: LocalSkillEntry["source"],
  enabledMap: Record<string, boolean>
): Promise<LocalSkillEntry[]> {
  const entries: LocalSkillEntry[] = [];
  try {
    const dirItems = await fs.readdir(rootDir, { withFileTypes: true });
    for (const item of dirItems) {
      if (!item.isDirectory()) continue;
      const skillFile = path.join(rootDir, item.name, "SKILL.md");
      try {
        const content = await fs.readFile(skillFile, "utf8");
        const meta = parseFrontmatter(content);
        const name = meta.name || item.name;
        const id = `${source}:${name}`;
        const description =
          meta.description || `Local skill discovered at ${item.name}/SKILL.md`;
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
          path: skillFile,
          description,
          category,
          enabled: id in enabledMap ? enabledMap[id] : defaultEnabled,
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

  const batches = await Promise.all(
    roots.map((r) => scanSkillRoot(r.dir, r.source, enabledMap))
  );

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
  enabled: boolean
): Promise<Record<string, boolean>> {
  const enabledMap = await readJsonFile<Record<string, boolean>>(SKILL_STATE_FILE, {});
  enabledMap[skillId] = enabled;
  await writeJsonFile(SKILL_STATE_FILE, enabledMap);
  return enabledMap;
}
