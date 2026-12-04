import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { todayISO } from "./format";
import { inferYearId } from "./financial-year";
import { calcLine, formatInvoiceNumber, invoiceTotals, isIntraState, isValidGstin, round2 } from "./gst";
import { normalizeProduct, priceListForChannel } from "./pricing";
import { invoiceNetDue, remainingReturnable } from "./returns";
import { unitsOnHand } from "./registers";
import { isInsuranceLine } from "./insurance";
import { applyPurchaseLots, assignItemFamilies, familyOf, sameLot, asLot } from "./lots";
import {
  DEFAULT_COMPANY,
} from "./seed";
import type {
  CompanyProfile,
  CreditNote,
  CreditNoteDraft,
  CreditNoteStatus,
  Expense,
  BankDeposit,
  Employee,
  SalaryPay,
  Invoice,
  InvoiceDraft,
  InvoiceLine,
  InvoiceStatus,
  LedgerPayment,
  OpeningDue,
  Party,
  PaymentMode,
  Product,
  Purchase,
  PurchaseDraft,
  PurchaseOrder,
  PurchaseOrderDraft,
  PurchaseOrderStatus,
  PurchaseReturn,
  PurchaseReturnDraft,
  PurchaseReturnStatus,
  PurchaseStatus,
  Quote,
  QuoteDraft,
  RecycleEntry,
  StockAdjustment,
  TradeChannel,
} from "./types";

type BillingState = {
  company: CompanyProfile;
  products: Product[];
  parties: Party[];
  invoices: Invoice[];
  purchases: Purchase[];
  purchaseOrders: PurchaseOrder[];
  purchaseReturns: PurchaseReturn[];
  quotes: Quote[];
  creditNotes: CreditNote[];
  payments: LedgerPayment[];
  adjustments: StockAdjustment[];
  openingDues: OpeningDue[];
  expenses: Expense[];
  deposits: BankDeposit[];
  employees: Employee[];
  salaryPays: SalaryPay[];
  bin: RecycleEntry[];
  updateCompany: (patch: Partial<CompanyProfile>) => void;
  upsertProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;
  upsertParty: (party: Party) => void;
  deleteParty: (id: string) => void;
  saveInvoice: (draft: InvoiceDraft, as: "draft" | "issued") => Invoice;
  setInvoiceStatus: (id: string, status: InvoiceStatus) => void;
  recordPayment: (id: string, amount: number, meta?: { date?: string; mode?: LedgerPayment["mode"]; reference?: string }) => LedgerPayment | undefined;
  recordPurchasePayment: (id: string, amount: number, meta?: { date?: string; mode?: LedgerPayment["mode"]; reference?: string }) => LedgerPayment | undefined;
  recordOrderAdvance: (id: string, amount: number, meta?: { date?: string; mode?: LedgerPayment["mode"]; reference?: string }) => LedgerPayment | undefined;
  applyOrderAdvance: (purchaseId: string) => number;
  deletePayment: (id: string) => void;
  savePurchase: (draft: PurchaseDraft, as: "draft" | "posted") => Purchase;
  setPurchaseStatus: (id: string, status: PurchaseStatus) => void;
  savePurchaseReturn: (draft: PurchaseReturnDraft, as: "draft" | "issued") => PurchaseReturn;
  setPurchaseReturnStatus: (id: string, status: PurchaseReturnStatus) => void;
  deletePurchaseReturn: (id: string) => void;
  savePurchaseOrder: (draft: PurchaseOrderDraft, as: "draft" | "sent") => PurchaseOrder;
  setPurchaseOrderStatus: (id: string, status: PurchaseOrderStatus) => void;
  deletePurchaseOrder: (id: string) => void;
  saveQuote: (draft: QuoteDraft, as: "draft" | "sent") => Quote;
  markQuoteOrdered: (id: string, invoiceId: string) => void;
  deleteQuote: (id: string) => void;
  saveCreditNote: (draft: CreditNoteDraft, as: "draft" | "issued") => CreditNote;
  setCreditNoteStatus: (id: string, status: CreditNoteStatus) => void;
  deleteInvoice: (id: string) => void;
  deletePurchase: (id: string) => void;
  setOpeningStock: (productId: string, qty: number, date: string) => void;
  saveAdjustment: (input: { productId: string; qty: number; date: string; reason: StockAdjustment["reason"]; note: string }) => StockAdjustment;
  deleteAdjustment: (id: string) => void;
  saveOpeningDue: (input: { partyId: string; kind: OpeningDue["kind"]; date: string; amount: number }) => OpeningDue;
  settleOpeningDue: (id: string, amount: number, meta?: { date?: string; mode?: LedgerPayment["mode"]; reference?: string }) => LedgerPayment | undefined;
  deleteOpeningDue: (id: string) => void;
  saveExpense: (input: { id?: string; date: string; category: Expense["category"]; amount: number; mode: PaymentMode; note: string }) => Expense;
  deleteExpense: (id: string) => void;
  saveDeposit: (input: { id?: string; date: string; amount: number; source: BankDeposit["source"]; note: string }) => BankDeposit;
  deleteDeposit: (id: string) => void;
  saveEmployee: (input: { id?: string; name: string; designation: string; pan: string; phone: string; monthlySalary: number; joinedOn: string; active: boolean; note: string }) => Employee;
  deleteEmployee: (id: string) => void;
  recordSalary: (input: { employeeId: string; date: string; amount: number; mode: PaymentMode; note: string }) => SalaryPay;
  updatePayment: (id: string, patch: { date?: string; mode?: PaymentMode; reference?: string; amount?: number }) => void;
  restoreBin: (id: string) => void;
  purgeBin: (id: string) => void;
  emptyBin: () => void;
  resetDemo: () => void;
  replaceAll: (data: {
    company: CompanyProfile;
    products: Product[];
    parties: Party[];
    invoices: Invoice[];
    purchases: Purchase[];
    purchaseOrders: PurchaseOrder[];
    purchaseReturns?: PurchaseReturn[];
    quotes?: Quote[];
    creditNotes: CreditNote[];
    payments?: LedgerPayment[];
    adjustments?: StockAdjustment[];
    openingDues?: OpeningDue[];
    expenses?: Expense[];
    deposits?: BankDeposit[];
    employees?: Employee[];
    salaryPays?: SalaryPay[];
    bin?: RecycleEntry[];
  }) => void;
};

function companySnap(c: CompanyProfile) {
  return {
    legalName: c.legalName,
    tradeName: c.tradeName,
    gstin: c.gstin,
    cin: c.cin,
    drugLicense: c.drugLicense,
    drugLicenseValidUpto: c.drugLicenseValidUpto,
    addressLine1: c.addressLine1,
    addressLine2: c.addressLine2,
    city: c.city,
    stateCode: c.stateCode,
    pincode: c.pincode,
    phone: c.phone,
    email: c.email,
    bankName: c.bankName,
    bankAccount: c.bankAccount,
    bankIfsc: c.bankIfsc,
    bankBranch: c.bankBranch,
    signatory: c.signatory,
  };
}

function partySnap(p: Party) {
  return {
    name: p.name,
    kind: p.kind,
    channel: p.channel,
    gstin: p.gstin,
    drugLicense: p.drugLicense ?? "",
    addressLine1: p.addressLine1,
    addressLine2: p.addressLine2,
    city: p.city,
    stateCode: p.stateCode,
    pincode: p.pincode,
    phone: p.phone,
  };
}

export function reline(line: InvoiceLine, intra: boolean): InvoiceLine {
  const tax = calcLine({
    qty: line.qty,
    rate: line.rate,
    discount: line.discount,
    gstRate: line.gstRate,
    intraState: intra,
  });
  return { ...line, ...tax };
}

export function relinePurchase(line: Purchase["lines"][number], intra: boolean) {
  const tax = calcLine({
    qty: line.qty,
    rate: line.purchaseRate,
    discount: line.discount ?? 0,
    gstRate: line.gstRate,
    intraState: intra,
  });
  return { ...line, ...tax };
}

