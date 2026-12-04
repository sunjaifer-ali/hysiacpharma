import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { PurchaseReturnEditor } from "@/components/purchase-return-editor";
import { Button } from "@/components/ui/button";
import { useBillingStore } from "@/lib/store";

type NewSearch = { purchaseId?: string };

export const Route = createFileRoute("/purchase-returns/new")({
  validateSearch: (search: Record<string, unknown>): NewSearch => ({
    purchaseId: typeof search.purchaseId === "string" ? search.purchaseId : undefined,
  }),
  component: NewPurchaseReturnPage,
});

function NewPurchaseReturnPage() {
  const { purchaseId } = Route.useSearch();
  const purchase = useBillingStore((s) => s.purchases.find((item) => item.id === purchaseId));
  if (!purchase || purchase.status !== "posted") {
    return (
      <AppShell>
        <p className="text-muted-foreground">Open a posted purchase and choose Return to supplier.</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/purchases">Back to purchases</Link></Button>
      </AppShell>
    );
  }
  return (
    <AppShell wide>
      <div className="mb-5">
        <h1 className="font-display text-3xl">Return to supplier</h1>
        <p className="mt-1 text-sm text-muted-foreground">The original purchase stays unchanged. Only issued returns change stock and supplier balance.</p>
      </div>
      <PurchaseReturnEditor purchase={purchase} />
    </AppShell>
  );
}
