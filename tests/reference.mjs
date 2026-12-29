// Optional production API regression. Run after npm run build, with FFmpeg on PATH.
// The isolated copy lives below the repo so Node can resolve its dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { createServer as mockHttp } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

async function withServer(dir, limited, run, comfyUrl = "") {
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const base = "http://127.0.0.1:" + port;
  const env = {
    ...process.env,
    COMFYUI_URL: comfyUrl,
    GEMINI_API_KEY: "",
    RUNWAY_API_KEY: "",
    KLING_ACCESS_KEY: "",
    KLING_SECRET_KEY: "",
    HOME: dir,
    USERPROFILE: dir,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  if (limited) {
    for (const key in env) if (key.toLowerCase() === "path") delete env[key];
    env.PATH = dir;
  }
  const child = spawn(
    process.execPath,
    [
      path.resolve("node_modules/next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    { cwd: dir, env, stdio: "inherit", windowsHide: true },
  );
  const exit = once(child, "exit");
  try {
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null) throw Error("Studio exited during startup");
      try {
        if ((await fetch(base + "/api/knowledge")).ok) break;
      } catch {}
      await sleep(250);
    }
    async function api(route, body, expected = 200, method = "POST") {
      const video = Buffer.isBuffer(body);
      const response = await fetch(
        base + "/api/" + route,
        body === undefined
          ? {}
          : {
              method,
              headers: video ? { "x-video-name": "test.mp4" } : { "Content-Type": "application/json" },
              body: video ? body : JSON.stringify(body),
            },
      );
      const result = await response.json();
      assert.equal(response.status, expected, JSON.stringify(result));
      return result;
    }
    await run(api, base);
  } finally {
    if (child.exitCode === null) child.kill();
    await exit;
  }
}

test("reference upload, pack, feedback, restart and missing-tool fallback", async () => {
  await mkdir("data", { recursive: true });
  const dir = await mkdtemp(path.resolve("data/isolated test & "));
  const jobs = [];
  const mock = mockHttp(async (req, res) => {
    const body = [];
    for await (const chunk of req) body.push(chunk);
    if (req.url === "/upload/image") return res.end(JSON.stringify({ name: "can.jpg" }));
    if (req.url === "/prompt") {
      jobs.push(JSON.parse(Buffer.concat(body).toString()).prompt);
      return res.end(JSON.stringify({ prompt_id: "task" }));
    }
    if (req.url === "/history/task")
      return res.end(
        JSON.stringify({ task: { outputs: { video: { videos: [{ filename: "render.mp4" }] } } } }),
      );
    if (req.url.startsWith("/view?")) return res.end(await readFile(path.join(dir, "source.mp4")));
    res.writeHead(404).end();
  }).listen(0, "127.0.0.1");
  await once(mock, "listening");
  try {
    await cp(".next", path.join(dir, ".next"), {
      recursive: true,
      filter: (src) => path.basename(src) !== "cache",
    });
    await cp("scripts", path.join(dir, "scripts"), { recursive: true });
    await cp("package.json", path.join(dir, "package.json"));
    const clip = path.join(dir, "source.mp4");
    execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=red:s=160x90:r=24:d=2[a];color=blue:s=160x90:r=24:d=3[b];[a][b]concat=n=2:v=1:a=0",
        "-c:v",
        "mpeg4",
        clip,
      ],
      { timeout: 15000 },
    );
    const bytes = await readFile(clip);
    const imports = [];
    const workflowDir = path.join(dir, "data", "providers");
    await mkdir(workflowDir, { recursive: true });
    for (const role of ["hero", "action"]) {
      await writeFile(
        path.join(workflowDir, "comfy-" + role + ".json"),
        JSON.stringify({
          positive: "{{prompt}}",
          negative: "{{negative}}",
          ...(role === "hero" ? { image: "{{image}}" } : {}),
        }),
      );
    }
    await withServer(
      dir,
      false,
      async (api, base) => {
        // Validate signatures after streaming, then verify seeking across a server restart.
        for (const [format, body] of [
          ["mp4", bytes],
          ["wav", await readFile("public/impact.wav")],
          ["png", await readFile("public/eclipse.png")],
        ]) {
          const res = await fetch(base + "/api/media", {
            method: "POST",
            headers: { "x-media-format": format },
            body,
          });
          assert.equal(res.status, 201);
          imports.push({ id: (await res.json()).id, body });
        }
        const mismatch = await fetch(base + "/api/media", {
          method: "POST",
          headers: { "x-media-format": "wav" },
          body: bytes,
        });
        assert.equal(mismatch.status, 415);
        await api("reference", Buffer.from("invalid"), 415);
        const dna = await api("reference", bytes);
        assert.deepEqual(dna.cuts, [2]);
        const plan = await api(
          "director",
          {
            analysisId: dna.id,
            product: imports[2].id,
            goal: "Replace all Red Bull branding with Code Red",
          },
          201,
        );
        assert.equal(plan.shots.length, 2);
        const availability = await api("director");
        assert.equal(availability["comfyui-local"], true);
        for (const shot of plan.shots) {
          const result = await api("director/generate", {
            planId: plan.id,
            shot,
            engine: "comfyui-local",
            remote: true,
          });
          assert.equal(result.provider, "comfyui-local");
          const pathToClip = path.join(dir, "data/media", result.asset);
          const stream = JSON.parse(
            execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", pathToClip]),
          ).streams[0];
          assert.equal(Number(stream.nb_frames), Math.round((shot.end - shot.start) * 30));
          assert.equal(stream.codec_name, "h264");
        }
        assert.equal(jobs.length, 2);
        assert.equal(jobs[0].image, undefined);
        assert.equal(jobs[1].image, "can.jpg");
        const local = await api("director/generate", {
          planId: plan.id,
          shot: plan.shots[0],
          engine: "veo-gemini",
        });
        assert.equal(local.provider, "remotion-local");
        assert.equal(dna.bpm, null);
        assert.equal(dna.hasAudio, false);
        const request = { id: dna.id, name: "Two tones" };
        await api("knowledge", request);
        assert.equal((await api("knowledge", request)).styles.length, 1);
        const result = await api("prompts/enhance", {
          styleId: dna.id,
          durationSec: 10,
          idea: "A lens",
          cameraId: "cam-pan",
        });
        assert.deepEqual(
          result.beats.map((b) => b.durationSec),
          [4, 6],
        );
        const { project } = await api(
          "projects",
          {
            styleId: dna.id,
            beats: result.beats,
            cameraId: result.cameraId,
            durationSec: 10,
            prompt: "A dreamy lens",
            promptBeforeEdit: "A lens",
          },
          201,
        );
        await api("projects", { id: project.id, rating: "approved" }, 200, "PATCH");
        await api("projects", { id: project.id, savedAsSkill: true }, 200, "PATCH");
      },
      "http://127.0.0.1:" + mock.address().port,
    );
    await withServer(dir, true, async (api, base) => {
      for (const { id, body } of imports) {
        const res = await fetch(base + "/api/media?id=" + id, { headers: { Range: "bytes=12-42" } });
        assert.equal(res.status, 206);
        assert.deepEqual(Buffer.from(await res.arrayBuffer()), body.subarray(12, 43));
      }
      const state = await api("knowledge");
      assert.equal(state.styles[0].confidence, 80);
      assert.equal(state.level, 2);
      const plan = await api("prompts/enhance", { idea: "New scene" });
      assert.equal(plan.cameraId, "cam-pan");
      assert.equal(plan.parts.mood, "dreamy");
      const fallback = await api("reference", bytes);
      assert.deepEqual(fallback.sources, []);
      assert.equal(fallback.cuts, null);
      assert.deepEqual(fallback.palette, []);
      await api("knowledge", { id: fallback.id, name: "No measurements" }, 422);
    });
  } finally {
    mock.close();
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
