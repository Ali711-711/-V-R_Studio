import { findEdge } from "./edge.ts";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import type { Speech } from "../voice";

const run = promisify(execFile);
export type VoiceService = "openai" | "elevenlabs" | "edge" | "espeak";
type Adapter = {
  ready: () => Promise<boolean>;
  extension: string;
  speak: (s: Speech) => Promise<Buffer>;
};
const binary = (name: string) => async () =>
  !!(await run(name, ["--version"], { windowsHide: true, timeout: 5000 }).catch(() => null));
async function cloud(url: string, headers: Record<string, string>, body: object) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
    redirect: "error",
  });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/"))
    throw Error("Speech provider rejected this request.");
  return Buffer.from(await response.arrayBuffer());
}
const delivery = {
  energy: "Energetic, upbeat commercial with punchy emphasis",
  deep: "Deep, cinematic, deliberate and resonant",
  warm: "Warm, friendly and conversational",
};
const voiceId = () => process.env.ELEVENLABS_VOICE_ID || "";
async function helper({ language, style, text, voice: chosen }: Speech, edge: boolean) {
  const dir = await mkdtemp(path.join(tmpdir(), "vr-tts-"));
  try {
    const input = path.join(dir, "script.txt"),
      output = path.join(dir, edge ? "speech.mp3" : "speech.wav");
    await writeFile(input, text, { mode: 0o600 });
    const deep = style === "deep",
      fast = style === "energy";
    const voice =
      language === "ar"
        ? deep
          ? "ar-SA-HamedNeural"
          : "ar-SA-ZariyahNeural"
        : deep
          ? "en-US-GuyNeural"
          : "en-US-JennyNeural";
    const args = edge
      ? [
          "--file",
          input,
          "--voice",
          chosen ?? voice,
          "--rate=" + (fast ? "+18%" : deep ? "-15%" : "-3%"),
          "--write-media",
          output,
        ]
      : [
          "-f",
          input,
          "-b",
          "1",
          "-v",
          language,
          "-s",
          fast ? "192" : deep ? "126" : "155",
          "-p",
          deep ? "26" : fast ? "62" : "48",
          "-w",
          output,
        ];
    if (edge) {
      const launch = await findEdge();
      if (!launch) throw Error("Edge TTS unavailable");
      await launch(args, 90000);
    } else
      await run("espeak-ng", args, {
        windowsHide: true,
        timeout: 90000,
      });
    return await readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
export const speechAdapters: Record<VoiceService, Adapter> = {
  openai: {
    ready: async () => !!process.env.OPENAI_API_KEY,
    extension: "mp3",
    speak: (s) =>
      cloud(
        "https://api.openai.com/v1/audio/speech",
        { Authorization: "Bearer " + process.env.OPENAI_API_KEY },
        {
          model: "gpt-4o-mini-tts",
          voice: { energy: "coral", deep: "onyx", warm: "sage" }[s.style],
          input: s.text,
          response_format: "mp3",
          instructions:
            delivery[s.style] + ". Speak in " + (s.language === "ar" ? "Arabic" : "English") + ".",
        },
      ),
  },
  elevenlabs: {
    ready: async () => !!process.env.ELEVENLABS_API_KEY && /^[\w-]{1,100}$/.test(voiceId()),
    extension: "mp3",
    speak: (s) =>
      cloud(
        "https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(voiceId()),
        { "xi-api-key": process.env.ELEVENLABS_API_KEY! },
        {
          model_id: "eleven_multilingual_v2",
          text: s.text,
          language_code: s.language,
          voice_settings: {
            stability: s.style === "energy" ? 0.28 : 0.65,
            similarity_boost: 0.75,
            style: s.style === "warm" ? 0.25 : 0.55,
            speed: { deep: 0.82, warm: 0.97, energy: 1.15 }[s.style],
          },
        },
      ),
  },
  edge: {
    ready: async () => !!(await findEdge()),
    extension: "mp3",
    speak: (s) => helper(s, true),
  },
  espeak: {
    ready: binary("espeak-ng"),
    extension: "wav",
    speak: (s) => helper(s, false),
  },
};
