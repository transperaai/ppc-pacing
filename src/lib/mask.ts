// Rule 10: mask client data before it goes to an outside service (Sentry).
// Keeps the shape (keys, types, lengths, numbers' size) so an error can still be
// diagnosed, but no names, emails, amounts or free text leave the app.
export function maskInput(input: unknown, depth = 0): unknown {
  if (depth > 5) return "[…]";
  if (input === null || input === undefined || typeof input === "boolean") return input;
  if (typeof input === "number") return Number.isFinite(input) ? `[number, ${String(Math.trunc(Math.abs(input))).length} digits]` : String(input);
  if (typeof input === "string") return `[text, ${input.length} chars]`;
  if (Array.isArray(input)) return input.slice(0, 20).map((v) => maskInput(v, depth + 1));
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) out[k] = maskInput(v, depth + 1);
    return out;
  }
  return `[${typeof input}]`;
}
