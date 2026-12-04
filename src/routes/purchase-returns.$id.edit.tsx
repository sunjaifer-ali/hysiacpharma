import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { PurchaseReturnEditor } from "@/components/purchase-return-editor";
import { Button } from "@/components/ui/button";
import { useBillingStore, useHasHydrated } from "@/lib/store";

export const Route = createFileRoute("/purchase-returns/$id/edit")({ component: EditPurchaseReturnPage });

function EditPurchaseReturnPage() {
  const { id } = Route.useParams();
  const hydrated = useHasHydrated();
  const note = useBillingStore((s) => s.purchaseReturns.find((item) => item.id === id));
  const purchase = useBillingStore((s) => s.purchases.find((item) => item.id === note?.purchaseId));
  if (!hydrated) return <AppShell><p className="text-muted-foreground">Opening the return…</p></AppShell>;
  if (!note || !purchase) {
    return <AppShell><p className="text-muted-foreground">Purchase return not found.</p><Button asChild variant="outline" className="mt-4"><Link to="/purchase-returns">Back</Link></Button></AppShell>;
  }
  if (note.status === "cancelled") {
    return <AppShell><p className="text-muted-foreground">This return is cancelled. Undo the cancel before editing.</p><Button asChild variant="outline" className="mt-4"><Link to="/purchase-returns/$id" params={{ id: note.id }}>Back</Link></Button></AppShell>;
  }
  return (
    <AppShell wide>
      <div className="mb-5">
        <h1 className="font-display text-3xl">Edit {note.number}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Saving replaces this return. It is not counted twice.</p>
      </div>
      <PurchaseReturnEditor key={note.id} purchase={purchase} existing={note} />
    </AppShell>
  );
}
