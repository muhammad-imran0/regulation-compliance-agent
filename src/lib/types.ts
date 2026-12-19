import { z } from "zod";

/**
 * All data shapes live here, as zod schemas.
 * Why zod: LLM output is untrusted text. Every LLM response is parsed and
 * validated against one of these schemas before the rest of the code uses it.
 */

// ---------- Stage 1: Ingest ----------

/** One numbered provision from the regulatory source, e.g. "COBS 4.2.4G". */
export const ProvisionSchema = z.object({
  ref: z.string(), // "COBS 4.2.4G"
  kind: z.enum(["rule", "guidance", "other"]), // R = rule (must), G = guidance (should)
  text: z.string(),
  sha256: z.string(), // fingerprint of `text`, so we can tell when the source wording changes
});
export type Provision = z.infer<typeof ProvisionSchema>;

/** The fingerprint of one provision, saved with the rules extracted from it. */
export const ProvisionFingerprintSchema = ProvisionSchema.pick({ ref: true, sha256: true });
export type ProvisionFingerprint = z.infer<typeof ProvisionFingerprintSchema>;

// ---------- Stage 2: Extract rules ----------

/**
 * How a rule is tested. This matters for the checker:
 * - prohibited_content: fail if the text SAYS something it must not (evidence = the bad words)
 * - required_content:   fail if the text is MISSING something (evidence can be empty)
 * - conditional:        only applies if the text contains a trigger (e.g. a yield figure)
 */
export const CheckTypeSchema = z.enum(["prohibited_content", "required_content", "conditional"]);

/** What the LLM returns for one provision (before we add ids and checks). */
export const ExtractedRuleSchema = z.object({
  title: z.string().min(3),
  requirement: z.string().min(10), // one atomic obligation, plain English
  testQuestion: z.string().min(10), // a yes/no question a reviewer could answer from the text alone
  checkType: CheckTypeSchema,
  appliesWhen: z.string(), // trigger condition, or "always"
  sourceQuote: z.string().min(5), // exact words from the provision this rule comes from
  severity: z.enum(["high", "medium", "low"]),
});
export const ExtractionResponseSchema = z.object({
  rules: z.array(ExtractedRuleSchema),
});

/** A rule after post-processing: has a stable id and a grounding check. */
export const RuleSchema = ExtractedRuleSchema.extend({
  id: z.string(), // "COBS-4.2.4G-01"
  sourceRef: z.string(), // "COBS 4.2.4G"
  sourceKind: ProvisionSchema.shape.kind,
  quoteVerified: z.boolean(), // true if sourceQuote really appears in the provision text
});
export type Rule = z.infer<typeof RuleSchema>;

export const RuleSetSchema = z.object({
  source: z.string(),
  extractedAt: z.string(),
  model: z.string(),
  promptVersion: z.string(),
  provisions: z.array(ProvisionFingerprintSchema).default([]), // source text the rules were extracted from
  rules: z.array(RuleSchema),
});
export type RuleSet = z.infer<typeof RuleSetSchema>;

// ---------- Stage 3: Check ----------

export const VerdictSchema = z.enum(["pass", "fail", "not_applicable", "needs_review"]);
export type Verdict = z.infer<typeof VerdictSchema>;

/** What the LLM returns when checking one rule against the material. */
export const CheckResponseSchema = z.object({
  applies: z.boolean(),
  verdict: VerdictSchema,
  evidence: z.array(z.string()), // exact quotes from the material
  reasoning: z.string().min(5),
  suggestedFix: z.string(), // empty string if nothing to fix
});

/** A finding after our own validation step (see validate.ts). */
export const FindingSchema = CheckResponseSchema.extend({
  ruleId: z.string(),
  evidenceVerified: z.boolean(),
  validationNotes: z.array(z.string()),
});
export type Finding = z.infer<typeof FindingSchema>;

export type CheckReport = {
  material: string;
  checkedAt: string;
  model: string;
  overall: "fail" | "needs_review" | "pass";
  counts: Record<Verdict, number>;
  findings: Finding[];
};
