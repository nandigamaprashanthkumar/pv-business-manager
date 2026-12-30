// Local-first repository. All reads/writes hit IndexedDB; every mutation notifies a
// listener (the Google sync layer) so the Drive copy can be updated. Numbering is
// computed and committed here (safe for a single user on one device at a time).
import { db, kvGet, kvSet } from "./db.js";
import { computeNext } from "./numbering.js";
import { summarize } from "./compute.js";

const uid = () =>
  (crypto?.randomUUID?.() || "id-" + Date.now() + "-" + Math.random().toString(36).slice(2, 9));

// ---- mutation listener (wired by the app to trigger sync) ----
let _onMutation = null;
export function onMutation(fn) { _onMutation = fn; }
function notify() { try { _onMutation && _onMutation(); } catch {} }

// ---- counters + settings ----
export const getCounters = () => kvGet("counters", {});
export const setCounters = (c) => kvSet("counters", c);
export const getSettings = () => kvGet("settings", {});
export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await kvSet("settings", next);
  notify();
  return next;
}

// ---- helpers ----
async function allPaymentsByDoc() {
  const rows = await (await db()).getAll("payments");
  const map = {};
  for (const p of rows) (map[p.docId] || (map[p.docId] = [])).push(p);
  return map;
}
function decorate(doc, payments) {
  const list = payments || [];
  return { ...doc, payments: list, ...summarize(doc.data || doc, list) };
}

// ---- documents ----
export async function listDocuments() {
  const docs = await (await db()).getAll("documents");
  const pays = await allPaymentsByDoc();
  return docs
    .map((d) => decorate(d, pays[d._id]))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function getDocument(id) {
  const d = await (await db()).get("documents", id);
  if (!d) return null;
  const pays = (await (await db()).getAllFromIndex("payments", "docId", id)) || [];
  return decorate(d, pays);
}

export async function previewNextNumber(type, date) {
  const [counters, settings] = await Promise.all([getCounters(), getSettings()]);
  return computeNext(counters, type, date, settings).number;
}

export async function createDocument(payload) {
  const type = payload.type === "invoice" ? "invoice" : "quotation";
  const date = payload.date || new Date().toISOString().slice(0, 10);
  const [counters, settings] = await Promise.all([getCounters(), getSettings()]);
  const { key, next, number } = computeNext(counters, type, date, settings);
  counters[key] = next;                 // commit -> number is locked
  await setCounters(counters);
  const now = new Date().toISOString();
  const doc = {
    _id: uid(), type, number, date,
    customer: payload.customer || {},
    data: { ...payload, type, number, date },
    createdAt: now, updatedAt: now
  };
  await (await db()).put("documents", doc);
  notify();
  return decorate(doc, []);
}

export async function updateDocument(id, payload) {
  const database = await db();
  const existing = await database.get("documents", id);
  if (!existing) return null;
  const updated = {
    ...existing,
    date: payload.date || existing.date,
    customer: payload.customer || existing.customer,
    data: { ...payload, type: existing.type, number: existing.number }, // number/type locked
    updatedAt: new Date().toISOString()
  };
  await database.put("documents", updated);
  notify();
  const pays = (await database.getAllFromIndex("payments", "docId", id)) || [];
  return decorate(updated, pays);
}

export async function deleteDocument(id) {
  const database = await db();
  await database.delete("documents", id);
  const pays = (await database.getAllFromIndex("payments", "docId", id)) || [];
  const tx = database.transaction("payments", "readwrite");
  await Promise.all(pays.map((p) => tx.store.delete(p.id)));
  await tx.done;
  notify();
  return true;
}

export async function addPayment(docId, payment) {
  const database = await db();
  const doc = await database.get("documents", docId);
  if (!doc) return null;
  await database.put("payments", {
    id: uid(), docId, docNumber: payment.docNumber || doc.number,
    date: payment.date || new Date().toISOString().slice(0, 10),
    amount: Number(payment.amount || 0), mode: payment.mode || "", note: payment.note || ""
  });
  notify();
  return getDocument(docId);
}

export async function removePayment(docId, paymentId) {
  await (await db()).delete("payments", paymentId);
  notify();
  return getDocument(docId);
}

// ---- bulk export/import for sync ----
export async function exportAll() {
  const database = await db();
  return {
    documents: await database.getAll("documents"),
    payments: await database.getAll("payments"),
    settings: await getSettings(),
    counters: await getCounters()
  };
}

// Replace the entire local dataset (used when pulling from Drive). Does NOT notify,
// to avoid an immediate push-back loop.
export async function importAll(data) {
  const database = await db();
  const tx = database.transaction(["documents", "payments", "kv"], "readwrite");
  await tx.objectStore("documents").clear();
  await tx.objectStore("payments").clear();
  for (const d of data.documents || []) await tx.objectStore("documents").put(d);
  for (const p of data.payments || []) await tx.objectStore("payments").put(p);
  await tx.objectStore("kv").put({ key: "settings", value: data.settings || {} });
  await tx.objectStore("kv").put({ key: "counters", value: data.counters || {} });
  await tx.done;
}

export async function isEmpty() {
  return (await (await db()).count("documents")) === 0;
}
