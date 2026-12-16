import { formatValue, settingDef } from "./catalogue";
import type { Target } from "./resolve";

/** How an empty side of a settings change reads: the scope had no value of its own. */
export function describeSettingValue(key: string | null, target: Target | null, value: unknown): string {
  const def = key ? settingDef(key) : undefined;
  if (value === null || value === undefined) {
    if (!target || target.scope === "global") return def ? `${formatValue(def, def.default)} (default)` : "not set";
    return "normal value";
  }
  return formatValue(def, value);
}
