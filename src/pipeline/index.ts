import fs from "node:fs";
import path from "node:path";
import type { LlmClient } from "../lib/llm";
import { RuleSetSchema, type CheckReport, type RuleSet } from "../lib/types";
import { findChangedProvisions, loadSource, splitIntoProvisions } from "./1-ingest";
import { extractRules } from "./2-extract";
import { checkMaterial } from "./3-check";
import { buildReport } from "./5-report";

/**
 * The whole pipeline in one place, so the order of stages is easy to read:
 *
 *   source file -> 1 ingest -> 2 extract rules -> (saved as JSON)
 *   material    -> 3 check each rule -> 4 validate -> 5 report
 *
 * Extraction runs once per source and is cached in data/rules/, because the regulation
 * changes rarely but the marketing text changes every time. Checking runs on demand.
 */
export const DEFAULT_SOURCE = "fca-cobs4-financial-promotions";
const SOURCES_DIR = path.join(process.cwd(), "data", "sources");
const RULES_DIR = path.join(process.cwd(), "data", "rules");

export function rulesPath(source: string) {
  return path.join(RULES_DIR, `${source}.json`);
}

function loadProvisions(source: string) {
  return splitIntoProvisions(loadSource(path.join(SOURCES_DIR, `${source}.md`)));
}

export async function runExtraction(llm: LlmClient, source = DEFAULT_SOURCE): Promise<RuleSet> {
  const provisions = loadProvisions(source);
  const ruleSet = await extractRules(llm, source, provisions);
  fs.mkdirSync(RULES_DIR, { recursive: true });
  fs.writeFileSync(rulesPath(source), JSON.stringify(ruleSet, null, 2));
  return ruleSet;
}

export function loadRules(source = DEFAULT_SOURCE): RuleSet | null {
  if (!fs.existsSync(rulesPath(source))) return null;
  return RuleSetSchema.parse(JSON.parse(fs.readFileSync(rulesPath(source), "utf8")));
}

/** Source provisions that changed since these rules were extracted (empty = rules are up to date). */
export function changedSourceRefs(ruleSet: RuleSet, source = DEFAULT_SOURCE): string[] {
  return findChangedProvisions(ruleSet.provisions, loadProvisions(source));
}

export async function runCheck(llm: LlmClient, material: string, source = DEFAULT_SOURCE): Promise<CheckReport> {
  const ruleSet = loadRules(source);
  if (!ruleSet) throw new Error(`No rules for "${source}". Run: npm run extract`);
  const findings = await checkMaterial(llm, ruleSet.rules, material);
  return buildReport(material, llm.model, ruleSet.rules, findings);
}
