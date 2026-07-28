"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import {
  Banknote,
  Smartphone,
  CreditCard,
  Building2,
  ScrollText,
  type LucideIcon,
} from "lucide-react";
import { postPaymentAction, voidPaymentAction } from "@/server/actions";
import { formatMoney, cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export type SearchableAccount = {
  id: string;
  accountNo: string;
  customerName: string;
  serviceAddress: string;
  zoneCode: string;
  balanceCents: number;
};

export type TodayPayment = {
  id: string;
  receiptNo: string | null;
  amountCents: number;
  method: string;
  referenceNo: string | null;
  status: string;
  pdfPath: string | null;
  accountNo: string;
  customerName: string;
  paidAt: string;
  terminalCode?: string | null;
  terminalName?: string | null;
};

export type DeskTerminal = {
  id: string;
  code: string;
  name: string;
};

type PaymentSummary = {
  id: string;
  accountNo: string;
  customerName: string;
  serviceAddress: string;
  zoneCode: string;
  balanceCents: number;
  status: string;
  openBills: {
    id: string;
    invoiceNo: string | null;
    dueDate: string | null;
    status: string;
    unpaidCents: number;
  }[];
};

const METHODS = [
  {
    value: "CASH",
    label: "Cash",
    icon: Banknote,
    idle:
      "border-teal-600 text-teal-800 hover:bg-teal-50 dark:border-teal-500 dark:text-teal-300 dark:hover:bg-teal-950/40",
    selected: "border-teal-700 bg-teal-700 text-white dark:border-teal-600 dark:bg-teal-600",
    badge:
      "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300",
  },
  {
    value: "MOBILE_MONEY",
    label: "Mobile",
    icon: Smartphone,
    idle:
      "border-sky-600 text-sky-800 hover:bg-sky-50 dark:border-sky-500 dark:text-sky-300 dark:hover:bg-sky-950/40",
    selected: "border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500",
    badge:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300",
  },
  {
    value: "CARD",
    label: "Card",
    icon: CreditCard,
    idle:
      "border-indigo-600 text-indigo-800 hover:bg-indigo-50 dark:border-indigo-500 dark:text-indigo-300 dark:hover:bg-indigo-950/40",
    selected: "border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500",
    badge:
      "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300",
  },
  {
    value: "BANK_TRANSFER",
    label: "Bank",
    icon: Building2,
    idle:
      "border-emerald-600 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-950/40",
    selected:
      "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500",
    badge:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  {
    value: "CHEQUE",
    label: "Cheque",
    icon: ScrollText,
    idle:
      "border-amber-600 text-amber-900 hover:bg-amber-50 dark:border-amber-500 dark:text-amber-300 dark:hover:bg-amber-950/40",
    selected: "border-amber-600 bg-amber-600 text-white dark:border-amber-500 dark:bg-amber-500",
    badge:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  },
] as const;

type MethodValue = (typeof METHODS)[number]["value"];

function methodMeta(method: string) {
  return METHODS.find((m) => m.value === method) ?? METHODS[0];
}

function MethodBadge({ method }: { method: string }) {
  const meta = methodMeta(method);
  const Icon = meta.icon as LucideIcon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
        meta.badge,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      {meta.label}
    </span>
  );
}

function majorFromCents(cents: number) {
  return (cents / 100).toFixed(2);
}

function referenceLabel(method: MethodValue) {
  switch (method) {
    case "BANK_TRANSFER":
      return "Bank / transfer reference";
    case "CHEQUE":
      return "Cheque number";
    case "MOBILE_MONEY":
      return "Transaction / reference ID";
    case "CARD":
      return "Auth / approval code";
    default:
      return "Reference number";
  }
}

function SubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={disabled || pending} className="w-full sm:w-auto">
      {pending ? "Posting…" : "Post & print receipt"}
    </Button>
  );
}

