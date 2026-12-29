import { Check, Plus } from "lucide-react";
import { animations, looks, type Look } from "@/lib/polish";
import { useLanguage } from "./language";

export function Looks({ value, change }: { value: Look; change: (look: Look) => void }) {
  const { tr } = useLanguage();
  return (
    <section className="looks">
      <h3>{tr("Video look")}</h3>
      <div>
        {(Object.keys(looks) as Look[]).map((key) => (
          <button key={key} aria-pressed={value === key} onClick={() => change(key)}>
            <span style={{ background: looks[key].tint }}>
              <img src="/eclipse.png" style={{ filter: looks[key].filter }} alt="" />
              {value === key && <Check />}
            </span>
            {tr(looks[key].name)}
          </button>
        ))}
      </div>
    </section>
  );
}
export function TextStyles({ apply }: { apply: (id: string, name: string) => void }) {
  const { tr } = useLanguage();
  return (
    <section className="text-styles">
      <h3>{tr("Animated titles")}</h3>
      {Object.entries(animations).map(([key, label]) => (
        <button className={key} key={key} onClick={() => apply(key, label)}>
          <span dir="auto">{tr(label)}</span>
          <Plus />
        </button>
      ))}
    </section>
  );
}
