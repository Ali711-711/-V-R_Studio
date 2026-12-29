"use client";
import React, { useEffect, useRef, useState } from "react";
import { Plus, X, Clock3, ArrowUpRight, Languages, Film } from "lucide-react";
import type { StudioProject } from "@/types/studio";
import { looks } from "@/lib/polish";
import { useLanguage } from "./language";

function Signature() {
  return (
    <div className="signature" dir="ltr">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <defs>
          <linearGradient id="reveal" x2="1" y2="1">
            <stop stopColor="#c6baff" />
            <stop offset="1" stopColor="#692eff" />
          </linearGradient>
        </defs>
        <path fill="url(#reveal)" d="M0 5h9l11 21L31 5h9L23 36h-6z" />
        <path fill="#e3deff" d="M14 5h12l-6 12z" />
      </svg>
      <span>
        V&amp;R <strong>Studio</strong>
      </span>
    </div>
  );
}
function ProjectCover({ p }: { p: StudioProject }) {
  const first = p.tracks?.find((t) => t.id === "V1")?.clips[0];
  const key = first?.asset || p.seedAsset;
  const src = key ? "/api/media?id=" + key : "/eclipse.png";
  return (
    <span className="project-cover" style={{ filter: looks[p.theme ?? "original"].filter }}>
      {key && /\.(mp4|webm)$/.test(key) ? (
        <video
          muted
          playsInline
          preload="metadata"
          src={src + "#t=" + Math.max(0.01, first?.offset ?? 0)}
        />
      ) : first?.graphic === "title" ? (
        <b dir="auto">{first.overlayText}</b>
      ) : !key && !p.beats.length ? (
        <Film />
      ) : (
        <img loading="lazy" alt="" src={src} />
      )}
    </span>
  );
}
export type Start = "blank" | "reel" | "demo";
export function Launcher({
  projects,
  splash,
  start,
  load,
  close,
  toggle,
}: {
  projects: StudioProject[];
  splash: boolean;
  start: (kind: Start) => void;
  load: (p: StudioProject) => void;
  close: () => void;
  toggle: () => void;
}) {
  const { ar, tr } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const [intro, setIntro] = useState(splash);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const timer = setTimeout(
      () => setIntro(false),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1500,
    );
    return () => {
      clearTimeout(timer);
      el.close();
    };
  }, []);
  const recent = projects.filter((p) => p.id !== "proj-starter-01");
  const fmt = new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <dialog
      className={"launchbox" + (intro ? " splash" : "")}
      ref={dialog}
      aria-label={tr("Project launcher")}
      onCancel={(e) => {
        e.preventDefault();
        if (intro) setIntro(false);
        else close();
      }}
    >
      {intro ? (
        <button className="reveal" onClick={() => setIntro(false)}>
          <Signature />
          <small>{tr("Skip intro")} ›</small>
        </button>
      ) : (
        <>
          <header>
            <Signature />
            <button onClick={toggle}>
              <Languages />
              {ar ? "English" : "العربية"}
            </button>
            <button aria-label={tr("Close launcher")} onClick={close}>
              <X />
            </button>
          </header>
          <h2>{tr("Start creating")}</h2>
          <div className="starters">
            <button onClick={() => start("blank")}>
              <div>
                <Plus />
              </div>
              <b>{tr("New Project")}</b>
              <small>{tr("Blank timeline")}</small>
            </button>
            <button onClick={() => start("demo")}>
              <div>
                <img src="/eclipse.png" alt="" />
                <span>ORBIT</span>
              </div>
              <b>{tr("Beyond Orbit")}</b>
              <small dir="ltr">16:9 · 15s</small>
            </button>
            <button onClick={() => start("reel")}>
              <div>
                <img src="/eclipse.png" alt="" />
                <span dir="auto">{ar ? "انطلق" : "PULSE"}</span>
              </div>
              <b>{tr("Vertical Reel")}</b>
              <small dir="ltr">9:16 · 8s</small>
            </button>
          </div>
          <h3>
            <Clock3 />
            {tr("Recent projects")}
          </h3>
          <div className="recents">
            {!recent.length && <p>{tr("Save a project to find it here next time.")}</p>}
            {recent.map((p) => (
              <button key={p.id} onClick={() => load(p)}>
                <ProjectCover p={p} />
                <span>
                  <b dir="auto">{p.title}</b>
                  <small>
                    {tr("Last edited")} · {fmt.format(new Date(p.updatedAt || p.createdAt))}
                  </small>
                </span>
                <small dir="ltr">
                  {p.aspectRatio} · {p.durationSec}s
                </small>
                <ArrowUpRight />
              </button>
            ))}
          </div>
        </>
      )}
    </dialog>
  );
}
