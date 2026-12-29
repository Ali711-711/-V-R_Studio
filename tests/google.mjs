import test from "node:test";
import assert from "node:assert/strict";
import {
  listModels,
  preferred,
  resolveModel,
  configuredModels,
  googleJson,
  GoogleError,
} from "../src/lib/providers/google.ts";
import { adapter } from "../src/lib/providers/adapters.ts";
import { describeShots } from "../src/lib/providers/vision.ts";
const key = "fixture-secret";
const signal = new AbortController().signal;
const model = (id, ...methods) => ({ name: "models/" + id, supportedGenerationMethods: methods });

test("Google discovery paginates, checks capabilities and removes incompatible models", async () => {
  const pages = [
    {
      models: [
        model("gemini-fixture-flash", "generateContent"),
        model("veo-still", "predict"),
        model("gemini-audio-tts", "generateContent"),
      ],
      nextPageToken: "page/2+",
    },
    {
      models: [
        model("veo-fixture", "predictLongRunning"),
        model("gemini-novision", "embedContent"),
        model("gemini-fixture-flash", "generateContent"),
        model("gemini-fixture-image-preview", "generateContent"),
      ],
    },
  ];
  const models = await listModels(key, signal, async (url, options) => {
    assert.equal(new URL(url).pathname, "/v1beta/models");
    assert.equal(options.headers["x-goog-api-key"], key);
    assert.ok(!url.includes(key));
    assert.equal(options.body, undefined);
    if (pages.length === 1) assert.equal(new URL(url).searchParams.get("pageToken"), "page/2+");
    return Response.json(pages.shift());
  });
  assert.deepEqual(models, { gemini: ["gemini-fixture-flash"], veo: ["veo-fixture"] });
  assert.equal(preferred("gemini", ["gemini-5-pro-preview", "gemini-4-flash"]), "gemini-4-flash");
  assert.equal(resolveModel("veo", models.veo, "", key), "veo-fixture");
  assert.equal(resolveModel("veo", models.veo, "models/veo-fixture", key), "veo-fixture");
  assert.throws(
    () => resolveModel("veo", models.veo, "veo-expired", key),
    /veo-expired.*No generation request sent/,
  );
  assert.throws(() => resolveModel("veo", models.veo, "../" + key, key), /Invalid VEO_MODEL/);
  assert.throws(() => resolveModel("gemini", [], "", key), /region and billing/);
  assert.equal(configuredModels({ GEMINI_PLANNER_MODEL: "previous" }).gemini, "previous");
  assert.equal(
    configuredModels({ GEMINI_PLANNER_MODEL: "previous", GEMINI_MODEL: "current" }).gemini,
    "current",
  );
});

const describe = (send) =>
  describeShots(
    { shots: [{ thumbnail: "frame.jpg" }], brand: "New", oldBrand: "Legacy", sources: [] },
    { model: "gemini-fixture", signal, key, send, read: async () => Buffer.from("image") },
  );
test("Gemini reports shot, model, HTTP status, quota, retry and sanitized provider message", async () => {
  await assert.rejects(
    describe(async () =>
      Response.json(
        {
          error: {
            status: "RESOURCE_EXHAUSTED",
            message:
              "Free tier quota exhausted for project 123456789. " +
              key +
              " https://example.com/?token=signed-secret x-goog-api-key: other-secret",
            details: [
              { reason: "RATE_LIMIT_EXCEEDED", metadata: { private: "private-info" } },
              { retryDelay: "30s" },
            ],
          },
        },
        { status: 429 },
      ),
    ),
    (e) => {
      assert.ok(e instanceof GoogleError);
      assert.match(
        e.message,
        /Shot 1.*gemini-fixture.*HTTP 429.*RESOURCE_EXHAUSTED.*RATE_LIMIT_EXCEEDED.*Free tier quota exhausted.*billing.*30s/,
      );
      assert.doesNotMatch(e.message, /secret|private-info|example.com|123456789/);
      return true;
    },
  );
});
test("Gemini separates safety, malformed responses and valid multi-part JSON", async () => {
  await assert.rejects(
    describe(async () => Response.json({ promptFeedback: { blockReason: "SAFETY" } })),
    /Shot 1.*SAFETY/,
  );
  const answer =
    (...parts) =>
    async () =>
      Response.json({ candidates: [{ content: { parts }, finishReason: "STOP" }] });
  await assert.rejects(describe(answer({ text: "not JSON" })), /invalid JSON/);
  await assert.rejects(
    describe(answer({ text: '{"role":"Action","description":"Legacy"}' })),
    /original brand/,
  );
  const result = await describe(
    answer(
      { thought: true, text: "ignored" },
      { text: '{"role":"Action",' },
      { text: '"description":"A runner sprints."}' },
    ),
  );
  assert.match(result.shots[0].action, /runner/);
});
test("Veo submission and polling retain Google HTTP and operation failures without resubmission", async () => {
  for (const poll of [true, false]) {
    let posts = 0;
    const client = adapter(
      "veo-gemini",
      { gemini: key, veoModel: "veo-fixture" },
      {
        delay: async () => {},
        send: async (url, opts) => {
          if (opts.method === "POST") {
            posts++;
            if (poll) return Response.json({ name: "models/veo-fixture/operations/abc" });
            return Response.json(
              { error: { status: "NOT_FOUND", message: "Model no longer supported on v1beta." } },
              { status: 404 },
            );
          }
          return Response.json({
            done: true,
            error: { code: 7, message: "Paid plan required for this region." },
          });
        },
      },
    );
    await assert.rejects(
      client.generate({ prompt: "example", seconds: 2 }, signal),
      poll
        ? /veo-fixture.*operation code 7.*Paid plan required.*billing/
        : /veo-fixture.*HTTP 404.*NOT_FOUND.*no longer supported.*Skills & Setup/,
    );
    assert.equal(posts, 1);
  }
});
test("Google transport never reports raw network errors, non-JSON bodies or API keys", async () => {
  for (const send of [
    async () => {
      throw Error(key);
    },
    async () => new Response(key, { status: 403 }),
  ]) {
    await assert.rejects(
      googleJson(send, "models", key, signal, "ListModels"),
      (e) => e instanceof GoogleError && !e.message.includes(key),
    );
  }
});
