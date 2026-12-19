"use client";

import { useEffect, useMemo, useState } from "react";
import type { CheckReport, RuleSet } from "@/lib/types";
import { PlayIcon, ShieldIcon } from "./components/icons";
import { Pipeline } from "./components/Pipeline";
import { ProvisionsPanel, type LoadedRules } from "./components/ProvisionsPanel";
import { EmptyResults, ResultsPanel } from "./components/ResultsPanel";

const EXAMPLE =
  "Install our app and earn 12% a year, guaranteed. Thousands of investors already trust us. Sign up today, places are limited.";
const BALANCED_EXAMPLE =
  "Example Invest Ltd. Our Growth Fund aims for long-term growth. Past performance is not a reliable indicator of future results. Capital at risk: you may get back less than you invest.";

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

/** Page state and API calls only; the panels live in ./components. */
export default function Home() {
  const [ruleSet, setRuleSet] = useState<LoadedRules | null>(null);
  const [rulesError, setRulesError] = useState("");
  const [material, setMaterial] = useState(EXAMPLE);
  const [report, setReport] = useState<CheckReport | null>(null);
  const [busy, setBusy] = useState<"" | "check" | "extract">("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/rules")
      .then(async (r) => (await r.json()) as LoadedRules & { error?: string })
      .then((data) => (data.error ? setRulesError(data.error) : setRuleSet(data)))
      .catch(() => setRulesError("Could not load rules."));
  }, []);

  const rulesById = useMemo(() => new Map((ruleSet?.rules ?? []).map((r) => [r.id, r])), [ruleSet]);

  async function run(kind: "check" | "extract", job: () => Promise<void>) {
    setBusy(kind);
    setError("");
    try {
      await job();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  }

  const runCheck = () =>
    run("check", async () => {
      setReport(null);
      setReport(await post<CheckReport>("/api/check", { material }));
    });

  const reExtract = () =>
    run("extract", async () => {
      const fresh = await post<RuleSet>("/api/rules");
      setRuleSet((prev) => ({ ...fresh, configuredModel: prev?.configuredModel }));
      setRulesError("");
      setReport(null);
    });

  function loadExample(text: string) {
    setMaterial(text);
    setReport(null);
    setError("");
  }

  const wordCount = material.trim() ? material.trim().split(/\s+/).length : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <ShieldIcon />
            </div>
            <div>
              <div className="brand-title-row">
                <h1>Regulation Compliance Agent</h1>
                <span className="env-pill">FCA COBS 4 · PRIN 2A</span>
              </div>
              <p className="subtitle">
                Checks marketing text against testable rules extracted from FCA handbook provisions and explains each finding.
              </p>
            </div>
          </div>
          <span className="disclaimer-pill">Prototype · Not legal advice</span>
        </div>
      </header>

      <main>
        <Pipeline ruleSet={ruleSet} report={report} checking={busy === "check"} extracting={busy === "extract"} />

        <div className="layout">
          <section className="main-col">
            <div className="panel input-panel">
              <div className="panel-head">
                <h2>Marketing material</h2>
                <span className="meta-text">
                  {wordCount} {wordCount === 1 ? "word" : "words"} · {material.length} chars
                </span>
              </div>

              <textarea
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                rows={4}
                placeholder="Paste a financial promotion, advert, or customer-facing message to check against FCA rules…"
                aria-label="Marketing material"
              />

              <div className="actions-bar">
                <button className="primary" onClick={runCheck} disabled={!!busy || !ruleSet || !material.trim()}>
                  {busy === "check" ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      Checking {ruleSet?.rules.length ?? ""} rules…
                    </>
                  ) : (
                    <>
                      <PlayIcon />
                      Run check
                    </>
                  )}
                </button>
                <div className="example-buttons">
                  <button className="secondary" onClick={() => loadExample(EXAMPLE)} disabled={!!busy}>
                    Load example
                  </button>
                  <button className="secondary" onClick={() => loadExample(BALANCED_EXAMPLE)} disabled={!!busy}>
                    Load balanced example
                  </button>
                </div>
              </div>

              {busy === "check" && ruleSet && (
                <div className="progress-banner" role="status">
                  <div className="progress-track">
                    <div className="progress-bar" />
                  </div>
                  <p className="small muted">
                    Evaluating <strong>{ruleSet.rules.length}</strong> extracted rules (one AI call per rule) and validating
                    every quote. This usually takes about a minute.
                  </p>
                </div>
              )}

              {error && (
                <div className="alert error-alert" role="alert">
                  {error}
                </div>
              )}
            </div>

            {report ? (
              <ResultsPanel key={report.checkedAt} report={report} rulesById={rulesById} />
            ) : (
              busy !== "check" && <EmptyResults ruleCount={ruleSet?.rules.length} />
            )}
          </section>

          <ProvisionsPanel
            ruleSet={ruleSet}
            error={rulesError}
            busy={!!busy}
            extracting={busy === "extract"}
            onReExtract={reExtract}
          />
        </div>
      </main>
    </div>
  );
}
