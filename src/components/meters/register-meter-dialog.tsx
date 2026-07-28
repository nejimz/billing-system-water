"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Plus } from "lucide-react";
import { createMeterAction } from "@/server/actions";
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
import { AccountPicker } from "@/components/meters/account-picker";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Registering…" : "Register meter"}
    </Button>
  );
}

export function RegisterMeterDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          Register meter
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Register meter</DialogTitle>
          <DialogDescription>
            Attach a new meter to an account’s primary connection.
          </DialogDescription>
        </DialogHeader>
        <form action={createMeterAction} className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Meter
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="meter-serial">Serial no *</Label>
                <Input
                  id="meter-serial"
                  name="serialNo"
                  required
                  placeholder="MTR-0001"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="meter-size">Size (mm)</Label>
                <Input
                  id="meter-size"
                  name="sizeMm"
                  type="number"
                  min={0}
                  placeholder="15"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="meter-initial">Initial reading</Label>
                <Input
                  id="meter-initial"
                  name="initialReading"
                  type="number"
                  step="0.001"
                  defaultValue="0"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="meter-install">Install date</Label>
                <Input id="meter-install" name="installDate" type="date" />
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Assignment
            </h3>
            <AccountPicker />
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
