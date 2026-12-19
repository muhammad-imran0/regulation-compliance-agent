import type { CheckReport, RuleSet } from "@/lib/types";
import { VERDICT_LABEL } from "./verdicts";

type StageStatus = "done" | "active" | "pending";

type Props = {
  ruleSet: RuleSet | null;
  report: CheckReport | null;
  checking: boolean;
  extracting: boolean;
};

/** The five pipeline stages in one compact row, showing what each produced. */
export function Pipeline({ ruleSet, report, checking, extracting }: Props) {
  const corrections = report?.findings.filter((f) => f.validationNotes.length > 0).length ?? 0;
  const rulesStatus: StageStatus = extracting ? "active" : ruleSet ? "done" : "pending";
  const checkStatus: StageStatus = checking ? "active" : report ? "done" : "pending";
  const afterCheck: StageStatus = report && !checking ? "done" : "pending";

  const stages: { name: string; uses: "AI" | "Code"; what: string; status: StageStatus; detail: string }[] = [
    {
      name: "Ingest",
      uses: "Code",
      what: "Split source into provisions",
      status: rulesStatus,
      detail: ruleSet ? `${ruleSet.provisions.length} provisions` : "",
    },
    {
      name: "Extract",
      uses: "AI",
      what: "Provisions → testable rules",
      status: rulesStatus,
      detail: extracting ? "running…" : ruleSet ? `${ruleSet.rules.length} rules · ${ruleSet.model}` : "",
    },
    {
      name: "Check",
      uses: "AI",
      what: "Each rule vs the ad",
      status: checkStatus,
      detail: checking ? "running…" : report ? `${report.findings.length} rules · ${report.model}` : "",
    },
    {
      name: "Validate",
      uses: "Code",
      what: "Evidence must be in the ad",
      status: afterCheck,
      detail: report ? `${corrections} corrected` : "",
    },
    {
      name: "Report",
      uses: "Code",
      what: "Verdict, worst first",
      status: afterCheck,
      detail: report ? VERDICT_LABEL[report.overall] : "",
    },
  ];

  return (
    <ol className="pipeline" aria-label="Compliance pipeline">
      {stages.map((s, i) => (
        <li key={s.name} className={`stage ${s.status}`} title={s.what}>
          <div className="stage-head">
            <div className="stage-title">
              <span className={`step-badge ${s.status}`} aria-hidden="true">
                {s.status === "done" ? "✓" : i + 1}
              </span>
              <strong>{s.name}</strong>
            </div>
            <span className={`stage-uses ${s.uses.toLowerCase()}`}>{s.uses}</span>
          </div>
          <p className={`stage-sub ${s.detail ? "stage-detail" : "muted"}`}>{s.detail || s.what}</p>
        </li>
      ))}
    </ol>
  );
}
