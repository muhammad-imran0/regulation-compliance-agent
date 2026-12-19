import "./env";
import { OpenAiClient } from "../src/lib/llm";
import { changedSourceRefs, loadRules, runCheck } from "../src/pipeline";

const EXAMPLE =
  "Install our app and earn 12% a year, guaranteed. Thousands of investors already trust us. Sign up today, places are limited.";

/** Usage: npm run check -- "your marketing text"   (no text = the example from the brief) */
async function main() {
  const material = process.argv.slice(2).join(" ") || EXAMPLE;
  const ruleSet = loadRules();
  const changed = ruleSet ? changedSourceRefs(ruleSet) : [];
  if (changed.length) console.warn(`WARNING: source text changed since extraction (${changed.join(", ")}). Run: npm run extract\n`);
  const report = await runCheck(new OpenAiClient(), material);

  console.log(`\nMaterial: ${material}\n`);
  console.log(`OVERALL: ${report.overall.toUpperCase()}  ${JSON.stringify(report.counts)}\n`);
  for (const f of report.findings) {
    if (f.verdict === "not_applicable") continue;
    console.log(`[${f.verdict.toUpperCase()}] ${f.ruleId}`);
    if (f.evidence.length) console.log(`  evidence: ${f.evidence.map((e) => `"${e}"`).join(", ")}`);
    console.log(`  why: ${f.reasoning}`);
    if (f.suggestedFix) console.log(`  fix: ${f.suggestedFix}`);
    for (const n of f.validationNotes) console.log(`  validator: ${n}`);
    console.log();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
