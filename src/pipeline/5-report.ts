import type { CheckReport, Finding, Rule, Verdict } from "../lib/types";

/**
 * STAGE 5 - REPORT
 * Combine the per-rule findings into one result.
 * Overall: any "fail" -> fail; else any "needs_review" -> needs_review; else pass.
 * Findings are sorted so the most serious problems are read first.
 */
const verdictOrder: Record<Verdict, number> = { fail: 0, needs_review: 1, pass: 2, not_applicable: 3 };
const severityOrder = { high: 0, medium: 1, low: 2 } as const;

export function buildReport(material: string, model: string, rules: Rule[], findings: Finding[]): CheckReport {
  const counts: Record<Verdict, number> = { fail: 0, needs_review: 0, pass: 0, not_applicable: 0 };
  for (const f of findings) counts[f.verdict]++;

  const severityOf = (id: string) => severityOrder[rules.find((r) => r.id === id)?.severity ?? "low"];
  const sorted = [...findings].sort(
    (a, b) => verdictOrder[a.verdict] - verdictOrder[b.verdict] || severityOf(a.ruleId) - severityOf(b.ruleId),
  );

  return {
    material,
    checkedAt: new Date().toISOString(),
    model,
    overall: counts.fail > 0 ? "fail" : counts.needs_review > 0 ? "needs_review" : "pass",
    counts,
    findings: sorted,
  };
}