export function PaymentDesk({
  currency,
  todayPayments,
  terminals,
  userId,
  canPrint,
  canVoid,
  receiptId,
  flashError,
  flashSuccess,
}: {
  currency: string;
  todayPayments: TodayPayment[];
  terminals: DeskTerminal[];
  userId: string;
  canPrint: boolean;
  canVoid: boolean;
  receiptId?: string;
  flashError?: string;
  flashSuccess?: string;
}) {
  const router = useRouter();
  const listboxId = useId();
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<SearchableAccount[]>([]);
  const [searching, setSearching] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<MethodValue>("CASH");
  const [referenceNo, setReferenceNo] = useState("");
  const [tendered, setTendered] = useState("");
  const [terminalId, setTerminalId] = useState("");
  const [openList, setOpenList] = useState(false);
  const [voidOpenId, setVoidOpenId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const openedReceipt = useRef<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeq = useRef(0);

  // Local calendar day (not UTC) so the key matches the cashier's till day.
  const now = new Date();
  const dayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const storageKey = `wbs-terminal-${userId}-${dayKey}`;

  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved && terminals.some((t) => t.id === saved)) {
      setTerminalId(saved);
    }
  }, [storageKey, terminals]);

  function selectTerminal(id: string) {
    setTerminalId(id);
    if (id) localStorage.setItem(storageKey, id);
    else localStorage.removeItem(storageKey);
  }

  const selectedTerminal = terminals.find((t) => t.id === terminalId);

  useEffect(() => {
    if (!receiptId || openedReceipt.current === receiptId) return;
    openedReceipt.current = receiptId;
    window.open(`/api/receipts/${receiptId}`, "_blank", "noopener,noreferrer");
    router.replace("/app/payments");
  }, [receiptId, router]);

  useEffect(() => {
    if (selectedId) return;
    const q = query.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (q.length < 1) {
      setMatches([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      const seq = ++searchSeq.current;
      try {
        const res = await fetch(`/api/accounts/search?q=${encodeURIComponent(q)}`);
        if (!res.ok) throw new Error("search failed");
        const data = (await res.json()) as { accounts: SearchableAccount[] };
        if (seq !== searchSeq.current) return;
        setMatches(data.accounts);
        setHighlight(0);
        setOpenList(true);
      } catch {
        if (seq === searchSeq.current) setMatches([]);
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, selectedId]);

  const selectAccount = useCallback(async (account: SearchableAccount) => {
    setSelectedId(account.id);
    setQuery(`${account.accountNo} — ${account.customerName}`);
    setOpenList(false);
    setMatches([]);
    setAmount(account.balanceCents > 0 ? majorFromCents(account.balanceCents) : "");
    setTendered("");
    setReferenceNo("");
    setSummaryLoading(true);
    try {
      const res = await fetch(`/api/accounts/${account.id}/payment-summary`);
      if (!res.ok) throw new Error("Failed to load summary");
      const data = (await res.json()) as PaymentSummary;
      setSummary(data);
      if (data.balanceCents > 0) {
        setAmount(majorFromCents(data.balanceCents));
      }
    } catch {
      setSummary({
        id: account.id,
        accountNo: account.accountNo,
        customerName: account.customerName,
        serviceAddress: account.serviceAddress,
        zoneCode: account.zoneCode,
        balanceCents: account.balanceCents,
        status: "ACTIVE",
        openBills: [],
      });
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const amountCents = Math.round(Number(amount || 0) * 100);
  const tenderedCents = Math.round(Number(tendered || 0) * 100);
  const changeCents = method === "CASH" ? tenderedCents - amountCents : 0;
  const canSubmit =
    !!selectedId &&
    !!terminalId &&
    amountCents > 0 &&
    (method !== "CASH" || !tendered || tenderedCents >= amountCents);

  const todayTotal = todayPayments
    .filter((p) => p.status === "POSTED")
    .reduce((s, p) => s + p.amountCents, 0);
  const todayCount = todayPayments.filter((p) => p.status === "POSTED").length;

  function onSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!openList && (e.key === "ArrowDown" || e.key === "Enter") && matches.length) {
      setOpenList(true);
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, Math.max(0, matches.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter" && matches[highlight]) {
      e.preventDefault();
      void selectAccount(matches[highlight]);
    } else if (e.key === "Escape") {
      setOpenList(false);
      setSelectedId(null);
      setSummary(null);
      setQuery("");
      setAmount("");
      setTendered("");
      setReferenceNo("");
      setMatches([]);
      searchRef.current?.focus();
    }
  }

  function payInFull() {
    if (!summary) return;
    const unpaidFromBills = summary.openBills.reduce((s, b) => s + b.unpaidCents, 0);
    const dueCents = Math.max(summary.balanceCents, unpaidFromBills);
    if (dueCents <= 0) return;
    const major = majorFromCents(dueCents);
    setAmount(major);
    if (method === "CASH") setTendered(major);
  }

  function clearSelection() {
    setSelectedId(null);
    setSummary(null);
    setQuery("");
    setAmount("");
    setTendered("");
    setReferenceNo("");
    setMatches([]);
    setOpenList(false);
    searchRef.current?.focus();
  }

  return (
    <div className="space-y-4">
      {flashError ? (
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          {flashError}
        </div>
      ) : null}
      {flashSuccess ? (
        <div
          role="status"
          className="rounded-md border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          {flashSuccess}
        </div>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Payment desk</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Autocomplete search, collect payment, print receipt
          </p>
        </div>
        <div className="flex gap-4 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Terminal</div>
            <div className="font-semibold">
              {selectedTerminal
                ? `${selectedTerminal.code} · ${selectedTerminal.name}`
                : "Not selected"}
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Today</div>
            <div className="font-semibold">{todayCount} payments</div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Collected</div>
            <div className="font-semibold">{formatMoney(todayTotal, currency)}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Collect payment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="terminal">Payment terminal</Label>
              <select
                id="terminal"
                value={terminalId}
                onChange={(e) => selectTerminal(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900"
                required
              >
                <option value="">Select terminal…</option>
                {terminals.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.name}
                  </option>
                ))}
              </select>
              {!terminalId ? (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Choose a terminal before posting payments (saved for today on this browser).
                </p>
              ) : null}
              {terminals.length === 0 ? (
                <p className="text-xs text-red-600 dark:text-red-400">
                  No active terminals — ask Admin to add one in Settings.
                </p>
              ) : null}
            </div>

            <div className="relative space-y-1">
              <Label htmlFor="account-search">Account autocomplete</Label>
              <Input
                id="account-search"
                ref={searchRef}
                role="combobox"
                aria-expanded={openList && matches.length > 0}
                aria-controls={listboxId}
                aria-autocomplete="list"
                autoFocus
                placeholder="Type account no., name, phone, meter, or address…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (selectedId) {
                    setSelectedId(null);
                    setSummary(null);
                  }
                }}
                onFocus={() => matches.length > 0 && setOpenList(true)}
                onKeyDown={onSearchKeyDown}
                autoComplete="off"
              />
              {searching ? (
                <p className="text-xs text-slate-500">Searching…</p>
              ) : null}
              {openList && matches.length > 0 ? (
                <ul
                  id={listboxId}
                  role="listbox"
                  className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900"
                >
                  {matches.map((a, i) => (
                    <li key={a.id} role="option" aria-selected={i === highlight}>
                      <button
                        type="button"
                        className={cn(
                          "flex w-full flex-col gap-0.5 px-3 py-2 text-left text-sm",
                          i === highlight
                            ? "bg-teal-50 dark:bg-teal-950/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800",
                        )}
                        onMouseEnter={() => setHighlight(i)}
                        onClick={() => void selectAccount(a)}
                      >
                        <span className="font-medium">
                          {a.accountNo} — {a.customerName}
                        </span>
                        <span className="text-xs text-slate-500">
                          {a.zoneCode} · bal {formatMoney(a.balanceCents, currency)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {openList && !searching && query.trim() && matches.length === 0 && !selectedId ? (
                <p className="text-xs text-slate-500">No accounts match “{query.trim()}”</p>
              ) : null}
            </div>

            {summaryLoading ? (
              <p className="text-sm text-slate-500">Loading account…</p>
            ) : summary ? (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/50">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-lg font-semibold">{summary.customerName}</div>
                    <div className="text-sm text-slate-600 dark:text-slate-300">
                      {summary.accountNo} · {summary.zoneCode}
                    </div>
                    <div className="text-sm text-slate-500">{summary.serviceAddress}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs uppercase tracking-wide text-slate-500">Balance due</div>
                    <div className="text-2xl font-semibold tabular-nums">
                      {formatMoney(summary.balanceCents, currency)}
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={clearSelection}>
                      Clear
                    </Button>
                  </div>
                </div>
                {summary.openBills.length > 0 ? (
                  <div>
                    <p className="mb-1 text-xs text-slate-500">
                      Open bills (payment applies oldest first)
                    </p>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-slate-500">
                          <th className="py-1">Invoice</th>
                          <th>Due</th>
                          <th>Status</th>
                          <th className="text-right">Unpaid</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.openBills.map((b) => (
                          <tr key={b.id} className="border-b border-slate-200/60 dark:border-slate-800">
                            <td className="py-1.5">{b.invoiceNo ?? "—"}</td>
                            <td>{b.dueDate ? b.dueDate.slice(0, 10) : "—"}</td>
                            <td>
                              <Badge variant="muted">{b.status}</Badge>
                            </td>
                            <td className="text-right tabular-nums">
                              {formatMoney(b.unpaidCents, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No open bills on this account.</p>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                Start typing to autocomplete an account. Esc clears the form.
              </p>
            )}

            <form action={postPaymentAction} className="space-y-4">
              <input type="hidden" name="accountId" value={selectedId ?? ""} />
              <input type="hidden" name="method" value={method} />
              <input type="hidden" name="terminalId" value={terminalId} />

              <div className="space-y-2">
                <Label>Payment method</Label>
                <div className="flex flex-wrap gap-2">
                  {METHODS.map((m) => {
                    const Icon = m.icon;
                    const selected = method === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => {
                          setMethod(m.value);
                          if (m.value === "CASH") setReferenceNo("");
                        }}
                        className={cn(
                          "inline-flex min-h-10 items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                          selected ? m.selected : cn("bg-white dark:bg-slate-900", m.idle),
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {method !== "CASH" ? (
                <div className="space-y-1">
                  <Label htmlFor="referenceNo">{referenceLabel(method)}</Label>
                  <Input
                    id="referenceNo"
                    name="referenceNo"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="Optional — bank ref, cheque no., txn ID…"
                    autoComplete="off"
                  />
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="amount">Amount</Label>
                  <Input
                    id="amount"
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="h-11 text-lg tabular-nums"
                  />
                  <div className="flex min-h-6 items-center">
                    <button
                      type="button"
                      disabled={
                        !summary ||
                        Math.max(
                          summary.balanceCents,
                          summary.openBills.reduce((s, b) => s + b.unpaidCents, 0),
                        ) <= 0
                      }
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        payInFull();
                      }}
                      className="text-sm font-medium text-teal-700 underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline dark:text-teal-400"
                    >
                      Pay in full
                    </button>
                  </div>
                </div>

                {method === "CASH" ? (
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="tendered">Cash tendered</Label>
                    <Input
                      id="tendered"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={tendered}
                      onChange={(e) => setTendered(e.target.value)}
                      className="h-11 text-lg tabular-nums"
                    />
                    <div className="flex min-h-6 items-center">
                      {tendered && amountCents > 0 ? (
                        <p
                          className={cn(
                            "text-sm font-medium",
                            changeCents < 0
                              ? "text-red-600 dark:text-red-400"
                              : "text-teal-700 dark:text-teal-400",
                          )}
                        >
                          {changeCents < 0
                            ? `Short ${formatMoney(-changeCents, currency)}`
                            : `Change ${formatMoney(changeCents, currency)}`}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Enter cash received to compute change
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    <Label className="text-transparent select-none" aria-hidden>
                      Reference
                    </Label>
                    <div className="flex h-11 items-center rounded-md border border-dashed border-slate-200 px-3 text-sm text-slate-500 dark:border-slate-700">
                      Non-cash — no change calculation
                    </div>
                    <div className="min-h-6" />
                  </div>
                )}
              </div>

              <SubmitButton disabled={!canSubmit} />
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              Today&apos;s till
              {selectedTerminal ? (
                <span className="ml-2 text-sm font-normal text-slate-500">
                  · {selectedTerminal.code}
                </span>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {todayPayments.length === 0 ? (
              <p className="text-sm text-slate-500">No payments posted yet today.</p>
            ) : (
              <ul className="space-y-3">
                {todayPayments.map((p) => (
                  <li
                    key={p.id}
                    className="rounded-md border border-slate-200 p-3 text-sm dark:border-slate-700"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium">{p.receiptNo ?? "—"}</div>
                        <div className="text-slate-500">
                          {p.accountNo} · {p.customerName}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                          <span className="tabular-nums font-medium">
                            {formatMoney(p.amountCents, currency)}
                          </span>
                          <MethodBadge method={p.method} />
                          <Badge variant={p.status === "POSTED" ? "success" : "danger"}>
                            {p.status}
                          </Badge>
                        </div>
                        {p.referenceNo ? (
                          <div className="mt-1 text-xs text-slate-500">Ref: {p.referenceNo}</div>
                        ) : null}
                        {p.terminalCode ? (
                          <div className="mt-0.5 text-xs text-slate-500">
                            Terminal: {p.terminalCode}
                            {p.terminalName ? ` · ${p.terminalName}` : ""}
                          </div>
                        ) : null}
                      </div>
                      {canPrint && p.receiptNo ? (
                        <a
                          href={`/api/receipts/${p.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 text-sky-600 hover:underline dark:text-sky-400"
                        >
                          {p.pdfPath ? "Reprint" : "Print"}
                        </a>
                      ) : null}
                    </div>
                    {canVoid && p.status === "POSTED" ? (
                      <div className="mt-2">
                        {voidOpenId === p.id ? (
                          <form action={voidPaymentAction} className="flex flex-wrap gap-2">
                            <input type="hidden" name="paymentId" value={p.id} />
                            <Input
                              name="reason"
                              placeholder="Void reason"
                              className="h-8 flex-1"
                              required
                            />
                            <Button size="sm" variant="destructive" type="submit">
                              Confirm void
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              type="button"
                              onClick={() => setVoidOpenId(null)}
                            >
                              Cancel
                            </Button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            className="text-xs text-slate-500 underline-offset-2 hover:underline"
                            onClick={() => setVoidOpenId(p.id)}
                          >
                            Void…
                          </button>
                        )}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
