import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import styles from "./button.module.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-ghost";
export type ButtonSize = "sm" | "md";

const VARIANT: Record<ButtonVariant, string> = {
  primary: styles.primary,
  secondary: styles.secondary,
  ghost: styles.ghost,
  danger: styles.danger,
  "danger-ghost": styles.dangerGhost,
};

/** Class names for a button look, for links and other elements styled as buttons. */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", full = false) {
  return cx(styles.button, VARIANT[variant], size === "sm" && styles.sm, full && styles.full);
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  loading?: boolean;
  full?: boolean;
};

/**
 * One primary button per view; secondary for the rest; ghost in toolbars and rows;
 * danger only for removing access or data. Labels start with a verb, 1 to 3 words.
 */
export function Button({ variant = "secondary", size = "md", icon, loading, full, className, children, disabled, type = "button", ...rest }: Props) {
  return (
    <button type={type} className={cx(buttonClass(variant, size, full), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}
