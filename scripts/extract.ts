import "./env";
import { OpenAiClient } from "../src/lib/llm";
import { DEFAULT_SOURCE, rulesPath, runExtraction } from "../src/pipeline";

/** Usage: npm run extract [-- <source-name>]   (source file: data/sources/<name>.md) */
async function main() {
  const source = process.argv[2] ?? DEFAULT_SOURCE;
  console.log(`Extracting rules from data/sources/${source}.md ...`);
  const ruleSet = await runExtraction(new OpenAiClient(), source);

  for (const r of ruleSet.rules) {
    const flag = r.quoteVerified ? "  " : "! "; // "!" = source quote not found in provision
    console.log(`${flag}${r.id.padEnd(22)} [${r.checkType}] ${r.title}`);
  }
  const unverified = ruleSet.rules.filter((r) => !r.quoteVerified).length;
  console.log(`\n${ruleSet.rules.length} rules saved to ${rulesPath(source)} (${unverified} with unverified source quote)`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
