import { auth, signOut } from "@/auth";
import { hasPermission } from "@/server/auth/permissions";
import type { Role } from "@prisma/client";
import { Button } from "./ui/button";
import { ThemeToggle } from "./theme-toggle";
import { AppSidebar } from "./app-sidebar";
import { NAV_GROUPS, type SidebarNavGroup } from "./nav-config";

function filterGroupsForRole(role: Role | undefined): SidebarNavGroup[] {
  return NAV_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    pinBottom: group.pinBottom,
    items: group.items
      .filter(
        (item) =>
          !item.anyOf ||
          item.href === "/app" ||
          (role && item.anyOf.some((p) => hasPermission(role, p))),
      )
      .map(({ href, label, icon }) => ({ href, label, icon })),
  })).filter((g) => g.items.length > 0);
}

export async function AppShell({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const role = session?.user?.role as Role | undefined;
  const groups = filterGroupsForRole(role);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex min-h-screen">
        <AppSidebar groups={groups} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-sm text-slate-600 dark:text-slate-300">
              {session?.user?.name}{" "}
              <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium dark:bg-slate-800 dark:text-slate-200">
                {role}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/login" });
                }}
              >
                <Button type="submit" variant="outline" size="sm">
                  Sign out
                </Button>
              </form>
            </div>
          </header>
          <main className="flex-1 p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
