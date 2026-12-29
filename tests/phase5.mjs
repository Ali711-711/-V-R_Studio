import { test } from "node:test";
import assert from "node:assert/strict";
import { addNarration, draft, validSpeech } from "../src/lib/voice.ts";
import { speechAdapters } from "../src/lib/providers/tts.ts";
import { initialTracks, newClip, split, trim, validEdit, textDirection } from "../src/lib/timeline.ts";
const file = "00000000-0000-0000-0000-000000000012.mp3";
const starter = () => initialTracks([newClip("title", 0, 4)]);
const valid = (tracks) => validEdit({ tracks, aspectRatio: "16:9", durationSec: 4, resolution: "720p" });
test("Arabic shaping direction comes from the first letter, independent of UI language", () => {
  assert.equal(textDirection("2026 — أهلاً بالعالم!"), "rtl");
  assert.equal(textDirection("..Studio مرحبا"), "ltr");
  const tracks = starter(),
    c = tracks[2].clips[0];
  Object.assign(c, {
    font: "Cairo",
    textX: 45,
    textY: 20,
    textSize: 9,
    textColor: "#fefefe",
    overlayText: "مرحباً",
  });
  assert.ok(valid(tracks));
  for (const [key, value] of Object.entries({
    textColor: "url(bad)",
    font: "External",
    speed: 4,
    textX: -5,
    textY: 120,
    textSize: 999,
  })) {
    const original = c[key];
    c[key] = value;
    assert.equal(valid(tracks), false);
    c[key] = original;
  }
});
test("Voiceover preserves reference audio, avoids overlap and respects locks", () => {
  const tracks = starter();
  tracks[3].clips = [newClip("ref-sample", 0, 4, { asset: "pulse.wav" })];
  const first = addNarration(tracks, file, 1.01, 0, 4, "voice");
  assert.ok(valid(first.tracks));
  assert.equal(first.tracks[3].clips[0].durationSec, 1.033333);
  assert.equal(first.tracks.at(-1).clips[0].asset, "pulse.wav");
  assert.equal(tracks[3].clips[0].id, "ref-sample");
  const second = addNarration(first.tracks, file, 1, 0, 4, "voice2");
  assert.equal(second.clip.start, 1.033333);
  assert.ok(valid(second.tracks));
  assert.throws(() => addNarration(second.tracks, file, 3, 0, 4, "voice3"), /No space/);
  second.tracks[3].locked = true;
  assert.throws(() => addNarration(second.tracks, file, 1, 0, 4, "voice3"), /Unlock/);
});
test("Retiming respects source offsets for splits and left trims", () => {
  const list = [newClip("speed", 0, 4, { speed: 1.5 })];
  assert.equal(split(list, 0, 1, "part")[1].offset, 1.5);
  assert.equal(trim(list, 0, "left", 2, 4)[0].offset, 3);
});
test("Bilingual drafts and valid speech requests", () => {
  for (const language of ["en", "ar"])
    for (const style of ["warm", "energy", "deep"]) {
      const text = draft(language, style, "Orion");
      assert.match(text, /Orion/);
      assert.ok(validSpeech({ language, style, text }));
      assert.equal(textDirection(text), language === "ar" ? "rtl" : "ltr");
    }
  assert.ok(!validSpeech({ language: "ar", style: "warm", text: " " }));
  assert.ok(!validSpeech({ language: "ar", style: "warm", text: "a".repeat(1001) }));
});
test("Cloud speech adapters send a single styled request and reject non-audio replies", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body) });
    return new Response("ID3", {
      headers: { "content-type": calls.length > 2 ? "text/html" : "audio/mpeg" },
    });
  });
  const s = { language: "ar", style: "deep", text: "أهلاً بالعالم" };
  await speechAdapters.openai.speak(s);
  await speechAdapters.elevenlabs.speak(s);
  assert.equal(calls[0].body.input, s.text);
  assert.match(calls[0].body.instructions, /Arabic/);
  assert.equal(calls[1].body.language_code, "ar");
  assert.equal(calls[1].body.text, s.text);
  await assert.rejects(speechAdapters.openai.speak(s), /rejected/);
  assert.equal(calls.length, 3);
});
