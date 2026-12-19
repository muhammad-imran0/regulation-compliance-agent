import fs from "node:fs";
import path from "node:path";

/**
 * Prompts are plain Markdown files in /prompts, not strings hidden in code.
 * That way they can be reviewed, versioned and changed without touching logic.
 *
 * Each file has two parts separated by a line "---USER---":
 *   system prompt  /  user prompt template with {{placeholders}}
 */
const PROMPTS_DIR = path.join(process.cwd(), "prompts");

export type PromptName = "extract-rules" | "check-rule";

export function loadPrompt(name: PromptName, vars: Record<string, string>) {
  const file = fs.readFileSync(path.join(PROMPTS_DIR, `${name}.md`), "utf8");
  const [systemPart, userPart] = file.split(/^---USER---$/m);
  if (!userPart) throw new Error(`Prompt ${name}.md is missing the ---USER--- separator`);

  const version = /^version:\s*(.+)$/m.exec(systemPart)?.[1]?.trim() ?? "unknown";
  const system = systemPart.replace(/^version:.*$/m, "").trim();
  const user = userPart.trim().replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (!(key in vars)) throw new Error(`Prompt ${name}.md needs variable {{${key}}}`);
    return vars[key];
  });
  return { system, user, version };
}
