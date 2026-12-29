// Imported only from server routes and contract tests. Never serialize configuration.
import { googleJson, GoogleError } from "./google.ts";
import { createHmac, randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import type { EngineId } from "../../types/studio";
export type ProviderConfig = {
  gemini?: string;
  veoModel: string;
  runway?: string;
  runwayModel: string;
  klingKey?: string;
  klingSecret?: string;
  klingModel: string;
  comfy?: string;
  workflows?: { hero: unknown; action: unknown };
};
export type ProviderInput = {
  prompt: string;
  negative: string;
  image?: Buffer;
  seconds: number;
  portrait: boolean;
  seed: number;
};
export type ProviderOutput = { provider: EngineId; video?: Buffer };
export type Transport = {
  send: typeof fetch;
  file: (url: string, signal: AbortSignal, key?: string) => Promise<Buffer>;
  delay: (signal: AbortSignal) => Promise<void>;
};
export interface VideoProvider {
  id: EngineId;
  configured: boolean;
  generate: (input: ProviderInput, signal: AbortSignal) => Promise<ProviderOutput>;
}
export const pause = (signal: AbortSignal) => wait(5000, undefined, { signal });
export const engines: EngineId[] = [
  "remotion-local",
  "veo-gemini",
  "runway-gen4",
  "kling-4",
  "comfyui-local",
];
export function configured(c: ProviderConfig) {
  return {
    "remotion-local": true,
    "veo-gemini": !!c.gemini,
    "runway-gen4": !!c.runway,
    "kling-4": !!(c.klingKey && c.klingSecret),
    "comfyui-local": !!(c.comfy && c.workflows),
  };
}
export function localEndpoint(url: string) {
  const u = new URL(url);
  if (
    !["http:", "https:"].includes(u.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) ||
    u.username ||
    u.password ||
    u.pathname !== "/" ||
    u.search ||
    u.hash
  )
    throw Error("ComfyUI requires a loopback URL.");
  return u.origin;
}
function token(key: string, secret: string) {
  const encode = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const data =
    encode({ alg: "HS256", typ: "JWT" }) + "." + encode({ iss: key, exp: now + 1800, nbf: now - 5 });
  return data + "." + createHmac("sha256", secret).update(data).digest("base64url");
}
function segment(id: unknown) {
  if (typeof id !== "string" || !/^[\w-]{1,180}$/.test(id)) throw Error("Invalid provider task.");
  return id;
}
function fill(value: unknown, vars: Record<string, string | number>): unknown {
  if (typeof value === "string") return Object.hasOwn(vars, value) ? vars[value] : value;
  if (Array.isArray(value)) return value.map((v) => fill(v, vars));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, vars)]));
  return value;
}
export function adapter(id: EngineId, c: ProviderConfig, io: Transport): VideoProvider {
  const ready = configured(c)[id];
  return {
    id,
    configured: ready,
    async generate(input, signal) {
      signal.throwIfAborted();
      if (!ready || id === "remotion-local") return { provider: "remotion-local" };
      const { image, seconds, portrait, prompt, negative, seed } = input;
      const post = async (url: string, headers: Record<string, string>, body?: object) => {
        const form = body instanceof FormData;
        const r = await io.send(url, {
          signal,
          redirect: "error",
          method: body ? "POST" : "GET",
          headers: { ...(!form && body ? { "Content-Type": "application/json" } : {}), ...headers },
          body: form ? body : body ? JSON.stringify(body) : undefined,
        });
        if (!r.ok) throw Error("Provider HTTP " + r.status);
        return r.json();
      };
      const poll = async (read: () => Promise<Buffer | undefined>) => {
        for (let i = 0; i < 180; i++) {
          await io.delay(signal);
          const video = await read();
          if (video) return { provider: id, video };
        }
        throw Error("Provider timed out.");
      };
      const ratio = portrait ? "9:16" : "16:9";
      const inline = image?.toString("base64");
      if (id === "veo-gemini") {
        const context = "Veo · " + c.veoModel;
        const task = await googleJson(
          io.send,
          "models/" + encodeURIComponent(c.veoModel) + ":predictLongRunning",
          c.gemini!,
          signal,
          context + " · submission",
          {
            instances: [
              {
                prompt,
                ...(image ? { image: { bytesBase64Encoded: inline, mimeType: "image/jpeg" } } : {}),
              },
            ],
            parameters: {
              aspectRatio: ratio,
              durationSeconds: seconds <= 4 ? 4 : seconds <= 6 ? 6 : 8,
              negativePrompt: negative,
              sampleCount: 1,
            },
          },
        );
        if (!/^(?:models\/[\w.-]+\/)?operations\/[\w-]+$/.test(task.name))
          throw new GoogleError(context + " · Google did not return a valid operation ID.");
        return poll(async () => {
          const state = await googleJson(
            io.send,
            task.name,
            c.gemini!,
            signal,
            context + " · operation",
          );
          if (!state.done) return;
          const url = state.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
          if (state.response?.generateVideoResponse?.raiMediaFilteredCount > 0 && !url)
            throw new GoogleError(
              context + " · Google filtered the video for safety. Review this shot.",
            );
          if (
            typeof url !== "string" ||
            !URL.canParse(url) ||
            new URL(url).origin !== "https://generativelanguage.googleapis.com"
          )
            throw new GoogleError(
              context + " · Google completed the operation without a downloadable video.",
            );
          try {
            return await io.file(url, signal, c.gemini);
          } catch (e) {
            if (e instanceof GoogleError) throw new GoogleError(context + " · " + e.message);
            throw new GoogleError(
              context + " · Video download failed. Check the existing operation before resubmitting.",
            );
          }
        });
      }
      if (id === "runway-gen4") {
        const base = "https://api.dev.runwayml.com/v1/";
        const headers = { Authorization: "Bearer " + c.runway, "X-Runway-Version": "2024-11-06" };
        const task = await post(base + (image ? "image_to_video" : "text_to_video"), headers, {
          model: c.runwayModel,
          promptText: prompt.slice(0, 680) + "\nExclude: " + negative.slice(0, 305),
          ratio: portrait ? "720:1280" : "1280:720",
          duration: Math.min(10, Math.max(2, Math.ceil(seconds))),
          seed,
          ...(image ? { promptImage: "data:image/jpeg;base64," + inline } : {}),
        });
        const taskId = segment(task.id);
        return poll(async () => {
          const state = await post(base + "tasks/" + taskId, headers);
          if (["FAILED", "CANCELED", "CANCELLED"].includes(state.status))
            throw Error("Runway task failed");
          if (state.status === "SUCCEEDED") return io.file(state.output[0], signal);
        });
      }
      if (id === "kling-4") {
        const base =
          "https://api-singapore.klingai.com/v1/videos/" + (image ? "image2video" : "text2video");
        const headers = { Authorization: "Bearer " + token(c.klingKey!, c.klingSecret!) };
        const task = await post(base, headers, {
          model_name: c.klingModel,
          prompt,
          negative_prompt: negative,
          mode: "pro",
          duration: seconds <= 5 ? "5" : "10",
          ...(image ? { image: inline } : { aspect_ratio: ratio }),
        });
        const taskId = segment(task.data?.task_id);
        return poll(async () => {
          const state = await post(base + "/" + taskId, headers);
          if (state.code || state.data.task_status === "failed") throw Error("Kling task failed");
          if (state.data.task_status === "succeed")
            return io.file(state.data.task_result.videos[0].url, signal);
        });
      }
      const base = localEndpoint(c.comfy!);
      let filename = "";
      if (image) {
        const form = new FormData();
        form.append(
          "image",
          new Blob([new Uint8Array(image)], { type: "image/jpeg" }),
          randomUUID() + ".jpg",
        );
        const res = await post(base + "/upload/image", {}, form);
        filename = res.name;
      }
      const workflow = fill(image ? c.workflows!.hero : c.workflows!.action, {
        "{{prompt}}": prompt,
        "{{negative}}": negative,
        "{{image}}": filename,
        "{{seed}}": seed,
        "{{seconds}}": Math.ceil(seconds),
        "{{frames}}": Math.round(seconds * 30),
        "{{width}}": portrait ? 720 : 1280,
        "{{height}}": portrait ? 1280 : 720,
      });
      const task = await post(base + "/prompt", {}, { prompt: workflow, client_id: randomUUID() });
      const taskId = segment(task.prompt_id);
      return poll(async () => {
        const state = (await post(base + "/history/" + taskId, {}))[taskId];
        if (!state) return;
        if (state.status?.status_str === "error") throw Error("ComfyUI failed");
        const outputs = Object.values(state.outputs || {}) as Record<
          string,
          { filename: string; subfolder?: string; type?: string }[]
        >[];
        const out = outputs
          .flatMap((node) => [...(node.videos ?? []), ...(node.gifs ?? []), ...(node.images ?? [])])
          .find((v) => /\.(mp4|webm)$/i.test(v.filename));
        if (!out) {
          if (state.status?.completed) throw Error("No ComfyUI video output");
          return;
        }
        const query = new URLSearchParams({
          filename: out.filename,
          subfolder: out.subfolder ?? "",
          type: out.type ?? "output",
        });
        const response = await io.send(base + "/view?" + query, { signal, redirect: "error" });
        if (!response.ok || !response.body) throw Error("No ComfyUI output");
        const reader = response.body.getReader(),
          parts: Uint8Array[] = [];
        let size = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 256 * 1024 ** 2) {
            await reader.cancel();
            throw Error("Video too large");
          }
          parts.push(value);
        }
        return Buffer.concat(parts);
      });
    },
  };
}
