import { execFile } from "child_process";
import { promisify } from "util";
import type { SystemDependency } from "@/types/studio";

const execFileAsync = promisify(execFile);

async function probeCommand(
  cmd: string,
  args: string[]
): Promise<{ installed: boolean; version: string | null; path: string | null }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, { timeout: 3000 });
    const raw = (stdout || stderr || "").trim().split(/\r?\n/)[0] || "installed";
    let resolvedPath: string | null = null;
    try {
      const whereCmd = process.platform === "win32" ? "where" : "which";
      const whereRes = await execFileAsync(whereCmd, [cmd], { timeout: 2000 });
      resolvedPath = whereRes.stdout.trim().split(/\r?\n/)[0] || null;
    } catch {
      resolvedPath = null;
    }
    return { installed: true, version: raw, path: resolvedPath };
  } catch {
    return { installed: false, version: null, path: null };
  }
}

async function probePythonPackages(
  packages: string[]
): Promise<Record<string, { installed: boolean; version: string | null }>> {
  const result: Record<string, { installed: boolean; version: string | null }> = {};
  for (const pkg of packages) {
    result[pkg] = { installed: false, version: null };
  }

  try {
    const script =
      "import importlib, importlib.util, json; " +
      `pkgs=${JSON.stringify(packages)}; ` +
      "out={}; " +
      "for p in pkgs:\n" +
      "  spec=importlib.util.find_spec(p)\n" +
      "  if spec:\n" +
      "    try:\n" +
      "      m=importlib.import_module(p)\n" +
      "      out[p]={'installed':True,'version':str(getattr(m,'__version__','installed'))}\n" +
      "    except Exception:\n" +
      "      out[p]={'installed':True,'version':'installed'}\n" +
      "  else:\n" +
      "    out[p]={'installed':False,'version':None}\n" +
      "print(json.dumps(out))";

    const { stdout } = await execFileAsync("python", ["-c", script], { timeout: 5000 });
    const parsed = JSON.parse(stdout.trim()) as Record<
      string,
      { installed: boolean; version: string | null }
    >;
    return parsed;
  } catch {
    return result;
  }
}

export async function checkSystemHealth(): Promise<{
  dependencies: SystemDependency[];
  readyCount: number;
  totalCount: number;
}> {
  const [nodeInfo, pythonInfo, gitInfo, ffmpegInfo, ffprobeInfo, ollamaInfo, pyPkgs] =
    await Promise.all([
      probeCommand("node", ["--version"]),
      probeCommand("python", ["--version"]),
      probeCommand("git", ["--version"]),
      probeCommand("ffmpeg", ["-version"]),
      probeCommand("ffprobe", ["-version"]),
      probeCommand("ollama", ["--version"]),
      probePythonPackages(["cv2", "scenedetect", "librosa", "whisper", "fastapi", "uvicorn"]),
    ]);

  const dependencies: SystemDependency[] = [
    {
      id: "node",
      name: "Node.js",
      category: "runtime",
      installed: nodeInfo.installed,
      version: nodeInfo.version,
      path: nodeInfo.path,
      requiredFor: "Next.js Studio UI, Local APIs & Remotion",
      installCommand: "winget install OpenJS.NodeJS.LTS",
    },
    {
      id: "python",
      name: "Python",
      category: "runtime",
      installed: pythonInfo.installed,
      version: pythonInfo.version,
      path: pythonInfo.path,
      requiredFor: "Media Analysis Worker (OpenCV, PySceneDetect, Librosa)",
      installCommand: "winget install Python.Python.3.12",
    },
    {
      id: "git",
      name: "Git",
      category: "runtime",
      installed: gitInfo.installed,
      version: gitInfo.version,
      path: gitInfo.path,
      requiredFor: "Versioned Skill Packs & External Repo Importer",
      installCommand: "winget install Git.Git",
    },
    {
      id: "ffmpeg",
      name: "FFmpeg",
      category: "media-binary",
      installed: ffmpegInfo.installed,
      version: ffmpegInfo.version,
      path: ffmpegInfo.path,
      requiredFor: "Frame extraction, filter graphs, LUTs & MP4 assembly",
      installCommand: "winget install Gyan.FFmpeg",
    },
    {
      id: "ffprobe",
      name: "FFprobe",
      category: "media-binary",
      installed: ffprobeInfo.installed,
      version: ffprobeInfo.version,
      path: ffprobeInfo.path,
      requiredFor: "Video metadata, FPS, resolution & audio stream inspection",
      installCommand: "winget install Gyan.FFmpeg",
    },
    {
      id: "cv2",
      name: "OpenCV (cv2)",
      category: "python-media",
      installed: pyPkgs.cv2?.installed ?? false,
      version: pyPkgs.cv2?.version ?? null,
      path: null,
      requiredFor: "Color palette extraction & optical flow motion analysis",
      installCommand: "pip install opencv-python",
    },
    {
      id: "scenedetect",
      name: "PySceneDetect",
      category: "python-media",
      installed: pyPkgs.scenedetect?.installed ?? false,
      version: pyPkgs.scenedetect?.version ?? null,
      path: null,
      requiredFor: "Automatic scene cut & pacing rhythm detection",
      installCommand: "pip install scenedetect[opencv]",
    },
    {
      id: "librosa",
      name: "Librosa",
      category: "python-media",
      installed: pyPkgs.librosa?.installed ?? false,
      version: pyPkgs.librosa?.version ?? null,
      path: null,
      requiredFor: "BPM detection & beat-synced edit timing",
      installCommand: "pip install librosa",
    },
    {
      id: "whisper",
      name: "OpenAI Whisper",
      category: "python-media",
      installed: pyPkgs.whisper?.installed ?? false,
      version: pyPkgs.whisper?.version ?? null,
      path: null,
      requiredFor: "Auto-captions & kinetic typography timestamps",
      installCommand: "pip install openai-whisper",
    },
    {
      id: "ollama",
      name: "Ollama (Optional)",
      category: "local-ai",
      installed: ollamaInfo.installed,
      version: ollamaInfo.version,
      path: ollamaInfo.path,
      requiredFor: "Offline local LLM prompt & storyboard refinement",
      installCommand: "winget install Ollama.Ollama",
    },
  ];

  const readyCount = dependencies.filter((d) => d.installed).length;
  return {
    dependencies,
    readyCount,
    totalCount: dependencies.length,
  };
}
