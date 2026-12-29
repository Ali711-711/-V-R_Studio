import { useState, useEffect, useRef } from "react";
import type { Edit, DirectorPlan } from "@/types/studio";
type Snapshot = Edit & { title: string; plan?: DirectorPlan; selected: string };
export function useHistory(current: Snapshot, restore: (s: Snapshot) => void, busy: boolean) {
  const last = useRef(current);
  const past = useRef<Snapshot[]>([]),
    future = useRef<Snapshot[]>([]);
  const [, refresh] = useState(0);
  const group = useRef(0);
  const lastField = useRef<Element | null>(null);
  function reset() {
    past.current = [];
    future.current = [];
    last.current = current;
    group.current = 0;
  }
  const skip = useRef(false);
  useEffect(() => {
    const prev = last.current;
    if (skip.current || prev.seedAsset !== current.seedAsset) {
      skip.current = false;
      reset();
      refresh((x) => x + 1);
      return;
    }
    if (busy) return;
    if (
      prev.tracks === current.tracks &&
      prev.master === current.master &&
      prev.theme === current.theme &&
      prev.title === current.title &&
      prev.durationSec === current.durationSec &&
      prev.aspectRatio === current.aspectRatio &&
      prev.resolution === current.resolution
    ) {
      last.current = current;
      return;
    }
    const now = Date.now();
    const editing =
      document.querySelector(".segment:active") ?? document.querySelector("input:focus,textarea:focus");
    if (
      !editing ||
      editing !== lastField.current ||
      now - group.current > 600 ||
      prev.selected !== current.selected
    ) {
      past.current = [...past.current.slice(-59), prev];
    }
    lastField.current = editing;
    group.current = editing ? now : 0;
    future.current = [];
    last.current = current;
    refresh((x) => x + 1);
  }, [
    current.tracks,
    current.theme,
    current.master,
    current.title,
    current.aspectRatio,
    current.durationSec,
    current.resolution,
    current.seedAsset,
    current.selected,
    current.plan,
    busy,
  ]);
  function move(back: boolean) {
    const next = (back ? past : future).current.pop();
    if (!next || busy) return;
    (back ? future : past).current.push(current);
    last.current = next;
    group.current = 0;
    restore(next);
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (busy || !(e.ctrlKey || e.metaKey) || (e.target as Element)?.matches("input,textarea,select"))
        return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      move(key === "z" && !e.shiftKey);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  return {
    undo: () => move(true),
    redo: () => move(false),
    canUndo: !!past.current.length,
    canRedo: !!future.current.length,
    clear: () => {
      skip.current = true;
    },
  };
}
