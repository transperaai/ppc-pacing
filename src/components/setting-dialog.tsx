"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { Target } from "@/lib/settings/resolve";
import { parseTime, type SettingValue } from "@/lib/settings/catalogue";
import { useLiveSettings } from "./live-settings";
import styles from "./setting-dialog.module.css";
import { Button, Dialog, DialogClose, Field, Input, Notice, Select, Textarea, useToast, type ButtonVariant } from "@/components/ui";

export type DialogSetting = {
  key: string;
  label: string;
  kind: "percent" | "count" | "dollars" | "domains" | "words" | "onOff" | "time" | "usd" | "choice";
  /** Choice only: the values to pick from. */
  options?: readonly { value: string; label: string }[];
};
export type DialogTarget = { id: string; label: string; target: Target; current: Record<string, string | null> };

/** Change a setting at one scope, with a required reason (F-22). */
export function SettingDialog(props: {
  trigger: string;
  title: string;
  settings: DialogSetting[];
  targets: DialogTarget[];
  /** Offer "Use the normal value" to remove the value at this scope. */
  canRemove?: boolean;
  primary?: boolean;
  triggerVariant?: ButtonVariant;
  /** Start the New value box with this, e.g. "on" when the switch is off. */
  initialValue?: string;
  /**
   * "useNormal": the "Use normal" button on a client's Settings tab and on Overrides. It removes
   * the value at the one target given, so the next scope down applies; only the reason is asked.
   */
  mode?: "change" | "useNormal";
  /** The value they go back to, shown in the "Use normal" pop-up. */
  normal?: string;
}) {
  const useNormal = props.mode === "useNormal";
  const formId = useId();
  const router = useRouter();
  const toast = useToast();
  const live = useLiveSettings();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(props.settings[0].key);
  const [targetId, setTargetId] = useState(props.targets[0]?.id ?? "");
  const [value, setValue] = useState(props.initialValue ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);

  const setting = props.settings.find((s) => s.key === key)!;
  const target = props.targets.find((t) => t.id === targetId);
  const current = target?.current[key] ?? null;
  const percent = setting.kind === "percent";
  const onOff = setting.kind === "onOff";
  const count = setting.kind === "count";
  const dollars = setting.kind === "dollars";
  const time = setting.kind === "time";
  const usd = setting.kind === "usd";
  const choice = setting.kind === "choice";

  const submit = async (remove: boolean) => {
    if (!target) return;
    setError(null);
    if (!reason.trim()) return setError("Say why you're changing it. It's saved in the change log.");
    const parsed = remove
      ? null
      : onOff
        ? value === "on"
        : percent
          ? Number(value.replace("%", "").replace("−", "-").trim())
          : count
            ? Number(value.replace(/,/g, "").trim())
            : dollars || usd
              ? Number(value.replace(/US\$|\$/g, "").replace(/,/g, "").trim())
              : choice
                ? value
              : time
                ? parseTime(value)
                : value.split(",").map((d) => d.trim()).filter(Boolean);
    if (!remove && onOff && value !== "on" && value !== "off") return setError("Choose On or Off.");
    if (!remove && percent && (value.trim() === "" || Number.isNaN(parsed))) return setError("Enter a number, like 20 or -10.");
    if (!remove && count && (value.trim() === "" || !Number.isInteger(parsed))) return setError("Enter a whole number, like 2.");
    if (!remove && dollars && (value.trim() === "" || Number.isNaN(parsed))) return setError("Enter a dollar amount, like 5.");
    if (!remove && time && Number.isNaN(parsed)) return setError("Enter a time, like 9:00 or 9:30 am.");
    if (!remove && usd && (value.trim() === "" || Number.isNaN(parsed))) return setError("Enter a US dollar amount, like 0.50.");
    if (!remove && choice && !value) return setError("Choose one of the options.");
    setBusy(remove ? "remove" : "save");
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key, target: target.target, value: parsed, reason }),
    });
    setBusy(null);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't save. Try again.");
    // The row shows the new value now; the page's fresh read follows in the background.
    const entry = (await res.json().catch(() => null)) as { after?: SettingValue | null } | null;
    live?.saved({ key, target: target.target, value: entry && "after" in entry ? (entry.after ?? null) : (parsed as SettingValue | null) });
    setOpen(false);
    setValue(props.initialValue ?? "");
    setReason("");
    toast(onOff && !remove ? `${setting.label} switched ${value}` : remove ? `${target.label} uses the normal value again. Logged.` : `${setting.label} saved for ${target.label.toLowerCase().startsWith("everyone") ? "everyone" : target.label}. Logged.`);
    router.refresh();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setError(null);
      }}
      trigger={
        <Button variant={props.triggerVariant ?? (useNormal ? "ghost" : props.primary ? "primary" : "secondary")} size={props.primary ? "md" : "sm"}>
          {props.trigger}
        </Button>
      }
      size="wide"
      title={props.title}
      description={
        useNormal ? (
          <>Now <strong>{current ?? "—"}</strong>. Goes back to the normal value, <strong>{props.normal ?? "—"}</strong>.</>
        ) : (
          <>Now: <strong>{current ?? "uses the normal value"}</strong>{props.normal ? <>. Normal: {props.normal}</> : null}</>
        )
      }
      footer={
        useNormal ? (
          <>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button variant="primary" type="submit" form={formId} loading={busy === "remove"} disabled={busy !== null}>
              Use normal
            </Button>
          </>
        ) : (
        <>
          {props.canRemove && current !== null && target?.target.scope !== "global" && (
            <Button variant="ghost" loading={busy === "remove"} disabled={busy !== null} onClick={() => void submit(true)}>
              Use the normal value
            </Button>
          )}
          <DialogClose asChild>
            <Button>Cancel</Button>
          </DialogClose>
          <Button variant="primary" type="submit" form={formId} loading={busy === "save"} disabled={busy !== null}>
            Save
          </Button>
        </>
        )
      }
    >
      <form
        id={formId}
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit(useNormal);
        }}
      >
        {!useNormal && props.settings.length > 1 && (
          <Field label="Setting">
            {(id) => (
              <Select id={id} value={key} onChange={(e) => setKey(e.target.value)}>
                {props.settings.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <div className={setting.kind === "domains" || setting.kind === "words" ? styles.stack : styles.pair}>
        {!useNormal && props.targets.length > 1 && (
          <Field label="Where">
            {(id) => (
              <Select id={id} value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                {props.targets.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {!useNormal && <Field label={percent ? "New value (%)" : dollars ? "New value ($)" : usd ? "New value (US$)" : "New value"} hint={time ? "Melbourne time, on the quarter hour." : usd ? "US dollars, to the cent, e.g. 0.50." : percent || onOff || count || dollars || choice ? undefined : setting.kind === "words" ? "Separate words with commas." : "Separate domains with commas."}>
          {(id, d) =>
            onOff ? (
              <Select id={id} aria-describedby={d} value={value} onChange={(e) => setValue(e.target.value)}>
                <option value="">Choose</option>
                <option value="on">On</option>
                <option value="off">Off</option>
              </Select>
            ) : choice ? (
              <Select id={id} aria-describedby={d} value={value} onChange={(e) => setValue(e.target.value)}>
                <option value="">Choose</option>
                {(setting.options ?? []).map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            ) : (
            <Input
              id={id}
              aria-describedby={d}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              inputMode={percent || dollars || usd ? "decimal" : count ? "numeric" : undefined}
              placeholder={time ? "e.g. 9:00" : usd ? "e.g. 0.50" : percent ? "e.g. 20" : count ? "e.g. 2" : dollars ? "e.g. 5" : setting.kind === "words" ? "Brand, Branded" : "aperitif.agency"}
            />
            )
          }
        </Field>}
        </div>
        <Field label="Why are you changing it?" hint="Saved in the change log with the change.">
          {(id, d) => <Textarea id={id} aria-describedby={d} value={reason} onChange={(e) => setReason(e.target.value)} />}
        </Field>
        {error && <Notice tone="critical" role="alert">{error}</Notice>}
      </form>
    </Dialog>
  );
}
