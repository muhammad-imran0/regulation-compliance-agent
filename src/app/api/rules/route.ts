import { NextResponse } from "next/server";
import { configuredModel, OpenAiClient } from "@/lib/llm";
import { changedSourceRefs, loadRules, runExtraction } from "@/pipeline";

export const runtime = "nodejs";

/**
 * GET: the saved rules (from data/rules), plus any source provisions that changed since extraction,
 * and the model a re-extraction would use (so the UI can warn before replacing the rules).
 */
export async function GET() {
  const ruleSet = loadRules();
  if (!ruleSet) return NextResponse.json({ error: "No rules yet. Click 'Re-extract'." }, { status: 404 });
  return NextResponse.json({ ...ruleSet, changedRefs: changedSourceRefs(ruleSet), configuredModel: configuredModel() });
}

/** POST: run extraction again with the LLM and save the result. */
export async function POST() {
  try {
    return NextResponse.json(await runExtraction(new OpenAiClient()));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
