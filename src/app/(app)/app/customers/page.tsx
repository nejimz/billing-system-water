import { prisma } from "@/lib/db";
import { createCustomerAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function CustomersPage() {
  const customers = await prisma.customer.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { accounts: true } } },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Customers</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Customer master data</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New customer</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createCustomerAction} className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input name="name" required />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input name="phone" />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input name="email" type="email" />
            </div>
            <div className="space-y-1">
              <Label>ID number</Label>
              <Input name="idNumber" />
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label>Address</Label>
              <Input name="address" />
            </div>
            <div>
              <Button type="submit">Create</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All customers</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-slate-500 dark:text-slate-400">
                <th className="py-2">Name</th>
                <th>Phone</th>
                <th>Accounts</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b border-slate-100">
                  <td className="py-2 font-medium">{c.name}</td>
                  <td>{c.phone ?? "—"}</td>
                  <td>{c._count.accounts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
