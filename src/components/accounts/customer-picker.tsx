"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CustomerOption = {
  id: string;
  name: string;
  phone: string | null;
};

export function CustomerPicker({
  name = "customerId",
  required = true,
}: {
  name?: string;
  required?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<CustomerOption[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<CustomerOption | null>(null);
  const [highlight, setHighlight] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    if (selected) return;
    const q = query.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (q.length < 1) {
      setMatches([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      const seq = ++seqRef.current;
      try {
        const res = await fetch(`/api/customers/search?q=${encodeURIComponent(q)}`);
        if (!res.ok) throw new Error("search failed");
        const data = (await res.json()) as { customers: CustomerOption[] };
        if (seq !== seqRef.current) return;
        setMatches(data.customers);
        setHighlight(0);
        setOpen(true);
      } catch {
        if (seq === seqRef.current) setMatches([]);
      } finally {
        if (seq === seqRef.current) setSearching(false);
      }
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, selected]);

  function choose(c: CustomerOption) {
    setSelected(c);
    setQuery(c.name);
    setMatches([]);
    setOpen(false);
  }

  function clear() {
    setSelected(null);
    setQuery("");
    setMatches([]);
    setOpen(false);
  }

  return (
    <div className="space-y-1">
      <Label htmlFor="account-customer">Customer *</Label>
      <input type="hidden" name={name} value={selected?.id ?? ""} required={required} />
      {selected ? (
        <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800/60">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{selected.name}</div>
            {selected.phone ? (
              <div className="truncate text-xs text-slate-500">{selected.phone}</div>
            ) : null}
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={clear} aria-label="Clear customer">
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <div className="relative">
          <Input
            id="account-customer"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => matches.length > 0 && setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (!open || matches.length === 0) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHighlight((h) => Math.min(h + 1, matches.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlight((h) => Math.max(h - 1, 0));
              } else if (e.key === "Enter" && matches[highlight]) {
                e.preventDefault();
                choose(matches[highlight]);
              }
            }}
            placeholder="Search name, phone, email…"
            autoComplete="off"
          />
          {searching ? (
            <p className="mt-1 text-xs text-slate-400">Searching…</p>
          ) : null}
          {open && matches.length > 0 ? (
            <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-md dark:border-slate-700 dark:bg-slate-900">
              {matches.map((c, i) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800",
                      i === highlight && "bg-slate-100 dark:bg-slate-800",
                    )}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(c)}
                  >
                    <span className="font-medium">{c.name}</span>
                    {c.phone ? (
                      <span className="text-xs text-slate-500">{c.phone}</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {open && !searching && query.trim().length > 0 && matches.length === 0 ? (
            <p className="mt-1 text-xs text-slate-500">No customers found</p>
          ) : null}
        </div>
      )}
    </div>
  );
}
