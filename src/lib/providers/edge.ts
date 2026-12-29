import { execFile } from "node:child_process";
import { promisify } from "node:util";
const execute = promisify(execFile);
type Command = (exe: string, args: string[], timeout: number) => Promise<string>;
const command: Command = async (exe, args, timeout) =>
  (
    await execute(exe, args, {
      windowsHide: true,
      timeout,
      encoding: "utf8",
      env: { ...process.env, PYTHONUTF8: "1" },
    })
  ).stdout;

export async function findEdge(run: Command = command, windows = process.platform === "win32") {
  const candidates = windows
    ? ["python", "py", "python3", "edge-tts"]
    : ["python", "python3", "edge-tts"];
  for (const exe of candidates) {
    const prefix = exe === "edge-tts" ? [] : ["-m", "edge_tts"];
    const launch = (args: string[], timeout: number) => run(exe, [...prefix, ...args], timeout);
    try {
      await launch(["--version"], 5000);
      return launch;
    } catch {
      /* Try another interpreter or the installed console script. */
    }
  }
  return null;
}

export async function edgeVoices(run?: Command) {
  const launch = await findEdge(run);
  if (!launch) throw Error("Edge TTS unavailable");
  const output = await launch(["--list-voices"], 20000);
  const names = output
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/)[0])
    .filter((name) => /^(ar|en)-[A-Z]{2}-[a-zA-Z0-9]+Neural$/.test(name));
  if (!names.length) throw Error("Voice list unavailable");
  return Array.from(new Set(names)).sort();
}
