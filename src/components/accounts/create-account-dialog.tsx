"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Plus } from "lucide-react";
import { createAccountAction } from "@/server/actions";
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
import { CustomerPicker } from "@/components/accounts/customer-picker";

const selectClassName =
  "h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

type ZoneOption = { id: string; code: string; name: string };
type TariffOption = { id: string; code: string };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Creating…" : "Create account"}
    </Button>
  );
}

export function CreateAccountDialog({
  zones,
  tariffs,
}: {
  zones: ZoneOption[];
  tariffs: TariffOption[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          Add account
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New account</DialogTitle>
          <DialogDescription>
            Create a billing account and primary connection for a customer.
          </DialogDescription>
        </DialogHeader>
        <form action={createAccountAction} className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Account
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="account-no">Account no *</Label>
                <Input
                  id="account-no"
                  name="accountNo"
                  required
                  placeholder="A-1001"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="account-class">Class</Label>
                <select id="account-class" name="customerClass" className={selectClassName} defaultValue="RESIDENTIAL">
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="INDUSTRIAL">Industrial</option>
                  <option value="GOVERNMENT">Government</option>
                </select>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Assignment
            </h3>
            <CustomerPicker />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="account-zone">Zone *</Label>
                <select id="account-zone" name="zoneId" required className={selectClassName} defaultValue="">
                  <option value="" disabled>
                    Select zone…
                  </option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.code} — {z.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="account-tariff">Tariff plan</Label>
                <select id="account-tariff" name="tariffPlanId" className={selectClassName} defaultValue="">
                  <option value="">—</option>
                  {tariffs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Service
            </h3>
            <div className="space-y-1">
              <Label htmlFor="account-address">Service address *</Label>
              <Input
                id="account-address"
                name="serviceAddress"
                required
                placeholder="Street, barangay, city"
                autoComplete="street-address"
              />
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
