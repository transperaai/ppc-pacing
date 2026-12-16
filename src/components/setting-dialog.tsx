"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Target } from "@/lib/settings/resolve";

export type DialogSetting = { key: string; label: string; kind: "percent" | "domains" | "onOff" };
export type DialogTarget = { id: string; label: string; target: Target; current: Record<string, string | null> };

/**
 * Change a setting at one scope, with a required reason (F-22). Plain on purpose:
 * the design system restyles it later.
 */
export function SettingDialog(props: {
  trigger: string;
  title: string;
  settings: DialogSetting[];
  targets: DialogTarget[];
  /** Offer "Use the normal value" to remove the value at this scope. */
  canRemove?: boolean;
  primary?: boolean;
  /** Start the New value box with this, e.g. "on" when the switch is off. */
  initialValue?: string;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState(props.settings[0].key);
  const [targetId, setTargetId] = useState(props.targets[0]?.id ?? "");
  const [value, setValue] = useState(props.initialValue ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const setting = props.settings.find((s) => s.key === key)!;
  const target = props.targets.find((t) => t.id === targetId);
  const current = target?.current[key] ?? null;

  const submit = async (remove: boolean) => {
    if (!target) return;
    setBusy(true);
    setError(null);
    const parsed = remove
      ? null
      : setting.kind === "onOff"
        ? value === "on"
        : setting.kind === "percent"
        ? Number(value.replace("%", "").replace("−", "-").trim())
        : value.split(",").map((d) => d.trim()).filter(Boolean);
    if (!remove && setting.kind === "percent" && (value.trim() === "" || Number.isNaN(parsed))) {
      setBusy(false);
      return setError("Enter a number, like 20 or -10.");
    }
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key, target: target.target, value: parsed, reason }),
    });
    setBusy(false);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That did not work. Try again.");
    ref.current?.close();
    setValue(props.initialValue ?? "");
    setReason("");
    router.refresh();
  };

  return (
    <>
      <button type="button" className={props.primary ? "primary" : undefined} onClick={() => ref.current?.showModal()}>
        {props.trigger}
      </button>
      <dialog ref={ref} aria-label={props.title}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(false);
          }}
        >
          <h2 style={{ marginTop: 0, fontSize: 18 }}>{props.title}</h2>
          {props.settings.length > 1 && (
            <label>
              Setting
              <select value={key} onChange={(e) => setKey(e.target.value)}>
                {props.settings.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            </label>
          )}
          {props.targets.length > 1 && (
            <label>
              Where
              <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                {props.targets.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </label>
          )}
          <p className="muted" style={{ marginTop: 0 }}>Now: {current ?? "uses the normal value"}</p>
          {setting.kind === "onOff" ? (
            <label>
              New value
              <select value={value} onChange={(e) => setValue(e.target.value)} required>
                <option value="">Choose</option>
                <option value="on">On</option>
                <option value="off">Off</option>
              </select>
            </label>
          ) : (
          <label>
            New value{setting.kind === "percent" ? " (%)" : " (comma-separated domains)"}
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              inputMode={setting.kind === "percent" ? "decimal" : undefined}
              placeholder={setting.kind === "percent" ? "e.g. 20" : "aperitif.agency"}
            />
          </label>
          )}
          <label>
            Why are you changing it?
            <textarea required value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            <button className="primary" type="submit" disabled={busy}>Save</button>
            {props.canRemove && current !== null && target?.target.scope !== "global" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!reason.trim()) return setError("Say why you're changing it.");
                  void submit(true);
                }}
              >
                Use the normal value
              </button>
            )}
            <button type="button" onClick={() => ref.current?.close()}>Cancel</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
