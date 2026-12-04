import { HysiacMark } from "@/components/logo";
import { formatDate, formatINR } from "@/lib/format";
import { GST_RATES, inrInWords, invoiceTotals, stateName, taxHeadsForRate } from "@/lib/gst";
import type { PurchaseReturn } from "@/lib/types";
import { cn } from "@/lib/utils";

const REASONS: Record<PurchaseReturn["reason"], string> = {
  returned: "Returned",
  short: "Short supply",
  expired: "Expired",
  damaged: "Damaged",
};

export function PurchaseReturnPreview({ note, className }: { note: PurchaseReturn; className?: string }) {
  const totals = invoiceTotals(note);
  const c = note.company;
  const s = note.supplier;
  const heads = GST_RATES.map((rate) => taxHeadsForRate(note.lines, rate)).filter((head) => head.taxable > 0);
  const isIgst = totals.igst > 0 || note.lines.some((line) => line.igst > 0);

  return (
    <article className={cn("print-sheet bg-paper text-ink shadow-[var(--shadow-lift)] rounded-2xl overflow-hidden", className)}>
      <div className="border-b-2 border-primary px-6 py-5 sm:px-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="text-primary">
              <HysiacMark className="size-11" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-xl leading-tight text-forest sm:text-2xl">{c.legalName}</h1>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-sage">
                {c.addressLine1}
                {c.addressLine2 ? `, ${c.addressLine2}` : ""}, {c.city}, {stateName(c.stateCode)} {c.pincode}
              </p>
              <p className="mt-1 font-mono text-[11px] text-foreground">GSTIN {c.gstin}</p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[10px] uppercase tracking-[0.2em] text-primary">Purchase return</p>
            <p className="mt-1 font-display text-lg leading-none">{note.number || "DRAFT"}</p>
            <p className="mt-1 text-xs text-muted-foreground">{formatDate(note.date)}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 border-b border-border px-6 py-4 text-xs sm:grid-cols-3 sm:px-8">
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Supplier</p>
          <p className="mt-1 font-medium">{s.name}</p>
          <p className="text-muted-foreground">
            {s.addressLine1}
            {s.addressLine2 ? `, ${s.addressLine2}` : ""}
            {s.city ? `, ${s.city}` : ""} {s.pincode}
          </p>
          {s.gstin ? <p className="mt-1 font-mono">GSTIN {s.gstin}</p> : null}
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Original purchase</p>
          <p className="mt-1">{note.purchaseNumber}</p>
          <p>Supplier bill: {note.billNo || "—"}</p>
          <p>Purchase date: {note.purchaseDate ? formatDate(note.purchaseDate) : "—"}</p>
          <p>Place of supply: {stateName(note.placeOfSupply)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Reason</p>
          <p className="mt-1 font-medium">{REASONS[note.reason]}</p>
          <p className="mt-1 text-muted-foreground">{isIgst ? "IGST (inter-state)" : "CGST + SGST (intra-state)"}</p>
        </div>
      </div>

      <div className="px-4 py-3 sm:px-6">
        <div className="space-y-3 sm:hidden">
          {note.lines.map((line, index) => (
            <div key={line.id} className="border-b border-border/70 pb-3">
              <p className="text-[11px] text-muted-foreground">#{index + 1}</p>
              <p className="font-medium">{line.name}</p>
              <p className="text-[11px] text-muted-foreground">
                {line.hsn ? `HSN ${line.hsn}` : ""}
                {line.batch ? ` · B. ${line.batch}` : ""}
              </p>
              <div className="mt-1 grid grid-cols-3 gap-2 text-[11px]">
                <span>Qty {line.qty}{line.freeQty ? ` + ${line.freeQty} free` : ""}</span>
                <span className="text-right">Rate {formatINR(line.purchaseRate, { withSymbol: false })}</span>
                <span className="text-right font-medium">{formatINR(line.taxable + line.cgst + line.sgst + line.igst, { withSymbol: false })}</span>
              </div>
            </div>
          ))}
        </div>
        <table className="hidden w-full text-left text-[11px] sm:table">
          <thead>
            <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
              <th className="py-2 pr-2 font-medium">#</th>
              <th className="py-2 pr-2 font-medium">Particulars</th>
              <th className="py-2 pr-2 font-medium text-right">Qty</th>
              <th className="py-2 pr-2 font-medium text-right">Rate</th>
              <th className="py-2 pr-2 font-medium text-right">GST</th>
              <th className="py-2 font-medium text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {note.lines.map((line, index) => (
              <tr key={line.id} className="border-b border-border/70 align-top">
                <td className="py-2 pr-2 tabular-nums text-muted-foreground">{index + 1}</td>
                <td className="py-2 pr-2">
                  <div className="font-medium">{line.name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {line.hsn ? `HSN ${line.hsn}` : ""}
                    {line.batch ? ` · B. ${line.batch}` : ""}
                    {line.expiry ? ` · Exp ${formatDate(line.expiry)}` : ""}
                  </div>
                </td>
                <td className="py-2 pr-2 text-right tabular-nums">{line.qty}{line.freeQty ? <><br />+ {line.freeQty} free</> : null}</td>
                <td className="py-2 pr-2 text-right tabular-nums">{formatINR(line.purchaseRate, { withSymbol: false })}</td>
                <td className="py-2 pr-2 text-right">{line.gstRate}%<br />{formatINR(line.cgst + line.sgst + line.igst, { withSymbol: false })}</td>
                <td className="py-2 text-right font-medium tabular-nums">{formatINR(line.taxable + line.cgst + line.sgst + line.igst, { withSymbol: false })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 border-t border-border px-6 py-4 sm:grid-cols-2 sm:px-8">
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Amount in words</p>
          <p className="mt-1 text-sm font-medium">{inrInWords(totals.grand)}</p>
          {heads.length > 0 ? (
            <table className="mt-3 w-full max-w-sm text-[11px]">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-1 text-left font-medium">Class</th>
                  <th className="py-1 text-right font-medium">Taxable</th>
                  {isIgst ? <th className="py-1 text-right font-medium">IGST</th> : <><th className="py-1 text-right font-medium">CGST</th><th className="py-1 text-right font-medium">SGST</th></>}
                </tr>
              </thead>
              <tbody>
                {heads.map((head) => (
                  <tr key={head.rate}>
                    <td className="py-0.5">{head.rate}%</td>
                    <td className="py-0.5 text-right tabular-nums">{formatINR(head.taxable, { withSymbol: false })}</td>
                    {isIgst ? <td className="py-0.5 text-right tabular-nums">{formatINR(head.igst, { withSymbol: false })}</td> : <><td className="py-0.5 text-right tabular-nums">{formatINR(head.cgst, { withSymbol: false })}</td><td className="py-0.5 text-right tabular-nums">{formatINR(head.sgst, { withSymbol: false })}</td></>}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
        <div>
          <dl className="space-y-1.5 text-sm">
            <Row label="Taxable value" value={formatINR(totals.taxable)} />
            {totals.cgst > 0 ? <Row label="CGST" value={formatINR(totals.cgst)} /> : null}
            {totals.sgst > 0 ? <Row label="SGST" value={formatINR(totals.sgst)} /> : null}
            {totals.igst > 0 ? <Row label="IGST" value={formatINR(totals.igst)} /> : null}
            {totals.roundOff !== 0 ? <Row label="Round off" value={formatINR(totals.roundOff)} /> : null}
            <div className="flex items-baseline justify-between border-t border-border pt-2 font-medium">
              <dt>Return total</dt>
              <dd className="font-display text-xl tabular-nums text-forest">{formatINR(totals.grand)}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="grid gap-6 border-t border-border px-6 py-5 text-xs sm:grid-cols-2 sm:px-8">
        <div>
          {note.notes ? <p className="text-muted-foreground">Note: {note.notes}</p> : <p className="text-muted-foreground">Goods returned to the supplier.</p>}
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">For {c.tradeName || c.legalName}</p>
          <div className="mt-10 border-t border-border pt-1">Authorised signatory</div>
        </div>
      </div>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
