import type { Finding, Verdict } from "@/lib/types";

export const VERDICT_LABEL: Record<Verdict, string> = {
  fail: "Fail",
  needs_review: "Needs review",
  pass: "Pass",
  not_applicable: "Not applicable",
};

/** Findings a human has to act on. */
export const isIssue = (f: Finding) => f.verdict === "fail" || f.verdict === "needs_review";
