import assert from "node:assert/strict";
import test from "node:test";
import { applyBillingAllowlist, saveStillCurrent } from "./billing-allowlist.ts";

const stored = {
  company: { legalName: "Hysiac", gstin: "32ABCDE1234F1Z5", nextNumber: 4, nextPurchaseNumber: 2 },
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
  assert.equal((result.payload.company as { nextPurchaseNumber: number }).nextPurchaseNumber, 2);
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
