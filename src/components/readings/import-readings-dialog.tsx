"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Upload } from "lucide-react";
import { importReadingsAction } from "@/server/actions";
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
      {pending ? "Importing…" : "Import"}
    </Button>
  );
}

export function ImportReadingsDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Upload className="h-4 w-4" />
          Import
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import readings</DialogTitle>
          <DialogDescription>
            Upload a CSV or XLSX file. Required columns:{" "}
            <code className="text-xs">serialNo, currentValue, readingDate</code>
          </DialogDescription>
        </DialogHeader>
        <form action={importReadingsAction} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="readings-file">File *</Label>
            <Input id="readings-file" name="file" type="file" accept=".csv,.xlsx" required />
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
