import "server-only";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { promises as fs } from "node:fs";
import path from "node:path";
import { probePython } from "@/lib/system/health";
import type { StyleDNA } from "@/types/studio";
import {
  accents,
  sceneSamples,
  FRAME_BYTES,
  closestRatio,
  measureFrames,
  pacing,
  rmsDb,
  SAMPLE_FPS,
} from "./measure";

const run = promisify(execFile);
const limit = 90;
const options = { timeout: 45000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 };
const missing = (err: unknown) => (err as NodeJS.ErrnoException)?.code === "ENOENT";
const unavailable = (err: unknown, tool: string) =>
  missing(err)
    ? `${tool} not found. Install Gyan.FFmpeg and restart the studio.`
    : (err as { killed?: boolean })?.killed
      ? `${tool} timed out. Try a shorter video.`
      : `${tool} could not decode this file.`;

interface StreamInfo {
  codec_type: string;
  width: number;
  height: number;
  duration?: string;
  avg_frame_rate: string;
  side_data_list?: { rotation?: number }[];
}

export async function extract(file: string, id: string, filename: string): Promise<StyleDNA> {
  const dna: StyleDNA = {
    id,
    filename,
    analyzedAt: new Date().toISOString(),
    width: null,
    height: null,
    durationSec: null,
    fps: null,
    aspectRatio: null,
    sampledSec: 0,
    frameCount: 0,
    palette: [],
    brightness: null,
    lighting: null,
    motion: null,
    flowPx: null,
    cuts: null,
    shots: [],
    avgShotSec: null,
    bpm: null,
    rmsDb: null,
    hasAudio: null,
    sources: [],
    diagnostics: [],
    signatureMoves: [],
  };
  const notes = dna.diagnostics;
  const input = ["-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,webm", "-i", file];
  try {
    const { stdout } = await run(
      "ffprobe",
      [
        "-v",
        "error",
        ...input,
        "-show_entries",
        "stream=codec_type,width,height,avg_frame_rate,duration:stream_side_data=rotation:format=duration",
        "-of",
        "json",
      ],
      options,
    );
    const info = JSON.parse(stdout) as { streams: StreamInfo[]; format: { duration?: string } };
    const v = info.streams.find((s) => s.codec_type === "video");
    if (!v?.width || !v.height) throw Error("Missing video stream");
    const rotated = v.side_data_list?.some((s) => Math.abs(s.rotation ?? 0) % 180 === 90);
    dna.width = rotated ? v.height : v.width;
    dna.height = rotated ? v.width : v.height;
    dna.aspectRatio = closestRatio(dna.width, dna.height);
    const [n, d] = v.avg_frame_rate.split("/").map(Number);
    if (n > 0 && d > 0) dna.fps = Number((n / d).toFixed(3));
    dna.durationSec = Number(v.duration) || Number(info.format.duration) || null;
    dna.hasAudio = info.streams.some((s) => s.codec_type === "audio");
    dna.sources.push("ffprobe");
  } catch (err) {
    notes.push(unavailable(err, "ffprobe"));
  }
  const dir = await fs.mkdtemp(path.join(path.dirname(file), "work-"));
  const frames = path.join(dir, "frames.rgb");
  const audio = path.join(dir, "mono.pcm");
  const args = [
    "-hide_banner",
    "-nostdin",
    "-nostats",
    "-threads",
    "2",
    "-filter_threads",
    "2",
    "-t",
    String(limit),
    ...input,
  ];
  try {
    try {
      const { stderr } = await run(
        "ffmpeg",
        [
          ...args,
          "-map",
          "0:v:0",
          "-an",
          "-vf",
          `scale=144:80,scdet=threshold=10,metadata=mode=print:key=lavfi.scd.time,fps=${SAMPLE_FPS},format=rgb24`,
          "-frames:v",
          String(limit * SAMPLE_FPS),
          "-f",
          "rawvideo",
          frames,
        ],
        options,
      );
      Object.assign(dna, measureFrames(await fs.readFile(frames)));
      dna.sources.push("FFmpeg");
      dna.sampledSec =
        dna.durationSec && Math.abs(dna.durationSec - dna.frameCount / SAMPLE_FPS) <= 1 / SAMPLE_FPS
          ? Math.min(limit, dna.durationSec)
          : Math.min(dna.durationSec ?? limit, dna.frameCount / SAMPLE_FPS);
      const cuts = Array.from(
        stderr.matchAll(/\[Parsed_metadata_[^\n]+?lavfi\.scd\.time=([\d.]+)/g),
        (m) => Number(m[1]),
      );
      Object.assign(dna, pacing(cuts, dna.sampledSec));
      if (!dna.durationSec || dna.durationSec > limit)
        notes.push(`Measurements cover only the first ${dna.sampledSec}s of decoded video.`);
    } catch (err) {
      notes.push(unavailable(err, "FFmpeg"), "No frame measurements. Style pack saving is unavailable.");
      return dna;
    }
    if (dna.hasAudio !== false) {
      try {
        await run(
          "ffmpeg",
          [
            ...args,
            "-map",
            "0:a:0",
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-f",
            "s16le",
            "-t",
            String(dna.sampledSec),
            audio,
          ],
          options,
        );
        dna.rmsDb = rmsDb(await fs.readFile(audio));
        dna.hasAudio = true;
        if (dna.rmsDb !== null) await fs.rename(audio, path.join(dir, "audio.pcm"));
        else notes.push("Silent audio. Tempo unavailable.");
      } catch {
        notes.push("No decodable audio stream. Tempo unavailable.");
      }
    } else notes.push("No audio stream. Tempo unavailable.");
    const py = await probePython();
    if (
      !Object.keys(py.packages).some(
        (k) => k.startsWith("opencv-") || k === "librosa" || k === "scenedetect",
      )
    ) {
      notes.push("Optional OpenCV, PySceneDetect and Librosa unavailable. Using FFmpeg measurements.");
    } else {
      try {
        const { stdout } = await run(
          py.cmd,
          [path.join(process.cwd(), "scripts", "analyze_media.py"), dir],
          {
            ...options,
            timeout: 90000,
            env: {
              ...process.env,
              OPENBLAS_NUM_THREADS: "1",
              OMP_NUM_THREADS: "1",
              NUMBA_CACHE_DIR: path.join(process.cwd(), "data", "numba-cache"),
            },
          },
        );
        const extra = JSON.parse(stdout) as {
          sources: string[];
          diagnostics: string[];
          cuts?: number[];
          bpm?: number;
          flowPx?: number;
        };
        dna.sources.push(...extra.sources);
        notes.push(...extra.diagnostics);
        dna.bpm = extra.bpm ?? null;
        dna.flowPx = extra.flowPx ?? null;
        if (extra.cuts) {
          const cuts = dna.cuts ?? [];
          const additional = extra.cuts.filter((t) => !cuts.some((s) => Math.abs(t - s) <= 0.25));
          Object.assign(dna, pacing([...cuts, ...additional], dna.sampledSec));
        }
      } catch {
        notes.push("Python analysis failed or timed out. FFmpeg results retained.");
      }
    }
    if (dna.cuts && dna.cuts.length < 128) {
      const rgb = await fs.readFile(frames);
      const pcm = await fs.readFile(path.join(dir, "audio.pcm")).catch(() => null);
      if (pcm) dna.accents = accents(pcm);
      dna.scenes = sceneSamples(rgb, pcm, dna.cuts, dna.sampledSec);
      const media = path.resolve("data/media");
      await fs.mkdir(media, { recursive: true });
      for (const scene of dna.scenes) {
        const i = Math.min(dna.frameCount - 1, Math.floor(((scene.start + scene.end) * SAMPLE_FPS) / 2));
        const name = randomUUID() + ".jpg";
        await sharp(rgb.subarray(i * FRAME_BYTES, (i + 1) * FRAME_BYTES), {
          raw: { width: 144, height: 80, channels: 3 },
        })
          .jpeg()
          .toFile(path.join(media, name));
        scene.thumbnail = name;
      }
    }
    dna.signatureMoves = [
      dna.cuts?.length ? `Average shot length ${dna.avgShotSec}s` : "No hard cuts detected in sample",
      `${dna.lighting} · ${dna.brightness}% average luma`,
      `Dominant color ${dna.palette[0]}`,
      ...(dna.motion ? [dna.motion] : []),
      ...(dna.bpm ? [`Accent at ${dna.bpm} BPM`] : []),
    ];
    return dna;
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
