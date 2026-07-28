"use client";

import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { Send } from "lucide-react";
import { issueSelectedBillsAction } from "@/server/actions";
import { formatMoney, formatM3 } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export type DraftBillRow = {
  id: string;
  accountNo: string;
  customerName: string;
  consumptionM3: string;
  totalCents: number;
};

function SubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={disabled || pending}>
      {pending ? "Issuing…" : "Issue selected"}
    </Button>
  );
}

export function IssueBillsDialog({
  drafts,
  currency,
}: {
  drafts: DraftBillRow[];
  currency: string;
}) {
  const [open, setOpen] = useState(false);
  const allIds = useMemo(() => drafts.map((d) => d.id), [drafts]);
  const [selected, setSelected] = useState<string[]>(allIds);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) setSelected(drafts.map((d) => d.id));
  }

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={drafts.length === 0}>
          <Send className="h-4 w-4" />
          Issue drafts
          {drafts.length > 0 ? (
            <Badge variant="muted" className="ml-1">
              {drafts.length}
            </Badge>
          ) : null}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Issue draft bills</DialogTitle>
          <DialogDescription>
            Select drafts to issue as invoices. PDFs are generated in the background.
          </DialogDescription>
        </DialogHeader>

        {drafts.length === 0 ? (
          <p className="text-sm text-slate-500">No draft bills to issue.</p>
        ) : (
          <form action={issueSelectedBillsAction} className="space-y-4">
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSelected(allIds)}
              >
                Select all
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setSelected([])}>
                Clear
              </Button>
              <span className="self-center text-xs text-slate-500">
                {selected.length} of {drafts.length} selected
              </span>
            </div>
            <div className="max-h-80 overflow-auto rounded-md border border-slate-200 dark:border-slate-700">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800">
                  <tr className="border-b text-left text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    <th className="px-3 py-2 w-10"></th>
                    <th className="px-3 py-2">Account</th>
                    <th className="px-3 py-2">Consumption</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {drafts.map((b) => (
                    <tr
                      key={b.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          name="billIds"
                          value={b.id}
                          checked={selected.includes(b.id)}
                          onChange={() => toggle(b.id)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{b.accountNo}</div>
                        <div className="text-xs text-slate-500">{b.customerName}</div>
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {formatM3(b.consumptionM3)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatMoney(b.totalCents, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <DialogFooter className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <SubmitButton disabled={selected.length === 0} />
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
