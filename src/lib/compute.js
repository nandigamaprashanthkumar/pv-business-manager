// Money + status math shared by the UI and the stored summaries.
export const lineSubtotal = (items = []) =>
  items.reduce((s, x) => s + Number(x.qty || 0) * Number(x.rate || 0), 0);

export function computeTotals(doc = {}) {
  const subtotal = lineSubtotal(doc.items);
  if (doc.type !== "invoice") return { subtotal, tax: 0, total: subtotal };
  const tax = subtotal * Number(doc.taxRate || 0) / 100;
  return { subtotal, tax, total: subtotal + tax };
}

export const paidAmount = (payments = []) =>
  payments.reduce((s, p) => s + Number(p.amount || 0), 0);

export function paymentStatus(doc, payments = []) {
  if (doc.type !== "invoice") return "quotation";
  const { total } = computeTotals(doc);
  const paid = paidAmount(payments);
  if (total > 0 && paid >= total - 0.01) return "paid";
  if (paid > 0) return "partial";
  return "unpaid";
}

export function summarize(doc, payments = []) {
  const { subtotal, tax, total } = computeTotals(doc);
  const paid = doc.type === "invoice" ? paidAmount(payments) : 0;
  return { subtotal, tax, total, paid, balance: Math.max(0, total - paid), status: paymentStatus(doc, payments) };
}
