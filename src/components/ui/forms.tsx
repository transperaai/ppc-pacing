"use client";
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Switch as RadixSwitch } from "radix-ui";
import { cx } from "./cx";
import styles from "./forms.module.css";

type FieldProps = { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: (id: string, describedBy?: string) => ReactNode; className?: string };

/** Label above, control, then a hint or an error below. Errors say what happened and what to do. */
export function Field({ label, hint, error, children, className }: FieldProps) {
  const id = useId();
  const noteId = hint || error ? `${id}-note` : undefined;
  return (
    <div className={cx(styles.field, className)}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      {children(id, noteId)}
      {error ? <span id={noteId} className={styles.error} role="alert">{error}</span> : hint ? <span id={noteId} className={styles.hint}>{hint}</span> : null}
    </div>
  );
}

type Size = { size?: "sm" | "md" };

export const Input = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & Size>(function Input({ className, size = "md", ...rest }, ref) {
  return <input ref={ref} className={cx(styles.control, size === "sm" && styles.sm, className)} {...rest} />;
});

/** Native select, styled. Keeps the phone's own picker and full keyboard support. */
export const Select = forwardRef<HTMLSelectElement, Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> & Size>(function Select({ className, size = "md", ...rest }, ref) {
  return <select ref={ref} className={cx(styles.control, styles.select, size === "sm" && styles.sm, className)} {...rest} />;
});

/** Several lines of text, such as the reason for a change. Grows with its content up to a few lines. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cx(styles.control, styles.textarea, className)} {...rest} />;
});

type SwitchProps = { checked: boolean; onCheckedChange: (checked: boolean) => void; label: ReactNode; disabled?: boolean };

/** An on/off setting that applies straight away. For choices saved with a button, use a checkbox. */
export function Switch({ checked, onCheckedChange, label, disabled }: SwitchProps) {
  const id = useId();
  return (
    <span className={styles.switchRow}>
      <RadixSwitch.Root id={id} className={styles.switch} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled}>
        <RadixSwitch.Thumb className={styles.thumb} />
      </RadixSwitch.Root>
      <label htmlFor={id}>{label}</label>
    </span>
  );
}

type CheckboxProps = { checked: boolean; onCheckedChange: (checked: boolean) => void; label: ReactNode; disabled?: boolean; invalid?: boolean };

/** A yes/no that is saved with a button, such as "The client has approved this budget". */
export function Checkbox({ checked, onCheckedChange, label, disabled, invalid }: CheckboxProps) {
  const id = useId();
  return (
    <span className={styles.checkRow}>
      <input id={id} type="checkbox" className={styles.check} checked={checked} disabled={disabled} aria-invalid={invalid || undefined} onChange={(e) => onCheckedChange(e.target.checked)} />
      <label htmlFor={id}>{label}</label>
    </span>
  );
}

/**
 * An amount of money: "$" in front, figures right-aligned, read as "6,600" once you leave it.
 * `noPaste` blocks pasting and dropping, for a "type the amount to confirm" box.
 */
export const MoneyInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "type"> & Size & { noPaste?: boolean; invalid?: boolean }>(function MoneyInput(
  { className, size = "md", noPaste, invalid, onPaste, onDrop, ...rest },
  ref,
) {
  return (
    <span className={cx(styles.money, size === "sm" && styles.moneySm, className)}>
      <span className={styles.moneySign} aria-hidden="true">$</span>
      <input
        ref={ref}
        inputMode="decimal"
        autoComplete="off"
        className={cx(styles.control, styles.moneyInput, size === "sm" && styles.sm)}
        aria-invalid={invalid || undefined}
        onPaste={noPaste ? (e) => { e.preventDefault(); onPaste?.(e); } : onPaste}
        onDrop={noPaste ? (e) => { e.preventDefault(); onDrop?.(e); } : onDrop}
        {...rest}
      />
    </span>
  );
});
