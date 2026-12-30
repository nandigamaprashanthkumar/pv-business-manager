// In-browser Google sync. Uses Google Identity Services (GIS) token client — only a
// Client ID is needed (no secret, no backend). The user's data is mirrored to a Google
// Sheet in their own Drive. Local IndexedDB stays the primary, offline-capable copy.
import { kvGet, kvSet } from "./db.js";
import { exportAll, importAll, getSettings } from "./repo.js";
import { summarize } from "./compute.js";

const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/userinfo.email",
  "openid"
].join(" ");

const SHEET_TITLE = "PV Solutions Business Manager (Database)";
const TABS = {
  Documents: ["_id", "type", "number", "date", "customerName", "customerGstin", "status",
    "subtotal", "tax", "total", "paid", "balance", "createdAt", "updatedAt", "json"],
  Payments: ["id", "docId", "docNumber", "date", "amount", "mode", "note"],
  Settings: ["key", "value"],
  Counters: ["key", "value"]
};

/* ---------------- status pub/sub ---------------- */
const listeners = new Set();
let state = { configured: false, connected: false, email: "", spreadsheetId: null, lastSyncAt: null, syncing: false, pending: false, error: "" };
export function subscribe(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); }
function set(patch) { state = { ...state, ...patch }; listeners.forEach((f) => f(state)); }
export const getState = () => state;

/* ---------------- GIS loading + token ---------------- */
let gisReady = null;
function ensureGis() {
  if (gisReady) return gisReady;
  gisReady = new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load Google sign-in (check your connection)."));
    document.head.appendChild(s);
  });
  return gisReady;
}

let tokenClient = null, clientId = null;
let accessToken = null, tokenExp = 0, resolver = null;

async function initClient(id) {
  await ensureGis();
  clientId = id;
  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: id,
    scope: SCOPES,
    callback: (resp) => {
      if (resp && resp.access_token) {
        accessToken = resp.access_token;
        tokenExp = Date.now() + ((resp.expires_in ? resp.expires_in * 1000 : 3600000) - 60000);
        resolver?.resolve(accessToken);
      } else {
        resolver?.reject(new Error(resp?.error || "Authorization failed"));
      }
      resolver = null;
    },
    error_callback: (err) => { resolver?.reject(new Error(err?.type || "Authorization failed")); resolver = null; }
  });
}

function requestToken(interactive) {
  return new Promise((resolve, reject) => {
    if (accessToken && Date.now() < tokenExp) return resolve(accessToken);
    if (!tokenClient) return reject(new Error("Google not configured"));
    resolver = { resolve, reject };
    try { tokenClient.requestAccessToken({ prompt: interactive ? "" : "none" }); }
    catch (e) { resolver = null; reject(e); }
  });
}

