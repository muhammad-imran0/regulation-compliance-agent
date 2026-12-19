import type { Finding, Rule } from "@/lib/types";
import { isIssue, VERDICT_LABEL } from "./verdicts";

/** One rule's result: status, evidence from the ad, explanation, FCA reference and any validator corrections. */
export function FindingCard({ finding: f, rule }: { finding: Finding; rule?: Rule }) {
  return (
    <article className={`finding ${f.verdict}`}>
      <div className="finding-top">
        <div className="finding-title-group">
          <span className={`verdict ${f.verdict}`}>{VERDICT_LABEL[f.verdict]}</span>
          <h3>{rule?.title ?? f.ruleId}</h3>
        </div>
        <div className="fca-ref">
          {rule?.sourceRef && <span className="fca-section">{rule.sourceRef}</span>}
          <code>{f.ruleId}</code>
        </div>
      </div>

      {isIssue(f) && (
        <div className="evidence-row">
          <span className="evidence-label">Evidence from the ad</span>
          {f.evidence.length > 0 ? (
            <div className="evidence-quotes">
              {f.evidence.map((e, i) => (
                <span key={`${e}-${i}`} className="quote-chip">
                  “{e}”
                </span>
              ))}
              <span className={f.evidenceVerified ? "verified-ok" : "verified-warn"}>
                {f.evidenceVerified ? "✓ Verified" : "⚠ Not found in ad"}
              </span>
            </div>
          ) : (
            <span className="small muted">
              {f.verdict === "fail" ? "None quoted — required information is missing from the ad." : "No specific wording quoted."}
            </span>
          )}
        </div>
      )}

      <p className="finding-reasoning">{f.reasoning}</p>

      {f.suggestedFix && isIssue(f) && (
        <div className="fix-box">
          <span className="fix-label">Suggested fix</span>
          <span>{f.suggestedFix}</span>
        </div>
      )}

      {f.validationNotes.map((n) => (
        <p key={n} className="validator-note">
          <strong>Validator:</strong> {n}
        </p>
      ))}
    </article>
  );
}
