import assert from "node:assert/strict";
import test from "node:test";
import { applyBillingAllowlist, BILLING_LOCKED_COMPANY, saveStillCurrent } from "./billing-allowlist.ts";

const company = {
  legalName: "Hysiac",
  tradeName: "Hysiac",
  gstin: "32ABCDE1234F1Z5",
  cin: "U12345KL2020PTC000001",
  drugLicense: "DL-1",
  drugLicense20: "20B",
  drugLicense21: "21B",
  drugLicenseValidUpto: "2027-03-31",
  email: "a@hysiac.test",
  phone: "9000000000",
  addressLine1: "Line 1",
  addressLine2: "Line 2",
  city: "Perinthalmanna",
  pincode: "679322",
  stateCode: "32",
  bankName: "SBI",
  bankBranch: "Main",
  bankAccount: "123",
  bankIfsc: "SBIN0001",
  bankOpening: 15400,
  bankOpeningDate: "2026-04-01",
  cashOpening: 0,
  gstOpening: 0,
  invoicePrefix: "INV",
  financialYear: "2026-27",
  purchasePrefix: "PUR",
  nextPurchaseNumber: 2,
  purchaseOrderPrefix: "PO",
  nextPurchaseOrderNumber: 1,
  returnPrefix: "RET",
  creditNotePrefix: "CN",
  quotePrefix: "QT",
  receiptPrefix: "RCT",
  paymentVoucherPrefix: "PV",
  nextPaymentVoucherNumber: 1,
  terms: "Due on receipt",
  signatory: "Jaifer",
  salesman: "Counter",
  nextNumber: 4,
  nextQuoteNumber: 1,
  nextReturnNumber: 1,
  nextCreditNoteNumber: 1,
  nextReceiptNumber: 1,
};

const stored = {
  company,
  invoices: [{ id: "inv-1", number: "1" }],
  quotes: [],
  creditNotes: [],
  products: [{ id: "p-1", name: "Tab" }],
  parties: [{ id: "c-1", name: "Clinic" }],
  payments: [],
  purchases: [{ id: "pur-1", number: "P1" }],
  purchaseOrders: [],
  expenses: [{ id: "ex-1", amount: 100 }],
  deposits: [],
  employees: [{ id: "e-1", name: "Staff" }],
  salaryPays: [],
  adjustments: [],
  openingDues: [],
  bin: [],
};

test("billing can add an invoice without changing purchases", () => {
  const incoming = {
    ...stored,
    invoices: [...stored.invoices, { id: "inv-2", number: "2" }],
    company: { ...stored.company, nextNumber: 5 },
  };
  const result = applyBillingAllowlist(stored, incoming);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal((result.payload.invoices as unknown[]).length, 2);
  assert.deepEqual(result.payload.purchases, stored.purchases);
  assert.equal((result.payload.company as { nextNumber: number }).nextNumber, 5);
  assert.equal((result.payload.company as { bankOpening: number }).bankOpening, 15400);
});

test("billing cannot change a purchase or an expense", () => {
  const incoming = {
    ...stored,
    purchases: [{ id: "pur-1", number: "P1-changed" }],
    expenses: [{ id: "ex-1", amount: 1 }],
  };
  const result = applyBillingAllowlist(stored, incoming);
  assert.equal(result.ok, false);
});

test("billing cannot change company details", () => {
  const incoming = { ...stored, company: { ...stored.company, legalName: "Other" } };
  const result = applyBillingAllowlist(stored, incoming);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /legalName/);
});

test("billing cannot change bankOpening", () => {
  const incoming = { ...stored, company: { ...stored.company, bankOpening: 1 } };
  const result = applyBillingAllowlist(stored, incoming);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /bankOpening/);
});

test("every protected company field is rejected", () => {
  for (const key of BILLING_LOCKED_COMPANY) {
    const current = company[key as keyof typeof company];
    const changed = typeof current === "number" ? current + 1 : `${current}-x`;
    const result = applyBillingAllowlist(stored, { ...stored, company: { ...company, [key]: changed } });
    assert.equal(result.ok, false, key);
    if (!result.ok) assert.match(result.error, new RegExp(key));
  }
});

test("a mixed invoice and bankOpening change is rejected", () => {
  const result = applyBillingAllowlist(stored, {
    ...stored,
    invoices: [...stored.invoices, { id: "inv-2" }],
    company: { ...company, bankOpening: 0 },
  });
  assert.equal(result.ok, false);
});

test("billing cannot delete an invoice", () => {
  const incoming = { ...stored, invoices: [] };
  const result = applyBillingAllowlist(stored, incoming);
  assert.equal(result.ok, false);
});

test("an older save response does not clear a newer change", () => {
  assert.equal(saveStillCurrent(1, 2, "a", "b"), false);
  assert.equal(saveStillCurrent(2, 2, "a", "a"), true);
});