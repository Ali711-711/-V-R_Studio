"use client";
import { useEffect, useRef, useState } from "react";
import {
  Clapperboard,
  ArrowRight,
  Image as Picture,
  Film,
  RefreshCw,
  Wand2,
  CircleStop,
  ScanLine,
  Play,
} from "lucide-react";
import {
  assemble,
  replaceShot,
  generateSequence,
  roleFields,
  brands,
  promptFor,
} from "@/lib/director/plan";
import { readModel } from "./GoogleModels";
import { transitions } from "@/lib/timeline";
import type {
  CameraMoveSpec,
  DirectorPlan,
  Direction,
  EngineId,
  ExternalPack,
  Role,
  SeedFrame,
  Track,
} from "@/types/studio";
import type { KnowledgeState } from "./useKnowledge";

type Inputs = {
  lab: KnowledgeState;
  engine: EngineId;
  goal: string;
  product?: string;
  tracks: Track[];
  open: () => void;
  apply: (p: DirectorPlan, tracks: Track[], id?: string) => void;
};
const labels: Record<EngineId, string> = {
  "veo-gemini": "Google Veo",
  "kling-4": "Kling",
  "runway-gen4": "Runway",
  "comfyui-local": "ComfyUI",
  "remotion-local": "Local Remotion",
};
async function send<T>(endpoint: string, body: object, signal: AbortSignal): Promise<T> {
  const r = await fetch("/api/director" + endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Director unavailable.");
  return data;
}
export function useDirector({ lab, engine, goal, product, tracks, open, apply }: Inputs) {
  const [plan, setPlan] = useState<DirectorPlan>();
  const [old, setOld] = useState(""),
    [brand, setBrand] = useState("");
  const [vision, see] = useState(false);
  const [keepAudio, keep] = useState(true),
    [packId, pick] = useState("");
  const [message, status] = useState(""),
    [error, fail] = useState("");
  const [busy, setBusy] = useState(false),
    [working, work] = useState("");
  const [providers, setProviders] = useState<Partial<Record<EngineId, boolean>>>({});
  const control = useRef<AbortController | null>(null);
  useEffect(() => {
    fetch("/api/director")
      .then((r) => r.json())
      .then(setProviders)
      .catch(() => fail("Unable to check providers. Local mode only."));
  }, []);
  const remote = engine !== "remotion-local" && !!providers[engine];
  const mode = remote
    ? labels[engine]
    : engine === "remotion-local"
      ? "Local Remotion"
      : "Local fallback · " + labels[engine] + " unavailable";
  const inferred = brands(goal, old, brand);
  function reset(p?: DirectorPlan) {
    setPlan(p);
    fail("");
    status("");
  }
  function change(s: Direction, patch: Partial<Direction>) {
    if (!plan) return;
    setPlan({
      ...plan,
      shots: plan.shots.map((c) => (c.id !== s.id ? c : { ...c, ...patch, dirty: true })),
    });
  }
  async function run(mode: "full" | "plan" | "one", id?: string) {
    if (control.current) return;
    if (!id) open();
    fail("");
    status("");
    const job = new AbortController();
    control.current = job;
    setBusy(true);
    const signal = job.signal;
    let current = "";
    try {
      if (!product || !goal.trim()) throw Error("Choose a product image and enter a goal.");
      const single = mode === "one";
      const linked =
        plan && tracks.find((t) => t.id === "V1")?.clips.some((c) => c.id.startsWith(plan.id + "-"));
      if (
        mode !== "plan" &&
        tracks.some((t) => t.locked && (!single || !linked || ["V1", "V3", "A3"].includes(t.id)))
      )
        throw Error("Unlock the tracks before assembling.");
      // Keep browser overrides fixed for the whole sequence.
      const veoModel = engine === "veo-gemini" && remote ? readModel("veo") : undefined;
      let next = plan;
      if (!next || mode === "plan") {
        status("Analyzing cuts, light, motion and audio…");
        const report = lab.report ?? (await lab.extract(signal));
        signal.throwIfAborted();
        if (!report)
          throw Error("Choose a local reference or a direct video link that permits download.");
        status(
          vision
            ? "Describing each shot with Gemini…"
            : "Planning individual shots and preparing audio…",
        );
        next = await send<DirectorPlan>(
          "",
          {
            analysisId: report.id,
            goal,
            product,
            oldBrand: old,
            brand,
            keepAudio,
            packId,
            vision,
            geminiModel: vision ? readModel("gemini") : undefined,
          },
          signal,
        );
        setPlan(next);
      }
      if (mode === "plan") {
        status("Review the shot roles and directions before generation.");
        return;
      }
      const ids = single && id ? [id] : next.shots.map((s) => s.id);
      if (single && linked && id) replaceShot(tracks, next, id);
      const source = next;
      const result = await generateSequence(
        source,
        ids,
        async (s) => {
          current = "Shot " + (source.shots.indexOf(s) + 1);
          work(s.id);
          status(
            current +
              " of " +
              source.shots.length +
              " · " +
              (remote ? labels[engine] : "Local placeholder"),
          );
          return send("/generate", { engine, remote, planId: source.id, shot: s, veoModel }, signal);
        },
        (p) => {
          setPlan(p);
          apply(
            p,
            single && linked && id ? replaceShot(tracks, p, id) : assemble(p),
            single ? id : undefined,
          );
        },
      );
      const pending = result.shots.filter((s) => !s.revision || s.dirty).length;
      status(
        pending
          ? pending + " shots awaiting generation · Local stand-ins on the timeline."
          : "Assembled · Ready to preview, edit or export.",
      );
    } catch (e) {
      if (signal.aborted) status("Stopped locally. Check submitted jobs with the provider.");
      else {
        status("");
        fail(
          (current ? current + " · " : "") +
            (e instanceof Error ? e.message : "Could not complete sequence."),
        );
      }
    } finally {
      work("");
      setBusy(false);
      control.current = null;
    }
  }
  return {
    plan,
    busy,
    working,
    mode,
    remote,
    vision,
    visionReady: providers["veo-gemini"],
    visionInput: (v: boolean) => {
      see(v);
      reset();
    },
    error,
    message,
    run,
    reset,
    change,
    stop: () => control.current?.abort(),
    inferred,
    old,
    brand,
    packId,
    keepAudio,
    restore: (p?: DirectorPlan) => {
      reset(p);
      see(false);
      setOld(p?.oldBrand ?? "");
      setBrand(p?.brand ?? "");
      keep(!!p?.audio || !p);
      pick("");
    },
    oldInput: (s: string) => {
      setOld(s);
      reset();
    },
    brandInput: (s: string) => {
      setBrand(s);
      reset();
    },
    audioInput: (v: boolean) => {
      keep(v);
      reset();
    },
    packInput: (v: string) => {
      pick(v);
      reset();
    },
  };
}
type Controls = ReturnType<typeof useDirector>;
export function Launch({ d, ready, open }: { d: Controls; ready: boolean; open: () => void }) {
  const { tr } = useLanguage();

  return (
    <div className="launch">
      <button className="text-btn" onClick={open}>
        <Clapperboard />
        {tr("Reference director")} <ArrowRight />
      </button>
      <button className="action" disabled={!ready || d.busy} onClick={() => d.run("full")}>
        <Wand2 />
        {tr("Create from Reference")}{" "}
      </button>
      <small>
        {ready
          ? tr(d.mode) +
            tr(" · Replaces timeline") +
            (d.remote ? tr(" · Provider charges may apply") : "")
          : tr("Add a reference, product image and goal to build a sequence.")}
      </small>
    </div>
  );
}
export function Director({
  d,
  cameras,
  packs,
  goal,
  onGoal,
  seed,
  reference,
  attachVideo,
  attachProduct,
  loading,
  seek,
  timeline,
  linked,
}: {
  d: Controls;
  cameras: CameraMoveSpec[];
  packs: ExternalPack[];
  goal: string;
  onGoal: (v: string) => void;
  seed: SeedFrame | null;
  reference: string | null;
  attachVideo: (v: File) => void;
  attachProduct: (v: File) => void;
  loading: boolean;
  seek: (s: Direction) => void;
  timeline: () => void;
  linked: boolean;
}) {
  const { tr } = useLanguage();

  const issue = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (d.error) issue.current?.scrollIntoView({ block: "center" });
  }, [d.error]);

  const p = d.plan;
  const ready = !!(seed?.asset && goal.trim() && (reference || p)) && !loading && !d.busy;
  return (
    <div className="director">
      <section className="card">
        <div className="row wrap">
          <h3>
            <Clapperboard />
            {tr("Create from Reference")}{" "}
          </h3>
          <span className="mode">{tr(d.mode)}</span>
        </div>
        <fieldset disabled={d.busy}>
          <div className="pair">
            <label className="picker">
              <Film />
              <span>
                {tr("Reference video")}
                <b>{reference || tr("Choose MP4, MOV or WebM")}</b>
              </span>
              <input
                type="file"
                accept=".mp4,.mov,.webm"
                aria-label={tr("Director reference")}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) attachVideo(f);
                  e.target.value = "";
                }}
              />
            </label>
            <label className="picker">
              {seed ? <img src={seed.src} alt="" /> : <Picture />}
              <span>
                {tr("Product image")}
                <b>{seed?.name || tr("Choose PNG, JPG or WebP")}</b>
              </span>
              <input
                type="file"
                aria-label={tr("Director product")}
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) attachProduct(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <label>
            {tr("What do you want to create?")}{" "}
            <textarea
              dir="auto"
              aria-label={tr("What do you want to create?")}
              maxLength={1000}
              rows={2}
              value={goal}
              onChange={(e) => onGoal(e.target.value)}
              placeholder={tr("Replace all Red Bull branding with Code Red")}
            />
          </label>
          <details>
            <summary>{tr("Brand and audio settings")}</summary>
            <div className="pair">
              <label>
                {tr("Remove brand")}{" "}
                <input
                  aria-label={tr("Remove brand")}
                  maxLength={60}
                  placeholder={d.inferred.oldBrand || tr("Previous sponsor")}
                  value={d.old}
                  onChange={(e) => d.oldInput(e.target.value)}
                />
              </label>
              <label>
                {tr("Replacement brand")}{" "}
                <input
                  aria-label={tr("Replacement brand")}
                  maxLength={60}
                  placeholder={d.inferred.brand || tr("From product image")}
                  value={d.brand}
                  onChange={(e) => d.brandInput(e.target.value)}
                />
              </label>
            </div>
            <div className="pair">
              <label>
                {tr("Direction preset")}{" "}
                <select
                  aria-label={tr("Direction preset")}
                  value={d.packId}
                  onChange={(e) => d.packInput(e.target.value)}
                >
                  <option value="">{tr("Automatic · Reference style")}</option>
                  {packs.map((pack) => (
                    <option value={pack.id} key={pack.id}>
                      {pack.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="audio-choice">
                <input
                  type="checkbox"
                  checked={d.keepAudio}
                  onChange={(e) => d.audioInput(e.target.checked)}
                />
                {tr("Keep reference audio")}{" "}
              </label>
            </div>
          </details>
          {d.visionReady && (
            <label className="audio-choice">
              <input
                type="checkbox"
                checked={d.vision}
                onChange={(e) => d.visionInput(e.target.checked)}
              />
              {tr(
                "Send one reference frame per shot to Gemini for visual planning. Charges may apply.",
              )}{" "}
            </label>
          )}
          <p>
            {d.remote
              ? tr("Generation sends each shot prompt and locked images to ") +
                d.mode +
                tr(". Provider charges may apply.")
              : tr("Local preview uses animated graphics.")}{" "}
            {tr("This replaces your timeline.")}{" "}
            {d.keepAudio ? tr("Check the mix for spoken branding.") : ""}
          </p>
          <div className="buttons">
            <button className="sub-action" disabled={!ready} onClick={() => d.run("plan")}>
              <ScanLine />
              {tr("Plan shots")}{" "}
            </button>
            <button className="action" disabled={!ready} onClick={() => d.run("full")}>
              <Wand2 />
              {tr("Create from Reference")}{" "}
            </button>
          </div>
        </fieldset>
        {d.busy && (
          <button className="text-btn mt-3" onClick={d.stop}>
            <CircleStop />
            {tr("Stop sequence")}{" "}
          </button>
        )}
        {d.error && (
          <div ref={issue} role="alert" dir="auto">
            {tr(d.error)}
          </div>
        )}
        {d.message && <div role="status">{tr(d.message)}</div>}
      </section>
      {p && (
        <section className="shot-plan">
          <div className="row wrap">
            <h3>
              {tr("Production plan")}{" "}
              <span>
                {p.shots.length} {tr("shots ·")} {Number(p.durationSec.toFixed(3))}s
              </span>
            </h3>
            {linked && (
              <button className="text-btn" disabled={d.busy} onClick={timeline}>
                {tr("Open timeline")} <ArrowRight />
              </button>
            )}
          </div>
          <p>
            {p.sources.join(" · ")}
            {p.bpm ? " · " + p.bpm + " BPM" : ""} · {p.audio ? tr("Reference mix") : tr("Local music")}
            {p.pack ? " · " + p.pack : ""}
          </p>
          <p>
            {tr("Roles are suggestions based on")}{" "}
            {p.sources.includes("Gemini") ? tr("Gemini frame analysis") : tr("pacing and motion")}
            {tr(". Review the reference frames and check generated media for residual branding.")}{" "}
          </p>
          <details className="guard">
            <summary>
              {tr("Exclusions ·")} {p.oldBrand || tr("Original branding")}
              {p.brand ? " → " + p.brand : ""}
            </summary>
            <p>{p.shots[0].negative}</p>
            {p.notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </details>
          {p.shots.map((s, i) => (
            <div key={s.id} className={"direction " + (d.working === s.id ? "current" : "")}>
              <div className="summary-shot">
                <button
                  className="shot-frame"
                  disabled={!linked || d.busy}
                  title={tr("Seek to shot")}
                  aria-label={"Preview shot " + (i + 1)}
                  onClick={() => seek(s)}
                >
                  {s.thumbnail && (
                    <img alt={tr("Reference frame")} src={"/api/media?id=" + s.thumbnail} />
                  )}{" "}
                  {linked && <Play />}
                </button>
                <div>
                  <strong>
                    {String(i + 1).padStart(2, "0")} · {tr(s.role)}
                  </strong>
                  <small>
                    {s.start.toFixed(3)} – {s.end.toFixed(3)}s
                  </small>
                  <small>
                    {s.dirty
                      ? tr("Edited · Generate to apply")
                      : s.revision
                        ? (s.provider === "remotion-local"
                            ? tr("Local placeholder")
                            : labels[s.provider!]) +
                          " · v" +
                          s.revision
                        : tr("Planned")}
                  </small>
                </div>
                <button
                  className="sub-action"
                  disabled={d.busy}
                  aria-label={(s.revision ? "Regenerate Shot " : "Generate ") + (i + 1)}
                  onClick={() => d.run("one", s.id)}
                >
                  <RefreshCw />
                  {s.revision ? tr("Regenerate Shot") : tr("Generate")}
                </button>
              </div>
              <div className="shot-notes">
                <span>{s.role === "Action" ? tr("No image lock") : tr("Product locked")}</span>
                {tr(s.camera)} · {tr(s.transition)} · {tr(s.lighting)}
              </div>
              <details>
                <summary>{tr("Edit shot & inspect prompt")}</summary>
                <fieldset disabled={d.busy}>
                  <p>
                    {s.reason} · {s.motion} ·{" "}
                    {s.rmsDb === null ? tr("No measured audio") : s.rmsDb + " dBFS"} · {s.sfx}
                  </p>
                  <div className="pair">
                    <label>
                      {tr("Shot role")}{" "}
                      <select
                        aria-label={"Shot " + (i + 1) + " role"}
                        value={s.role}
                        onChange={(e) =>
                          d.change(s, {
                            ...roleFields(e.target.value as Role, i, p.brand),
                            reason: "Manual role",
                          })
                        }
                      >
                        {["Hero", "Close-up", "Action"].map((r) => (
                          <option key={r} value={r}>
                            {tr(r)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr("Camera")}{" "}
                      <select value={s.camera} onChange={(e) => d.change(s, { camera: e.target.value })}>
                        {cameras.map((c) => (
                          <option key={c.id} value={c.name}>
                            {tr(c.name)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr("Transition")}{" "}
                      <select
                        value={s.transition}
                        onChange={(e) => d.change(s, { transition: e.target.value })}
                      >
                        {transitions.map((c) => (
                          <option key={c} value={c}>
                            {tr(c)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr("Lighting")}{" "}
                      <input
                        maxLength={100}
                        value={s.lighting}
                        onChange={(e) => d.change(s, { lighting: e.target.value })}
                      />
                    </label>
                  </div>
                  <label>
                    {tr("On-screen text · V3")}{" "}
                    <input
                      maxLength={180}
                      value={s.text}
                      onChange={(e) => d.change(s, { text: e.target.value })}
                    />
                  </label>
                  <label>
                    {tr("Action")}{" "}
                    <textarea
                      rows={3}
                      value={s.action}
                      maxLength={500}
                      onChange={(e) => d.change(s, { action: e.target.value })}
                    />
                  </label>
                  <p>{promptFor(p, s).positive}</p>
                </fieldset>
              </details>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

import { useLanguage } from "./language";
