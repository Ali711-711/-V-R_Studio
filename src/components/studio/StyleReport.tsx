import { useState } from "react";
import { Activity, ArrowRight, BookmarkPlus, Palette, ScanLine, Upload } from "lucide-react";
import type { StyleDNA, StylePack, ReferenceMedia } from "@/types/studio";
import type { KnowledgeState } from "./useKnowledge";

interface Props {
  lab: KnowledgeState;
  media: ReferenceMedia | null;
  file: File | null;
  loading: boolean;
  onChoose: (file: File) => void;
  onApply: (pack: StylePack) => void;
  onViewLab: () => void;
  onNotify: (msg: string) => void;
}

export function Analyzer({ lab, media, file, loading, onChoose, onApply, onViewLab, onNotify }: Props) {
  const { tr } = useLanguage();

  const { report, busy, error, extract, knowledge } = lab;
  const name = file?.name ?? media?.filename;
  const saved = knowledge?.styles.find((pack) => pack.id === report?.id);
  return (
    <div className="space-y-4">
      <div className="row wrap">
        <h2 className="text-xl font-semibold tracking-tight">{tr("Reference Analyzer")}</h2>
        <label className="sub-action cursor-pointer focus-within:ring-2">
          <Upload /> {name ? tr("Replace video") : tr("Choose video")}
          <input
            className="sr-only"
            aria-label={tr("Analyzer video")}
            type="file"
            accept=".mp4,.mov,.webm"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onChoose(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <section
        className="card space-y-3"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) onChoose(f);
        }}
      >
        {media && (
          <video controls src={media.src} className="h-48 w-full rounded-xl bg-black object-contain" />
        )}
        <div className="row wrap">
          <div className="min-w-0 flex-1">
            <h3>{name || tr("Drop your reference here")}</h3>
            <p className="mt-1 text-xs text-slate-400">
              {loading
                ? tr("Reading video…")
                : media
                  ? `${media.width} × ${media.height} · ${media.durationSec.toFixed(2)}s · Browser preview`
                  : name
                    ? tr("Preview unavailable. Try extracting with FFmpeg.")
                    : tr("MP4, MOV or WebM · Up to 256 MiB")}
            </p>
          </div>
          {name && (
            <button className="action" disabled={busy || loading} onClick={() => extract()}>
              <ScanLine />
              {busy ? tr("Analyzing…") : report ? tr("Extract again") : tr("Extract Style DNA")}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-400">
          {tr(
            "Extraction stores the video on the local studio server and samples up to 90 seconds. Each run keeps a new copy in data/uploads.",
          )}{" "}
        </p>
        {busy && (
          <p role="status" className="text-indigo-300">
            {tr("Reading frames and audio. The first Python analysis can take a minute.")}{" "}
          </p>
        )}
        {error && (
          <p role="alert" className="text-amber-200">
            {tr(error)}
          </p>
        )}
      </section>
      {report && (
        <Report
          key={report.id}
          dna={report}
          lab={lab}
          saved={saved}
          onNotify={onNotify}
          onApply={onApply}
          onViewLab={onViewLab}
        />
      )}
    </div>
  );
}

