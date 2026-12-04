/** Collections a billing user may change. Everything else stays as stored. */
export const BILLING_WRITABLE = [
  "invoices",
  "quotes",
  "creditNotes",
  "products",
  "parties",
  "payments",
] as const;

/** Counters a billing user may advance while creating a bill, quote, return or receipt. */
export const BILLING_NEXT_KEYS = [
  "nextNumber",
  "nextQuoteNumber",
  "nextReturnNumber",
  "nextCreditNoteNumber",
  "nextReceiptNumber",
] as const;

/**
 * Every other company field is protected. A billing save that changes one is rejected.
 * This includes identity, bank, opening balances, prefixes and financial year.
 */
export const BILLING_LOCKED_COMPANY = [
  "legalName",
  "tradeName",
  "gstin",
  "cin",
  "drugLicense",
  "drugLicense20",
  "drugLicense21",
  "drugLicenseValidUpto",
  "email",
  "phone",
  "addressLine1",
  "addressLine2",
  "city",
  "pincode",
  "stateCode",
  "bankName",
  "bankBranch",
  "bankAccount",
  "bankIfsc",
  "bankOpening",
  "bankOpeningDate",
  "cashOpening",
  "gstOpening",
  "invoicePrefix",
  "financialYear",
  "purchasePrefix",
  "nextPurchaseNumber",
  "purchaseOrderPrefix",
  "nextPurchaseOrderNumber",
  "returnPrefix",
  "creditNotePrefix",
  "purchaseReturnPrefix",
  "nextPurchaseReturnNumber",
  "quotePrefix",
  "receiptPrefix",
  "paymentVoucherPrefix",
  "nextPaymentVoucherNumber",
  "terms",
  "signatory",
  "salesman",
] as const;

const RESTRICTED = [
  "purchases",
  "purchaseOrders",
  "purchaseReturns",
  "adjustments",
  "openingDues",
  "expenses",
  "deposits",
  "employees",
  "salaryPays",
  "bin",
];

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function companyText(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

/**
 * Keep a billing user's save inside the allowlist.
 * Allowed lists may grow or be edited. They may not shrink.
 * Restricted lists and company details are copied from the stored books.
 */
export function applyBillingAllowlist(
  stored: Record<string, unknown> | null,
  incoming: Record<string, unknown>,
): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } {
  const base = stored ?? {};
  const payload: Record<string, unknown> = { ...base, ...incoming };

  for (const key of RESTRICTED) {
    if (!sameJson(listOf(incoming[key]), listOf(base[key]))) {
      return { ok: false, error: "A billing account cannot change purchases, bank, expenses or staff" };
    }
    payload[key] = listOf(base[key]);
  }

  for (const key of BILLING_WRITABLE) {
    const before = listOf(base[key]);
    const after = listOf(incoming[key]);
    if (after.length < before.length) {
      return { ok: false, error: "Only a full-access user can delete records" };
    }
    payload[key] = after;
  }

  const storedCompany = (base.company && typeof base.company === "object" ? base.company : {}) as Record<string, unknown>;
  const nextCompany = (incoming.company && typeof incoming.company === "object" ? incoming.company : {}) as Record<string, unknown>;
  if (stored) {
    for (const key of Object.keys(nextCompany)) {
      if ((BILLING_NEXT_KEYS as readonly string[]).includes(key)) continue;
      if (companyText(storedCompany[key]) !== companyText(nextCompany[key])) {
        return { ok: false, error: `Only a full-access user can change ${key}` };
      }
    }
  }
  const company: Record<string, unknown> = { ...storedCompany };
  for (const key of BILLING_NEXT_KEYS) {
    company[key] = Math.max(Number(storedCompany[key]) || 0, Number(nextCompany[key]) || 0);
  }
  payload.company = company;
  return { ok: true, payload };
}

/** A later local change must stay dirty even if an older save response arrives. */
export function saveStillCurrent(versionAtStart: number, changeVersion: number, savedFingerprint: string, currentFingerprint: string): boolean {
  return versionAtStart === changeVersion && savedFingerprint === currentFingerprint;
}
