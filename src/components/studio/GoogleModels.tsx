"use client";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useLanguage } from "./language";

type Kind = "gemini" | "veo";
type Models = Record<Kind, { options: string[]; invalid: boolean; defaultId: string }>;
const storageKey = (kind: Kind) => "vr-google-model-" + kind;
export function readModel(kind: Kind) {
  return localStorage.getItem(storageKey(kind)) || "";
}

export function GoogleModels() {
  const { tr } = useLanguage();
  const [data, setData] = useState<Models>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [chosen, setChosen] = useState({ gemini: "", veo: "" });
  async function refresh() {
    wait(true);
    fail("");
    setData(undefined);
    try {
      const response = await fetch("/api/director/models", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) {
        fail(body.error);
        return;
      }
      setChosen({ gemini: readModel("gemini"), veo: readModel("veo") });
      setData(body);
    } catch {
      fail("Could not read Google’s model list.");
    } finally {
      wait(false);
    }
  }
  function change(kind: Kind, value: string) {
    if (value) localStorage.setItem(storageKey(kind), value);
    else localStorage.removeItem(storageKey(kind));
    setChosen((prev) => ({ ...prev, [kind]: value }));
  }
  return (
    <section className="director card">
      <div className="row wrap">
        <h3>{tr("Google models")}</h3>
        <button className="sub-action" disabled={busy} onClick={refresh}>
          <RefreshCw />
          {tr(busy ? "Checking models…" : "Refresh Google models")}
        </button>
      </div>
      <p>
        {tr(
          "Check available models without sending media. Billing and quotas still apply to generation.",
        )}
      </p>
      {error && (
        <div role="alert" dir="auto">
          {tr(error)}
        </div>
      )}
      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 mt-3">
            {(["gemini", "veo"] as const).map((kind) => {
              const { options, invalid, defaultId } = data[kind];
              const value = chosen[kind];
              const stale = !!value && !options.includes(value);
              const label = tr(kind === "gemini" ? "Gemini · Frame analysis" : "Veo · Video generation");
              return (
                <div key={kind} className="min-w-0">
                  <label>
                    {label}
                    <select
                      dir="ltr"
                      aria-label={label}
                      value={value}
                      onChange={(e) => change(kind, e.target.value)}
                    >
                      <option value="">
                        {tr("Server default")} · {defaultId || tr("Unavailable")}
                      </option>
                      {stale && (
                        <option disabled value={value}>
                          {tr("Previous choice unavailable")}
                        </option>
                      )}
                      {options.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!options.length ? (
                    <p role="alert">
                      {tr("No compatible model listed. Check Google access, region and billing.")}
                    </p>
                  ) : (
                    (stale || (!value && invalid)) && (
                      <p role="alert">
                        {tr("Model unavailable. Choose a listed model or update .env.local.")}
                      </p>
                    )
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-3">
            {tr(
              "Selections save in this browser and override .env.local. Choose Server default to reset. Use Plan shots again to reanalyze existing shots.",
            )}
          </p>
        </>
      )}
    </section>
  );
}
