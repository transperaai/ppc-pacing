"use client";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { prefetchFull } from "@/components/ui/link-tabs";

/**
 * A table row that opens a page when clicked (or on Enter), as the prototype's Alerts log
 * rows open the client's Activity tab. Links and buttons inside the row keep their own click.
 */
export function ClickRow({ href, label, className, children }: { href: string; label: string; className?: string; children: ReactNode }) {
  const router = useRouter();
  const go = (target: EventTarget) => {
    if ((target as HTMLElement).closest("a,button,input,select,label,[role=dialog]")) return;
    router.push(href);
  };
  return (
    <tr
      className={className}
      tabIndex={0}
      title={label}
      onClick={(e) => go(e.target)}
      // Fetch the page's outline on hover, so the click shows it at once (speed, 17 Dec).
      onMouseEnter={() => prefetchFull(router, href)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) router.push(href);
      }}
    >
      {children}
    </tr>
  );
}
