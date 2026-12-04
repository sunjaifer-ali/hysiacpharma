import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatINR, todayISO } from "@/lib/format";
import { invoiceTotals, isIntraState } from "@/lib/gst";
import { relinePurchase, useBillingStore } from "@/lib/store";
import { unitsOnHand } from "@/lib/registers";
import type { Purchase, PurchaseReturn, PurchaseReturnLine, PurchaseReturnReason } from "@/lib/types";
import { toast } from "sonner";

const REASONS: { value: PurchaseReturnReason; label: string }[] = [
  { value: "returned", label: "Returned" },
  { value: "short", label: "Short" },
  { value: "expired", label: "Expired" },
  { value: "damaged", label: "Damaged" },
];

function usedAgainst(returns: PurchaseReturn[], purchaseId: string, lineId: string, exceptId?: string) {
  return returns
    .filter((item) => item.status === "issued" && item.purchaseId === purchaseId && item.id !== exceptId)
    .flatMap((item) => item.lines)
    .filter((line) => line.purchaseLineId === lineId)
    .reduce((acc, line) => ({ qty: acc.qty + line.qty, freeQty: acc.freeQty + line.freeQty }), { qty: 0, freeQty: 0 });
}

export function PurchaseReturnEditor({ purchase, existing }: { purchase: Purchase; existing?: PurchaseReturn }) {
  const navigate = useNavigate();
  const returns = useBillingStore((s) => s.purchaseReturns);
  const products = useBillingStore((s) => s.products);
  const purchases = useBillingStore((s) => s.purchases);
  const invoices = useBillingStore((s) => s.invoices);
  const creditNotes = useBillingStore((s) => s.creditNotes);
  const adjustments = useBillingStore((s) => s.adjustments);
  const save = useBillingStore((s) => s.savePurchaseReturn);
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const [reason, setReason] = useState<PurchaseReturnReason>(existing?.reason ?? "returned");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [roundOff, setRoundOff] = useState(existing?.roundOff ?? 0);
  const [qty, setQty] = useState<Record<string, { qty: number; freeQty: number }>>(() =>
    Object.fromEntries(
      purchase.lines.map((line) => {
        const saved = existing?.lines.find((item) => item.purchaseLineId === line.id);
        return [line.id, { qty: saved?.qty ?? 0, freeQty: saved?.freeQty ?? 0 }];
      }),
    ),
  );

  const lines = useMemo(() => {
    return purchase.lines
      .filter((line) => line.kind !== "insurance")
      .map((line) => {
        const used = usedAgainst(returns, purchase.id, line.id, existing?.id);
        const entered = qty[line.id] ?? { qty: 0, freeQty: 0 };
        const stock = unitsOnHand(products, purchases, invoices, creditNotes, line.productId, undefined, adjustments, returns, existing?.id);
        return {
          source: line,
          used,
          leftQty: Math.max(0, line.qty - used.qty),
          leftFree: Math.max(0, line.freeQty - used.freeQty),
          stock,
          entered,
        };
      });
  }, [adjustments, creditNotes, existing?.id, invoices, products, purchase, purchases, qty, returns]);

  const intra = isIntraState(purchase.supplier.stateCode, purchase.placeOfSupply);
  const draftLines: PurchaseReturnLine[] = lines
    .filter((line) => line.entered.qty > 0 || line.entered.freeQty > 0)
    .map((line) => ({ ...relinePurchase({ ...line.source, qty: line.entered.qty, freeQty: line.entered.freeQty }, intra), purchaseLineId: line.source.id }));
  const totals = invoiceTotals({ lines: draftLines, roundOff });

  function saveAs(as: "draft" | "issued") {
    try {
      const saved = save(
        {
          id: existing?.id ?? crypto.randomUUID(),
          date,
          reason,
          purchaseId: purchase.id,
          purchaseNumber: purchase.number,
          purchaseDate: purchase.date,
          billNo: purchase.billNo,
          supplierId: purchase.supplierId,
          supplier: purchase.supplier,
          company: purchase.company,
          placeOfSupply: purchase.placeOfSupply,
          lines: draftLines,
          roundOff,
          notes,
        },
        as,
      );
      toast.success(as === "issued" ? `Issued ${saved.number}` : "Draft saved");
      void navigate({ to: "/purchase-returns/$id", params: { id: saved.id } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    }
  }

  return (
    <div className="grid gap-5">
      <div className="rounded-2xl bg-card p-4 shadow-[var(--shadow-border)]">
        <p className="text-sm font-medium">{purchase.supplier.name}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Purchase {purchase.number} · Bill {purchase.billNo || "—"} · {formatINR(invoiceTotals(purchase).grand)}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label>Return number</Label>
          <Input value={existing?.number && existing.number !== "DRAFT" ? existing.number : "Assigned on issue"} readOnly />
        </div>
        <div>
          <Label>Return date</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <Label>Reason</Label>
          <Select value={reason} onValueChange={(value) => setReason(value as PurchaseReturnReason)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {REASONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Round off</Label>
          <Input inputMode="decimal" value={roundOff} onChange={(e) => setRoundOff(Number(e.target.value) || 0)} />
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-border)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Item</th>
                <th className="px-4 py-3 font-medium text-right">Bought</th>
                <th className="px-4 py-3 font-medium text-right">Already returned</th>
                <th className="px-4 py-3 font-medium text-right">Left</th>
                <th className="px-4 py-3 font-medium text-right">Stock</th>
                <th className="px-4 py-3 font-medium text-right">Return qty</th>
                <th className="px-4 py-3 font-medium text-right">Free</th>
                <th className="px-4 py-3 font-medium text-right">Taxable</th>
                <th className="px-4 py-3 font-medium text-right">Tax</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.source.id} className="border-b border-border/70">
                  <td className="px-4 py-3">
                    <div className="font-medium">{line.source.name}</div>
                    <div className="text-[11px] text-muted-foreground">Rate {formatINR(line.source.purchaseRate)} · GST {line.source.gstRate}%</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{line.source.qty}{line.source.freeQty ? ` + ${line.source.freeQty}` : ""}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{line.used.qty}{line.used.freeQty ? ` + ${line.used.freeQty}` : ""}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{line.leftQty}{line.leftFree ? ` + ${line.leftFree}` : ""}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{line.stock}</td>
                  <td className="px-4 py-3 text-right"><Input className="ml-auto w-24 text-right" inputMode="decimal" value={line.entered.qty} onChange={(e) => setQty((current) => ({ ...current, [line.source.id]: { ...line.entered, qty: Math.max(0, Math.min(line.leftQty, line.stock, Number(e.target.value) || 0)) } }))} /></td>
                  <td className="px-4 py-3 text-right"><Input className="ml-auto w-24 text-right" inputMode="decimal" value={line.entered.freeQty} onChange={(e) => setQty((current) => ({ ...current, [line.source.id]: { ...line.entered, freeQty: Math.max(0, Math.min(line.leftFree, Math.max(0, line.stock - line.entered.qty), Number(e.target.value) || 0)) } }))} /></td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatINR(draftLines.find((item) => item.purchaseLineId === line.source.id)?.taxable ?? 0)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatINR((draftLines.find((item) => item.purchaseLineId === line.source.id)?.cgst ?? 0) + (draftLines.find((item) => item.purchaseLineId === line.source.id)?.sgst ?? 0) + (draftLines.find((item) => item.purchaseLineId === line.source.id)?.igst ?? 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <Label>Notes</Label>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Taxable {formatINR(totals.taxable)}
          {totals.cgst ? ` · CGST ${formatINR(totals.cgst)} · SGST ${formatINR(totals.sgst)}` : ""}
          {totals.igst ? ` · IGST ${formatINR(totals.igst)}` : ""}
          {totals.roundOff ? ` · Round off ${formatINR(totals.roundOff)}` : ""}
          {" · "}Return total {formatINR(totals.grand)}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => saveAs("draft")}>Save draft</Button>
          <Button onClick={() => saveAs("issued")}>Issue return</Button>
        </div>
      </div>
    </div>
  );
}
