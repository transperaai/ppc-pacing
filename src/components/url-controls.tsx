"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { SearchField, Switch } from "@/components/ui";

/** The address with one query value set (or removed when empty), keeping the rest. */
function withParam(path: string, params: URLSearchParams, name: string, value: string, drop: string[] = []) {
  const next = new URLSearchParams(params);
  for (const d of drop) next.delete(d);
  if (value) next.set(name, value);
  else next.delete(name);
  const qs = next.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * A kit Switch whose state lives in the address (such as Settings' "Only changed"), so the page
 * renders on the server and a reload keeps it. `drop` clears other values when it changes.
 */
export function UrlSwitch({ name, label, on, drop }: { name: string; label: string; on: boolean; drop?: string[] }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [checked, setChecked] = useState(on);
  const [, start] = useTransition();
  useEffect(() => setChecked(on), [on]);
  return (
    <Switch
      checked={checked}
      label={label}
      onCheckedChange={(v) => {
        setChecked(v);
        start(() => router.replace(withParam(path, params, name, v ? "1" : "", drop), { scroll: false }));
      }}
    />
  );
}

/** A kit SearchField that filters as you type, keeping the words in the address (Settings' "Find a setting"). */
export function UrlSearch({ name, value, placeholder, drop }: { name: string; value: string; placeholder: string; drop?: string[] }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [, start] = useTransition();
  useEffect(() => setText(value), [value]);
  return (
    <SearchField
      placeholder={placeholder}
      aria-label={placeholder}
      value={text}
      onChange={(e) => {
        const v = e.target.value;
        setText(v);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => start(() => router.replace(withParam(path, params, name, v.trim(), drop), { scroll: false })), 250);
      }}
    />
  );
}
