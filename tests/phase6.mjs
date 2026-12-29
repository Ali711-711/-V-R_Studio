import assert from "node:assert/strict";
import test from "node:test";
import { findEdge, edgeVoices } from "../src/lib/providers/edge.ts";
import { validSpeech } from "../src/lib/voice.ts";
import { validEdit, initialTracks, newClip, resize } from "../src/lib/timeline.ts";
import { looks, mixLevel, peakDb, typeLine } from "../src/lib/polish.ts";

test("Windows user install invokes the same module without a Scripts PATH entry", async () => {
  const calls = [];
  const launch = await findEdge(async (exe, args) => {
    calls.push([exe, ...args]);
    return "ok";
  }, true);
  await launch(["--file", "D:\\Project 1\\script.txt"], 90000);
  assert.deepEqual(calls, [
    ["python", "-m", "edge_tts", "--version"],
    ["python", "-m", "edge_tts", "--file", "D:\\Project 1\\script.txt"],
  ]);
});
test("Edge falls back to console script, handles absent services and parses multilingual voice IDs", async () => {
  const run = async (exe, args) => {
    if (exe !== "edge-tts") throw Error();
    return args[0] === "--version"
      ? "1"
      : "Name Gender\r\nar-EG-SalmaNeural Female\nar-SA-HamedNeural Male\nen-US-GuyNeural Male\nen-GB-HollieNeural Female\nfr-FR-PaulNeural Male\n--invalid\n";
  };
  assert.deepEqual(await edgeVoices(run), [
    "ar-EG-SalmaNeural",
    "ar-SA-HamedNeural",
    "en-GB-HollieNeural",
    "en-US-GuyNeural",
  ]);
  assert.equal(
    await findEdge(async () => {
      throw Error();
    }),
    null,
  );
  const line = { language: "ar", style: "energy", text: "انطلق" };
  for (const voice of ["en-US-GuyNeural", "--list-voices", "ar-SA-name/Neural", true])
    assert.equal(validSpeech({ ...line, voice }), false);
  assert.ok(validSpeech({ ...line, voice: "ar-SA-HamedNeural" }));
});
test("Sample peaks, master level, boost and silence", () => {
  assert.equal(peakDb(new Float32Array(2048)), -60);
  assert.equal(peakDb(Float32Array.of(-1, 0, 0.5)), 0);
  assert.equal(peakDb(Float32Array.of(-0.5)).toFixed(2), "-6.02");
  assert.equal(mixLevel({ volume: 0.5 }, 0.4), 0.2);
  assert.equal(mixLevel({ volume: 1, gainDb: 6 }, 0), 0);
  assert.ok(Math.abs(mixLevel({ volume: 1, gainDb: 6 }) - 1.995) < 0.001);
});
test("Mix and theme settings validate and survive resizing. Legacy projects remain valid", () => {
  const tracks = initialTracks([newClip("title", 0, 4, { gainDb: -2 })]);
  const edit = { tracks, durationSec: 4, resolution: "720p", aspectRatio: "16:9" };
  assert.ok(validEdit(edit));
  for (const theme of Object.keys(looks)) assert.ok(validEdit({ ...edit, theme, master: 0 }));
  for (const theme of ["constructor", "url(x)", 42]) assert.ok(!validEdit({ ...edit, theme }));
  for (const master of [-1, 1.1, NaN, "1"]) assert.ok(!validEdit({ ...edit, master }));
  assert.equal(resize(tracks, 4, 8)[2].clips[0].gainDb, -2);
  tracks[2].clips[0].gainDb = 13;
  assert.ok(!validEdit(edit));
});
test("Typewriter reveals whole Arabic graphemes and emoji", () => {
  assert.equal(typeLine("مَرْ", 0.5), "مَ");
  assert.equal(typeLine("🌙A", 0.5), "🌙");
  assert.equal(typeLine("سلام", 1), "سلام");
});
