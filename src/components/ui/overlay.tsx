"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Dialog as RadixDialog, DropdownMenu, Tabs as RadixTabs, Tooltip as RadixTooltip } from "radix-ui";
import { Check, X } from "lucide-react";
import { Button } from "./button";
import { cx } from "./cx";
import styles from "./overlay.module.css";

/* ---------- Menu ---------- */
export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;

export function MenuContent({ children, align = "end" }: { children: ReactNode; align?: "start" | "center" | "end" }) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content className={styles.menu} align={align} sideOffset={6} collisionPadding={8}>
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

export function MenuItem({ icon, danger, checked, onSelect, children, disabled }: { icon?: ReactNode; danger?: boolean; checked?: boolean; onSelect?: (e: Event) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <DropdownMenu.Item className={cx(styles.menuItem, danger && styles.menuDanger)} onSelect={onSelect} disabled={disabled}>
      {icon}
      {children}
      {checked && <Check size={16} className={styles.menuCheck} aria-label="Selected" />}
    </DropdownMenu.Item>
  );
}

export const MenuLabel = ({ children }: { children: ReactNode }) => <DropdownMenu.Label className={styles.menuLabel}>{children}</DropdownMenu.Label>;
export const MenuSeparator = () => <DropdownMenu.Separator className={styles.menuSep} />;

/* ---------- Dialog ---------- */
type DialogProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** A small overline above the title, such as "Edit budget · Aussie Buckets". */
  eyebrow?: ReactNode;
  /** "lg": a longer form (Edit budget) that scrolls in its body, with the footer always in view. "xl": the same, wider and taller, for a task with a live preview beside the form (the Flight planner, ticket #16). */
  size?: "md" | "wide" | "lg" | "xl";
  /** A line at the left of the footer, such as a summary of what Save will do. */
  footerStart?: ReactNode;
};

/**
 * A focused task or a confirmation. Title says what it's for; the footer has Cancel and one primary action.
 * `size="wide"` is for a short form (two or three fields) that fits without scrolling: wider, roomier, with space between the fields.
 */
export function Dialog({ open, onOpenChange, trigger, title, description, children, footer, eyebrow, size = "md", footerStart }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={styles.scrim} />
        <RadixDialog.Content className={cx(styles.dialog, (size === "lg" || size === "xl") && styles.dialogLg, size === "xl" && styles.dialogXl, size === "wide" && styles.dialogWide)} {...(description ? {} : { "aria-describedby": undefined })}>
          {eyebrow && <div className={styles.dialogEyebrow}>{eyebrow}</div>}
          <RadixDialog.Title className={styles.dialogTitle}>{title}</RadixDialog.Title>
          {description && <RadixDialog.Description className={styles.dialogText}>{description}</RadixDialog.Description>}
          {children && <div className={styles.dialogBody}>{children}</div>}
          {footer && (
            <div className={cx(styles.dialogFoot, footerStart !== undefined && styles.dialogFootSplit)}>
              {footerStart !== undefined && <span className={styles.dialogFootStart}>{footerStart}</span>}
              {footer}
            </div>
          )}
          <RadixDialog.Close asChild>
            <Button variant="ghost" size="sm" className={styles.dialogClose} aria-label="Close"><X size={16} /></Button>
          </RadixDialog.Close>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
export const DialogClose = RadixDialog.Close;

/** One titled part of a longer dialog: the title and a line about it on the left, the controls on the right (stacked on phones). */
export function DialogSection({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.dialogSection} aria-label={title}>
      <div>
        <div className={styles.dialogSectionTitle}>{title}</div>
        {description && <div className={styles.dialogSectionText}>{description}</div>}
      </div>
      <div>{children}</div>
    </section>
  );
}

/* ---------- Tooltip ---------- */
/** Explains a term or an icon-only button. Never hide something the person needs to act. */
export function Tooltip({ content, children, side = "top" }: { content: ReactNode; children: ReactNode; side?: "top" | "right" | "bottom" | "left" }) {
  return (
    <RadixTooltip.Provider delayDuration={300}>
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content className={styles.tooltip} side={side} sideOffset={6}>{content}</RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}

/* ---------- Tabs ---------- */
export function Tabs({ tabs, defaultValue, value, onValueChange }: { tabs: { value: string; label: ReactNode; content: ReactNode }[]; defaultValue?: string; value?: string; onValueChange?: (v: string) => void }) {
  return (
    <RadixTabs.Root defaultValue={defaultValue ?? tabs[0]?.value} value={value} onValueChange={onValueChange}>
      <RadixTabs.List className={styles.tabs}>
        {tabs.map((t) => <RadixTabs.Trigger key={t.value} value={t.value} className={styles.tab}>{t.label}</RadixTabs.Trigger>)}
      </RadixTabs.List>
      {tabs.map((t) => <RadixTabs.Content key={t.value} value={t.value} className={styles.tabPanel}>{t.content}</RadixTabs.Content>)}
    </RadixTabs.Root>
  );
}

/* ---------- Toast ---------- */
type ToastTone = "success" | "critical" | "info";
type ToastItem = { id: number; text: string; tone: ToastTone; leaving?: boolean };
const ToastContext = createContext<(text: string, tone?: ToastTone) => void>(() => {});
const TONE: Record<ToastTone, string> = { success: "var(--on-track)", critical: "var(--critical)", info: "var(--under)" };

/** Confirms something just happened, in past tense ("Role changed"). Disappears after 4 s. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const show = useCallback((text: string, tone: ToastTone = "success") => {
    const id = next.current++;
    setItems((list) => [...list.slice(-2), { id, text, tone }]);
    setTimeout(() => setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t))), 4000);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 4300);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className={styles.toasts} role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cx(styles.toast, t.leaving && styles.toastLeaving)}>
            <span className={styles.toastDot} style={{ background: TONE[t.tone] }} aria-hidden="true" />
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
