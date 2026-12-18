"use client";
import { Pill, SubText } from "@/components/ui";
import { useLiveSettings } from "@/components/live-settings";
import { SettingDialog, type DialogTarget } from "@/components/setting-dialog";
import { SIZE_BAND_LABELS, SIZE_BANDS } from "@/lib/clients";
import { formatValue, settingDef, SETTING_GROUPS, type SettingDef } from "@/lib/settings/catalogue";
import { resolveSetting, targetKey, type StoredSetting, type Target } from "@/lib/settings/resolve";
import { currentAt, isChangedFromDefault } from "@/lib/settings/view";
import styles from "./settings.module.css";

/** Where a normal value can be set: everyone, or one size band (Admins only). */
function normalTargets(def: SettingDef, stored: StoredSetting[]): DialogTarget[] {
  const global: Target = { scope: "global" };
  const globalNow = currentAt(stored, global);
  globalNow[def.key] ??= formatValue(def, def.default) + " (default)";
  const targets: DialogTarget[] = [{ id: "global", label: "Everyone (normal value)", target: global, current: globalNow }];
  if (def.scopes.includes("size_band")) {
    for (const b of SIZE_BANDS) {
      const t: Target = { scope: "size_band", sizeBand: b };
      targets.push({ id: targetKey(t), label: `${SIZE_BAND_LABELS[b]} size band`, target: t, current: currentAt(stored, t) });
    }
  }
  return targets;
}

/**
 * One setting on Settings: its name, help and normal value, and Change for Admins.
 * Speed (17 Dec): drawn in the browser inside LiveSettings, so a saved value shows at once.
 */
export function SettingRow({ settingKey, withGroup = false, admin }: { settingKey: string; withGroup?: boolean; admin: boolean }) {
  const stored = useLiveSettings()?.stored ?? [];
  const d = settingDef(settingKey);
  if (!d) return null;
  const normal = resolveSetting(d.key, stored);
  const changed = isChangedFromDefault(d, stored);
  return (
    <div id={`s-${d.key}`} className={styles.row}>
      <div className={styles.rowText}>
        {withGroup && <span className={styles.groupName}>{SETTING_GROUPS.find((g) => g.id === d.group)?.name}</span>}
        <span className={styles.rowName}>
          {d.label}
          {changed && <Pill status="brand" dot={false}>Changed</Pill>}
        </span>
        <SubText>{d.help}</SubText>
        {changed && <SubText>Default {formatValue(d, d.default)}</SubText>}
      </div>
      <div className={styles.rowValue}>
        <span className={styles.value}>{formatValue(d, normal.value)}</span>
        {admin && <SettingDialog trigger="Change" title={`Change: ${d.label}`} settings={[{ key: d.key, label: d.label, kind: d.kind, options: d.options }]} targets={normalTargets(d, stored)} canRemove />}
      </div>
    </div>
  );
}
