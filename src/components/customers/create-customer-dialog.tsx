"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Plus } from "lucide-react";
import { createCustomerAction } from "@/server/actions";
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
      {pending ? "Creating…" : "Create customer"}
    </Button>
  );
}

export function CreateCustomerDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          Add customer
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New customer</DialogTitle>
          <DialogDescription>
            Add a customer record. You can attach service accounts afterward.
          </DialogDescription>
        </DialogHeader>
        <form action={createCustomerAction} className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Identity
            </h3>
            <div className="space-y-1">
              <Label htmlFor="customer-name">Name *</Label>
              <Input
                id="customer-name"
                name="name"
                required
                placeholder="Full legal name"
                autoComplete="name"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="customer-idNumber">ID number</Label>
              <Input
                id="customer-idNumber"
                name="idNumber"
                placeholder="Gov’t ID / TIN"
                autoComplete="off"
              />
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Contact
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="customer-phone">Phone</Label>
                <Input
                  id="customer-phone"
                  name="phone"
                  type="tel"
                  placeholder="09xx xxx xxxx"
                  autoComplete="tel"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="customer-email">Email</Label>
                <Input
                  id="customer-email"
                  name="email"
                  type="email"
                  placeholder="name@email.com"
                  autoComplete="email"
                />
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Location
            </h3>
            <div className="space-y-1">
              <Label htmlFor="customer-address">Address</Label>
              <textarea
                id="customer-address"
                name="address"
                rows={3}
                placeholder="Street, barangay, city"
                className="flex w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus-visible:ring-teal-500"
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
