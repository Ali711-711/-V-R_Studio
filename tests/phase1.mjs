import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { clock, fitBeats } from "../src/lib/timing.ts";

test("beat timing preserves the full duration across edits", () => {
  let beats = [2.5, 4.5, 4.5, 3.5].map((durationSec) => ({ durationSec }));
  for (const duration of [8, 30, 45, 60, 4, 15]) {
    beats = fitBeats([...beats, { durationSec: 3 }], duration);
    assert.ok(beats.every((b, i) => b.durationSec > 0 && b.beatNumber === i + 1));
    assert.equal(
      beats.reduce((sum, b) => sum + Math.round(10 * b.durationSec), 0),
      duration * 10,
    );
    assert.ok(beats.at(-1).timecode.endsWith(clock(duration)));
  }
  assert.equal(clock(60), "01:00.0");
});

test("concurrent updates keep all records and invalid JSON survives an attempted edit", async () => {
  const cwd = process.cwd();
  const temp = await mkdtemp(path.join(os.tmpdir(), "V&R Studio "));
  try {
    process.chdir(temp);
    const { readJsonFile, updateJsonFile } = await import("../src/lib/storage/json-store.ts");
    await Promise.all(
      Array.from({ length: 12 }, (_, id) => updateJsonFile("test.json", [], (rows) => [...rows, id])),
    );
    assert.equal((await readJsonFile("test.json", [])).length, 12);
    await writeFile("data/test.json", "bad json");
    await assert.rejects(
      updateJsonFile("test.json", [], () => []),
      SyntaxError,
    );
    assert.equal(await readFile("data/test.json", "utf8"), "bad json");
  } finally {
    process.chdir(cwd);
    const { rm } = await import("node:fs/promises");
    await rm(temp, { recursive: true, force: true });
  }
});
