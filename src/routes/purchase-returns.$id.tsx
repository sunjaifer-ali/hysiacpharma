import { createFileRoute, Link, Outlet, useChildMatches, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Printer } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { DeleteVoucherButton } from "@/components/delete-voucher";
import { PurchaseReturnPreview } from "@/components/purchase-return-preview";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/format";
import { invoiceTotals } from "@/lib/gst";
import { purchaseSettlement } from "@/lib/accounts";
import { printPage } from "@/lib/print-page";
import { useBillingStore } from "@/lib/store";
import { toast } from "sonner";

export const Route = createFileRoute("/purchase-returns/$id")({ component: PurchaseReturnRoute });

function PurchaseReturnRoute() {
  const childMatches = useChildMatches();
  if (childMatches.length > 0) return <Outlet />;
  return <PurchaseReturnDetailPage />;
}

function PurchaseReturnDetailPage() {
  const { id } = Route.useParams();
  const note = useBillingStore((s) => s.purchaseReturns.find((item) => item.id === id));
  const purchase = useBillingStore((s) => s.purchases.find((item) => item.id === note?.purchaseId));
  const returns = useBillingStore((s) => s.purchaseReturns);
  const setStatus = useBillingStore((s) => s.setPurchaseReturnStatus);
  const remove = useBillingStore((s) => s.deletePurchaseReturn);
  const navigate = useNavigate();
  if (!note) {
    return (
      <AppShell>
        <p className="text-muted-foreground">Purchase return not found.</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/purchase-returns">Back</Link></Button>
      </AppShell>
    );
  }
  const totals = invoiceTotals(note);
  const settled = purchase ? purchaseSettlement(purchase, returns) : null;
  return (
    <AppShell wide>
      <div className="no-print mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link to="/purchase-returns" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Purchase returns</Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-3xl">{note.number}</h1>
            <StatusBadge status={note.status} as="note" />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{note.supplier.name} · against {note.purchaseNumber} · {formatINR(totals.grand)}</p>
          {settled ? <p className="mt-1 text-sm text-muted-foreground">Supplier still to pay {formatINR(settled.outstanding)}{settled.supplierCredit > 0 ? ` · supplier credit ${formatINR(settled.supplierCredit)}` : ""}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => printPage("portrait")}><Printer className="size-4" />Print</Button>
          {note.status !== "cancelled" ? <Button asChild variant="outline"><Link to="/purchase-returns/$id/edit" params={{ id: note.id }}>Edit</Link></Button> : null}
          {note.status === "issued" ? (
            <DeleteVoucherButton label="Cancel" confirmLabel="Cancel return" buttonVariant="outline" title="Cancel this purchase return?" description="Stock and supplier balance return to the position before this voucher." onConfirm={() => { setStatus(note.id, "cancelled"); toast.success("Purchase return cancelled"); }} />
          ) : null}
          {note.status === "cancelled" ? (
            <DeleteVoucherButton label="Undo cancel" confirmLabel="Restore return" buttonVariant="outline" title="Restore this purchase return?" description="Stock and supplier balance will use this return again." onConfirm={() => { try { setStatus(note.id, "issued"); toast.success("Purchase return restored"); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not restore"); } }} />
          ) : null}
          <DeleteVoucherButton title="Delete this purchase return?" description="The return moves to the recycle bin." onConfirm={() => { remove(note.id); toast.success("Moved to the recycle bin"); void navigate({ to: "/purchase-returns" }); }} />
        </div>
      </div>
      <PurchaseReturnPreview note={note} />
    </AppShell>
  );
}
