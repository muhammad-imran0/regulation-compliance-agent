/**
 * Normalise text before comparing quotes, so small differences do not count as a mismatch:
 * curly vs straight quotes, dashes, repeated spaces, and upper/lower case.
 */
export function normalise(s: string): string {
  return s
    .replace(/[\u2018\u2019\u201B\u2032\u201C\u201D\u201F\u2033"]/g, "'")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** True if `quote` really appears inside `text` (after normalising both). */
export function containsQuote(text: string, quote: string): boolean {
  const q = normalise(quote).replace(/^["']|["']$/g, "");
  if (!q) return false;
  return normalise(text).includes(q);
}

/** Run async jobs with a limit, so we do not hit the LLM provider's rate limit. */
export async function mapWithLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
