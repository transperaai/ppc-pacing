"use client";
import { useRef, useState, type ReactNode } from "react";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui";

/** Opens or closes every folded row (a <details>) inside it, such as each campaign's ad sets. */
export function ExpandAll({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const toggle = () => {
    const next = !open;
    ref.current?.querySelectorAll("details").forEach((d) => (d.open = next));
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
