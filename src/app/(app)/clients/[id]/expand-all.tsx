"use client";
import { useRef, useState, type ReactNode } from "react";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { Button, EXPAND_ALL_EVENT } from "@/components/ui";

/** Opens or closes every folded row (a <details>) inside it, such as each campaign's ad sets, and every row of the ad set tables. */
export function ExpandAll({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const toggle = () => {
    const next = !open;
    ref.current?.querySelectorAll("details").forEach((d) => (d.open = next));
    // The ad set tables inside open or close their rows too.
    document.dispatchEvent(new CustomEvent(EXPAND_ALL_EVENT, { detail: next }));
    setOpen(next);
  };
  return (
    <div ref={ref} className={className}>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Button size="sm" icon={open ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />} onClick={toggle}>
          {open ? "Collapse all" : "Expand all"}
        </Button>
      </div>
      {children}
    </div>
  );
}
