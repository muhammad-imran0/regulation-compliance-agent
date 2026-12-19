import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { callStructured, type LlmClient } from "../src/lib/llm";
import { ExtractionResponseSchema, type Rule } from "../src/lib/types";
import { findChangedProvisions, fingerprint, splitIntoProvisions } from "../src/pipeline/1-ingest";
import { extractRules } from "../src/pipeline/2-extract";
import { checkMaterial } from "../src/pipeline/3-check";
import { validateFinding } from "../src/pipeline/4-validate";
import { buildReport } from "../src/pipeline/5-report";

/** A fake LLM: returns whatever the test function decides. No network, no API key. */
function fakeLlm(answer: (system: string, user: string) => unknown): LlmClient {
  return {
    model: "fake",
    completeJson: async (s, u) => {
      const a = answer(s, u);
      return typeof a === "string" ? a : JSON.stringify(a);
    },
  };
}

const EXAMPLE =
  "Install our app and earn 12% a year, guaranteed. Thousands of investors already trust us. Sign up today, places are limited.";

const rule = (over: Partial<Rule> = {}): Rule => ({
  id: "TEST-01",
  sourceRef: "COBS 4.2.5G",
  sourceKind: "guidance",
  title: "Guaranteed must be accurate",
  requirement: "Do not use guaranteed unless accurate.",
  testQuestion: "Is any guarantee claim accurate?",
  checkType: "prohibited_content",
  appliesWhen: "always",
  sourceQuote: "guaranteed",
  severity: "high",
  quoteVerified: true,
  ...over,
});

describe("1. ingest", () => {
  it("splits the source into provisions with R/G kinds", () => {
    const md = fs.readFileSync("data/sources/fca-cobs4-financial-promotions.md", "utf8");
    const provisions = splitIntoProvisions(md);
    expect(provisions.map((p) => p.ref)).toContain("COBS 4.2.4G");
    expect(provisions.find((p) => p.ref === "COBS 4.2.1R")?.kind).toBe("rule");
    expect(provisions.find((p) => p.ref === "COBS 4.2.4G")?.kind).toBe("guidance");
    expect(provisions.every((p) => p.text.length > 0)).toBe(true);
  });

  it("detects provisions whose text changed, was added or was removed", () => {
    const current = splitIntoProvisions("## COBS 1R\nsame text\n\n## COBS 2R\nnew wording\n\n## COBS 4R\nadded");
    const saved = [
      { ref: "COBS 1R", sha256: fingerprint("same text") },
      { ref: "COBS 2R", sha256: fingerprint("old wording") },
      { ref: "COBS 3R", sha256: fingerprint("removed") },
    ];
    expect(findChangedProvisions(saved, current)).toEqual(["COBS 2R", "COBS 4R", "COBS 3R"]);
  });
});

describe("2. extract", () => {
  it("adds ids and flags source quotes that are not in the provision", async () => {
    const llm = fakeLlm(() => ({
      rules: [
        { title: "Real", requirement: "Must make capital risk clear.", testQuestion: "Is capital risk stated?", checkType: "required_content", appliesWhen: "always", sourceQuote: "capital at risk", severity: "high" },
        { title: "Invented", requirement: "Must use a blue logo always.", testQuestion: "Is the logo blue here?", checkType: "required_content", appliesWhen: "always", sourceQuote: "blue logo", severity: "low" },
      ],
    }));
    const text = "places a client's capital at risk makes this clear";
    const set = await extractRules(llm, "test", [{ ref: "COBS 4.2.4G", kind: "guidance", text, sha256: fingerprint(text) }]);
    expect(set.rules.map((r) => r.id)).toEqual(["COBS-4.2.4G-01", "COBS-4.2.4G-02"]);
    expect(set.provisions).toEqual([{ ref: "COBS 4.2.4G", sha256: fingerprint(text) }]);
    expect(set.rules[0].quoteVerified).toBe(true);
    expect(set.rules[1].quoteVerified).toBe(false);
  });
});

