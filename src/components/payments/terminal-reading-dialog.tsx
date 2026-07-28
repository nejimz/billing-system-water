"use client";

import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type TerminalReadingPayload = {
  type: "x" | "z";
  date: string;
  terminalId: string;
  terminalCode: string;
  terminalName: string;
  cashierId: string | null;
  cashierName: string | null;
  methods: { method: string; count: number; totalCents: number }[];
  cashiers: { cashierId: string | null; cashierName: string; count: number; totalCents: number }[];
  paymentCount: number;
  totalCents: number;
};

function methodLabel(method: string) {
  switch (method) {
    case "CASH":
      return "Cash";
    case "MOBILE_MONEY":
      return "Mobile";
    case "CARD":
      return "Card";
    case "BANK_TRANSFER":
      return "Bank";
    case "CHEQUE":
      return "Cheque";
    default:
      return method;
  }
}

export function TerminalReadingDialog({
  open,
  type,
  terminalId,
  onOpenChange,
}: {
  open: boolean;
  type: "x" | "z" | null;
  terminalId: string;
  onOpenChange: (open: boolean) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currency, setCurrency] = useState("PHP");
  const [reading, setReading] = useState<TerminalReadingPayload | null>(null);
  const [step, setStep] = useState<"view" | "auth">("view");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authPending, setAuthPending] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const printHtmlRef = useRef<string>("");
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setStep("view");
      setPassword("");
      setAuthError(null);
      setAuthPending(false);
      return;
    }
    if (!type || !terminalId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setReading(null);
    setStep("view");
    setPassword("");
    setAuthError(null);

    void (async () => {
      try {
        const res = await fetch(
          `/api/terminals/${terminalId}/reading?type=${type}`,
        );
        const data = (await res.json()) as {
          reading?: TerminalReadingPayload;
          currency?: string;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Failed to load reading");
        if (cancelled) return;
        setReading(data.reading ?? null);
        setCurrency(data.currency ?? "PHP");
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load reading");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, type, terminalId]);

  useEffect(() => {
    if (step === "auth") {
      const t = window.setTimeout(() => passwordRef.current?.focus(), 50);
      return () => window.clearTimeout(t);
    }
  }, [step]);

  function doPrint() {
    const html = printHtmlRef.current;
    if (!html) return;
    const win = window.open("", "_blank", "noopener,noreferrer,width=720,height=900");
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html><head><title>${
      type === "x" ? "X-reading" : "Z-reading"
    }</title>
<style>
  body { font-family: ui-sans-serif, system-ui, sans-serif; color: #0f172a; padding: 24px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { color: #64748b; font-size: 13px; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #e2e8f0; }
  th { color: #64748b; font-weight: 500; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .total { font-weight: 600; font-size: 15px; margin-top: 16px; }
  .note { margin-top: 20px; font-size: 12px; color: #64748b; }
</style></head><body>${html}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
  }

  function startPrintAuth() {
    if (printRef.current) {
      printHtmlRef.current = printRef.current.innerHTML;
    }
    setPassword("");
    setAuthError(null);
    setStep("auth");
  }

  async function confirmPrintAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!type || !password.trim()) {
      setAuthError("Enter your password");
      return;
    }
    setAuthPending(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/reauth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          purpose: type === "x" ? "print_x_reading" : "print_z_reading",
          terminalId,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Authentication failed");
      }
      setStep("view");
      setPassword("");
      doPrint();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setAuthPending(false);
    }
  }

  const title = type === "x" ? "X-reading" : type === "z" ? "Z-reading" : "Reading";
  const subtitle =
    type === "x"
      ? "Interim collections for you on this terminal today"
      : "End-of-day collections for this terminal (all cashiers)";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setStep("view");
          setPassword("");
          setAuthError(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg print:hidden">
        {step === "auth" ? (
          <>
            <DialogHeader>
              <DialogTitle>Authenticate to print</DialogTitle>
              <DialogDescription>
                Re-enter your password to print this {title.toLowerCase()}.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={confirmPrintAuth} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="reading-reauth-password">Password</Label>
                <Input
                  id="reading-reauth-password"
                  ref={passwordRef}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={authPending}
                  required
                />
              </div>
              {authError ? (
                <p className="text-sm text-red-600 dark:text-red-400">{authError}</p>
              ) : null}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={authPending}
                  onClick={() => {
                    setStep("view");
                    setPassword("");
                    setAuthError(null);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={authPending || !password.trim()}>
                  {authPending ? "Checking…" : "Confirm & print"}
                </Button>
              </DialogFooter>
            </form>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{subtitle}</DialogDescription>
            </DialogHeader>

            {loading ? (
              <p className="py-6 text-sm text-slate-500">Loading reading…</p>
            ) : error ? (
              <p className="py-4 text-sm text-red-600 dark:text-red-400">{error}</p>
            ) : reading ? (
              <div ref={printRef} className="space-y-4 text-sm">
                <div>
                  <h1 className="text-lg font-semibold">{title}</h1>
                  <div className="meta mt-1 text-slate-500 dark:text-slate-400">
                    {reading.terminalCode} · {reading.terminalName}
                    <br />
                    Date {reading.date}
                    {reading.type === "x" && reading.cashierName
                      ? ` · Cashier ${reading.cashierName}`
                      : null}
                  </div>
                </div>

                {reading.methods.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">
                    No posted payments for this reading.
                  </p>
                ) : (
                  <>
                    <table className="w-full">
                      <thead>
                        <tr className="border-b text-slate-500">
                          <th className="py-2 pr-2 text-left font-medium">Method</th>
                          <th className="num py-2 pr-2 text-right font-medium">Count</th>
                          <th className="num py-2 text-right font-medium">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reading.methods.map((row) => (
                          <tr
                            key={row.method}
                            className="border-b border-slate-100 dark:border-slate-800"
                          >
                            <td className="py-2 pr-2">{methodLabel(row.method)}</td>
                            <td className="num py-2 pr-2 text-right tabular-nums">{row.count}</td>
                            <td className="num py-2 text-right tabular-nums">
                              {formatMoney(row.totalCents, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {reading.type === "z" && reading.cashiers.length > 1 ? (
                      <div>
                        <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                          By cashier
                        </div>
                        <table className="w-full">
                          <thead>
                            <tr className="border-b text-slate-500">
                              <th className="py-2 pr-2 text-left font-medium">Cashier</th>
                              <th className="num py-2 pr-2 text-right font-medium">Count</th>
                              <th className="num py-2 text-right font-medium">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {reading.cashiers.map((row) => (
                              <tr
                                key={row.cashierId ?? row.cashierName}
                                className="border-b border-slate-100 dark:border-slate-800"
                              >
                                <td className="py-2 pr-2">{row.cashierName}</td>
                                <td className="num py-2 pr-2 text-right tabular-nums">
                                  {row.count}
                                </td>
                                <td className="num py-2 text-right tabular-nums">
                                  {formatMoney(row.totalCents, currency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}

                    <div className="total flex items-baseline justify-between border-t border-slate-200 pt-3 dark:border-slate-700">
                      <span>
                        {reading.paymentCount} payment
                        {reading.paymentCount === 1 ? "" : "s"}
                      </span>
                      <span className="text-base font-semibold tabular-nums">
                        {formatMoney(reading.totalCents, currency)}
                      </span>
                    </div>
                  </>
                )}

                <p className="note text-xs text-slate-500 dark:text-slate-400">
                  {reading.type === "x"
                    ? "X-reading is interim and does not close the terminal."
                    : "Z-reading is a day summary and does not lock further payments."}
                </p>
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button
                type="button"
                disabled={!reading || loading}
                onClick={startPrintAuth}
              >
                Print…
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
