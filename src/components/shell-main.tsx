"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function ShellMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isRegister =
    pathname === "/app/payments" || pathname.startsWith("/app/payments/");

  return (
    <main
      className={cn(
        "min-h-0 flex-1",
        isRegister ? "flex flex-col overflow-hidden p-0" : "overflow-y-auto p-6",
      )}
    >
      {isRegister ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3 sm:p-4">
          {children}
        </div>
      ) : (
        children
      )}
    </main>
  );
}
