"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Plus } from "lucide-react";
import { createReadingAction } from "@/server/actions";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { MeterPicker } from "@/components/meters/meter-picker";

function localToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : "Save reading"}
    </Button>
  );
}

export function EnterReadingDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          Enter reading
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Enter reading</DialogTitle>
          <DialogDescription>
            Record a meter reading for billing. Exceptions are flagged automatically.
          </DialogDescription>
        </DialogHeader>
        <form action={createReadingAction} className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Meter
            </h3>
            <MeterPicker name="meterId" label="Meter *" activeOnly />
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Reading
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="reading-value">Current value *</Label>
                <Input
                  id="reading-value"
                  name="currentValue"
                  type="number"
                  step="0.001"
                  required
                  placeholder="0.000"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="reading-date">Reading date *</Label>
                <Input
                  id="reading-date"
                  name="readingDate"
                  type="date"
                  required
                  defaultValue={localToday()}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="billing-period">Billing period</Label>
              <Input id="billing-period" name="billingPeriod" placeholder="2026-07" />
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Flags
            </h3>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="estimated" className="rounded border-slate-300" />
                Estimated
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="rollover" className="rounded border-slate-300" />
                Rollover
              </label>
            </div>
            <div className="space-y-1">
              <Label htmlFor="reading-notes">Notes</Label>
              <Input id="reading-notes" name="notes" placeholder="Optional notes" />
            </div>
          </section>

          <DialogFooter className="border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
