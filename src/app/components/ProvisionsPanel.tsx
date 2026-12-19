import type { Rule, RuleSet } from "@/lib/types";
import { Chevron, RefreshIcon } from "./icons";

export type LoadedRules = RuleSet & { changedRefs?: string[]; configuredModel?: string };

type Props = {
  ruleSet: LoadedRules | null;
  error: string;
  busy: boolean;
  extracting: boolean;
  onReExtract: () => void;
};

/** Side panel: the extracted rules, grouped by the FCA provision they came from. */
export function ProvisionsPanel({ ruleSet, error, busy, extracting, onReExtract }: Props) {
  function confirmReExtract() {
    const model = ruleSet?.configuredModel ?? "the configured model";
    const ok = window.confirm(
      `Re-extract all rules with ${model}?\n\nThis replaces the current ${ruleSet?.rules.length ?? ""} rules` +
        (ruleSet ? ` (extracted with ${ruleSet.model})` : "") +
        " and takes about a minute.",
    );
    if (ok) onReExtract();
  }

  return (
    <aside className="panel side">
      <div className="panel-head">
        <div className="side-title">
          <h2>FCA provisions</h2>
          {ruleSet && <span className="count">{ruleSet.rules.length} rules</span>}
        </div>
        <button className="secondary small-button" onClick={confirmReExtract} disabled={busy}>
          <RefreshIcon />
          {extracting ? "Extracting…" : "Re-extract"}
        </button>
      </div>

      {ruleSet && (
        <div className="meta-chips">
          <span className="meta-chip">{ruleSet.model}</span>
          <span className="meta-chip">{ruleSet.promptVersion}</span>
          <span className="meta-chip muted-chip">{ruleSet.provisions.length} provisions</span>
        </div>
      )}

      {!!ruleSet?.changedRefs?.length && (
        <div className="alert error-alert">
          The source text changed since these rules were extracted ({ruleSet.changedRefs.join(", ")}). Re-extract the
          rules before relying on a check.
        </div>
      )}
      {error && <div className="alert error-alert">{error}</div>}
      <RuleGroups rules={ruleSet?.rules ?? []} />
    </aside>
  );
}

/** One collapsible group per provision; only the first starts open. */
function RuleGroups({ rules }: { rules: Rule[] }) {
  const groups = rules.reduce<Record<string, Rule[]>>((acc, r) => {
    (acc[r.sourceRef] ??= []).push(r);
    return acc;
  }, {});

  return (
    <div className="provisions-list">
      {Object.entries(groups).map(([ref, items], i) => (
        <details key={ref} className="provision-group" open={i === 0}>
          <summary>
            <span className="provision-ref">
              <span>{ref}</span>
              <span className="count">{items.length}</span>
            </span>
            <Chevron />
          </summary>
          <div className="provision-rules">
            {items.map((r) => (
              <RuleCard key={r.id} rule={r} />
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

function RuleCard({ rule: r }: { rule: Rule }) {
  return (
    <div className="rule">
      <div className="rule-top">
        <code>{r.id}</code>
        <span className={`tag sev-${r.severity}`}>{r.severity}</span>
        <span className="tag">{r.checkType.replace("_", " ")}</span>
      </div>
      <div className="rule-title">{r.title}</div>
      <p className="small rule-test">
        <span className="field-label">Test:</span> {r.testQuestion}
      </p>
      {r.appliesWhen !== "always" && (
        <p className="small rule-test">
          <span className="field-label">Applies when:</span> {r.appliesWhen}
        </p>
      )}
      <blockquote className="source-quote">
        “{r.sourceQuote}”
        <span className={r.quoteVerified ? "verified-ok" : "verified-warn"}>
          {r.quoteVerified ? "✓ Verified in source" : "⚠ Quote not found"}
        </span>
      </blockquote>
    </div>
  );
}
