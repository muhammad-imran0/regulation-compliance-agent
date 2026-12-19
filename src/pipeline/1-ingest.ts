import { createHash } from "node:crypto";
import fs from "node:fs";
import type { Provision, ProvisionFingerprint } from "../lib/types";

/**
 * STAGE 1 - INGEST
 * Read the regulatory source and split it into provisions (one per "## <ref>" heading).
 * No LLM here: splitting by the document's own structure is cheap, exact and repeatable.
 * Keeping each provision separate gives every extracted rule a precise source reference.
 */
export function loadSource(filePath: string): string {
  return fs.readFileSync(filePath, "utf8");
}

export function splitIntoProvisions(markdown: string): Provision[] {
  const withoutComments = markdown.replace(/<!--[\s\S]*?-->/g, "");
  const sections = withoutComments.split(/^##\s+/m).slice(1); // text before the first heading is ignored

  return sections
    .map((section) => {
      const [heading, ...body] = section.split("\n");
      const ref = heading.trim();
      const text = body.join("\n").trim();
      return { ref, kind: kindFromRef(ref), text, sha256: fingerprint(text) } satisfies Provision;
    })
    .filter((p) => p.text.length > 0);
}

export function fingerprint(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * Refs whose text changed, was added or was removed since the rules were extracted.
 * Rules extracted from an older wording may no longer match the regulation.
 */
export function findChangedProvisions(saved: ProvisionFingerprint[], current: Provision[]): string[] {
  const savedByRef = new Map(saved.map((p) => [p.ref, p.sha256]));
  const currentRefs = new Set(current.map((p) => p.ref));
  const changedOrAdded = current.filter((p) => savedByRef.get(p.ref) !== p.sha256).map((p) => p.ref);
  const removed = saved.filter((p) => !currentRefs.has(p.ref)).map((p) => p.ref);
  return [...changedOrAdded, ...removed];
}

/** FCA references end in R (rule, "must") or G (guidance, "should"). */
function kindFromRef(ref: string): Provision["kind"] {
  const code = ref.split(" ")[1] ?? ref; // "4.2.4G" from "COBS 4.2.4G"
  if (/\dR\b/.test(code)) return "rule";
  if (/\dG\b/.test(code)) return "guidance";
  return "other";
}
