"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { FilePlus } from "lucide-react";
import { generateBillsAction } from "@/server/actions";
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

const selectClassName =
  "h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

type ZoneOption = { id: string; code: string; name: string };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Generating…" : "Generate drafts"}
    </Button>
  );
}

export function GenerateBillsDialog({ zones }: { zones: ZoneOption[] }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <FilePlus className="h-4 w-4" />
          Generate drafts
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate draft bills</DialogTitle>
          <DialogDescription>
            Create draft invoices from approved readings in the selected period.
          </DialogDescription>
        </DialogHeader>
        <form action={generateBillsAction} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="period-start">Period start *</Label>
              <Input id="period-start" name="periodStart" type="date" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="period-end">Period end *</Label>
              <Input id="period-end" name="periodEnd" type="date" required />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="zone-id">Zone</Label>
            <select id="zone-id" name="zoneId" className={selectClassName} defaultValue="">
              <option value="">All zones</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.code} — {z.name}
                </option>
              ))}
            </select>
          </div>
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