/* ---------------- REST helpers ---------------- */
async function api(url, opts = {}, interactive = false) {
  let token = await requestToken(interactive);
  const doFetch = (t) => fetch(url, { ...opts, headers: { Authorization: "Bearer " + t, ...(opts.headers || {}) } });
  let res = await doFetch(token);
  if (res.status === 401) { accessToken = null; token = await requestToken(interactive); res = await doFetch(token); }
  if (!res.ok) throw new Error(`Google API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? null : res.json();
}
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE = "https://www.googleapis.com/drive/v3/files";

/* ---------------- configuration / connection ---------------- */
export async function init() {
  const id = await kvGet("googleClientId", "");
  const connected = await kvGet("googleConnected", false);
  set({
    configured: Boolean(id),
    connected: Boolean(connected && id),
    email: await kvGet("googleEmail", ""),
    spreadsheetId: await kvGet("spreadsheetId", null),
    lastSyncAt: await kvGet("lastSyncAt", null)
  });
  if (id) { try { await initClient(id); } catch {} }
}

export async function saveClientId(id) {
  await kvSet("googleClientId", id.trim());
  await initClient(id.trim());
  set({ configured: true, error: "" });
}

export async function connect() {
  set({ error: "" });
  if (!clientId) throw new Error("Enter your Google Client ID first.");
  await requestToken(true);                       // interactive consent
  const me = await api("https://www.googleapis.com/oauth2/v3/userinfo");
  await kvSet("googleEmail", me.email || "");
  await kvSet("googleConnected", true);
  set({ connected: true, email: me.email || "" });
  await ensureSpreadsheet();
  await firstSyncDecision();
  return me.email;
}

export async function disconnect() {
  try { if (accessToken && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(accessToken, () => {}); } catch {}
  accessToken = null; tokenExp = 0;
  await kvSet("googleConnected", false);
  await kvSet("googleEmail", "");
  set({ connected: false, email: "", pending: false });
}

/* ---------------- spreadsheet management ---------------- */
async function ensureSpreadsheet() {
  let id = await kvGet("spreadsheetId", null);
  if (id) {
    try { await api(`${SHEETS}/${id}?fields=spreadsheetId`); }
    catch { id = null; }
  }
  if (!id) {
    // Try to find a sheet this app created earlier (drive.file only sees our files).
    try {
      const q = encodeURIComponent(`name='${SHEET_TITLE}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`);
      const found = await api(`${DRIVE}?q=${q}&spaces=drive&fields=files(id,name)`);
      if (found.files?.length) id = found.files[0].id;
    } catch {}
  }
  if (!id) {
    const created = await api(SHEETS, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ properties: { title: SHEET_TITLE }, sheets: Object.keys(TABS).map((t) => ({ properties: { title: t } })) })
    });
    id = created.spreadsheetId;
  }
  await kvSet("spreadsheetId", id);
  set({ spreadsheetId: id });
  await ensureTabs(id);
  return id;
}

