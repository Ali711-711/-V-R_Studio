// Run with node --test tests/render.mjs. Pass VR_TEST_MP4 to check a four-second
// 720p starter export made through Master Preview, including the mixed audio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fork, execFileSync } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import path from "node:path";

test("the render worker diagnoses a missing FFmpeg before opening a browser", async () => {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.toLowerCase() === "path") delete env[key];
  env.PATH = path.resolve("tests");
  const worker = fork("scripts/render.mjs", [], { env, execArgv: [] });
  const messages = [];
  worker.on("message", (message) => messages.push(message));
  const exit = once(worker, "exit");
  worker.send({ id: randomUUID(), edit: {} });
  await exit;
  assert.match(messages.at(-1).error, /winget install Gyan.FFmpeg/);
  assert.ok(!messages.some((m) => m.done));
});

const file = process.env.VR_TEST_MP4;
test("exported starter has 120 H.264 frames and synchronized, audible AAC", { skip: !file }, () => {
  const { streams } = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", file], { encoding: "utf8" }),
  );
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");
  assert.equal(video.codec_name, "h264");
  assert.equal(Math.min(video.width, video.height), 720);
  assert.equal(Number(video.nb_frames), 120);
  assert.equal(Number(video.duration), 4);
  assert.equal(audio.codec_name, "aac");
  assert.ok(Math.abs(Number(audio.duration) - Number(video.duration)) < 1 / 30);
  const pcm = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    file,
    "-vn",
    "-ac",
    "1",
    "-ar",
    "16000",
    "-f",
    "s16le",
    "-",
  ]);
  assert.ok(new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2).some((v) => Math.abs(v) > 500));
});
