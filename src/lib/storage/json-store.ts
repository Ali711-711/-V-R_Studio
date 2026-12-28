import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";

const DATA_ROOT = path.join(process.cwd(), "data");

export async function readJsonFile<T>(relativePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(path.join(DATA_ROOT, relativePath), "utf8");
    return JSON.parse(raw) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw err;
  }
}

// A single local Next server owns the store. Serialize read-modify-write
// operations and publish complete documents so readers never see partial JSON.
let pending = Promise.resolve();
export function updateJsonFile<T>(file: string, initial: T, update: (data: T) => T) {
  const result = pending.then(async () => {
    const data = update(await readJsonFile(file, initial));
    await fs.mkdir(path.dirname(path.join(DATA_ROOT, file)), { recursive: true });
    const temp = path.join(DATA_ROOT, randomUUID() + ".tmp");
    try {
      await fs.writeFile(temp, JSON.stringify(data, null, 2), { flag: "wx", mode: 0o600 });
      await fs.rename(temp, path.join(DATA_ROOT, file));
    } finally {
      await fs.unlink(temp).catch(() => {});
    }
    return data;
  });
  pending = result.then(
    () => {},
    () => {},
  );
  return result;
}
