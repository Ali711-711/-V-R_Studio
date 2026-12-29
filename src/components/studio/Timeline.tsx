"use client";
import React, { useRef, useState } from "react";
import {
  Volume2,
  VolumeX,
  Lock,
  Unlock,
  RefreshCw,
  X,
  ArrowLeft,
  ArrowRight,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Scissors,
  Trash2,
  Upload,
  SlidersHorizontal,
  ZoomIn,
  AudioLines,
  Film,
  Type,
} from "lucide-react";
import type { Track, Clip, CameraMoveSpec } from "@/types/studio";
import {
  bounds,
  trim,
  end,
  ordered,
  insert,
  newClip,
  reorder,
  split,
  track,
  graphics,
  transitions,
  tick,
  video,
} from "@/lib/timeline";
import { clock } from "@/lib/timing";
import { upload, probe } from "./upload";

import { Wave } from "./Wave";
import { textPosition } from "@/lib/timeline";
import { useLanguage } from "./language";
export type Tools = {
  choose: (id: string) => void;
  quick: (id: string) => void;
};
type Props = {
  tools: React.Ref<Tools>;
  inspect: (show: boolean) => void;
  regenerate?: () => void;
  busy: boolean;

  tracks: Track[];
  duration: number;
  time: number;
  selected: string;
  select: (id: string) => void;
  update: (tracks: Track[]) => void;
  scrub: (t: number) => void;
  seek: (t: number) => void;
  cameras: CameraMoveSpec[];
  notify: (s: string) => void;
  seed?: string;
};
const key = () => crypto.randomUUID();
const percent = (n: number, d: number) => (100 * n) / d + "%";
function NumberField({
  value,
  label,
  change,
  min,
  max,
}: {
  value: number;
  label: string;
  change: (v: number) => void;
  min: number;
  max: number;
}) {
  const { tr } = useLanguage();

  return (
    <label>
      {label}
      <input
        key={value}
        type="number"
        step="any"
        min={min}
        max={max}
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const input = e.currentTarget;
          const n = input.valueAsNumber;
          input.value = String(value);
          if (Number.isFinite(n)) change(n);
        }}
      />
    </label>
  );
}
export function Timeline({
  tracks,
  tools,
  inspect,
  regenerate,
  busy,
  duration,
  time,
  selected,
  select,
  update,
  seek,
  scrub: seekRuler,
  cameras,
  notify,
  seed,
}: Props) {
  const { ar, tr } = useLanguage();
  const [zoom, setZoom] = useState(1);
  const [kind, setKind] = useState("V");
  const [uploading, setUploading] = useState(false);
  const [target, setTarget] = useState("V1");
  const file = useRef<HTMLInputElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    list: Clip[];
    i: number;
    mode: "move" | "left" | "right";
  } | null>(null);
  const active = tracks.find((t) => t.clips.some((c) => c.id === selected));
  const list = active?.clips || [],
    i = list.findIndex((c) => c.id === selected),
    clip = list[i];
  const locked = !active || active.locked;
  const [lo, hi] = clip ? bounds(list, i, duration) : [0, 0];
  const step = duration / zoom > 30 ? 10 : duration / zoom > 12 ? 3 : duration / zoom > 6 ? 2 : 1;

  function patch(t: Track, fields: Partial<Track>) {
    if (t.locked && fields.clips) return notify("Unlock " + t.id + " to edit clips.");
    update(tracks.map((row) => (row.id === t.id ? { ...row, ...fields } : row)));
  }
  function replace(next: Clip[], focus = selected, jump = true) {
    if (!active || locked) return;
    patch(active, { clips: next });
    select(focus);
    const c = next.find((c) => c.id === focus);
    if (jump && c) seek(c.start);
  }
  function edit(fields: Partial<Clip>) {
    replace(
      list.map((c) => (c === clip ? { ...c, ...fields } : c)),
      selected,
      false,
    );
  }
  function addTrack() {
    if (tracks.length >= 24) return notify("This project supports 24 tracks.");
    const id = kind + (tracks.filter((t) => t.id.startsWith(kind)).length + 1);
    const row = track(id, kind === "V" ? "Video" : "Audio");
    update(kind === "V" ? [row, ...tracks] : [...tracks, row]);
  }
  function add(t: Track, fields: Partial<Clip>, length = 3) {
    if (t.locked) return;
    if (t.clips.length >= 128) return notify("Track full.");
    const c = newClip(
      key(),
      Math.min(duration - 1 / 30, tick(time)),
      Math.min(duration, length),
      fields,
    );
    const next = insert(t.clips, c, duration);
    const added = next.find((item) => item.id === c.id);
    if (!added) return notify("No free space here. Trim a clip or add another track.");
    patch(t, { clips: next });
    select(c.id);
    seek(added.start + Math.min(0.45, added.durationSec / 2));
    if (t.id === "V3") inspect(true);
  }
  function quick(t: Track) {
    if (t.id === "A1") return choose(t);
    if (!video(t.id))
      return add(
        t,
        t.id === "A3"
          ? { asset: "impact.wav", shotType: "Impact" }
          : { asset: "pulse.wav", shotType: "Orbital pulse", volume: 0.5 },
        t.id === "A3" ? 1.5 : duration,
      );
    if (t.id === "V1") return add(t, { overlayText: "New shot" });
    if (t.id === "V2") return add(t, { graphic: "glow", shotType: "Light leak" }, 1.5);
    add(t, {
      shotType: "Headline",
      overlayText: ar ? "عنوان جديد" : "New title",
      graphic: "tpl-kinetic-slam",
      cameraMove: "Locked Static",
    });
  }
  function choose(t: Track) {
    setTarget(t.id);
    file.current!.accept = video(t.id) ? ".mp4,.webm,.png,.jpg,.jpeg,.webp" : ".wav,.mp3,.ogg,.m4a";
    file.current!.click();
  }
  const latest = useRef({ tracks, add });
  latest.current = { tracks, add };
  async function importFile(f: File) {
    const t = tracks.find((row) => row.id === target)!;
    const visual = video(t.id);
    const image = /\.(png|jpe?g|webp)$/i.test(f.name);
    if (!(visual ? image || /\.(mp4|webm)$/i.test(f.name) : /\.(mp3|m4a|wav|ogg)$/i.test(f.name)))
      return notify("Choose compatible media for " + t.id);
    setUploading(true);
    try {
      const length = image ? 3 : await probe(f, visual);
      if (image) {
        const bitmap = await createImageBitmap(f);
        bitmap.close();
      }
      const asset = await upload(f);
      const row = latest.current.tracks.find((item) => item.id === target);
      if (!row || row.locked) return notify("Target track unavailable.");
      latest.current.add(row, { asset, shotType: f.name, cameraMove: "Locked Static" }, length);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Import failed.");
    } finally {
      setUploading(false);
    }
  }
  function scrub(e: React.PointerEvent) {
    const rect = ruler.current!.getBoundingClientRect();
    seekRuler(
      Math.max(0, Math.min(duration - 1 / 30, (duration * (e.clientX - rect.left)) / rect.width)),
    );
  }
  React.useImperativeHandle(tools, () => ({
    quick: (id) => {
      const t = tracks.find((t) => t.id === id);
      if (!t || t.locked) return notify("Unlock this track first.");
      quick(t);
    },
    choose: (id) => {
      const t = tracks.find((t) => t.id === id);
      if (!t || t.locked) return notify("Unlock this track first.");
      choose(t);
    },
  }));
  function remove() {
    replace(
      list.filter((c) => c !== clip),
      list[i + 1]?.id || list[i - 1]?.id || "",
    );
  }
  const splitAt = tick(time);
  return (
    <>
      {" "}
      <div className="editor" inert={busy}>
        <input
          type="file"
          hidden
          aria-label={tr("Import clip")}
          ref={file}
          onChange={(e) => {
            if (e.target.files?.[0]) importFile(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <div className="cut-tools">
          <button
            disabled={locked || splitAt <= clip?.start || splitAt >= end(clip) || list.length >= 128}
            onClick={() => {
              const id = key();
              replace(split(list, i, time, id), id);
            }}
          >
            <Scissors />
            {tr("Split")}{" "}
          </button>
          <button
            aria-label={tr("Duplicate clip")}
            title={tr("Duplicate clip")}
            disabled={locked || list.length >= 128}
            onClick={() => {
              const id = key();
              const next = insert(list, { ...clip, id, start: end(clip) }, duration, selected);
              if (next === list) return notify("No room for another clip.");
              replace(next, id);
            }}
          >
            <Copy />
            {tr("Duplicate")}{" "}
          </button>
          <button
            aria-label={tr("Move earlier")}
            title={tr("Move earlier")}
            disabled={locked || i === 0}
            onClick={() => replace(reorder(list, i, i - 1))}
          >
            <ArrowLeft />
          </button>
          <button
            aria-label={tr("Move later")}
            title={tr("Move later")}
            disabled={locked || i === list.length - 1}
            onClick={() => replace(reorder(list, i, i + 1))}
          >
            <ArrowRight />
          </button>
          <button
            aria-label={tr("Delete clip")}
            title={tr("Delete clip")}
            disabled={locked}
            onClick={remove}
          >
            <Trash2 />
            {tr("Delete")}{" "}
          </button>
          <button
            onClick={() => quick(tracks.find((t) => t.id === "V3")!)}
            disabled={!tracks.some((t) => t.id === "V3" && !t.locked)}
          >
            <Type />
            {tr("Add Text")}{" "}
          </button>
          <button
            disabled={!active}
            onClick={() => active && patch(active, { muted: !active.muted })}
            aria-pressed={active?.muted}
          >
            {active?.muted ? <VolumeX /> : <Volume2 />}
            {tr(active?.muted ? "Unmute" : "Mute")}
          </button>
          <button className="mobile" disabled={!clip} onClick={() => inspect(true)}>
            <SlidersHorizontal />
            {tr("Edit")}{" "}
          </button>
          <label>
            <ZoomIn />
            {tr("Zoom")}{" "}
            <input
              type="range"
              aria-label={tr("Timeline zoom")}
              min={1}
              max={8}
              step={0.25}
              value={zoom}
              onChange={(e) => setZoom(+e.target.value)}
            />
          </label>
        </div>
        <div className="deck" dir="ltr">
          <div className="headers">
            <div className="readout">{clock(time)}</div>
            {tracks.map((t) => (
              <div className="track-label" key={t.id}>
                <span>
                  <b>{t.id}</b>
                  {tr(t.name)}
                </span>
                <div>
                  {(["muted", "locked", "hidden"] as const).map((k) => (
                    <button
                      key={k}
                      title={
                        k === "hidden"
                          ? tr("Visibility")
                          : k === "muted"
                            ? tr("Mute audio")
                            : tr("Lock edits")
                      }
                      aria-label={t.id + " " + k}
                      aria-pressed={t[k]}
                      onClick={() => patch(t, { [k]: !t[k] })}
                    >
                      {k === "muted" ? (
                        t.muted ? (
                          <VolumeX />
                        ) : (
                          <Volume2 />
                        )
                      ) : k === "locked" ? (
                        t.locked ? (
                          <Lock />
                        ) : (
                          <Unlock />
                        )
                      ) : t.hidden ? (
                        <EyeOff />
                      ) : (
                        <Eye />
                      )}
                    </button>
                  ))}
                  <button
                    title={tr("Add clip to") + " " + t.id}
                    aria-label={tr("Add clip to") + " " + t.id}
                    disabled={t.locked || uploading}
                    onClick={() => quick(t)}
                  >
                    <Plus />
                  </button>
                  <button
                    title={tr("Import to") + " " + t.id}
                    aria-label={tr("Import to") + " " + t.id}
                    disabled={t.locked || uploading}
                    onClick={() => choose(t)}
                  >
                    <Upload />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="lane-scroll">
            <div
              className="lanes"
              style={
                {
                  width: 100 * zoom + "%",
                  "--step": percent(step, duration),
                } as React.CSSProperties
              }
            >
              <div
                className="ruler"
                ref={ruler}
                role="slider"
                tabIndex={0}
                aria-label={tr("Timeline playhead")}
                aria-valuemin={0}
                aria-valuemax={duration}
                aria-valuenow={tick(time)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                    e.preventDefault();
                    seekRuler(time + (e.key === "ArrowRight" ? 0.1 : -0.1));
                  }
                }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  scrub(e);
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e);
                }}
              >
                {Array.from({ length: Math.ceil(duration / step) }, (_, j) => (
                  <span key={j} style={{ left: percent(j * step, duration) }}>
                    {j * step}s
                  </span>
                ))}
              </div>
              {tracks.map((t) => (
                <div
                  key={t.id}
                  className={"lane " + (!video(t.id) ? "sound " : "") + (t.hidden ? "off" : "")}
                  data-track={t.id}
                  onPointerDown={scrub}
                >
                  {t.clips.map((c, index) => {
                    const audio = !video(t.id);
                    const still =
                      c.asset && /\.(png|jpg|webp)$/.test(c.asset)
                        ? "/api/media?id=" + c.asset
                        : !c.asset && t.id === "V1" && c.graphic !== "director-action"
                          ? seed || "/eclipse.png"
                          : null;
                    return (
                      <button
                        key={c.id}
                        aria-label={t.id + " " + c.shotType}
                        title={c.shotType + " · " + c.timecode}
                        aria-pressed={selected === c.id}
                        className={
                          "segment " +
                          (audio
                            ? "audio"
                            : t.id === "V1"
                              ? "main-shot"
                              : t.id === "V2"
                                ? "roll"
                                : "type")
                        }
                        style={{
                          left: percent(c.start, duration),
                          width: percent(c.durationSec, duration),
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            select(c.id);
                            seek(c.start);
                          }
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          select(c.id);
                          if (time < c.start || time >= end(c)) seek(c.start);
                          if (t.locked) return;
                          const edge = (e.target as HTMLElement).dataset.edge;
                          drag.current = {
                            x: e.clientX,
                            list: t.clips,
                            i: index,
                            mode: edge === "left" || edge === "right" ? edge : "move",
                          };
                          e.currentTarget.setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={(e) => {
                          const d = drag.current;
                          if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
                          const delta =
                            ((e.clientX - d.x) * duration) /
                            ruler.current!.getBoundingClientRect().width;
                          const orig = d.list[d.i];
                          const center = orig.start + orig.durationSec / 2 + delta;
                          const to = d.list.findIndex((c) => center >= c.start && center < end(c));
                          const next =
                            d.mode === "move" && to !== -1 && to !== d.i
                              ? reorder(d.list, d.i, to)
                              : trim(
                                  d.list,
                                  d.i,
                                  d.mode,
                                  (d.mode === "right" ? end(orig) : orig.start) + delta,
                                  duration,
                                );
                          patch(t, { clips: next });
                          if (d.mode !== "move")
                            seek(d.mode === "left" ? next[index].start : end(next[index]) - 1 / 30);
                        }}
                        onDoubleClick={() => inspect(true)}
                        onLostPointerCapture={() => (drag.current = null)}
                      >
                        <i data-edge="left" />
                        <i data-edge="right" />
                        {audio && <Wave clip={c} />}
                        {still && (
                          <div
                            className="strip"
                            style={{
                              backgroundImage: "url(" + JSON.stringify(still) + ")",
                              backgroundPosition: [
                                "center 54%",
                                "center 82%",
                                "center 34%",
                                "center 60%",
                              ][index % 4],
                            }}
                          />
                        )}
                        {still ? (
                          <Film />
                        ) : c.asset && video(t.id) ? (
                          <video
                            muted
                            preload="metadata"
                            src={"/api/media?id=" + c.asset + "#t=" + c.offset}
                          />
                        ) : audio ? (
                          <AudioLines />
                        ) : t.id === "V2" ? (
                          <Film />
                        ) : (
                          <Type />
                        )}
                        <span>
                          {t.id === "V3" && c.overlayText ? c.overlayText : tr(c.shotType)}
                          <small>
                            {+c.durationSec.toFixed(2)}s{t.muted ? " · M" : ""}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
              <div className="needle" style={{ left: percent(time, duration) }} />
            </div>
          </div>
        </div>
        <div className="track-add">
          <select aria-label={tr("Track type")} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="V">{tr("Video")}</option>
            <option value="A">{tr("Audio")}</option>
          </select>
          <button onClick={addTrack}>
            <Plus />
            {tr("Add Track")}{" "}
          </button>
          <span>{uploading ? "Importing…" : "Drag edges to trim · Drag clips to reorder"}</span>
        </div>
      </div>
      <aside className="properties" inert={busy}>
        <button
          className="dismiss mobile"
          aria-label={tr("Close inspector")}
          onClick={() => inspect(false)}
        >
          <X />
        </button>
        {clip && active ? (
          <fieldset className="inspector" disabled={locked} key={clip.id}>
            <h3>
              <SlidersHorizontal />
              {tr(!video(active.id) ? "Audio" : active.id === "V3" ? "Text" : "Video")}
              <span>
                {active.id} · {active.locked ? tr("Locked") : +clip.durationSec.toFixed(2) + "s"}
              </span>
            </h3>
            <div className="parameters">
              {video(active.id) && (
                <>
                  <label className="wide">
                    {tr("Text")}{" "}
                    <textarea
                      rows={2}
                      dir="auto"
                      maxLength={220}
                      value={clip.overlayText}
                      onChange={(e) => edit({ overlayText: e.target.value })}
                    />
                  </label>
                  {clip.overlayText && (
                    <>
                      <label>
                        {tr("Font")}{" "}
                        <select
                          aria-label={tr("Font")}
                          value={
                            clip.font ?? (/[\u0600-\u08ff]/.test(clip.overlayText) ? "Cairo" : "Arial")
                          }
                          onChange={(e) => edit({ font: e.target.value as Clip["font"] })}
                        >
                          {["Arial", "Cairo", "Tajawal"].map((f) => (
                            <option key={f}>{f}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {tr("Color")}{" "}
                        <input
                          aria-label={tr("Color")}
                          type="color"
                          value={clip.textColor || "#ffffff"}
                          onChange={(e) => edit({ textColor: e.target.value })}
                        />
                      </label>
                      {(
                        [
                          [
                            "textSize",
                            "Size",
                            clip.textSize ??
                              (clip.graphic.includes("caption") || clip.graphic.includes("lower")
                                ? 4.6
                                : 7.8),
                            1,
                            25,
                          ],
                          ["textX", "Position X", clip.textX ?? 50, 0, 100],
                          ["textY", "Position Y", textPosition(clip), 0, 100],
                        ] as const
                      ).map(([k, name, v, min, max]) => (
                        <label key={k} className="wide adjust">
                          <span>
                            {tr(name)}
                            <b>{v}%</b>
                          </span>
                          <input
                            type="range"
                            aria-label={tr(name)}
                            value={v}
                            min={min}
                            max={max}
                            step={k === "textSize" ? 0.1 : 1}
                            onChange={(e) => edit({ [k]: +e.target.value })}
                          />
                        </label>
                      ))}
                    </>
                  )}
                  <label className="wide">
                    {tr("Camera move")}{" "}
                    <select
                      aria-label={tr("Camera move")}
                      value={clip.cameraMove}
                      onChange={(e) =>
                        edit({
                          cameraMove: e.target.value,
                          easingCurve:
                            cameras.find((c) => c.name === e.target.value)?.easingCurve || "linear",
                        })
                      }
                    >
                      {Array.from(new Set([...cameras.map((c) => c.name), clip.cameraMove])).map((s) => (
                        <option key={s} value={s}>
                          {tr(s)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="wide">
                    {tr("Transition")}{" "}
                    <select
                      aria-label={tr("Transition")}
                      value={clip.transition}
                      onChange={(e) => edit({ transition: e.target.value })}
                    >
                      {Array.from(new Set([...transitions, clip.transition])).map((s) => (
                        <option key={s} value={s}>
                          {tr(s)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="wide">
                    {tr("Graphic")}{" "}
                    <select
                      aria-label={tr("Graphic")}
                      value={clip.graphic}
                      onChange={(e) => edit({ graphic: e.target.value })}
                    >
                      {clip.graphic.startsWith("director-") && (
                        <option value={clip.graphic}>{tr("Director plate")}</option>
                      )}
                      {Object.entries(graphics).map(([id, label]) => (
                        <option value={id} key={id}>
                          {tr(label)}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {clip.asset && !/\.(png|jpg|webp)$/.test(clip.asset) && (
                <>
                  <label className="wide">
                    {tr("Clip gain")} · {(clip.gainDb ?? 0) > 0 ? "+" : ""}
                    {clip.gainDb ?? 0} dB
                    <input
                      type="range"
                      aria-label={tr("Clip gain")}
                      min={-24}
                      max={12}
                      step={0.5}
                      value={clip.gainDb ?? 0}
                      onChange={(e) => edit({ gainDb: +e.target.value })}
                    />
                  </label>
                  <label className="wide">
                    {tr("Volume ·")} {Math.round(clip.volume * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={clip.volume}
                      onChange={(e) => edit({ volume: +e.target.value })}
                    />
                  </label>
                  <label className="wide adjust">
                    <span>
                      {tr("Speed")}
                      <b>{clip.speed ?? 1}×</b>
                    </span>
                    <input
                      type="range"
                      aria-label={tr("Speed")}
                      min={0.5}
                      max={2}
                      step={0.05}
                      value={clip.speed ?? 1}
                      onChange={(e) => edit({ speed: +e.target.value })}
                    />
                  </label>
                  <NumberField
                    label={tr("Source in (s)")}
                    min={0}
                    max={86400}
                    value={clip.offset}
                    change={(n) => edit({ offset: tick(Math.max(0, Math.min(n, 86400))) })}
                  />
                </>
              )}
              <label className="wide">
                {tr("Clip name")}{" "}
                <input
                  maxLength={120}
                  value={clip.shotType}
                  onChange={(e) => edit({ shotType: e.target.value })}
                />
              </label>
              <NumberField
                label={tr("Start (s)")}
                min={lo}
                max={tick(end(clip) - 1 / 30)}
                value={clip.start}
                change={(n) => replace(trim(list, i, "left", n, duration))}
              />
              <NumberField
                label={tr("End (s)")}
                min={tick(clip.start + 1 / 30)}
                max={hi}
                value={end(clip)}
                change={(n) => replace(trim(list, i, "right", n, duration))}
              />

              {regenerate && (
                <button className="sub-action wide" onClick={regenerate}>
                  <RefreshCw />
                  {tr("Regenerate Shot")}{" "}
                </button>
              )}
              <button className="sub-action wide delete" onClick={remove}>
                <Trash2 />
                {tr("Delete")}{" "}
              </button>
            </div>
          </fieldset>
        ) : (
          <p className="p-4 text-xs text-slate-400">
            {tr("Select a clip to inspect its timing and properties.")}{" "}
          </p>
        )}
      </aside>
    </>
  );
}
