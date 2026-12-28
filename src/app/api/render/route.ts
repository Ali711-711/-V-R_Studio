import { fork, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { validEdit } from "@/lib/timeline";
import { sendFile } from "@/lib/media/files";
export const runtime = "nodejs";

let active: { worker: ChildProcess; id: string } | undefined;
function jobId(req: Request) {
  return new URL(req.url).searchParams.get("id") ?? "";
}
export function GET(req: Request) {
  const id = jobId(req);
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
  return sendFile(req, path.resolve("data/renders", id + ".mp4"), true);
}
export function DELETE(req: Request) {
  if (!active || active.id !== jobId(req) || !active.worker.connected)
    return new Response(null, { status: 404 });
  active.worker.send("cancel");
  return new Response(null, { status: 202 });
}
export async function POST(req: Request) {
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 403 });
  const edit = await req.json().catch(() => null);
  if (!validEdit(edit))
    return Response.json(
      { error: "Invalid timeline. Check the clips, tracks and settings." },
      { status: 400 },
    );
  if (active) return Response.json({ error: "Another local render is running." }, { status: 409 });
  const id = randomUUID();
  const worker = fork(path.resolve("scripts/render.mjs"), [], { execArgv: [], windowsHide: true });
  active = { worker, id };
  const stop = () => {
    if (worker.connected) worker.send("cancel");
  };
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      let finished = false;
      function emit(message: object) {
        if (finished) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(message) + "\n"));
        } catch {
          stop();
        }
      }
      function finish(result: object) {
        if (finished) return;
        emit(result);
        finished = true;
        req.signal.removeEventListener("abort", stop);
        if (active?.id === id) active = undefined;
        try {
          controller.close();
        } catch {
          /* client disconnected */
        }
      }
      req.signal.addEventListener("abort", stop, { once: true });
      emit({ id, stage: "Starting local render" });
      worker.on("message", (msg: { error?: string; done?: boolean; cancelled?: boolean }) => {
        if (msg.done || msg.cancelled || msg.error) finish(msg);
        else emit(msg);
      });
      const failed = () =>
        finish({ error: "Renderer exited unexpectedly. Check scripts/render.mjs, memory and npm ci." });
      worker.once("error", failed);
      worker.once("exit", failed);
      worker.send({ id, edit });
    },
    cancel: stop,
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
