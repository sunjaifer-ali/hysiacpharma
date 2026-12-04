import { createFileRoute, Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { PeriodFilter, useVoucherPeriod } from "@/components/period-filter";
import { StatusBadge } from "@/components/status-badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDate, formatINR } from "@/lib/format";
import { invoiceTotals } from "@/lib/gst";
import { useBillingStore } from "@/lib/store";
import type { PurchaseReturnStatus } from "@/lib/types";

export const Route = createFileRoute("/purchase-returns/")({ component: PurchaseReturnsPage });

function PurchaseReturnsPage() {
  const rows = useBillingStore((s) => s.purchaseReturns ?? []);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | PurchaseReturnStatus>("all");
  const period = useVoucherPeriod();
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return [...rows]
      .filter((item) => period.includes(item.date))
      .filter((item) => (status === "all" ? true : item.status === status))
      .filter((item) => !query || [item.number, item.supplier.name, item.purchaseNumber, item.billNo].some((value) => value.toLowerCase().includes(query)))
      .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  }, [period, q, rows, status]);

  return (
    <AppShell>
      <div>
        <h1 className="font-display text-3xl">Purchase returns</h1>
        <p className="mt-1 text-sm text-muted-foreground">{filtered.length} returns · {period.label}</p>
      </div>
      <PeriodFilter from={period.from} to={period.to} preset={period.preset} onFrom={period.setFrom} onTo={period.setTo} onPreset={period.apply} />
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search return, supplier, purchase" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select value={status} onValueChange={(value) => setStatus(value as typeof status)}>
          <SelectTrigger className="sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="issued">Issued</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="mt-4 overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-border)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Number</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Supplier</th>
                <th className="px-4 py-3 font-medium">Purchase</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No purchase returns in this period.</td></tr>
              ) : filtered.map((item) => (
                <tr key={item.id} className="border-b border-border/70">
                  <td className="px-4 py-3"><Link to="/purchase-returns/$id" params={{ id: item.id }} className="font-medium text-primary hover:underline">{item.number}</Link></td>
                  <td className="px-4 py-3">{formatDate(item.date)}</td>
                  <td className="px-4 py-3">{item.supplier.name}</td>
                  <td className="px-4 py-3">{item.purchaseNumber}</td>
                  <td className="px-4 py-3"><StatusBadge status={item.status} as="note" /></td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatINR(invoiceTotals(item).grand)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
