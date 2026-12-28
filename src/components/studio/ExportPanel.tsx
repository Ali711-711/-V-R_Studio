"use client";
import React, { useState } from "react";
import { Download, Film, X } from "lucide-react";
import type { Edit } from "@/types/studio";

export function ExportPanel({
  edit,
  disabled,
  spec,
}: {
  edit: Edit;
  disabled: boolean;
  spec: () => void;
}) {
  const [running, start] = useState(false);
  const [job, setJob] = useState("");
  const [stage, label] = useState("");
  const [progress, setProgress] = useState<number>();
  const [file, setFile] = useState("");
  const [error, fail] = useState("");
  const [stopping, stop] = useState(false);
  async function render() {
    start(true);
    fail("");
    setFile("");
    setJob("");
    stop(false);
    setProgress(undefined);
    label("Sending snapshot");
    try {
      const r = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(edit),
      });
      if (!r.ok || !r.body) throw Error((await r.json()).error);
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = "",
        id = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) throw Error("Render connection closed. Check the local server.");
        pending += value;
        const lines = pending.split("\n");
        pending = lines.pop()!;
        for (const line of lines) {
          const m = JSON.parse(line);
          if (m.id) {
            id = m.id;
            setJob(id);
          }
          if (m.error) throw Error(m.error);
          if (m.cancelled) {
            label("Render cancelled");
            return;
          }
          if (m.done) {
            setFile(id);
            label("");
            return;
          }
          label(m.stage);
          setProgress(m.value === undefined ? undefined : Math.round(m.value));
        }
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "Render unavailable.");
      label("");
    } finally {
      start(false);
      stop(false);
    }
  }
  async function cancel() {
    stop(true);
    try {
      const r = await fetch("/api/render?id=" + job, { method: "DELETE" });
      if (!r.ok) throw Error();
    } catch {
      stop(false);
      fail("Could not cancel. Check the render status.");
    }
  }
  return (
    <div className="exports">
      <div>
        <button className="action" disabled={disabled || running} onClick={render}>
          <Film />
          {running ? "Rendering…" : "Export MP4"}
        </button>
        <button className="sub-action" onClick={spec}>
          <Download />
          Export edit spec <span>JSON</span>
        </button>
      </div>
      {running ? (
        <div className="render-progress" role="status">
          <span>
            {stopping ? "Cancelling…" : stage}{" "}
            {progress !== undefined && !stopping ? progress + "%" : ""}
          </span>
          <button disabled={!job || stopping} onClick={cancel}>
            <X />
            Cancel
          </button>
          <progress max={100} value={progress} />
        </div>
      ) : (
        stage && <p>{stage}</p>
      )}
      {error && (
        <p role="alert" className="text-rose-300">
          {error}
        </p>
      )}
      {file && (
        <a href={"/api/render?id=" + file} download>
          Download rendered snapshot · MP4 <Download size={14} />
        </a>
      )}
    </div>
  );
}