function Report({
  dna,
  lab,
  saved,
  onNotify,
  onApply,
  onViewLab,
}: Pick<Props, "lab" | "onNotify" | "onApply" | "onViewLab"> & { dna: StyleDNA; saved?: StylePack }) {
  const { tr } = useLanguage();

  const [name, setName] = useState(dna.filename.replace(/\.[^.]+$/, "").slice(0, 80));
  const stats = [
    ["Cuts", dna.cuts?.length],
    ["Avg. shot", dna.avgShotSec != null ? `${dna.avgShotSec}s` : null],
    ["Tempo", dna.bpm ? `${dna.bpm} BPM` : null],
    ["Audio RMS", dna.rmsDb != null ? `${dna.rmsDb} dBFS` : null],
  ];
  return (
    <div className="space-y-4">
      <section className="card space-y-4">
        <div className="row wrap">
          <h3>
            <Activity />
            {dna.frameCount
              ? tr("Style DNA")
              : dna.width
                ? tr("Metadata only")
                : tr("Analysis unavailable")}
          </h3>
          <span className="text-xs text-slate-400">{dna.sources.join(" · ")}</span>
        </div>
        <p className="text-xs text-slate-300">
          {[
            dna.width && `${dna.width} × ${dna.height}`,
            dna.fps && `${dna.fps} fps`,
            dna.durationSec && `${dna.durationSec.toFixed(2)}s`,
            dna.aspectRatio && `Closest canvas ${dna.aspectRatio}`,
            dna.frameCount && `${dna.frameCount} sampled frames`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {!!dna.frameCount && (
          <>
            <div className="grid grid-cols-2 gap-2 @[520px]:grid-cols-4">
              {stats.map(([key, value]) => (
                <div key={key} className="rounded-xl bg-[#0b1020] p-3">
                  <p className="text-xs text-slate-400">{key}</p>
                  <strong className="text-base">{value ?? "Unavailable"}</strong>
                </div>
              ))}
            </div>
            <div className="flex overflow-hidden rounded-md" aria-label={tr("Shot durations")}>
              {dna.shots.map((sec, i) => (
                <span
                  key={i}
                  title={`Shot ${i + 1} · ${sec}s`}
                  className="h-5 bg-indigo-500 even:bg-violet-400"
                  style={{ flex: sec }}
                />
              ))}
            </div>
            <details className="text-xs text-slate-300">
              <summary className="cursor-pointer">
                {tr("Shot timing ·")} {dna.shots.length} {tr("shots over")} {dna.sampledSec}s
              </summary>
              <div className="max-h-44 overflow-auto mt-2">
                {dna.shots.map((s, i) => (
                  <div className="row border-t border-white/10 py-2" key={i}>
                    <span>
                      {tr("Shot")} {i + 1}
                    </span>
                    <span>
                      {dna.cuts?.[i - 1] ?? 0}s – {dna.cuts?.[i] ?? dna.sampledSec}s
                    </span>
                    <span>{s}s</span>
                  </div>
                ))}
              </div>
            </details>
            <h3>
              <Palette />
              {tr("Palette & lighting")}{" "}
            </h3>
            <div className="flex flex-wrap gap-2">
              {dna.palette.map((hex) => (
                <button
                  key={hex}
                  className="min-w-16 flex-1 text-[11px] font-mono text-slate-300"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(hex);
                      onNotify(`Copied ${hex}`);
                    } catch {
                      onNotify(hex);
                    }
                  }}
                >
                  <span
                    className="block h-10 mb-1 rounded-lg border border-white/15"
                    style={{ backgroundColor: hex }}
                  />
                  {hex}
                </button>
              ))}
            </div>
            <p className="text-sm text-slate-300">
              {dna.lighting} · {dna.brightness}
              {tr("% luma ·")} {dna.motion ?? "Motion unavailable"}
              {dna.flowPx !== null && ` · Optical flow ${dna.flowPx} px/sample`}
            </p>
            <p className="text-xs text-slate-400">
              {tr(
                "Cuts, lighting and tempo are estimates. Frame change includes subject motion and edits. Camera rigs and captions remain editorial choices.",
              )}{" "}
            </p>
          </>
        )}
        {dna.diagnostics.length > 0 && (
          <ul className="rounded-xl bg-amber-400/5 p-3 text-xs text-amber-200 space-y-1">
            {dna.diagnostics.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        )}
      </section>
      {!!dna.frameCount && (
        <section className="card row wrap">
          {saved ? (
            <>
              <button className="text-btn" onClick={onViewLab}>
                {tr("View")} {saved.name} {tr("in Lab")} <ArrowRight />
              </button>
              <button className="action" onClick={() => onApply(saved)}>
                {tr("Apply to Create Studio")}{" "}
              </button>
            </>
          ) : (
            <>
              <input
                aria-label={tr("Skill pack name")}
                className="min-w-0 basis-44 grow rounded-lg bg-[#0a0d18] p-3 text-sm"
                maxLength={80}
                placeholder={tr("Skill pack name")}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <button
                className="action"
                disabled={lab.savingPack || !name.trim()}
                onClick={() => lab.savePack(name)}
              >
                <BookmarkPlus />
                {lab.savingPack ? tr("Saving…") : tr("Save as Skill Pack")}
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}

import { useLanguage } from "./language";
