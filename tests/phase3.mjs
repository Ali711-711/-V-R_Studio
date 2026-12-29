import test from "node:test";
import assert from "node:assert/strict";
import {
  dimensions,
  initialTracks,
  shots,
  newClip,
  insert,
  end,
  split,
  trim,
  reorder,
  resize,
  validEdit,
  frames,
  assetKey,
} from "../src/lib/timeline.ts";
const list = shots([newClip("one", 0, 2), newClip("two", 2, 3), newClip("three", 5, 10)]);
const edit = {
  durationSec: 15,
  resolution: "720p",
  aspectRatio: "16:9",
  tracks: initialTracks(list, true),
};

test("old beat sheets map to contiguous shots while modern edits keep gaps", () => {
  const old = list.map(({ start, ...other }) => other);
  assert.deepEqual(shots(old), list);
  const sparse = shots(list.slice(1));
  assert.equal(sparse[0].timecode, "00:02.0 – 00:05.0");
  assert.deepEqual(
    shots(sparse, true).map((c) => c.start),
    [0, 3],
  );
  assert.ok(validEdit(edit));
});
test("splits and trims preserve source offsets, resolve to frames and respect neighbors", () => {
  const clips = split(list, 1, 3.56, "right");
  assert.equal(clips[2].offset, 1.566667);
  assert.equal(frames(clips[2].start), 107);
  assert.equal(end(clips[2]), 5);
  assert.equal(split(list, 1, 2, "bad"), list);
  const shortened = trim(clips, 2, "left", 4, 15);
  assert.equal(shortened[2].offset, 2);
  assert.equal(trim(shortened, 2, "right", 10, 15)[2].durationSec, 1);
  assert.equal(trim(shortened, 2, "move", 2, 15)[2].start, 3.566667);
});
test("reorder and duplicate preserve total duration. Adds use gaps first", () => {
  const moved = reorder(list, 2, 0);
  assert.deepEqual(
    moved.map((c) => c.start),
    [0, 10, 12],
  );
  const copied = insert(moved, { ...moved[0], id: "copy", start: 10 }, 15, "three");
  assert.equal(copied.length, 4);
  assert.equal(end(copied.at(-1)), 15);
  const filled = insert(list.slice(1), newClip("in", 0, 1), 15);
  assert.deepEqual(
    filled.map((c) => c.start),
    [0, 2, 5],
  );
});
test("retime keeps every track in bounds and never overlaps", () => {
  let state = edit;
  for (const durationSec of [4, 15, 60, 8, 30]) {
    const tracks = resize(state.tracks, state.durationSec, durationSec);
    state = { ...state, durationSec, tracks };
    assert.ok(validEdit(state));
    assert.equal(end(tracks[2].clips.at(-1)), durationSec);
  }
  assert.deepEqual(dimensions({ ...edit, resolution: "4K", aspectRatio: "9:16" }), {
    width: 2160,
    height: 3840,
  });
});
test("render inputs reject bad media paths, invalid timing, overlapping clips and duplicate IDs", () => {
  for (const asset of ["../pulse.wav", "https://example.org/file.mp4", "file:///D:/file", "x.mp4", 42]) {
    assert.equal(assetKey(asset), false);
    assert.equal(validEdit({ ...edit, seedAsset: asset }), false);
  }
  for (const mutation of [
    { start: 1.9 },
    { durationSec: -1 },
    { offset: -1 },
    { volume: 4 },
    { id: "one" },
    { asset: "pulse.wav" },
  ]) {
    const bad = structuredClone(edit);
    Object.assign(bad.tracks[2].clips[1], mutation);
    assert.equal(validEdit(bad), false);
  }
});
