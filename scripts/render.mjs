// Forked once per job. Keep Remotion's Node/webpack dependencies outside Next's server bundle.
import { existsSync } from "node:fs";
import { cp, mkdir, copyFile, rm, rename, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const controller = new AbortController();
let cancel = () => {};
function stop() {
  controller.abort();
  cancel();
}
process.on("disconnect", stop);
function progress(stage, value) {
  if (process.connected) process.send({ stage, value });
}
const check = () => controller.signal.throwIfAborted();
const run = (args) =>
  promisify(execFile)("ffmpeg", args, {
    windowsHide: true,
    signal: controller.signal,
    timeout: 120000,
  });
function browser() {
  const { ProgramFiles, LOCALAPPDATA } = process.env;
  const roots = [ProgramFiles, process.env["ProgramFiles(x86)"], LOCALAPPDATA].filter(Boolean);
  return [
    process.env.VR_CHROME_PATH,
    ...roots.flatMap((r) =>
      [
        "Google/Chrome/Application/chrome.exe",
        "Microsoft/Edge/Application/msedge.exe",
        "Chromium/Application/chrome.exe",
      ].map((p) => path.join(r, p)),
    ),
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((p) => p && existsSync(p));
}
async function render({ id, edit }) {
  progress("Checking FFmpeg and renderer");
  try {
    await run(["-version"]);
  } catch {
    throw Error("FFmpeg unavailable. Run winget install Gyan.FFmpeg and restart the studio.");
  }
  const browserExecutable = browser();
  if (!browserExecutable)
    throw Error(
      "Install Chrome or Edge, or set VR_CHROME_PATH to your Chromium executable and restart.",
    );
  const [{ bundle }, { makeCancelSignal, selectComposition, renderMedia }] = await Promise.all([
    import("@remotion/bundler"),
    import("@remotion/renderer"),
  ]).catch(() => {
    throw Error("Remotion renderer unavailable. Run npm ci including optional dependencies.");
  });
  const signal = makeCancelSignal();
  cancel = signal.cancel;
  check();
  const dir = await mkdtemp(path.join(tmpdir(), "vr-studio-"));
  const assets = path.join(dir, "media");
  const target = path.resolve("data/renders", id + ".mp4");
  const partial = target + ".part";
  try {
    await mkdir(assets);
    await cp("public/fonts", path.join(assets, "fonts"), { recursive: true });
    await mkdir(path.dirname(target), { recursive: true });
    const keys = new Set(
      [edit.seedAsset, ...edit.tracks.flatMap((t) => t.clips.map((c) => c.asset))].filter(Boolean),
    );
    keys.add("eclipse.png");
    for (const key of keys) {
      const folder = ["pulse.wav", "impact.wav", "eclipse.png"].includes(key) ? "public" : "data/media";
      await copyFile(path.join(folder, key), path.join(assets, key)).catch(() => {
        throw Error("Missing media: " + key + ". Relink the asset or remove the clip.");
      });
    }
    check();
    const building = bundle({
      entryPoint: path.resolve("src/motion/root.tsx"),
      publicDir: assets,
      outDir: path.join(dir, "bundle"),
      onProgress: (n) => progress("Bundling composition", n),
    });
    const serveUrl = await Promise.race([
      building,
      new Promise((_, reject) =>
        controller.signal.addEventListener("abort", () => reject(Error("Cancelled")), { once: true }),
      ),
    ]);
    check();
    const opts = {
      serveUrl,
      browserExecutable,
      inputProps: { edit },
      cancelSignal: signal.cancelSignal,
    };
    progress("Opening Chromium");
    const composition = await selectComposition({ ...opts, id: "Studio" });
    check();
    const intermediate = path.join(dir, "edit.mp4");
    await renderMedia({
      ...opts,
      composition,
      concurrency: 2,
      codec: "h264",
      audioCodec: "aac",
      enforceAudioTrack: true,
      outputLocation: intermediate,
      onProgress: ({ renderedFrames, encodedFrames, progress: p, stitchStage }) =>
        progress(
          stitchStage === "muxing"
            ? "Mixing audio"
            : renderedFrames < composition.durationInFrames
              ? "Rendering " + renderedFrames + " / " + composition.durationInFrames
              : "Encoding " + encodedFrames + " frames",
          Math.floor(p * 100),
        ),
    });
    check();
    progress("FFmpeg · finalizing MP4");
    await run([
      "-nostdin",
      "-v",
      "error",
      "-i",
      intermediate,
      "-map",
      "0:v:0",
      "-map",
      "0:a:0",
      "-c",
      "copy",
      "-movflags",
      "+faststart",
      "-f",
      "mp4",
      partial,
    ]);
    check();
    await rename(partial, target);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    await rm(partial, { force: true }).catch(() => {});
  }
}
process.on("message", async (data) => {
  if (data === "cancel") return stop();
  let result;
  try {
    await render(data);
    result = { done: true };
  } catch (e) {
    result = controller.signal.aborted
      ? { cancelled: true }
      : {
          error:
            "Render failed. " +
            String(e.message).slice(0, 480) +
            " Check Chrome and run npm ci with optional dependencies.",
        };
  }
  if (controller.signal.aborted) {
    await rm(path.resolve("data/renders", data.id + ".mp4"), {
      force: true,
    }).catch(() => {});
    result = { cancelled: true };
  }
  if (process.connected) process.send(result, () => process.exit(0));
  else process.exit(0);
});
