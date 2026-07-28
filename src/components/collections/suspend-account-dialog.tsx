"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { recordDisconnectAction } from "@/server/actions";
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

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="destructive" disabled={pending}>
      {pending ? "Suspending…" : "Suspend account"}
    </Button>
  );
}

export function SuspendAccountDialog({
  accountId,
  accountNo,
  customerName,
}: {
  accountId: string;
  accountNo: string;
  customerName: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          Suspend
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Suspend account</DialogTitle>
          <DialogDescription>
            Suspend {accountNo} — {customerName}. Optional fee posts as an adjustment.
          </DialogDescription>
        </DialogHeader>
        <form action={recordDisconnectAction} className="space-y-4">
          <input type="hidden" name="accountId" value={accountId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`fee-${accountId}`}>Fee</Label>
              <Input
                id={`fee-${accountId}`}
                name="fee"
                type="number"
                step="0.01"
                min={0}
                defaultValue="0"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={`reason-${accountId}`}>Reason</Label>
              <Input
                id={`reason-${accountId}`}
                name="reason"
                defaultValue="Overdue disconnection"
                required
              />
            </div>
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