function cleanItemName(name: string): string {
  return name.replace(/\s*\(\s*\)\s*/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeParty(raw: Party): Party {
  const gstin = (raw.gstin ?? "").trim().toUpperCase();
  const kind = gstin && isValidGstin(gstin) && raw.kind === "unregistered" ? "registered" : raw.kind;
  const channel: TradeChannel =
    raw.channel ?? (kind === "unregistered" ? "walkin" : "retailer");
  return {
    ...raw,
    gstin,
    kind,
    channel,
    drugLicense: raw.drugLicense ?? "",
    isCustomer: raw.isCustomer ?? true,
    isSupplier: raw.isSupplier ?? false,
  };
}

function overlaySeller(c: Invoice["company"]): Invoice["company"] {
  const oldBank = c.bankName === "Federal Bank" || c.bankAccount === "18990100012345" || !c.bankAccount;
  return {
    ...c,
    phone: c.phone === "9965080431" || !c.phone ? DEFAULT_COMPANY.phone : c.phone,
    bankName: oldBank ? DEFAULT_COMPANY.bankName : c.bankName,
    bankAccount: oldBank ? DEFAULT_COMPANY.bankAccount : c.bankAccount,
    bankIfsc: oldBank ? DEFAULT_COMPANY.bankIfsc : c.bankIfsc,
    bankBranch: oldBank ? DEFAULT_COMPANY.bankBranch : c.bankBranch || DEFAULT_COMPANY.bankBranch,
  };
}

function normalizeInvoice(inv: Invoice): Invoice {
  const channel = inv.party?.channel ?? "retailer";
  return {
    ...inv,
    billKind: inv.billKind ?? "credit",
    salesman: inv.salesman ?? "",
    poNumber: inv.poNumber ?? "",
    transport: inv.transport ?? "",
    ewayBill: inv.ewayBill ?? "",
    transportCharges: inv.transportCharges ?? 0,
    otherCharges: inv.otherCharges ?? 0,
    creditApplied: inv.creditApplied ?? 0,
    priceList: inv.priceList ?? priceListForChannel(channel),
    party: {
      ...inv.party,
      channel,
      gstin: (inv.party?.gstin ?? "").trim().toUpperCase(),
      kind:
        inv.party?.gstin && isValidGstin(inv.party.gstin) && inv.party.kind === "unregistered"
          ? "registered"
          : inv.party.kind,
      drugLicense: inv.party?.drugLicense ?? "",
    },
    company: overlaySeller(inv.company),
    lines: inv.lines.map((l) => ({
      ...l,
      name: cleanItemName(l.name),
      manufacturer: (l.manufacturer ?? "").trim(),
      pts: l.pts ?? l.rate,
      ptr: l.ptr ?? l.rate,
      ptsPercent: l.ptsPercent ?? 0,
      ptrPercent: l.ptrPercent ?? 0,
      priceList: l.priceList ?? inv.priceList ?? "pts",
    })),
  };
}

function normalizePurchaseLine(l: Purchase["lines"][number]): Purchase["lines"][number] {
  return {
    ...l,
    manufacturer: (l.manufacturer ?? "").trim(),
    name: cleanItemName(l.name),
    mfgDate: l.mfgDate ?? "",
    discount: l.discount ?? 0,
  };
}

function normalizePurchase(p: Purchase): Purchase {
  return {
    ...p,
    challanNo: p.challanNo ?? p.billNo ?? "",
    lrNumber: p.lrNumber ?? "",
    lrDate: p.lrDate ?? "",
    transport: p.transport ?? "",
    ewayBill: p.ewayBill ?? "",
    cases: p.cases ?? 0,
    paidAmount: p.paidAmount ?? 0,
    supplier: {
      ...p.supplier,
      gstin: (p.supplier?.gstin ?? "").trim().toUpperCase(),
      kind:
        p.supplier?.gstin && isValidGstin(p.supplier.gstin) && p.supplier.kind === "unregistered"
          ? "registered"
          : p.supplier.kind,
      drugLicense: p.supplier?.drugLicense ?? "",
    },
    lines: p.lines.map((l) => {
      const n = normalizePurchaseLine(l);
      if (p.id === "pur-3" && l.productId === "p-ferrobest" && n.qty < 800) {
        return { ...n, qty: 900 };
      }
      return n;
    }),
  };
}

function normalizePurchaseOrder(order: PurchaseOrder): PurchaseOrder {
  return {
    ...order,
    neededBy: order.neededBy ?? "",
    notes: order.notes ?? "",
    status: order.status ?? "draft",
    advancePaid: Number(order.advancePaid) || 0,
    supplier: { ...order.supplier, drugLicense: order.supplier?.drugLicense ?? "" },
    lines: (order.lines ?? []).map((line) => ({
      ...line,
      pack: line.pack ?? "",
      unit: line.unit || "Strip",
      manufacturer: line.manufacturer ?? "",
      qty: Number(line.qty) || 0,
      note: line.note ?? "",
    })),
  };
}

function composeDrugLicense(c: { drugLicense20?: string; drugLicense21?: string; drugLicense?: string }) {
  const parts = [c.drugLicense20, c.drugLicense21].map((s) => s?.trim()).filter(Boolean) as string[];
  if (parts.length) return parts.join(", ");
  return c.drugLicense?.trim() ?? "";
}

function normalizeCompany(c: CompanyProfile): CompanyProfile {
  const oldSeed = !c.drugLicense20 && !c.drugLicense21 && (c.drugLicense ?? "").includes("KL-MLP-15118");
  let drugLicense20 = c.drugLicense20 ?? "";
  let drugLicense21 = c.drugLicense21 ?? "";
  if (oldSeed || (!drugLicense20 && !drugLicense21 && !c.drugLicense)) {
    drugLicense20 = DEFAULT_COMPANY.drugLicense20;
    drugLicense21 = DEFAULT_COMPANY.drugLicense21;
  } else if (!drugLicense20 && !drugLicense21 && c.drugLicense) {
    const [a, b] = c.drugLicense.split(",").map((s) => s.trim());
    drugLicense20 = a ?? "";
    drugLicense21 = b ?? "";
  }
  const oldBank = c.bankName === "Federal Bank" || c.bankAccount === "18990100012345" || !c.bankAccount;
  return {
    ...c,
    purchasePrefix: c.purchasePrefix ?? "HY/PUR/2627/",
    nextPurchaseNumber: c.nextPurchaseNumber ?? 1,
    purchaseOrderPrefix: c.purchaseOrderPrefix ?? "HY/PO/2627/",
    nextPurchaseOrderNumber: c.nextPurchaseOrderNumber ?? 1,
    returnPrefix: c.returnPrefix ?? "HY/RET/2627/",
    nextReturnNumber: c.nextReturnNumber ?? 1,
    creditNotePrefix: c.creditNotePrefix ?? "HY/CN/2627/",
    nextCreditNoteNumber: c.nextCreditNoteNumber ?? 1,
    purchaseReturnPrefix: c.purchaseReturnPrefix ?? "HY/PR/2627/",
    nextPurchaseReturnNumber: c.nextPurchaseReturnNumber ?? 1,
    quotePrefix: c.quotePrefix ?? "HY/QT/2627/",
    nextQuoteNumber: c.nextQuoteNumber ?? 1,
    receiptPrefix: c.receiptPrefix ?? "HY/RC/2627/",
    nextReceiptNumber: c.nextReceiptNumber ?? 1,
    paymentVoucherPrefix: c.paymentVoucherPrefix ?? "HY/PV/2627/",
    nextPaymentVoucherNumber: c.nextPaymentVoucherNumber ?? 1,
    bankOpening: Number.isFinite(Number(c.bankOpening)) ? Number(c.bankOpening) : 15400,
    bankOpeningDate: c.bankOpeningDate || "2026-11-12",
    cashOpening: Number.isFinite(Number(c.cashOpening)) ? Number(c.cashOpening) : 0,
    gstOpening: Number.isFinite(Number(c.gstOpening)) ? Number(c.gstOpening) : 0,
    financialYear: c.financialYear && /^\d{4}-\d{2}$/.test(c.financialYear) ? c.financialYear : inferYearId(c),
    salesman: c.salesman ?? "DIRECT",
    drugLicense20,
    drugLicense21,
    drugLicenseValidUpto: c.drugLicenseValidUpto || DEFAULT_COMPANY.drugLicenseValidUpto,
    drugLicense: composeDrugLicense({ drugLicense20, drugLicense21, drugLicense: c.drugLicense }),
    phone: c.phone === "9965080431" || !c.phone ? DEFAULT_COMPANY.phone : c.phone,
    bankName: oldBank ? DEFAULT_COMPANY.bankName : c.bankName,
    bankAccount: oldBank ? DEFAULT_COMPANY.bankAccount : c.bankAccount,
    bankIfsc: oldBank ? DEFAULT_COMPANY.bankIfsc : c.bankIfsc,
    bankBranch: oldBank ? DEFAULT_COMPANY.bankBranch : c.bankBranch || DEFAULT_COMPANY.bankBranch,
  };
}

type Persisted = Partial<BillingState> & {
  company?: CompanyProfile;
  products?: Product[];
  parties?: Party[];
  invoices?: Invoice[];
  purchases?: Purchase[];
  purchaseOrders?: PurchaseOrder[];
  purchaseReturns?: PurchaseReturn[];
  quotes?: Quote[];
  creditNotes?: CreditNote[];
  payments?: LedgerPayment[];
  adjustments?: StockAdjustment[];
  openingDues?: OpeningDue[];
  expenses?: Expense[];
  bin?: RecycleEntry[];
};

export function normalizeBooks(data: Persisted): {
  company: CompanyProfile;
  products: Product[];
  parties: Party[];
  invoices: Invoice[];
  purchases: Purchase[];
  purchaseOrders: PurchaseOrder[];
  purchaseReturns: PurchaseReturn[];
  quotes: Quote[];
  creditNotes: CreditNote[];
  payments: LedgerPayment[];
  adjustments: StockAdjustment[];
  openingDues: OpeningDue[];
  expenses: Expense[];
  deposits: BankDeposit[];
  employees: Employee[];
  salaryPays: SalaryPay[];
  bin: RecycleEntry[];
} {
  const invoices = (data.invoices ?? []).map(normalizeInvoice);
  const parties = (data.parties ?? []).map(normalizeParty);
  const products = assignItemFamilies((data.products ?? []).map(normalizeProduct)).map((product) => ({
    ...product,
    name: cleanItemName(product.name),
    genericName: product.genericName.trim(),
    manufacturer: product.manufacturer.trim(),
  }));
  const purchases = (Array.isArray(data.purchases) ? data.purchases : []).map(normalizePurchase);
  const purchaseOrders = (Array.isArray(data.purchaseOrders) ? data.purchaseOrders : []).map(normalizePurchaseOrder);
  const company = normalizeCompany(data.company ?? DEFAULT_COMPANY);
  const maxPur = purchases.reduce((n, p) => {
    const m = Number((p.number ?? "").split("/").pop());
    return Number.isFinite(m) ? Math.max(n, m) : n;
  }, 0);
  if (maxPur >= company.nextPurchaseNumber) {
    company.nextPurchaseNumber = maxPur + 1;
  }
  const maxPo = purchaseOrders.reduce((n, p) => {
    const m = Number((p.number ?? "").split("/").pop());
    return Number.isFinite(m) ? Math.max(n, m) : n;
  }, 0);
  if (maxPo >= company.nextPurchaseOrderNumber) {
    company.nextPurchaseOrderNumber = maxPo + 1;
  }
  const maxInv = invoices.reduce((n, i) => {
    const m = Number((i.number ?? "").split("/").pop());
    return Number.isFinite(m) ? Math.max(n, m) : n;
  }, 0);
  if (maxInv >= company.nextNumber) {
    company.nextNumber = maxInv + 1;
  }
  const quotes = (Array.isArray(data.quotes) ? data.quotes : []).map((q) => ({
    ...q,
    reference: q.reference ?? "",
    attention: q.attention ?? "",
    offerNote: q.offerNote ?? "",
    notes: q.notes ?? "",
  }));
  const maxQt = quotes.reduce((n, q) => {
    const m = Number((q.number ?? "").split("/").pop());
    return Number.isFinite(m) ? Math.max(n, m) : n;
  }, 0);
  if (maxQt >= (company.nextQuoteNumber ?? 1)) company.nextQuoteNumber = maxQt + 1;
  const purchaseReturns = (Array.isArray(data.purchaseReturns) ? data.purchaseReturns : []).map((item) => ({
    ...item,
    reason: item.reason ?? "returned",
    billNo: item.billNo ?? "",
    notes: item.notes ?? "",
    lines: item.lines ?? [],
  }));
  const maxPr = purchaseReturns.reduce((n, item) => {
    const m = Number((item.number ?? "").split("/").pop());
    return Number.isFinite(m) ? Math.max(n, m) : n;
  }, 0);
  if (maxPr >= (company.nextPurchaseReturnNumber ?? 1)) company.nextPurchaseReturnNumber = maxPr + 1;
  const numbered = assignPaymentNumbers(Array.isArray(data.payments) ? data.payments : [], company);
  return {
    company: numbered.company,
    products,
    parties,
    invoices,
    purchases,
    purchaseOrders,
    purchaseReturns,
    quotes,
    creditNotes: Array.isArray(data.creditNotes)
      ? data.creditNotes.map((n) => ({ ...n, company: overlaySeller(n.company) }))
      : [],
    payments: numbered.payments,
    adjustments: Array.isArray(data.adjustments) ? data.adjustments : [],
    openingDues: Array.isArray(data.openingDues) ? data.openingDues : [],
    expenses: Array.isArray(data.expenses) ? data.expenses : [],
    deposits: Array.isArray(data.deposits) ? data.deposits : [],
    employees: Array.isArray(data.employees) ? data.employees : [],
    salaryPays: Array.isArray(data.salaryPays) ? data.salaryPays : [],
    bin: Array.isArray(data.bin) ? data.bin : [],
  };
}

function assignPaymentNumbers(rows: LedgerPayment[], company: CompanyProfile): { payments: LedgerPayment[]; company: CompanyProfile } {
  let receiptSeq = company.nextReceiptNumber ?? 1;
  let paymentSeq = company.nextPaymentVoucherNumber ?? 1;
  const receiptPrefix = company.receiptPrefix ?? "HY/RC/2627/";
  const paymentPrefix = company.paymentVoucherPrefix ?? "HY/PV/2627/";
  const payments = [...rows]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((row) => {
      if (row.number) {
        const n = Number(String(row.number).split("/").pop());
        if (Number.isFinite(n)) {
          if (row.kind === "receipt") receiptSeq = Math.max(receiptSeq, n + 1);
          else paymentSeq = Math.max(paymentSeq, n + 1);
        }
        return row;
      }
      if (row.kind === "receipt") return { ...row, number: formatInvoiceNumber(receiptPrefix, receiptSeq++) };
      return { ...row, number: formatInvoiceNumber(paymentPrefix, paymentSeq++) };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    payments,
    company: {
      ...company,
      receiptPrefix,
      paymentVoucherPrefix: paymentPrefix,
      nextReceiptNumber: receiptSeq,
      nextPaymentVoucherNumber: paymentSeq,
    },
  };
}

type BinDraft = {
  [K in RecycleEntry["kind"]]: Omit<Extract<RecycleEntry, { kind: K }>, "id" | "deletedAt">;
}[RecycleEntry["kind"]];

function returnedAgainstPurchase(
  returns: PurchaseReturn[],
  purchaseId: string,
  purchaseLineId: string,
  exceptId?: string,
) {
  return returns
    .filter((item) => item.status === "issued" && item.purchaseId === purchaseId && item.id !== exceptId)
    .flatMap((item) => item.lines)
    .filter((line) => line.purchaseLineId === purchaseLineId)
    .reduce((acc, line) => ({ qty: acc.qty + line.qty, freeQty: acc.freeQty + line.freeQty }), { qty: 0, freeQty: 0 });
}

function binItem(entry: BinDraft): RecycleEntry {
  return { ...entry, id: crypto.randomUUID(), deletedAt: new Date().toISOString() } as RecycleEntry;
}

export const useBillingStore = create<BillingState>()(
  persist(
    (set, get) => ({
      company: DEFAULT_COMPANY,
      products: [],
      parties: [],
      invoices: [],
      purchases: [],
      purchaseOrders: [],
      purchaseReturns: [],
      quotes: [],
      creditNotes: [],
      payments: [],
      adjustments: [],
      openingDues: [],
      expenses: [],
      deposits: [],
      employees: [],
      salaryPays: [],
      bin: [],
      updateCompany: (patch) => set({ company: normalizeCompany({ ...get().company, ...patch }) }),
      upsertProduct: (product) => {
        const saved = normalizeProduct(product);
        const others = get().products.filter((p) => p.id !== saved.id);
        const family = familyOf(others, saved);
        if (family.length) saved.itemId = family[0]!.itemId || family[0]!.id;
        const clash = family.find((p) => sameLot(asLot(p), asLot(saved)));
        if (clash) {
          throw new Error(
            `${saved.name} already has this lot (batch ${clash.batch || "—"}, MRP ${clash.mrp.toFixed(2)}). Open a new batch if MRP or details changed.`,
          );
        }
        set({
          products: get().products.some((p) => p.id === saved.id)
            ? get().products.map((p) => (p.id === saved.id ? saved : p))
            : [saved, ...get().products],
        });
      },
      deleteProduct: (id) => {
        const product = get().products.find((p) => p.id === id);
        if (!product) return;
        set({
          products: get().products.filter((p) => p.id !== id),
          bin: [binItem({ kind: "product", title: product.name, subtitle: product.batch || product.pack, product }), ...get().bin],
        });
      },
      upsertParty: (party) =>
        set({
          parties: get().parties.some((p) => p.id === party.id)
            ? get().parties.map((p) => (p.id === party.id ? normalizeParty(party) : p))
            : [normalizeParty(party), ...get().parties],
        }),
      deleteParty: (id) => {
        const party = get().parties.find((p) => p.id === id);
        if (!party) return;
        set({
          parties: get().parties.filter((p) => p.id !== id),
          bin: [binItem({ kind: "party", title: party.name, subtitle: party.gstin || party.city, party }), ...get().bin],
        });
      },
      saveInvoice: (draft, as) => {
        const state = get();
        const party = state.parties.find((p) => p.id === draft.partyId);
        if (!party) throw new Error("Select a customer before saving.");
        const existing = draft.id ? state.invoices.find((i) => i.id === draft.id) : undefined;
        if (existing?.status === "cancelled") {
          throw new Error("A cancelled invoice cannot be edited. Undo the cancel first.");
        }
        const issuing = as === "issued";
        let number = existing?.number ?? "";
        let nextNumber = state.company.nextNumber;
        if (issuing && (!existing || existing.status === "draft" || number === "DRAFT")) {
          number = formatInvoiceNumber(state.company.invoicePrefix, nextNumber);
          nextNumber += 1;
        }
        const intra = isIntraState(state.company.stateCode, draft.placeOfSupply || party.stateCode);
        const lines = draft.lines.map((l) => reline(l, intra));
        if (issuing) {
          const need = new Map<string, { name: string; qty: number }>();
          for (const l of lines) {
            const key = l.productId;
            if (!key) continue;
            const cur = need.get(key) ?? { name: l.name, qty: 0 };
            cur.qty += l.qty + l.freeQty;
            need.set(key, cur);
          }
          for (const [productId, v] of need) {
            const have = unitsOnHand(
              state.products,
              state.purchases,
              state.invoices,
              state.creditNotes,
              productId,
              existing?.id,
              state.adjustments,
              state.purchaseReturns,
            );
            const already = existing
              ? existing.lines.filter((l) => l.productId === productId).reduce((s, l) => s + l.qty + l.freeQty, 0)
              : 0;
            const allowed = Math.max(have, already);
            if (v.qty > allowed + 0.0001) {
              throw new Error(`${v.name}: only ${allowed} in stock (this bill needs ${v.qty}).`);
            }
          }
        }
        const paid = existing?.paidAmount ?? 0;
        const credited = state.creditNotes
          .filter((n) => n.status === "issued" && n.invoiceId === (existing?.id ?? draft.id))
          .reduce((s, n) => s + invoiceTotals(n).grand, 0);
        const net = invoiceTotals({
          lines,
          roundOff: draft.roundOff,
          transportCharges: draft.transportCharges,
          otherCharges: draft.otherCharges,
          creditApplied: draft.creditApplied,
        }).grand - credited;
        let status: InvoiceStatus = "draft";
        if (issuing) {
          if (paid <= 0.009) status = "issued";
          else if (paid >= net - 0.009) status = "paid";
          else status = "partial";
        }
        const now = new Date().toISOString();
        const invoice: Invoice = {
          id: existing?.id ?? draft.id ?? crypto.randomUUID(),
          number: number || "DRAFT",
          date: draft.date || todayISO(),
          status,
          billKind: draft.billKind ?? (party.channel === "walkin" ? "cash" : "credit"),
          salesman: draft.salesman ?? state.company.salesman,
          poNumber: draft.poNumber ?? "",
          transport: draft.transport ?? "",
          ewayBill: draft.ewayBill ?? "",
          partyId: party.id,
          party: partySnap(party),
          company: companySnap(state.company),
          placeOfSupply: draft.placeOfSupply || party.stateCode,
          reverseCharge: draft.reverseCharge,
          priceList: draft.priceList ?? priceListForChannel(party.channel),
          lines,
          transportCharges: draft.transportCharges ?? 0,
          otherCharges: draft.otherCharges ?? 0,
          creditApplied: draft.creditApplied ?? 0,
          roundOff: draft.roundOff,
          notes: draft.notes,
          paidAmount: existing?.paidAmount ?? 0,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        const invoices = existing
          ? state.invoices.map((i) => (i.id === invoice.id ? invoice : i))
          : [invoice, ...state.invoices];
        set({ invoices, company: { ...state.company, nextNumber } });
        return invoice;
      },
      setInvoiceStatus: (id, status) =>
        set({
          invoices: get().invoices.map((i) => {
            if (i.id !== id) return i;
            const paidAmount = status === "paid" ? invoiceTotals(i).grand : i.paidAmount;
            return { ...i, status, paidAmount, updatedAt: new Date().toISOString() };
          }),
        }),
      recordPayment: (id, amount, meta) => {
        const state = get();
        const invoice = state.invoices.find((i) => i.id === id);
        if (!invoice || invoice.status === "draft" || invoice.status === "cancelled") return;
        const due = invoiceNetDue(invoice, state.creditNotes);
        const add = round2(Math.min(Math.max(0, amount), due));
        if (add <= 0) return;
        const paid = round2(invoice.paidAmount + add);
        const net = invoiceTotals(invoice).grand - state.creditNotes.filter((n) => n.status === "issued" && n.invoiceId === id).reduce((s, n) => s + invoiceTotals(n).grand, 0);
        const status: InvoiceStatus = paid >= net - 0.009 ? "paid" : "partial";
        const seq = state.company.nextReceiptNumber ?? 1;
        const prefix = state.company.receiptPrefix ?? "HY/RC/2627/";
        const entry: LedgerPayment = {
          id: crypto.randomUUID(),
          number: formatInvoiceNumber(prefix, seq),
          kind: "receipt",
          date: meta?.date || todayISO(),
          partyId: invoice.partyId,
          partyName: invoice.party.name,
          voucherId: invoice.id,
          voucherNumber: invoice.number,
          amount: add,
          mode: meta?.mode || "bank",
          reference: meta?.reference?.trim() || "",
          createdAt: new Date().toISOString(),
        };
        set({
          invoices: state.invoices.map((i) => (i.id === id ? { ...i, paidAmount: paid, status, updatedAt: entry.createdAt } : i)),
          payments: [entry, ...state.payments],
          company: { ...state.company, receiptPrefix: prefix, nextReceiptNumber: seq + 1 },
        });
        return entry;
      },
      recordPurchasePayment: (id, amount, meta) => {
        const state = get();
        const purchase = state.purchases.find((p) => p.id === id);
        if (!purchase || purchase.status !== "posted") return;
        const due = round2(Math.max(0, invoiceTotals(purchase).grand - (purchase.paidAmount || 0)));
        const add = round2(Math.min(Math.max(0, amount), due));
        if (add <= 0) return;
        const paid = round2((purchase.paidAmount || 0) + add);
        const seq = state.company.nextPaymentVoucherNumber ?? 1;
        const prefix = state.company.paymentVoucherPrefix ?? "HY/PV/2627/";
        const entry: LedgerPayment = {
          id: crypto.randomUUID(),
          number: formatInvoiceNumber(prefix, seq),
          kind: "payment",
          date: meta?.date || todayISO(),
          partyId: purchase.supplierId,
          partyName: purchase.supplier.name,
          voucherId: purchase.id,
          voucherNumber: purchase.billNo || purchase.number,
          amount: add,
          mode: meta?.mode || "bank",
          reference: meta?.reference?.trim() || "",
          createdAt: new Date().toISOString(),
        };
        set({
          purchases: state.purchases.map((p) => (p.id === id ? { ...p, paidAmount: paid, updatedAt: entry.createdAt } : p)),
          payments: [entry, ...state.payments],
          company: { ...state.company, paymentVoucherPrefix: prefix, nextPaymentVoucherNumber: seq + 1 },
        });
        return entry;
      },
      deletePayment: (id) => {
        const state = get();
        const entry = state.payments.find((p) => p.id === id);
        if (!entry) return;
        if (entry.kind === "receipt") {
          set({
            payments: state.payments.filter((p) => p.id !== id),
            invoices: state.invoices.map((i) => {
              if (i.id !== entry.voucherId) return i;
              const paid = round2(Math.max(0, i.paidAmount - entry.amount));
              const credited = state.creditNotes.filter((n) => n.status === "issued" && n.invoiceId === i.id).reduce((s, n) => s + invoiceTotals(n).grand, 0);
              const net = invoiceTotals(i).grand - credited;
              let status: InvoiceStatus = i.status;
              if (i.status !== "cancelled" && i.status !== "draft") {
                status = paid >= net - 0.009 ? "paid" : paid > 0 ? "partial" : "issued";
              }
              return { ...i, paidAmount: paid, status, updatedAt: new Date().toISOString() };
            }),
            bin: [binItem({ kind: "payment", title: entry.number || "Receipt", subtitle: entry.partyName, payment: entry }), ...state.bin],
            openingDues: state.openingDues.map((d) =>
              d.id === entry.voucherId ? { ...d, paidAmount: round2(Math.max(0, (d.paidAmount || 0) - entry.amount)) } : d,
            ),
          });
          return;
        }
        set({
          payments: state.payments.filter((p) => p.id !== id),
          purchases: state.purchases.map((p) =>
            p.id === entry.voucherId
              ? { ...p, paidAmount: round2(Math.max(0, (p.paidAmount || 0) - entry.amount)), updatedAt: new Date().toISOString() }
              : p,
          ),
          bin: [binItem({ kind: "payment", title: entry.number || "Payment", subtitle: entry.partyName, payment: entry }), ...state.bin],
          openingDues: state.openingDues.map((d) =>
            d.id === entry.voucherId ? { ...d, paidAmount: round2(Math.max(0, (d.paidAmount || 0) - entry.amount)) } : d,
          ),
          purchaseOrders: state.purchaseOrders.map((order) =>
            order.id === entry.voucherId
              ? { ...order, advancePaid: round2(Math.max(0, (order.advancePaid || 0) - entry.amount)), updatedAt: new Date().toISOString() }
              : order,
          ),
        });
      },
      updatePayment: (id, patch) => {
        const state = get();
        const entry = state.payments.find((item) => item.id === id);
        if (!entry) return;
        const nextAmount = patch.amount == null ? entry.amount : round2(Math.max(0, patch.amount));
        const diff = round2(nextAmount - entry.amount);
        const next = {
          ...entry,
          date: patch.date || entry.date,
          mode: patch.mode || entry.mode,
          reference: patch.reference == null ? entry.reference : patch.reference.trim(),
          amount: nextAmount,
        };
        set({
          payments: state.payments.map((item) => (item.id === id ? next : item)),
          invoices: state.invoices.map((item) => (item.id === entry.voucherId && entry.kind === "receipt" ? { ...item, paidAmount: round2(Math.max(0, item.paidAmount + diff)) } : item)),
          purchases: state.purchases.map((item) => (item.id === entry.voucherId && entry.kind === "payment" ? { ...item, paidAmount: round2(Math.max(0, (item.paidAmount || 0) + diff)) } : item)),
          purchaseOrders: state.purchaseOrders.map((item) => (item.id === entry.voucherId && entry.kind === "payment" ? { ...item, advancePaid: round2(Math.max(0, (item.advancePaid || 0) + diff)) } : item)),
          openingDues: state.openingDues.map((item) => (item.id === entry.voucherId ? { ...item, paidAmount: round2(Math.max(0, (item.paidAmount || 0) + diff)) } : item)),
        });
      },
      savePurchase: (draft, as) => {
        const state = get();
        const supplier = state.parties.find((p) => p.id === draft.supplierId);
        if (!supplier) throw new Error("Select a supplier before saving.");
        const existing = draft.id ? state.purchases.find((i) => i.id === draft.id) : undefined;
        const posting = as === "posted";
        let number = existing?.number ?? "";
        let nextPurchaseNumber = state.company.nextPurchaseNumber;
        if (posting && (!existing || existing.status === "draft" || number === "DRAFT")) {
          number = formatInvoiceNumber(state.company.purchasePrefix, nextPurchaseNumber);
          nextPurchaseNumber += 1;
        }
        const intra = isIntraState(supplier.stateCode, draft.placeOfSupply || state.company.stateCode);
        const relined = draft.lines.map((l) => relinePurchase(l, intra));
        const now = new Date().toISOString();
        let products = state.products;
        let lines = relined;
        if (posting) {
          const resolved = applyPurchaseLots(products, relined);
          products = resolved.products;
          lines = resolved.lines;
        }
        if (existing) {
          for (const item of state.purchaseReturns.filter((row) => row.status === "issued" && row.purchaseId === existing.id)) {
            for (const returned of item.lines) {
              const next = lines.find((line) => line.id === returned.purchaseLineId);
              if (!next || returned.qty - next.qty > 0.0001 || returned.freeQty - next.freeQty > 0.0001) {
                throw new Error(`Cannot reduce ${returned.name} below the quantity already returned. Cancel that purchase return first.`);
              }
            }
          }
        }
        const purchase: Purchase = {
          id: existing?.id ?? draft.id ?? crypto.randomUUID(),
          number: number || "DRAFT",
          date: draft.date || todayISO(),
          status: posting ? "posted" : "draft",
          supplierId: supplier.id,
          supplier: partySnap(supplier),
          company: companySnap(state.company),
          placeOfSupply: draft.placeOfSupply || state.company.stateCode,
          billNo: draft.billNo,
          billDate: draft.billDate,
          challanNo: draft.challanNo ?? draft.billNo ?? "",
          lrNumber: draft.lrNumber ?? "",
          lrDate: draft.lrDate ?? "",
          transport: draft.transport ?? "",
          ewayBill: draft.ewayBill ?? "",
          cases: draft.cases ?? 0,
          lines,
          roundOff: draft.roundOff,
          notes: draft.notes,
          paidAmount: existing?.paidAmount ?? draft.paidAmount ?? 0,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        const purchases = existing
          ? state.purchases.map((i) => (i.id === purchase.id ? purchase : i))
          : [purchase, ...state.purchases];
        set({ purchases, products, company: { ...state.company, nextPurchaseNumber } });
        return purchase;
      },
      setPurchaseStatus: (id, status) => {
        const state = get();
        if (status === "cancelled" && state.purchaseReturns.some((item) => item.status === "issued" && item.purchaseId === id)) {
          throw new Error("Cancel the issued purchase returns against this bill before cancelling the purchase.");
        }
        set({
          purchases: state.purchases.map((p) =>
            p.id === id ? { ...p, status, updatedAt: new Date().toISOString() } : p,
          ),
        });
      },
      savePurchaseReturn: (draft, as) => {
        const state = get();
        const purchase = state.purchases.find((item) => item.id === draft.purchaseId);
        if (!purchase || purchase.status !== "posted") throw new Error("Select a posted purchase to return against.");
        const existing = draft.id ? state.purchaseReturns.find((item) => item.id === draft.id) : undefined;
        if (existing?.status === "cancelled") throw new Error("A cancelled purchase return cannot be edited. Undo the cancel first.");
        const issuing = as === "issued";
        let number = existing?.number ?? "";
        let nextPurchaseReturnNumber = state.company.nextPurchaseReturnNumber ?? 1;
        if (issuing && (!existing || existing.status === "draft" || number === "DRAFT")) {
          number = formatInvoiceNumber(state.company.purchaseReturnPrefix ?? "HY/PR/2627/", nextPurchaseReturnNumber);
          nextPurchaseReturnNumber += 1;
        }
        const filled = draft.lines.filter((line) => line.qty > 0 || line.freeQty > 0);
        if (filled.length === 0) throw new Error("Enter a return quantity on at least one item.");
        const intra = isIntraState(purchase.supplier.stateCode, draft.placeOfSupply || state.company.stateCode);
        const lines = filled.map((line) => {
          const source = purchase.lines.find((item) => item.id === line.purchaseLineId);
          if (!source || isInsuranceLine(source)) throw new Error(`${line.name || "Item"} is not on this purchase.`);
          const used = returnedAgainstPurchase(state.purchaseReturns, purchase.id, source.id, existing?.id);
          if (line.qty - (source.qty - used.qty) > 0.0001 || line.freeQty - (source.freeQty - used.freeQty) > 0.0001) {
            throw new Error(`Return qty for ${source.name} exceeds the quantity still on this purchase.`);
          }
          return { ...relinePurchase({ ...source, qty: line.qty, freeQty: line.freeQty }, intra), purchaseLineId: source.id };
        });
        if (issuing) {
          const need = new Map<string, { name: string; qty: number }>();
          for (const line of lines) {
            if (!line.productId) continue;
            const cur = need.get(line.productId) ?? { name: line.name, qty: 0 };
            cur.qty += line.qty + line.freeQty;
            need.set(line.productId, cur);
          }
          for (const [productId, value] of need) {
            const have = unitsOnHand(
              state.products,
              state.purchases,
              state.invoices,
              state.creditNotes,
              productId,
              undefined,
              state.adjustments,
              state.purchaseReturns,
              existing?.id,
            );
            if (value.qty > have + 0.0001) throw new Error(`${value.name}: only ${have} in stock (this return needs ${value.qty}).`);
          }
        }
        const now = new Date().toISOString();
        const entry: PurchaseReturn = {
          id: existing?.id ?? draft.id ?? crypto.randomUUID(),
          number: number || "DRAFT",
          date: draft.date || todayISO(),
          status: issuing ? "issued" : "draft",
          reason: draft.reason || "returned",
          purchaseId: purchase.id,
          purchaseNumber: purchase.number,
          purchaseDate: purchase.date,
          billNo: purchase.billNo,
          supplierId: purchase.supplierId,
          supplier: purchase.supplier,
          company: companySnap(state.company),
          placeOfSupply: draft.placeOfSupply || purchase.placeOfSupply,
          lines,
          roundOff: draft.roundOff,
          notes: draft.notes,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        set({
          purchaseReturns: existing
            ? state.purchaseReturns.map((item) => (item.id === entry.id ? entry : item))
            : [entry, ...state.purchaseReturns],
          company: { ...state.company, nextPurchaseReturnNumber },
        });
        return entry;
      },
      setPurchaseReturnStatus: (id, status) => {
        const state = get();
        const current = state.purchaseReturns.find((item) => item.id === id);
        if (!current || current.status === status) return;
        if (status === "issued") {
          const purchase = state.purchases.find((item) => item.id === current.purchaseId);
          if (!purchase || purchase.status !== "posted") throw new Error("The original purchase is not posted. Restore it before undoing this return.");
          const need = new Map<string, { name: string; qty: number }>();
          for (const line of current.lines) {
            if (!line.productId) continue;
            const cur = need.get(line.productId) ?? { name: line.name, qty: 0 };
            cur.qty += line.qty + line.freeQty;
            need.set(line.productId, cur);
          }
          for (const [productId, value] of need) {
            const have = unitsOnHand(
              state.products,
              state.purchases,
              state.invoices,
              state.creditNotes,
              productId,
              undefined,
              state.adjustments,
              state.purchaseReturns,
              current.id,
            );
            if (value.qty > have + 0.0001) throw new Error(`${value.name}: only ${have} in stock.`);
          }
        }
        set({
          purchaseReturns: state.purchaseReturns.map((item) =>
            item.id === id ? { ...item, status, updatedAt: new Date().toISOString() } : item,
          ),
        });
      },
      deletePurchaseReturn: (id) => {
        const state = get();
        const entry = state.purchaseReturns.find((item) => item.id === id);
        if (!entry) return;
        set({
          purchaseReturns: state.purchaseReturns.filter((item) => item.id !== id),
          bin: [binItem({ kind: "purchase_return", title: entry.number, subtitle: entry.supplier.name, purchaseReturn: entry }), ...state.bin],
        });
      },
      savePurchaseOrder: (draft, as) => {
        const state = get();
        const supplier = state.parties.find((p) => p.id === draft.supplierId);
        if (!supplier) throw new Error("Select a supplier before saving.");
        const lines = draft.lines.filter((l) => l.name.trim() && l.qty > 0);
        if (lines.length === 0) throw new Error("Add at least one product and quantity.");
        const existing = draft.id ? state.purchaseOrders.find((o) => o.id === draft.id) : undefined;
        let number = existing?.number ?? "";
        let nextPurchaseOrderNumber = state.company.nextPurchaseOrderNumber;
        const sending = as === "sent";
        if (sending && (!number || number === "DRAFT")) {
          number = formatInvoiceNumber(state.company.purchaseOrderPrefix, nextPurchaseOrderNumber);
          nextPurchaseOrderNumber += 1;
        }
        const keepStatus = existing?.status === "sent" || existing?.status === "closed" ? existing.status : "draft";
        const now = new Date().toISOString();
        const order: PurchaseOrder = {
          id: existing?.id ?? crypto.randomUUID(),
          number: number || "DRAFT",
          date: draft.date || todayISO(),
          status: sending ? "sent" : keepStatus,
          supplierId: supplier.id,
          supplier: partySnap(supplier),
          company: companySnap(state.company),
          neededBy: draft.neededBy ?? "",
          notes: draft.notes ?? "",
          lines,
          advancePaid: existing?.advancePaid ?? 0,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        const purchaseOrders = existing
          ? state.purchaseOrders.map((o) => (o.id === order.id ? order : o))
          : [order, ...state.purchaseOrders];
        set({
          purchaseOrders,
          company: { ...state.company, nextPurchaseOrderNumber },
        });
        return order;
      },
      recordOrderAdvance: (id, amount, meta) => {
        const state = get();
        const order = state.purchaseOrders.find((item) => item.id === id);
        if (!order || order.status === "cancelled") return;
        const add = round2(Math.max(0, amount));
        if (add <= 0) return;
        const seq = state.company.nextPaymentVoucherNumber ?? 1;
        const prefix = state.company.paymentVoucherPrefix ?? "HY/PV/2627/";
        const entry: LedgerPayment = {
          id: crypto.randomUUID(),
          number: formatInvoiceNumber(prefix, seq),
          kind: "payment",
          date: meta?.date || todayISO(),
          partyId: order.supplierId,
          partyName: order.supplier.name,
          voucherId: order.id,
          voucherNumber: order.number,
          amount: add,
          mode: meta?.mode || "bank",
          reference: meta?.reference?.trim() || "Advance",
          createdAt: new Date().toISOString(),
        };
        set({
          purchaseOrders: state.purchaseOrders.map((item) =>
            item.id === id ? { ...item, advancePaid: round2((item.advancePaid || 0) + add), updatedAt: entry.createdAt } : item,
          ),
          payments: [entry, ...state.payments],
          company: { ...state.company, paymentVoucherPrefix: prefix, nextPaymentVoucherNumber: seq + 1 },
        });
        return entry;
      },
      applyOrderAdvance: (purchaseId) => {
        const state = get();
        const purchase = state.purchases.find((item) => item.id === purchaseId);
        if (!purchase || purchase.status !== "posted") return 0;
        let due = round2(Math.max(0, invoiceTotals(purchase).grand - (purchase.paidAmount || 0)));
        if (due <= 0.009) return 0;
        const orderIds = new Set(
          state.purchaseOrders.filter((order) => order.supplierId === purchase.supplierId && (order.advancePaid || 0) > 0.009).map((order) => order.id),
        );
        const advances = state.payments
          .filter((payment) => payment.kind === "payment" && orderIds.has(payment.voucherId))
          .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
        if (advances.length === 0) return 0;
        let applied = 0;
        let payments = [...state.payments];
        const used = new Map<string, number>();
        for (const payment of advances) {
          if (due <= 0.009) break;
          const take = round2(Math.min(payment.amount, due));
          if (take <= 0) continue;
          applied = round2(applied + take);
          due = round2(due - take);
          used.set(payment.voucherId, round2((used.get(payment.voucherId) || 0) + take));
          if (take >= payment.amount - 0.009) {
            payments = payments.map((item) =>
              item.id === payment.id
                ? { ...item, voucherId: purchase.id, voucherNumber: purchase.billNo || purchase.number, reference: item.reference || "Advance" }
                : item,
            );
          } else {
            payments = payments.map((item) => (item.id === payment.id ? { ...item, amount: round2(item.amount - take) } : item));
            payments = [
              {
                ...payment,
                id: crypto.randomUUID(),
                amount: take,
                voucherId: purchase.id,
                voucherNumber: purchase.billNo || purchase.number,
                reference: payment.reference || "Advance",
                createdAt: new Date().toISOString(),
              },
              ...payments,
            ];
          }
        }
        if (applied <= 0) return 0;
        set({
          payments,
          purchases: state.purchases.map((item) =>
            item.id === purchase.id ? { ...item, paidAmount: round2((item.paidAmount || 0) + applied), updatedAt: new Date().toISOString() } : item,
          ),
          purchaseOrders: state.purchaseOrders.map((order) =>
            used.has(order.id)
              ? { ...order, advancePaid: round2(Math.max(0, (order.advancePaid || 0) - (used.get(order.id) || 0))), updatedAt: new Date().toISOString() }
              : order,
          ),
        });
        return applied;
      },
      setPurchaseOrderStatus: (id, status) =>
        set({
          purchaseOrders: get().purchaseOrders.map((o) => {
            if (o.id !== id) return o;
            const now = new Date().toISOString();
            if (status === "cancelled" && o.status !== "cancelled") {
              return { ...o, status, statusBeforeCancel: o.status, updatedAt: now };
            }
            return { ...o, status, updatedAt: now };
          }),
        }),
      deletePurchaseOrder: (id) => {
        const state = get();
        const order = state.purchaseOrders.find((o) => o.id === id);
        if (!order) return;
        const payments = state.payments.filter((payment) => payment.voucherId === id);
        set({
          purchaseOrders: state.purchaseOrders.filter((o) => o.id !== id),
          payments: state.payments.filter((payment) => payment.voucherId !== id),
          bin: [binItem({ kind: "order", title: order.number, subtitle: order.supplier.name, order, payments }), ...state.bin],
        });
      },
      saveQuote: (draft, as) => {
        const state = get();
        const party = state.parties.find((p) => p.id === draft.partyId);
        if (!party) throw new Error("Select a customer before saving.");
        const lines = draft.lines.filter((l) => l.name.trim() && l.qty > 0);
        if (lines.length === 0) throw new Error("Add at least one product.");
        const existing = draft.id ? state.quotes.find((q) => q.id === draft.id) : undefined;
        let number = existing?.number ?? "";
        let nextQuoteNumber = state.company.nextQuoteNumber ?? 1;
        const sending = as === "sent";
        if (sending && (!number || number === "DRAFT")) {
          number = formatInvoiceNumber(state.company.quotePrefix ?? "HY/QT/2627/", nextQuoteNumber);
          nextQuoteNumber += 1;
        }
        const now = new Date().toISOString();
        const quote: Quote = {
          id: existing?.id ?? draft.id ?? crypto.randomUUID(),
          number: number || "DRAFT",
          date: draft.date || todayISO(),
          validUntil: draft.validUntil || draft.date || todayISO(),
          status: existing?.status === "ordered" ? "ordered" : sending ? "sent" : existing?.status === "sent" ? "sent" : "draft",
          partyId: party.id,
          party: partySnap(party),
          company: companySnap(state.company),
          placeOfSupply: draft.placeOfSupply || party.stateCode,
          priceList: draft.priceList,
          reference: draft.reference?.trim() ?? "",
          attention: draft.attention?.trim() ?? "",
          lines,
          offerNote: draft.offerNote ?? "",
          notes: draft.notes ?? "",
          invoiceId: existing?.invoiceId,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        const quotes = existing ? state.quotes.map((q) => (q.id === quote.id ? quote : q)) : [quote, ...state.quotes];
        set({ quotes, company: { ...state.company, quotePrefix: state.company.quotePrefix ?? "HY/QT/2627/", nextQuoteNumber } });
        return quote;
      },
      markQuoteOrdered: (id, invoiceId) =>
        set({
          quotes: get().quotes.map((q) =>
            q.id === id ? { ...q, status: "ordered", invoiceId, updatedAt: new Date().toISOString() } : q,
          ),
        }),
      deleteQuote: (id) => {
        const quote = get().quotes.find((q) => q.id === id);
        if (!quote) return;
        set({
          quotes: get().quotes.filter((q) => q.id !== id),
          bin: [binItem({ kind: "quote", title: quote.number, subtitle: quote.party.name, quote }), ...get().bin],
        });
      },
      saveCreditNote: (draft, as) => {
        const state = get();
        const isReturn = draft.kind === "sales_return";
        const invoice = draft.invoiceId ? state.invoices.find((i) => i.id === draft.invoiceId) : undefined;
        if (isReturn && (!invoice || invoice.status === "draft" || invoice.status === "cancelled")) {
          throw new Error("Select an issued invoice to return against.");
        }
        const party =
          state.parties.find((p) => p.id === draft.partyId) ??
          (invoice ? state.parties.find((p) => p.id === invoice.partyId) : undefined);
        if (!party && !draft.party?.name) throw new Error("Select a customer.");
        const existing = draft.id ? state.creditNotes.find((n) => n.id === draft.id) : undefined;
        const issuing = as === "issued";
        let number = existing?.number ?? "";
        let nextReturnNumber = state.company.nextReturnNumber;
        let nextCreditNoteNumber = state.company.nextCreditNoteNumber;
        if (issuing && (!existing || existing.status === "draft" || number === "DRAFT")) {
          if (isReturn) {
            number = formatInvoiceNumber(state.company.returnPrefix, nextReturnNumber);
            nextReturnNumber += 1;
          } else {
            number = formatInvoiceNumber(state.company.creditNotePrefix, nextCreditNoteNumber);
            nextCreditNoteNumber += 1;
          }
        }
        const place = draft.placeOfSupply || invoice?.placeOfSupply || party?.stateCode || state.company.stateCode;
        const intra = isIntraState(state.company.stateCode, place);
        const filled = draft.lines.filter((l) => l.qty > 0 || l.freeQty > 0 || l.rate > 0 || l.taxable > 0);
        if (filled.length === 0) {
          throw new Error(isReturn ? "Enter a return quantity on at least one item." : "Enter the credit amount.");
        }
        if (isReturn && invoice) {
          for (const line of filled) {
            if (!line.invoiceLineId) continue;
            const cap = remainingReturnable(invoice, state.creditNotes, line.invoiceLineId, existing?.id);
            if (line.qty - cap.qty > 0.0001 || line.freeQty - cap.freeQty > 0.0001) {
              throw new Error(`Return qty for ${line.name} exceeds billed quantity.`);
            }
          }
        }
        const lines = filled.map((l) => ({ ...reline(l, intra), invoiceLineId: l.invoiceLineId || "" }));
        const now = new Date().toISOString();
        const note: CreditNote = {
          id: existing?.id ?? draft.id ?? crypto.randomUUID(),
          number: number || "DRAFT",
          date: draft.date || todayISO(),
          status: issuing ? "issued" : "draft",
          kind: draft.kind,
          reason: draft.reason,
          invoiceId: invoice?.id ?? draft.invoiceId ?? "",
          invoiceNumber: invoice?.number ?? draft.invoiceNumber ?? "",
          invoiceDate: invoice?.date ?? draft.invoiceDate ?? "",
          partyId: party?.id ?? draft.partyId,
          party: party ? partySnap(party) : draft.party,
          company: companySnap(state.company),
          placeOfSupply: place,
          priceList: draft.priceList ?? invoice?.priceList ?? "ptr",
          lines,
          roundOff: draft.roundOff,
          notes: draft.notes,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        const creditNotes = existing
          ? state.creditNotes.map((n) => (n.id === note.id ? note : n))
          : [note, ...state.creditNotes];
        set({
          creditNotes,
          company: { ...state.company, nextReturnNumber, nextCreditNoteNumber },
        });
        return note;
      },
      setCreditNoteStatus: (id, status) =>
        set({
          creditNotes: get().creditNotes.map((n) =>
            n.id === id ? { ...n, status, updatedAt: new Date().toISOString() } : n,
          ),
        }),
      deleteInvoice: (id) => {
        const state = get();
        const invoice = state.invoices.find((i) => i.id === id);
        if (!invoice) return;
        const creditNotes = state.creditNotes.filter((n) => n.invoiceId === id);
        const payments = state.payments.filter((p) => p.kind === "receipt" && p.voucherId === id);
        set({
          invoices: state.invoices.filter((i) => i.id !== id),
          creditNotes: state.creditNotes.filter((n) => n.invoiceId !== id),
          payments: state.payments.filter((p) => !(p.kind === "receipt" && p.voucherId === id)),
          bin: [binItem({ kind: "invoice", title: invoice.number, subtitle: invoice.party.name, invoice, creditNotes, payments }), ...state.bin],
        });
      },
      deletePurchase: (id) => {
        const state = get();
        const purchase = state.purchases.find((p) => p.id === id);
        if (!purchase) return;
        if (state.purchaseReturns.some((item) => item.status === "issued" && item.purchaseId === id)) {
          throw new Error("Cancel the issued purchase returns against this bill before deleting the purchase.");
        }
        const payments = state.payments.filter((p) => p.kind === "payment" && p.voucherId === id);
        set({
          purchases: state.purchases.filter((p) => p.id !== id),
          payments: state.payments.filter((p) => !(p.kind === "payment" && p.voucherId === id)),
          bin: [binItem({ kind: "purchase", title: purchase.billNo || purchase.number, subtitle: purchase.supplier.name, purchase, payments }), ...state.bin],
        });
      },
      setOpeningStock: (productId, qty, date) => {
        const product = get().products.find((p) => p.id === productId);
        if (!product) return;
        get().upsertProduct({ ...product, openingQty: round2(Math.max(0, qty)), openingDate: date || todayISO() });
      },
      saveAdjustment: (input) => {
        const state = get();
        const product = state.products.find((p) => p.id === input.productId);
        if (!product) throw new Error("Select a product.");
        const qty = round2(Math.max(0, input.qty));
        if (qty <= 0) throw new Error("Enter the quantity to remove.");
        const have = unitsOnHand(state.products, state.purchases, state.invoices, state.creditNotes, product.id, undefined, state.adjustments, state.purchaseReturns);
        if (qty > have + 0.0001) throw new Error(`Only ${have} in stock.`);
        const entry: StockAdjustment = {
          id: crypto.randomUUID(),
          date: input.date || todayISO(),
          productId: product.id,
          name: product.name,
          qty,
          reason: input.reason,
          note: input.note.trim(),
          createdAt: new Date().toISOString(),
        };
        set({ adjustments: [entry, ...state.adjustments] });
        return entry;
      },
      deleteAdjustment: (id) => {
        const entry = get().adjustments.find((a) => a.id === id);
        if (!entry) return;
        set({
          adjustments: get().adjustments.filter((a) => a.id !== id),
          bin: [binItem({ kind: "adjustment", title: entry.name, subtitle: entry.reason, adjustment: entry }), ...get().bin],
        });
      },
      saveOpeningDue: (input) => {
        const state = get();
        const party = state.parties.find((p) => p.id === input.partyId);
        if (!party) throw new Error("Select a party.");
        const amount = round2(Math.max(0, input.amount));
        if (amount <= 0) throw new Error("Enter the opening amount.");
        const entry: OpeningDue = {
          id: crypto.randomUUID(),
          partyId: party.id,
          partyName: party.name,
          kind: input.kind,
          date: input.date || todayISO(),
          amount,
          paidAmount: 0,
        };
        set({ openingDues: [entry, ...state.openingDues] });
        return entry;
      },
      settleOpeningDue: (id, amount, meta) => {
        const state = get();
        const item = state.openingDues.find((d) => d.id === id);
        if (!item) return;
        const due = round2(Math.max(0, item.amount - (item.paidAmount || 0)));
        const add = round2(Math.min(Math.max(0, amount), due));
        if (add <= 0) return;
        const receipt = item.kind === "customer";
        const seq = receipt ? (state.company.nextReceiptNumber ?? 1) : (state.company.nextPaymentVoucherNumber ?? 1);
        const prefix = receipt ? (state.company.receiptPrefix ?? "HY/RC/2627/") : (state.company.paymentVoucherPrefix ?? "HY/PV/2627/");
        const entry: LedgerPayment = {
          id: crypto.randomUUID(),
          number: formatInvoiceNumber(prefix, seq),
          kind: receipt ? "receipt" : "payment",
          date: meta?.date || todayISO(),
          partyId: item.partyId,
          partyName: item.partyName,
          voucherId: item.id,
          voucherNumber: "Opening",
          amount: add,
          mode: meta?.mode || "bank",
          reference: meta?.reference?.trim() || "",
          createdAt: new Date().toISOString(),
        };
        set({
          openingDues: state.openingDues.map((d) => (d.id === id ? { ...d, paidAmount: round2((d.paidAmount || 0) + add) } : d)),
          payments: [entry, ...state.payments],
          company: receipt
            ? { ...state.company, receiptPrefix: prefix, nextReceiptNumber: seq + 1 }
            : { ...state.company, paymentVoucherPrefix: prefix, nextPaymentVoucherNumber: seq + 1 },
        });
        return entry;
      },
      deleteOpeningDue: (id) => {
        const state = get();
        const item = state.openingDues.find((d) => d.id === id);
        if (!item) return;
        const payments = state.payments.filter((p) => p.voucherId === id);
        set({
          openingDues: state.openingDues.filter((d) => d.id !== id),
          payments: state.payments.filter((p) => p.voucherId !== id),
          bin: [binItem({ kind: "opening", title: item.partyName, subtitle: item.kind, opening: item, payments }), ...state.bin],
        });
      },
      saveExpense: (input) => {
        const amount = round2(Math.max(0, input.amount));
        if (amount <= 0) throw new Error("Enter the amount.");
        const state = get();
        const existing = input.id ? state.expenses.find((item) => item.id === input.id) : undefined;
        const entry: Expense = {
          id: existing?.id ?? crypto.randomUUID(),
          date: input.date || todayISO(),
          category: input.category,
          amount,
          mode: input.mode || "bank",
          note: input.note.trim(),
          createdAt: existing?.createdAt ?? new Date().toISOString(),
        };
        set({ expenses: existing ? state.expenses.map((item) => (item.id === entry.id ? entry : item)) : [entry, ...state.expenses] });
        return entry;
      },
      deleteExpense: (id) => {
        const entry = get().expenses.find((item) => item.id === id);
        if (!entry) return;
        set({
          expenses: get().expenses.filter((item) => item.id !== id),
          bin: [binItem({ kind: "expense", title: entry.note || entry.category, subtitle: entry.date, expense: entry }), ...get().bin],
        });
      },
      saveDeposit: (input) => {
        const amount = round2(Math.max(0, input.amount));
        if (amount <= 0) throw new Error("Enter the amount.");
        const state = get();
        const existing = input.id ? state.deposits.find((item) => item.id === input.id) : undefined;
        const entry: BankDeposit = {
          id: existing?.id ?? crypto.randomUUID(),
          date: input.date || todayISO(),
          amount,
          source: input.source || "own",
          note: input.note.trim(),
          createdAt: existing?.createdAt ?? new Date().toISOString(),
        };
        set({ deposits: existing ? state.deposits.map((item) => (item.id === entry.id ? entry : item)) : [entry, ...state.deposits] });
        return entry;
      },
      deleteDeposit: (id) => {
        const entry = get().deposits.find((item) => item.id === id);
        if (!entry) return;
        set({
          deposits: get().deposits.filter((item) => item.id !== id),
          bin: [binItem({ kind: "deposit", title: entry.note || "Bank deposit", subtitle: entry.date, deposit: entry }), ...get().bin],
        });
      },
      saveEmployee: (input) => {
        const name = input.name.trim();
        if (!name) throw new Error("Enter the employee name.");
        const state = get();
        const existing = input.id ? state.employees.find((item) => item.id === input.id) : undefined;
        const entry: Employee = {
          id: existing?.id ?? crypto.randomUUID(),
          name,
          designation: input.designation.trim(),
          pan: input.pan.trim().toUpperCase(),
          phone: input.phone.trim(),
          monthlySalary: round2(Math.max(0, input.monthlySalary || 0)),
          joinedOn: input.joinedOn || todayISO(),
          active: input.active,
          note: input.note.trim(),
          createdAt: existing?.createdAt ?? new Date().toISOString(),
        };
        set({ employees: existing ? state.employees.map((item) => (item.id === entry.id ? entry : item)) : [entry, ...state.employees] });
        return entry;
      },
      deleteEmployee: (id) => {
        set({ employees: get().employees.filter((item) => item.id !== id) });
      },
      recordSalary: (input) => {
        const state = get();
        const employee = state.employees.find((item) => item.id === input.employeeId);
        if (!employee) throw new Error("Select an employee.");
        const amount = round2(Math.max(0, input.amount));
        if (amount <= 0) throw new Error("Enter the salary amount.");
        const pay: SalaryPay = {
          id: crypto.randomUUID(),
          employeeId: employee.id,
          employeeName: employee.name,
          date: input.date || todayISO(),
          amount,
          mode: input.mode || "bank",
          note: input.note.trim(),
          createdAt: new Date().toISOString(),
        };
        const expense: Expense = {
          id: crypto.randomUUID(),
          date: pay.date,
          category: "salary",
          amount,
          mode: pay.mode,
          note: `Salary · ${employee.name}${pay.note ? ` · ${pay.note}` : ""}`,
          createdAt: pay.createdAt,
        };
        set({ salaryPays: [pay, ...state.salaryPays], expenses: [expense, ...state.expenses] });
        return pay;
      },
      restoreBin: (id) => {
        const state = get();
        const entry = state.bin.find((item) => item.id === id);
        if (!entry) return;
        const bin = state.bin.filter((item) => item.id !== id);
        if (entry.kind === "invoice") {
          set({
            bin,
            invoices: [entry.invoice, ...state.invoices.filter((i) => i.id !== entry.invoice.id)],
            creditNotes: [...entry.creditNotes, ...state.creditNotes.filter((n) => !entry.creditNotes.some((c) => c.id === n.id))],
            payments: [...entry.payments, ...state.payments.filter((p) => !entry.payments.some((saved) => saved.id === p.id))],
          });
          return;
        }
        if (entry.kind === "purchase") {
          set({
            bin,
            purchases: [entry.purchase, ...state.purchases.filter((p) => p.id !== entry.purchase.id)],
            payments: [...entry.payments, ...state.payments.filter((p) => !entry.payments.some((saved) => saved.id === p.id))],
          });
          return;
        }
        if (entry.kind === "order") {
          set({
            bin,
            purchaseOrders: [entry.order, ...state.purchaseOrders.filter((o) => o.id !== entry.order.id)],
            payments: [...(entry.payments ?? []), ...state.payments.filter((p) => !(entry.payments ?? []).some((saved) => saved.id === p.id))],
          });
          return;
        }
        if (entry.kind === "quote") {
          set({ bin, quotes: [entry.quote, ...state.quotes.filter((q) => q.id !== entry.quote.id)] });
          return;
        }
        if (entry.kind === "product") {
          set({ bin, products: [entry.product, ...state.products.filter((p) => p.id !== entry.product.id)] });
          return;
        }
        if (entry.kind === "party") {
          set({ bin, parties: [entry.party, ...state.parties.filter((p) => p.id !== entry.party.id)] });
          return;
        }
        if (entry.kind === "adjustment") {
          set({ bin, adjustments: [entry.adjustment, ...state.adjustments.filter((a) => a.id !== entry.adjustment.id)] });
          return;
        }
        if (entry.kind === "opening") {
          set({
            bin,
            openingDues: [entry.opening, ...state.openingDues.filter((d) => d.id !== entry.opening.id)],
            payments: [...entry.payments, ...state.payments.filter((p) => !entry.payments.some((saved) => saved.id === p.id))],
          });
          return;
        }
        if (entry.kind === "expense") {
          set({ bin, expenses: [entry.expense, ...state.expenses.filter((item) => item.id !== entry.expense.id)] });
          return;
        }
        if (entry.kind === "deposit") {
          set({ bin, deposits: [entry.deposit, ...state.deposits.filter((item) => item.id !== entry.deposit.id)] });
          return;
        }
        if (entry.kind === "purchase_return") {
          set({
            bin,
            purchaseReturns: [entry.purchaseReturn, ...state.purchaseReturns.filter((item) => item.id !== entry.purchaseReturn.id)],
          });
          return;
        }
        const pay = entry.payment;
        set({
          bin,
          payments: [pay, ...state.payments.filter((p) => p.id !== pay.id)],
          invoices:
            pay.kind === "receipt"
              ? state.invoices.map((i) => {
                  if (i.id !== pay.voucherId) return i;
                  const paid = round2(i.paidAmount + pay.amount);
                  const credited = state.creditNotes
                    .filter((n) => n.status === "issued" && n.invoiceId === i.id)
                    .reduce((s, n) => s + invoiceTotals(n).grand, 0);
                  const net = invoiceTotals(i).grand - credited;
                  const status: InvoiceStatus =
                    i.status === "cancelled" || i.status === "draft" ? i.status : paid >= net - 0.009 ? "paid" : "partial";
                  return { ...i, paidAmount: paid, status, updatedAt: new Date().toISOString() };
                })
              : state.invoices,
          purchases:
            pay.kind === "payment"
              ? state.purchases.map((p) =>
                  p.id === pay.voucherId
                    ? { ...p, paidAmount: round2((p.paidAmount || 0) + pay.amount), updatedAt: new Date().toISOString() }
                    : p,
                )
              : state.purchases,
          openingDues: state.openingDues.map((d) =>
            d.id === pay.voucherId ? { ...d, paidAmount: round2((d.paidAmount || 0) + pay.amount) } : d,
          ),
          purchaseOrders: state.purchaseOrders.map((order) =>
            order.id === pay.voucherId
              ? { ...order, advancePaid: round2((order.advancePaid || 0) + pay.amount), updatedAt: new Date().toISOString() }
              : order,
          ),
        });
      },
      purgeBin: (id) => set({ bin: get().bin.filter((item) => item.id !== id) }),
      emptyBin: () => set({ bin: [] }),
      resetDemo: () => {
        const company = get().company;
        set({
          company: {
            ...company,
            nextNumber: 1,
            nextPurchaseNumber: 1,
            nextPurchaseOrderNumber: 1,
            nextReturnNumber: 1,
            nextCreditNoteNumber: 1,
            nextPurchaseReturnNumber: 1,
          },
          products: [],
          parties: [],
          invoices: [],
          purchases: [],
          purchaseOrders: [],
          purchaseReturns: [],
          quotes: [],
          creditNotes: [],
          payments: [],
          adjustments: [],
          openingDues: [],
          expenses: [],
          deposits: [],
          bin: [],
        });
      },
      replaceAll: (data) => set(normalizeBooks(data)),
    }),
    {
      name: "hysiac-gst-billing",
      version: 10,
      migrate: (persisted, from) => {
        const p = (persisted ?? {}) as Persisted;
        const company = normalizeCompany(p.company ?? DEFAULT_COMPANY);
        if (from < 9) {
          return {
            company: {
              ...company,
              nextNumber: 1,
              nextPurchaseNumber: 1,
              nextReturnNumber: 1,
              nextCreditNoteNumber: 1,
            },
            products: [],
            parties: [],
            invoices: [],
            purchases: [],
            creditNotes: [],
          };
        }
        return persisted as Persisted;
      },
      merge: (persisted, current) => {
        const books = normalizeBooks((persisted ?? {}) as Persisted);
        return { ...current, ...books };
      },
    },
  ),
);

export function useHasHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const unsub = useBillingStore.persist.onFinishHydration(() => setHydrated(true));
    if (useBillingStore.persist.hasHydrated()) setHydrated(true);
    return unsub;
  }, []);
  return hydrated;
}
