"use client";

import { useFormStatus } from "react-dom";
import { Play } from "lucide-react";
import { runCollectionsAction } from "@/server/actions";
import { Button } from "@/components/ui/button";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      <Play className="h-4 w-4" />
      {pending ? "Running…" : "Run collections"}
    </Button>
  );
}

export function RunCollectionsButton() {
  return (
    <form action={runCollectionsAction}>
      <SubmitButton />
    </form>
  );
}