async function ensureTabs(id) {
  const meta = await api(`${SHEETS}/${id}?fields=sheets.properties.title`);
  const have = new Set((meta.sheets || []).map((s) => s.properties.title));
  const add = Object.keys(TABS).filter((t) => !have.has(t)).map((t) => ({ addSheet: { properties: { title: t } } }));
  if (add.length) await api(`${SHEETS}/${id}:batchUpdate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requests: add }) });
  // headers
  for (const [tab, headers] of Object.entries(TABS)) {
    await api(`${SHEETS}/${id}/values/${encodeURIComponent(tab + "!A1")}?valueInputOption=RAW`,
      { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values: [headers] }) });
  }
}

/* ---------------- push / pull ---------------- */
const col = (n) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s || "A"; };

function paymentsByDoc(payments) {
  const m = {}; for (const p of payments) (m[p.docId] || (m[p.docId] = [])).push(p); return m;
}

async function writeTab(id, tab, objects) {
  const headers = TABS[tab]; const end = col(headers.length);
  await api(`${SHEETS}/${id}/values/${encodeURIComponent(`${tab}!A2:${end}`)}:clear`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  if (!objects.length) return;
  const values = objects.map((o) => headers.map((h) => (o[h] != null ? String(o[h]) : "")));
  await api(`${SHEETS}/${id}/values/${encodeURIComponent(`${tab}!A2`)}?valueInputOption=RAW`,
    { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values }) });
}

export async function pushAll() {
  const id = state.spreadsheetId || await ensureSpreadsheet();
  const data = await exportAll();
  const pays = paymentsByDoc(data.payments);
  const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
  const docRows = data.documents.map((d) => {
    const s = summarize(d.data || d, pays[d._id] || []);
    return {
      _id: d._id, type: d.type, number: d.number, date: d.date,
      customerName: d.data?.customer?.name || "", customerGstin: d.data?.customer?.gstin || "",
      status: s.status, subtotal: round2(s.subtotal), tax: round2(s.tax), total: round2(s.total),
      paid: round2(s.paid), balance: round2(s.balance), createdAt: d.createdAt, updatedAt: d.updatedAt,
      json: JSON.stringify(d.data || {})
    };
  });
  await writeTab(id, "Documents", docRows);
  await writeTab(id, "Payments", data.payments);
  // Settings: skip bulky local-only images; store numbering as JSON.
  const settingsRows = Object.entries(data.settings || {})
    .filter(([k]) => k !== "logo" && k !== "signature")
    .map(([key, value]) => ({ key, value: typeof value === "object" ? JSON.stringify(value) : String(value ?? "") }));
  await writeTab(id, "Settings", settingsRows);
  await writeTab(id, "Counters", Object.entries(data.counters || {}).map(([key, value]) => ({ key, value })));
  const when = new Date().toISOString();
  await kvSet("lastSyncAt", when);
  set({ lastSyncAt: when });
}

async function readTab(id, tab) {
  const headers = TABS[tab];
  const r = await api(`${SHEETS}/${id}/values/${encodeURIComponent(`${tab}!A2:${col(headers.length)}`)}`);
  const rows = r.values || [];
  return rows.filter((x) => x.length && x.some((c) => c !== "")).map((row) => {
    const o = {}; headers.forEach((h, i) => (o[h] = row[i] != null ? row[i] : "")); return o;
  });
}

export async function pullAll() {
  const id = state.spreadsheetId || await ensureSpreadsheet();
  const [docRows, payRows, setRows, cntRows] = await Promise.all(
    ["Documents", "Payments", "Settings", "Counters"].map((t) => readTab(id, t)));
  const documents = docRows.map((r) => {
    let data = {}; try { data = JSON.parse(r.json || "{}"); } catch {}
    return { _id: r._id, type: r.type, number: r.number, date: r.date, customer: data.customer || {}, data, createdAt: r.createdAt, updatedAt: r.updatedAt };
  });
  const payments = payRows.map((p) => ({ id: p.id, docId: p.docId, docNumber: p.docNumber, date: p.date, amount: Number(p.amount || 0), mode: p.mode, note: p.note }));
  const remoteSettings = {};
  for (const r of setRows) { if (r.key === "numbering") { try { remoteSettings.numbering = JSON.parse(r.value || "{}"); } catch {} } else remoteSettings[r.key] = r.value; }
  // Preserve device-local images that aren't stored in the Sheet.
  const localSettings = await getSettings();
  const settings = { ...remoteSettings, logo: localSettings.logo || "", signature: localSettings.signature || "" };
  const counters = {}; for (const c of cntRows) counters[c.key] = Number(c.value || 0);
  await importAll({ documents, payments, settings, counters });
  const when = new Date().toISOString();
  await kvSet("lastSyncAt", when);
  set({ lastSyncAt: when });
}

// On first connect: if the Sheet already has data and local is empty, pull it;
// otherwise push the local data up (this device is the one being used).
async function firstSyncDecision() {
  const data = await exportAll();
  const remoteEmpty = (await readTab(state.spreadsheetId, "Documents")).length === 0;
  if (remoteEmpty) { await pushAll(); return "pushed"; }
  if ((data.documents || []).length === 0) { await pullAll(); return "pulled"; }
  // Both have data: keep this device's copy, mirror it up.
  await pushAll();
  return "pushed-local";
}

/* ---------------- auto sync on mutations (debounced, best-effort) ---------------- */
let timer = null;
export function scheduleSync() {
  if (!state.connected) return;
  set({ pending: true });
  clearTimeout(timer);
  timer = setTimeout(() => { runSync(); }, 1500);
}

export async function runSync(interactive = false) {
  if (!state.connected) return;
  if (!navigator.onLine) { set({ pending: true, error: "" }); return; }
  set({ syncing: true, error: "" });
  try {
    if (interactive) await requestToken(true);
    await pushAll();
    set({ syncing: false, pending: false, error: "" });
  } catch (e) {
    set({ syncing: false, error: e.message || "Sync failed" });
  }
}

export async function syncNow() { return runSync(true); }
export async function pullNow() { if (state.connected) { set({ syncing: true }); try { await pullAll(); set({ syncing: false, pending: false }); } catch (e) { set({ syncing: false, error: e.message }); } } }

export function spreadsheetUrl() {
  return state.spreadsheetId ? `https://docs.google.com/spreadsheets/d/${state.spreadsheetId}/edit` : null;
}
