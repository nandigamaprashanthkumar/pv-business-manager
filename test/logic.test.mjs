// Pure-logic tests for numbering + money/status math (run with: npm test).
import assert from "node:assert";
import { financialYear, computeNext } from "../src/lib/numbering.js";
import { computeTotals, paymentStatus, summarize } from "../src/lib/compute.js";

let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log("  ✓", name); };

console.log("numbering:");
t("FY for Dec is current Apr-span", () => assert.equal(financialYear("2026-12-29"), "2026-27"));
t("FY for Feb rolls back", () => assert.equal(financialYear("2026-02-10"), "2025-26"));
t("FY for April starts new", () => assert.equal(financialYear("2027-04-01"), "2027-28"));

t("first invoice uses seed+1 (010)", () => {
  const { number, next } = computeNext({}, "invoice", "2026-12-29");
  assert.equal(next, 10); assert.equal(number, "PVSOL.PV/2026-27/IN - 010");
});
t("first quotation 021", () => assert.equal(computeNext({}, "quotation", "2026-12-29").number, "PVSOL.PV/2026-27/Q N-021"));
t("counter increments within FY", () => {
  const c = { "2026-27::invoice": 11 };
  assert.equal(computeNext(c, "invoice", "2027-01-05").number, "PVSOL.PV/2026-27/IN - 012");
});
t("new FY ignores old counter (resets to seed)", () => {
  const c = { "2026-27::invoice": 50 };
  assert.equal(computeNext(c, "invoice", "2027-04-10").number, "PVSOL.PV/2027-28/IN - 010");
});
t("custom prefix + seed honoured", () => {
  const settings = { numbering: { prefix: "ACME", seeds: { invoice: 99 } } };
  assert.equal(computeNext({}, "invoice", "2026-12-29", settings).number, "ACME/2026-27/IN - 100");
});

console.log("money/status:");
t("invoice totals with 18% GST", () => {
  const { subtotal, tax, total } = computeTotals({ type: "invoice", taxRate: 18, items: [{ qty: 2, rate: 50000 }] });
  assert.equal(subtotal, 100000); assert.equal(tax, 18000); assert.equal(total, 118000);
});
t("quotation has no tax", () => assert.equal(computeTotals({ type: "quotation", items: [{ qty: 1, rate: 5000 }] }).total, 5000));
t("status partial then paid", () => {
  const doc = { type: "invoice", taxRate: 18, items: [{ qty: 1, rate: 1000 }] }; // total 1180
  assert.equal(paymentStatus(doc, [{ amount: 500 }]), "partial");
  assert.equal(paymentStatus(doc, [{ amount: 1180 }]), "paid");
  assert.equal(paymentStatus(doc, []), "unpaid");
});
t("summary balance", () => {
  const s = summarize({ type: "invoice", taxRate: 18, items: [{ qty: 1, rate: 1000 }] }, [{ amount: 180 }]);
  assert.equal(s.total, 1180); assert.equal(s.paid, 180); assert.equal(s.balance, 1000); assert.equal(s.status, "partial");
});

console.log(`\nAll ${pass} checks passed.`);