describe("LLM output validation", () => {
  it("retries once when the JSON is invalid, then succeeds", async () => {
    let calls = 0;
    const llm = fakeLlm(() => (++calls === 1 ? "not json" : { rules: [] }));
    await expect(callStructured(llm, "s", "u", ExtractionResponseSchema)).resolves.toEqual({ rules: [] });
    expect(calls).toBe(2);
  });

  it("throws after two invalid answers", async () => {
    const llm = fakeLlm(() => ({ wrong: true }));
    await expect(callStructured(llm, "s", "u", ExtractionResponseSchema)).rejects.toThrow();
  });
});

describe("4. validate", () => {
  it("keeps a fail when the evidence really is in the material", () => {
    const f = validateFinding(rule(), { applies: true, verdict: "fail", evidence: ["guaranteed"], reasoning: "Uses guaranteed.", suggestedFix: "Remove it." }, EXAMPLE);
    expect(f.verdict).toBe("fail");
    expect(f.evidenceVerified).toBe(true);
  });

  it("downgrades to needs_review when the model invents evidence", () => {
    const f = validateFinding(rule(), { applies: true, verdict: "fail", evidence: ["risk-free returns"], reasoning: "x", suggestedFix: "y" }, EXAMPLE);
    expect(f.verdict).toBe("needs_review");
    expect(f.evidenceVerified).toBe(false);
  });

  it("needs evidence for a prohibited-content fail", () => {
    const f = validateFinding(rule(), { applies: true, verdict: "fail", evidence: [], reasoning: "x", suggestedFix: "y" }, EXAMPLE);
    expect(f.verdict).toBe("needs_review");
  });

  it("allows a required-content fail with no evidence (something is missing)", () => {
    const f = validateFinding(rule({ checkType: "required_content" }), { applies: true, verdict: "fail", evidence: [], reasoning: "No risk warning.", suggestedFix: "Add one." }, EXAMPLE);
    expect(f.verdict).toBe("fail");
  });

  it("ignores empty evidence strings on a missing-content fail", () => {
    const f = validateFinding(rule({ checkType: "required_content" }), { applies: true, verdict: "fail", evidence: [""], reasoning: "No risk warning.", suggestedFix: "Add one." }, EXAMPLE);
    expect(f.verdict).toBe("fail");
    expect(f.evidence).toEqual([]);
    expect(f.evidenceVerified).toBe(true);
  });

  it("fixes contradictions between applies and verdict", () => {
    const f = validateFinding(rule(), { applies: false, verdict: "pass", evidence: [], reasoning: "x", suggestedFix: "" }, EXAMPLE);
    expect(f.verdict).toBe("not_applicable");
  });
});

describe("3 + 5. check and report", () => {
  it("checks each rule and builds an overall result", async () => {
    const rules = [rule({ id: "A" }), rule({ id: "B", checkType: "required_content", severity: "low" })];
    const llm = fakeLlm((_, user) =>
      user.includes("RULE A")
        ? { applies: true, verdict: "fail", evidence: ["12% a year, guaranteed"], reasoning: "Guarantee not shown to be accurate.", suggestedFix: "Remove 'guaranteed'." }
        : { applies: true, verdict: "pass", evidence: [], reasoning: "Fine.", suggestedFix: "" },
    );
    const findings = await checkMaterial(llm, rules, EXAMPLE);
    const report = buildReport(EXAMPLE, llm.model, rules, findings);
    expect(report.overall).toBe("fail");
    expect(report.counts).toEqual({ fail: 1, needs_review: 0, pass: 1, not_applicable: 0 });
    expect(report.findings[0].ruleId).toBe("A"); // failures first
  });

  it("marks a rule needs_review if the LLM call keeps failing", async () => {
    const llm = fakeLlm(() => "garbage");
    const [f] = await checkMaterial(llm, [rule()], EXAMPLE);
    expect(f.verdict).toBe("needs_review");
    expect(f.validationNotes[0]).toMatch(/LLM error/);
  });
});
