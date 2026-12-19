import { callStructured, type LlmClient } from "../lib/llm";
import { loadPrompt } from "../lib/prompts";
import { containsQuote, mapWithLimit } from "../lib/text";
import { ExtractionResponseSchema, type Provision, type Rule, type RuleSet } from "../lib/types";

/**
 * STAGE 2 - EXTRACT RULES
 * One LLM call per provision -> a list of atomic, testable rules.
 *
 * Why per provision (not the whole document in one call)?
 *  - Smaller, focused prompts give better rules and fewer missed items.
 *  - Every rule keeps an exact source reference (e.g. COBS 4.2.4G).
 *  - Calls run in parallel, and one bad response does not break the rest.
 *
 * After the LLM answers we do our own deterministic checks:
 *  - add a stable id
 *  - verify the "sourceQuote" really appears in the provision (catches invented rules)
 */
export async function extractRules(llm: LlmClient, sourceName: string, provisions: Provision[]): Promise<RuleSet> {
  let promptVersion = "unknown";

  const perProvision = await mapWithLimit(provisions, 4, async (p) => {
    const prompt = loadPrompt("extract-rules", { source: sourceName, ref: p.ref, kind: p.kind, text: p.text });
    promptVersion = prompt.version;
    const { rules } = await callStructured(llm, prompt.system, prompt.user, ExtractionResponseSchema);

    return rules.map(
      (r, i): Rule => ({
        ...r,
        id: `${p.ref.split(" (")[0].replace(/\s+/g, "-")}-${String(i + 1).padStart(2, "0")}`,
        sourceRef: p.ref,
        sourceKind: p.kind,
        quoteVerified: containsQuote(p.text, r.sourceQuote),
      }),
    );
  });

  return {
    source: sourceName,
    extractedAt: new Date().toISOString(),
    model: llm.model,
    promptVersion,
    provisions: provisions.map(({ ref, sha256 }) => ({ ref, sha256 })),
    rules: perProvision.flat(),
  };
}
