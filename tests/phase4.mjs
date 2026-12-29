import test from "node:test";
import assert from "node:assert/strict";
import {
  planShots,
  brands,
  promptFor,
  assemble,
  replaceShot,
  generateSequence,
} from "../src/lib/director/plan.ts";
import { validEdit, frames, end } from "../src/lib/timeline.ts";
import { parseGuide, documentationUrl } from "../src/lib/knowledge/imports.ts";
import { publicV4, publicUrl } from "../src/lib/providers/download.ts";
import { adapter, configured, localEndpoint } from "../src/lib/providers/adapters.ts";
import { sceneSamples, FRAME_BYTES, accents } from "../src/lib/analysis/measure.ts";

const goal = "Replace all Red Bull branding with Code Red";
const product = crypto.randomUUID() + ".png";
const audio = crypto.randomUUID() + ".wav";
const times = [0, 1.233, 3.087, 5.967];
const dna = {
  frameCount: 48,
  cuts: times.slice(1, -1),
  scenes: times
    .slice(1)
    .map((end, i) => ({
      start: times[i],
      end,
      lighting: "Low key",
      color: "#ad2300",
      motion: i === 1 ? "High frame change" : "Low frame change",
    })),
  durationSec: times[3],
  sampledSec: times[3],
  aspectRatio: "9:16",
  diagnostics: [],
  sources: ["FFmpeg"],
  accents: [0, 1.32, 3.12],
};
const plan = planShots(dna, { id: crypto.randomUUID(), product, audio, goal });
const config = {
  gemini: "mock",
  veoModel: "veo-3.1-generate-preview",
  runway: "mock",
  runwayModel: "gen4.5",
  klingKey: "mock",
  klingSecret: "fixture",
  klingModel: "kling-v2-6",
  comfy: "http://127.0.0.1:8188",
  workflows: {
    hero: { image: "{{image}}", positive: "{{prompt}}", negative: "{{negative}}" },
    action: { positive: "{{prompt}}", negative: "{{negative}}" },
  },
};
const input = {
  prompt: "single dolly shot",
  negative: "legacy logos",
  seconds: 1.233,
  portrait: true,
  seed: 123,
};
const signal = AbortSignal.timeout(30000);
const image = Buffer.from("hero");
const adapterCases = {
  "veo-gemini": [
    { name: "models/veo-3.1/operations/op" },
    {
      done: true,
      response: {
        generateVideoResponse: {
          generatedSamples: [
            { video: { uri: "https://generativelanguage.googleapis.com/v1beta/files/test" } },
          ],
        },
      },
    },
  ],
  "runway-gen4": [{ id: "op" }, { status: "SUCCEEDED", output: ["https://media.example/video.mp4"] }],
  "kling-4": [
    { data: { task_id: "op" } },
    {
      code: 0,
      data: {
        task_status: "succeed",
        task_result: { videos: [{ url: "https://media.example/video.mp4" }] },
      },
    },
  ],
  "comfyui-local": [
    { prompt_id: "op" },
    { op: { outputs: { 25: { gifs: [{ filename: "test.mp4" }] } } } },
  ],
};
for (const [engine, sequence] of Object.entries(adapterCases)) {
  test(engine + " submits one shot, polls and only includes an image on a locked shot", async () => {
    for (const lock of [false, true]) {
      const payloads = [];
      const io = {
        delay: async () => {},
        file: async () => Buffer.from("video"),
        send: async (url, opts) => {
          if (url.includes("/upload/image")) return Response.json({ name: "hero.jpg" });
          if (url.includes("/view?")) return new Response("video");
          payloads.push(opts.body ? JSON.parse(opts.body) : {});
          return Response.json(sequence[payloads.length - 1]);
        },
      };
      const result = await adapter(engine, config, io).generate(
        { ...input, image: lock ? image : undefined },
        signal,
      );
      assert.equal(result.video.toString(), "video");
      assert.equal(result.provider, engine);
      assert.equal(payloads.length, 2);
      const body = JSON.stringify(payloads[0]);
      assert.match(body, /single dolly shot/);
      assert.match(body, /legacy logos/);
      assert.equal(
        body.includes(engine === "comfyui-local" ? "hero.jpg" : image.toString("base64")),
        lock,
      );
    }
  });
}
test("missing configuration stays local and does not submit requests", async () => {
  const c = {};
  assert.equal(configured(c)["veo-gemini"], false);
  for (const id of Object.keys(configured(c)))
    assert.deepEqual(await adapter(id, c, {}).generate(input, signal), { provider: "remotion-local" });
  assert.throws(() => localEndpoint("http://example.org:8188"));
});
test("a provider failure stops the sequence, with no auto-retry or silent fallback", async () => {
  let submits = 0;
  const client = adapter("runway-gen4", config, {
    send: async () => {
      submits++;
      return new Response("secret error body", { status: 429 });
    },
  });
  await assert.rejects(
    generateSequence(
      plan,
      plan.shots.map((s) => s.id),
      () => client.generate(input, signal),
      () => {},
    ),
    /^Error: Provider HTTP 429$/,
  );
  assert.equal(submits, 1);
});
test("brand swap, timed prompts, image locks, V1/V3 and audio tracks", () => {
  assert.deepEqual(brands(goal), { brand: "Code Red", oldBrand: "Red Bull" });
  assert.deepEqual(
    plan.shots.map((s) => s.role),
    ["Close-up", "Action", "Hero"],
  );
  for (const [i, s] of plan.shots.entries()) {
    const p = promptFor(plan, s);
    assert.equal(p.lock, i !== 1);
    assert.doesNotMatch(p.positive, /Red Bull/i);
    for (const key of ["Red Bull", "cans", "jacket", "patches", "reflections"])
      assert.ok(p.negative.includes(key));
  }
  const tracks = assemble(plan);
  assert.ok(validEdit({ ...plan, tracks, resolution: "720p" }));
  assert.deepEqual(
    tracks.map((t) => t.clips.length),
    [2, 0, 3, 1, 0, 3],
  );
  assert.equal(tracks[3].clips[0].asset, audio);
  assert.equal(tracks[2].clips[1].asset, undefined);
  assert.equal(tracks[2].clips[2].asset, product);
  assert.deepEqual(
    tracks[2].clips.map((s) => frames(s.start)),
    [0, 37, 93],
  );
  assert.equal(frames(end(tracks[2].clips.at(-1))), 179);
  assert.equal(frames(tracks[5].clips[1].start), 40);
  assert.equal(assemble({ ...plan, audio: undefined })[4].clips.length, 1);
  assert.throws(() => planShots({ ...dna, frameCount: 0 }, { id: "a", goal, product }));
});
test("per-shot retake preserves unrelated clips, manual trims, audio and overlays", async () => {
  const ids = plan.shots.map((s) => s.id),
    calls = [];
  const run = async (s) => {
    calls.push(s.id);
    return { provider: "runway-gen4", asset: crypto.randomUUID() + ".mp4" };
  };
  const full = await generateSequence(plan, ids, run, () => {});
  const tracks = assemble(full);
  tracks[2].clips[0].durationSec = 0.9;
  const redo = await generateSequence(full, [ids[1]], run, () => {});
  const changed = replaceShot(tracks, redo, ids[1]);
  assert.deepEqual(calls, [...ids, ids[1]]);
  assert.deepEqual(
    redo.shots.map((s) => s.revision),
    [1, 2, 1],
  );
  assert.notEqual(changed[2].clips[1].asset, tracks[2].clips[1].asset);
  assert.equal(changed[2].clips[0].durationSec, 0.9);
  assert.deepEqual(changed[2].clips[2], tracks[2].clips[2]);
  assert.deepEqual(changed.slice(3), tracks.slice(3));
  assert.deepEqual(changed[0], tracks[0]);
});
test("external packs map recognized cues, discard executable content, reject local URLs", () => {
  assert.equal(
    documentationUrl("https://github.com/remotion-dev/remotion.git"),
    "https://raw.githubusercontent.com/remotion-dev/remotion/HEAD/README.md",
  );
  for (const addr of ["127.0.0.1", "192.168.0.1", "10.0.0.5", "169.254.169.254", "100.64.0.2", "::1"])
    assert.ok(!publicV4(addr));
  for (const u of [
    "file:///tmp/a",
    "http://example.com",
    "https://127.1/",
    "https://[::1]/",
    "https://user:pw@example.com",
  ])
    assert.throws(() => publicUrl(u));
  const pack = parseGuide(
    "Orbit",
    "Pasted",
    "<script>deleteEverything(); crash zoom</script>GSAP orbit, whip pan and rim light. easeOutExpo cubic-bezier(0.2, 0.7, 0.42, 1) 350ms",
  );
  assert.deepEqual(pack.cameras, ["FPV 180° Orbit", "Whip Pan"]);
  assert.deepEqual(pack.durations, [0.35]);
  assert.doesNotMatch(JSON.stringify(pack), /deleteEverything/);
  const styled = planShots(dna, { product, goal, pack });
  assert.match(styled.shots[0].camera, /Orbit/);
  assert.match(styled.shots[0].lighting, /Rim/);
  assert.match(styled.shots[0].easing, /bezier/);
});
test("per-shot sampling excludes cuts from motion and locates real audio peaks", () => {
  const rgb = Buffer.concat([Buffer.alloc(8 * FRAME_BYTES), Buffer.alloc(8 * FRAME_BYTES, 255)]);
  const scenes = sceneSamples(rgb, null, [1], 2);
  assert.deepEqual(
    scenes.map((s) => s.lighting),
    ["Low key", "High key"],
  );
  assert.equal(scenes[1].motion, "Low frame change");
  const pcm = Buffer.alloc(64000);
  pcm.fill(65, 16000, 16500);
  pcm.fill(65, 48000, 48500);
  assert.deepEqual(accents(pcm), [0.5, 1.5]);
});

test("optional Gemini planning describes one frame per request and cannot rewrite timing", async () => {
  const { describeShots } = await import("../src/lib/providers/vision.ts");
  const sample = { ...plan, shots: plan.shots.map((s, i) => ({ ...s, thumbnail: i + ".jpg" })) };
  const seen = [];
  const enhanced = await describeShots(sample, {
    key: "mock",
    model: "fixture",
    signal,
    read: async (path) => Buffer.from(path),
    send: async (url, options) => {
      const body = JSON.parse(options.body);
      const frames = body.contents[0].parts.filter((p) => p.inlineData);
      assert.equal(frames.length, 1);
      seen.push(Buffer.from(frames[0].inlineData.data, "base64").toString());
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    role: "Action",
                    description: "Skater crosses an ice rink.",
                    start: 200,
                  }),
                },
              ],
            },
          },
        ],
      });
    },
  });
  assert.deepEqual(seen, ["0.jpg", "1.jpg", "2.jpg"]);
  assert.equal(enhanced.shots[0].start, 0);
  assert.match(enhanced.shots[0].action, /Skater/);
  assert.equal(promptFor(enhanced, enhanced.shots[0]).lock, false);
});
