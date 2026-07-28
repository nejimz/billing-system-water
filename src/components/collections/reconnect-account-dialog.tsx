"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { recordReconnectAction } from "@/server/actions";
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
    <Button type="submit" disabled={pending}>
      {pending ? "Reconnecting…" : "Reconnect account"}
    </Button>
  );
}

export function ReconnectAccountDialog({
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
        <Button type="button" size="sm">
          Reconnect
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reconnect account</DialogTitle>
          <DialogDescription>
            Restore service for {accountNo} — {customerName}. Optional reconnection fee.
          </DialogDescription>
        </DialogHeader>
        <form action={recordReconnectAction} className="space-y-4">
          <input type="hidden" name="accountId" value={accountId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`reconnect-fee-${accountId}`}>Fee</Label>
              <Input
                id={`reconnect-fee-${accountId}`}
                name="fee"
                type="number"
                step="0.01"
                min={0}
                defaultValue="0"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={`reconnect-reason-${accountId}`}>Reason</Label>
              <Input
                id={`reconnect-reason-${accountId}`}
                name="reason"
                defaultValue="Service reconnection"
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
