import { callStructured, type LlmClient } from "../lib/llm";
import { loadPrompt } from "../lib/prompts";
import { mapWithLimit } from "../lib/text";
import { CheckResponseSchema, type Finding, type Rule } from "../lib/types";
import { validateFinding } from "./4-validate";

/**
 * STAGE 3 - CHECK
 * One LLM call per rule: "does this material meet THIS rule?"
 *
 * Why one rule per call (not all rules in one prompt)?
 *  - Each answer is small and focused, so the model does not skip rules.
 *  - Every rule gets its own explicit verdict and reasoning (what the brief asks for).
 *  - Easy to re-run or debug a single rule.
 * Trade-off: more calls = more cost. 37 rules with gpt-4.1 take about a minute and a few cents;
 * in production we could batch related rules or pre-filter rules that cannot apply.
 *
 * Each LLM answer then goes through STAGE 4 (deterministic validation).
 */
export async function checkMaterial(llm: LlmClient, rules: Rule[], material: string): Promise<Finding[]> {
  return mapWithLimit(rules, 5, async (rule) => {
    const prompt = loadPrompt("check-rule", {
      id: rule.id,
      sourceRef: rule.sourceRef,
      requirement: rule.requirement,
      testQuestion: rule.testQuestion,
      checkType: rule.checkType,
      appliesWhen: rule.appliesWhen,
      material,
    });

    try {
      const answer = await callStructured(llm, prompt.system, prompt.user, CheckResponseSchema);
      return validateFinding(rule, answer, material);
    } catch (err) {
      // One failed rule must not hide the others. Mark it for a human instead.
      return {
        ruleId: rule.id,
        applies: true,
        verdict: "needs_review",
        evidence: [],
        reasoning: "The automated check could not complete for this rule.",
        suggestedFix: "",
        evidenceVerified: false,
        validationNotes: [`LLM error: ${err instanceof Error ? err.message : String(err)}`],
      } satisfies Finding;
    }
  });
}
