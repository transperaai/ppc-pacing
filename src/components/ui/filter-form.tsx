"use client";
import { useRef, type ReactNode } from "react";

/**
 * A GET form for list filters: a choice in any select applies at once, and search applies
 * on Enter. The filters stay in the address, so they survive a reload and can be shared.
 * `keep` carries other filters (such as the tab) along.
 */
export function FilterForm({ action, keep, className, children }: { action: string; keep?: Record<string, string | undefined>; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      action={action}
      className={className}
      style={{ display: "contents" }}
      onChange={(e) => {
        if ((e.target as HTMLElement).tagName === "SELECT") ref.current?.requestSubmit();
      }}
    >
      {Object.entries(keep ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      {children}
    </form>
  );
}
