import { execFile } from "child_process";
import { promisify } from "util";
import type { SystemDependency } from "@/types/studio";

const execFileAsync = promisify(execFile);

async function probeCommand(
  cmd: string,
  args: string[],
): Promise<{ installed: boolean; version: string | null; path: string | null }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, { timeout: 3000, windowsHide: true });
    const raw = (stdout || stderr || "").trim().split(/\r?\n/)[0] || "installed";
    let resolvedPath: string | null = null;
    try {
      const whereCmd = process.platform === "win32" ? "where" : "which";
      const whereRes = await execFileAsync(whereCmd, [cmd], { timeout: 2000, windowsHide: true });
      resolvedPath = whereRes.stdout.trim().split(/\r?\n/)[0] || null;
    } catch {
      resolvedPath = null;
    }
    return { installed: true, version: raw, path: resolvedPath };
  } catch {
    return { installed: false, version: null, path: null };
  }
}

// Read package metadata without importing ML runtimes or initializing GPUs.
export async function probePython() {
  const commands = process.platform === "win32" ? ["python", "py", "python3"] : ["python", "python3"];
  const script = `
import importlib.metadata as metadata, json, platform
packages = {}
for name in ["opencv-python", "opencv-python-headless", "opencv-contrib-python",
             "opencv-contrib-python-headless", "scenedetect", "librosa", "openai-whisper",
             "torch", "fastapi", "uvicorn", "numpy", "Pillow"]:
    try:
        packages[name] = metadata.version(name)
    except metadata.PackageNotFoundError:
        pass
print(json.dumps({"version": platform.python_version(), "packages": packages}))
`;
  for (const cmd of commands) {
    try {
      const { stdout } = await execFileAsync(cmd, ["-c", script], { timeout: 5000, windowsHide: true });
      const { version, packages } = JSON.parse(stdout) as {
        version: string;
        packages: Record<string, string>;
      };
      return { cmd, version, packages };
    } catch {
      // Try the next Python launcher.
    }
  }
  return { cmd: "python", version: null, packages: {} as Record<string, string> };
}

async function probeComfy() {
  try {
    const res = await fetch("http://127.0.0.1:8188/system_stats", {
      signal: AbortSignal.timeout(1500),
      redirect: "error",
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.system && Array.isArray(data.devices));
  } catch {
    return false;
  }
}

export async function checkSystemHealth(): Promise<{
  platform: string;
  dependencies: SystemDependency[];
  readyCount: number;
  totalCount: number;
}> {
  const [nodeInfo, pythonInfo, gitInfo, ffmpegInfo, ffprobeInfo, ollamaInfo, comfy] = await Promise.all([
    probeCommand("node", ["--version"]),
    probePython(),
    probeCommand("git", ["--version"]),
    probeCommand("ffmpeg", ["-version"]),
    probeCommand("ffprobe", ["-version"]),
    probeCommand("ollama", ["--version"]),
    probeComfy(),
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
      installed: !!pythonInfo.version,
      version: pythonInfo.version,
      path: null,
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
    ...[
      ["numpy", "NumPy", "numpy", "Numeric processing"],
      ["pillow", "Pillow", "Pillow", "Image processing"],
      ["cv2", "OpenCV", "opencv-python", "Color palette and optical flow"],
      ["scenedetect", "PySceneDetect", "scenedetect", "Scene cuts and pacing"],
      ["librosa", "Librosa", "librosa", "Beat detection and audio timing"],
      ["whisper", "OpenAI Whisper", "openai-whisper", "Transcription and captions"],
      ["torch", "PyTorch", "torch", "Local model inference"],
      ["fastapi", "FastAPI", "fastapi", "Python worker API"],
      ["uvicorn", "Uvicorn", "uvicorn", "Python worker server"],
    ].map(([id, name, pkg, requiredFor]): SystemDependency => {
      const version =
        id === "cv2"
          ? Object.entries(pythonInfo.packages).find(([key]) => key.startsWith("opencv-"))?.[1]
          : pythonInfo.packages[pkg];
      return {
        id,
        name,
        requiredFor,
        category: "python-media",
        installed: !!version,
        version: version ?? null,
        path: null,
        installCommand: `${pythonInfo.cmd} -m pip install ${pkg}`,
      };
    }),
    {
      id: "comfyui",
      name: "ComfyUI",
      category: "local-ai",
      installed: comfy,
      version: comfy ? "Running" : null,
      path: null,
      requiredFor: "Optional workflow server on 127.0.0.1:8188",
      installCommand: `${pythonInfo.cmd} -m pip install comfy-cli; comfy install`,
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
    platform: process.platform,
    readyCount,
    totalCount: dependencies.length,
  };
}
