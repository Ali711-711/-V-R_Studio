"use client";
import React, { useEffect, useRef } from "react";
import { Internals } from "remotion";
import { Volume2, VolumeX } from "lucide-react";
import { peakDb } from "@/lib/polish";
import { useLanguage } from "./language";

// Tap the player's post-fader bus in parallel. No second playback path and
// no capture of desktop/microphone audio. This is mounted only in the Player.
export const MeterBus = React.createContext<(node: GainNode | null) => void>(() => {});
export function MonitorTap() {
  const node = React.useContext(Internals.SharedAudioContext)?.gainNode ?? null;
  const set = React.useContext(MeterBus);
  useEffect(() => {
    set(node);
    return () => set(null);
  }, [node, set]);
  return null;
}
export function MixMeter({
  bus,
  playing,
  master,
  change,
}: {
  bus: GainNode | null;
  playing: boolean;
  master: number;
  change: (v: number) => void;
}) {
  const { tr } = useLanguage();
  const meter = useRef<HTMLDivElement>(null);
  const last = useRef(1);
  useEffect(() => {
    const el = meter.current!;
    const value = el.querySelector("output")!;
    function show(left: number, right: number) {
      const max = Math.max(left, right);
      el.style.setProperty("--left", Math.min(100, ((left + 60) * 100) / 60) + "%");
      el.style.setProperty("--right", Math.min(100, ((right + 60) * 100) / 60) + "%");
      el.setAttribute("aria-valuenow", String(Math.min(0, Math.round(max))));
      value.textContent = (!bus ? "—" : max <= -60 ? "−∞" : max.toFixed(1)) + " dB";
      el.classList.toggle("over", max >= 0);
    }
    show(-60, -60);
    if (!playing || !bus) return;
    const split = bus.context.createChannelSplitter(2);
    const channels = [0, 1].map((i) => {
      const tap = bus.context.createAnalyser();
      tap.fftSize = 2048;
      split.connect(tap, i);
      return tap;
    });
    bus.connect(split);
    const buffer = new Float32Array(2048);
    let raf = 0,
      previous = 0,
      l = -60,
      r = -60;
    function draw(time: number) {
      const decay = Math.max(0, time - previous) * 0.045;
      previous = time;
      channels[0].getFloatTimeDomainData(buffer);
      l = Math.max(l - decay, peakDb(buffer));
      channels[1].getFloatTimeDomainData(buffer);
      r = Math.max(r - decay, peakDb(buffer));
      show(l, r);
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      bus.disconnect(split);
      split.disconnect();
    };
  }, [playing, bus]);
  return (
    <div className="mix" dir="ltr">
      <button
        aria-label={tr(master ? "Mute master" : "Unmute master")}
        onClick={() => {
          if (master) last.current = master;
          change(master ? 0 : last.current);
        }}
      >
        {master ? <Volume2 /> : <VolumeX />}
      </button>
      <input
        type="range"
        aria-label={tr("Master volume")}
        min={0}
        max={1}
        step={0.01}
        value={master}
        title={tr("Master volume") + " · " + Math.round(master * 100) + "%"}
        onChange={(e) => change(+e.target.value)}
      />
      <div
        className="db-meter"
        role="meter"
        aria-label={tr("Audio peak")}
        aria-valuemin={-60}
        aria-valuemax={0}
        ref={meter}
        title={tr("Audio peak") + " · dBFS"}
      >
        <i />
        <i />
        <output>−∞ dB</output>
      </div>
    </div>
  );
}
