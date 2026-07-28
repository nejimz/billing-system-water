"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { RefreshCw } from "lucide-react";
import { replaceMeterAction } from "@/server/actions";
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

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Replacing…" : "Replace meter"}
    </Button>
  );
}

export function ReplaceMeterDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <RefreshCw className="h-4 w-4" />
          Replace meter
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Replace meter</DialogTitle>
          <DialogDescription>
            Record a closing reading on the old meter and install a new serial on the same
            connection.
          </DialogDescription>
        </DialogHeader>
        <form action={replaceMeterAction} className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Old meter
            </h3>
            <MeterPicker name="oldMeterId" label="Active meter *" activeOnly />
            <div className="space-y-1">
              <Label htmlFor="closing-reading">Closing reading *</Label>
              <Input
                id="closing-reading"
                name="closingReading"
                type="number"
                step="0.001"
                required
                placeholder="Current dial reading"
              />
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              New meter
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="new-serial">New serial *</Label>
                <Input id="new-serial" name="newSerialNo" required placeholder="MTR-0002" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="opening-reading">Opening reading</Label>
                <Input
                  id="opening-reading"
                  name="openingReading"
                  type="number"
                  step="0.001"
                  defaultValue="0"
                />
              </div>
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
