import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { measureFrames, FRAME_BYTES, closestRatio, rmsDb, pacing } from "../src/lib/analysis/measure.ts";
import { remember, summarize } from "../src/lib/knowledge/evolution.ts";
import { RECIPES } from "../src/lib/knowledge/recipes.ts";

test("palette, motion, audio and aspect are measured from samples", () => {
  const pixels = Buffer.alloc(FRAME_BYTES * 2);
  for (let i = 0; i < FRAME_BYTES; i += 3) pixels[i] = 255;
  const result = measureFrames(pixels);
  assert.deepEqual(result.palette, ["#FF0000", "#000000"]);
  assert.equal(result.motion, "High frame change");
  assert.equal(result.brightness, 11);
  assert.equal(measureFrames(pixels.subarray(0, FRAME_BYTES)).motion, null);
  assert.throws(() => measureFrames(Buffer.alloc(0)));
  assert.equal(closestRatio(1080, 1350), "4:5");
  assert.equal(rmsDb(Buffer.alloc(200)), null);
  assert.equal(rmsDb(Buffer.from([0, 64, 0, 64])), -6);
});

test("cut times are bounded and deduplicated and no cuts means one shot", () => {
  assert.deepEqual(pacing([3, 3.01, 0, -1, 12, 5], 12), {
    cuts: [3, 5],
    shots: [3, 2, 7],
    avgShotSec: 4,
  });
  assert.deepEqual(pacing([], 6).shots, [6]);
});

test("one vote per project, reversible bookmarks and prompt preferences", () => {
  const project = {
    id: "A",
    cameraId: "cam-static",
    beats: [{ transition: "Dissolve" }],
    rating: "approved",
    savedAsSkill: false,
    promptBeforeEdit: "a stone",
    prompt: "a stone, dreamy",
  };
  const one = remember([], project);
  assert.equal(summarize(one).confidence, 75);
  const again = remember(one, project);
  assert.equal(summarize(again).points, 2);
  assert.equal(summarize(again).preferred.mood, "dreamy");
  const starred = remember(again, { ...project, savedAsSkill: true });
  assert.equal(summarize(starred).confidence, 80);
  const changed = summarize(remember(starred, { ...project, rating: "needs-tweak" }));
  assert.equal(changed.preferred, null);
  assert.equal(changed.level, 1);
  assert.equal(changed.confidence, 25);
});

test("independent approvals advance through all five levels", () => {
  let entries = [];
  const levels = new Set([summarize(entries).level]);
  for (let i = 0; i < 8; i++) {
    entries = remember(entries, {
      id: String(i),
      cameraId: "cam-pan",
      beats: [{ transition: "Cut" }],
      rating: "approved",
      savedAsSkill: false,
    });
    levels.add(summarize(entries).level);
  }
  assert.deepEqual([...levels], [1, 2, 3, 4, 5]);
});

const available = spawnSync("ffmpeg", ["-version"], { windowsHide: true }).status === 0;
for (const recipe of RECIPES)
  test("FFmpeg executes " + recipe.name, { skip: !available }, () => {
    const result = spawnSync(
      "ffmpeg",
      [
        "-nostdin",
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=size=160x90:rate=30:duration=4",
        "-vf",
        recipe.filter,
        "-progress",
        "pipe:1",
        "-f",
        "null",
        "-",
      ],
      { encoding: "utf8", windowsHide: true, timeout: 15000 },
    );
    assert.equal(result.status, 0, result.stderr);
    const frames = Number([...result.stdout.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1]);
    assert.ok(
      recipe.id === "ramp" ? frames >= 73 && frames <= 77 : frames === 120,
      `Unexpected frame count ${frames}`,
    );
  });
