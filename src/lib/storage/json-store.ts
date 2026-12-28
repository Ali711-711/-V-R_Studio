import { promises as fs } from "fs";
import path from "path";

const DATA_ROOT = path.join(process.cwd(), "data");

export async function ensureDataDir(subDir = ""): Promise<string> {
  const target = subDir ? path.join(DATA_ROOT, subDir) : DATA_ROOT;
  await fs.mkdir(target, { recursive: true });
  return target;
}

export async function readJsonFile<T>(relativePath: string, fallback: T): Promise<T> {
  try {
    const fullPath = path.join(DATA_ROOT, relativePath);
    const raw = await fs.readFile(fullPath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJsonFile<T>(relativePath: string, data: T): Promise<void> {
  const fullPath = path.join(DATA_ROOT, relativePath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, JSON.stringify(data, null, 2), "utf8");
}
