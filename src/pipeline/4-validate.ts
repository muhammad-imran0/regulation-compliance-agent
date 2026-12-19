import { containsQuote } from "../lib/text";
import type { Finding, Rule } from "../lib/types";
import type { z } from "zod";
import type { CheckResponseSchema } from "../lib/types";

/**
 * STAGE 4 - VALIDATE (no LLM, plain code)
 * We do not blindly trust the checker. These guardrails catch common LLM mistakes:
 *
 * 1. Invented evidence: every quoted piece of evidence must really appear in the material.
 *    If a quote is not found, the finding is downgraded to "needs_review".
 * 2. A "fail" on prohibited content needs evidence (we must be able to point at the words).
 * 3. Contradictions: "applies: false" must mean "not_applicable", and the other way round.
 * 4. A "fail" or "needs_review" should come with a suggested fix.
 */
export function validateFinding(rule: Rule, answer: z.infer<typeof CheckResponseSchema>, material: string): Finding {
  const notes: string[] = [];
  let { verdict, applies } = answer;
  // Ignore empty strings: the model sometimes sends [""] when nothing can be quoted.
  const evidence = answer.evidence.map((q) => q.trim()).filter(Boolean);

  const missingQuotes = evidence.filter((q) => !containsQuote(material, q));
  const evidenceVerified = missingQuotes.length === 0;
  if (!evidenceVerified) {
    notes.push(`Evidence not found in the material: ${missingQuotes.map((q) => `"${q}"`).join(", ")}`);
    if (verdict === "fail" || verdict === "pass") verdict = "needs_review";
  }

  if (verdict === "fail" && rule.checkType === "prohibited_content" && evidence.length === 0) {
    notes.push("A prohibited-content failure must quote the offending words. None were given.");
    verdict = "needs_review";
  }

  if (!applies && verdict !== "not_applicable") {
    notes.push(`Model said the rule does not apply but gave "${verdict}". Treated as not applicable.`);
    verdict = "not_applicable";
  }
  if (verdict === "not_applicable") applies = false;

  if ((verdict === "fail" || verdict === "needs_review") && !answer.suggestedFix.trim()) {
    notes.push("No suggested fix was given.");
  }

  return { ...answer, evidence, ruleId: rule.id, applies, verdict, evidenceVerified, validationNotes: notes };
}
