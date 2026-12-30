import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard, FileText, Receipt, Users, Settings, Plus, Search, Printer,
  Trash2, ArrowLeft, Download, CheckCircle2, IndianRupee, Copy, Eye, Wallet,
  Link2, LogOut, UploadCloud, AlertCircle, RefreshCw, CloudOff, Cloud, DownloadCloud, Smartphone
} from "lucide-react";
import { exportElementToPdf, safeFileName } from "./lib/pdf.js";
import * as repo from "./lib/repo.js";
import * as gsync from "./lib/google.js";

/* ---------------- company defaults + templates ---------------- */
const COMPANY = {
  name: "PV SOLUTIONS",
  address: "Ground Floor #42-489/4/B, Anjaiah Nagar, Jagathgiri Gutta, Hyderabad - 500037, Telangana",
  email: "pvsolution.pv@gmail.com", headerEmail: "PVSOLUTIONS.PV@GMAIL.COM",
  gstin: "36ADYPN4649P1ZB", phone: "9885249705", contact: "NAGESWARA RAO N",
  bank: "UNION BANK OF INDIA", branch: "Chintal, Hyderabad", account: "", ifsc: "UBIN0813109",
  logo: "", signature: ""
};
const DEFAULT_TERMS = ["Firm (Ex-works)", "18% GST Extra at actuals", "Extra at actuals",
  "50% advance along with order balance with full taxes against proforma Invoice.",
  "2-3 Weeks from date of receipt of Order & drawing approval", "15 days"];
const newQuote = () => ({
  type: "quotation", number: "", date: today(),
  customer: { name: "", address: "", contact: "", email: "", gstin: "", state: "Telangana", stateCode: "36" },
  subject: "", intro: "We thank for your enquiry and as per your request here is the quotation for your project.",
  items: [{ description: "", qty: 1, rate: 0 }],
  firm: DEFAULT_TERMS[0], taxNote: DEFAULT_TERMS[1], transport: DEFAULT_TERMS[2],
  payment: DEFAULT_TERMS[3], delivery: DEFAULT_TERMS[4], validity: DEFAULT_TERMS[5],
  bom: [{ section: "Panel Details", rows: [{ description: "", qty: "", unit: "Nos", make: "" }] }], payments: []
});
const newInvoice = () => ({
  type: "invoice", number: "", date: today(),
  customer: { name: "", address: "", contact: "", email: "", gstin: "", state: "Telangana", stateCode: "36" },
  items: [{ description: "", hsn: "", qty: 1, rate: 0 }], taxRate: 18, taxMode: "auto", notes: "", payments: []
});

/* ---------------- helpers ---------------- */
function today() { return new Date().toISOString().slice(0, 10); }
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const money = (n) => Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d) => d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" }) : "";
const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
const amountWords = (num) => {
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const w = (n) => n < 20 ? a[n] : b[Math.floor(n / 10)] + (n % 10 ? " " + a[n % 10] : "");
  let n = Math.round(num); if (!n) return "Zero Rupees Only";
  let out = ""; const part = (v, s) => { if (v) out += w(v) + " " + s + " "; };
  part(Math.floor(n / 10000000), "Crore"); n %= 10000000; part(Math.floor(n / 100000), "Lakh"); n %= 100000;
  part(Math.floor(n / 1000), "Thousand"); n %= 1000; part(Math.floor(n / 100), "Hundred"); n %= 100;
  if (n) out += (out ? "and " : "") + w(n) + " ";
  return out.trim() + " Rupees Only";
};
const subtotalOf = (items = []) => items.reduce((s, x) => s + Number(x.qty || 0) * Number(x.rate || 0), 0);
const totalsOf = (d) => { const subtotal = subtotalOf(d.items); if (d.type !== "invoice") return { subtotal, tax: 0, total: subtotal }; const tax = subtotal * Number(d.taxRate || 0) / 100; return { subtotal, tax, total: subtotal + tax }; };
const paidOf = (payments = []) => payments.reduce((s, p) => s + Number(p.amount || 0), 0);
const statusOf = (d) => { if (d.type !== "invoice") return "quotation"; const { total } = totalsOf(d); const paid = paidOf(d.payments); if (total > 0 && paid >= total - 0.01) return "paid"; if (paid > 0) return "partial"; return "unpaid"; };

/* ---------------- App ---------------- */
export default function App() {
  const [docs, setDocs] = useState([]);
  const [page, setPage] = useState("dashboard");
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState({ msg: "", bad: false });
  const [company, setCompany] = useState(COMPANY);
  const [g, setG] = useState(gsync.getState());
  const [online, setOnline] = useState(navigator.onLine);
  const [installEvt, setInstallEvt] = useState(null);

  const notify = (msg, bad = false) => { setToast({ msg, bad }); setTimeout(() => setToast({ msg: "", bad: false }), 2800); };
  const loadDocs = async () => { try { setDocs(await repo.listDocuments()); } catch (e) { notify(e.message, true); } };
  const loadSettings = async () => { try { setCompany({ ...COMPANY, ...(await repo.getSettings()) }); } catch {} };

  useEffect(() => {
    repo.onMutation(() => gsync.scheduleSync());
    gsync.init();
    const unsub = gsync.subscribe(setG);
    loadSettings(); loadDocs();
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    const bip = (e) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener("beforeinstallprompt", bip);
    return () => { unsub(); window.removeEventListener("online", on); window.removeEventListener("offline", off); window.removeEventListener("beforeinstallprompt", bip); };
  }, []);

  const doInstall = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); };

  const saveCompany = async (c) => { try { const saved = await repo.saveSettings(c); setCompany({ ...COMPANY, ...saved }); notify("Company details saved"); } catch (e) { notify(e.message, true); } };

  const create = async (type) => {
    const base = type === "quotation" ? newQuote() : newInvoice();
    try { base.number = await repo.previewNextNumber(type, base.date); } catch {}
    setEditing({ ...base, _saved: false }); setPage("editor");
  };
  const save = async (d) => {
    try {
      const payload = { ...d }; delete payload._saved; delete payload._id; delete payload.payments; delete payload._fromQuote;
      const saved = d._id ? await repo.updateDocument(d._id, payload) : await repo.createDocument(payload);
      await loadDocs(); notify(`${cap(d.type)} ${saved.number} saved`);
      setEditing(null); setPage(d.type === "invoice" ? "invoices" : "quotations");
    } catch (e) { notify(e.message, true); }
  };
  const remove = async (id) => { if (!confirm("Delete this document? This cannot be undone.")) return; try { await repo.deleteDocument(id); await loadDocs(); notify("Document deleted"); } catch (e) { notify(e.message, true); } };
  const open = (d) => { setEditing({ ...d.data, _id: d._id, payments: d.payments || [], _saved: true }); setPage("editor"); };
  const convert = async (d) => {
    const src = d.data || d; const base = newInvoice();
    base.customer = src.customer; base.items = (src.items || []).map((x) => ({ description: x.description, hsn: "", qty: x.qty, rate: x.rate }));
    try { base.number = await repo.previewNextNumber("invoice", base.date); } catch {}
    setEditing({ ...base, _saved: false, _fromQuote: src.number }); setPage("editor"); notify(`Started invoice from ${src.number}`);
  };
  const recordPayment = async (id, payment) => { try { const d = await repo.addPayment(id, payment); await loadDocs(); setEditing((c) => c && c._id === id ? { ...c, payments: d.payments } : c); notify("Payment recorded"); } catch (e) { notify(e.message, true); } };
  const removePayment = async (id, pid) => { try { const d = await repo.removePayment(id, pid); await loadDocs(); setEditing((c) => c && c._id === id ? { ...c, payments: d.payments } : c); notify("Payment removed"); } catch (e) { notify(e.message, true); } };

  const filtered = docs.filter((d) =>
    (page === "quotations" ? d.type === "quotation" : page === "invoices" ? d.type === "invoice" : true) &&
    `${d.number} ${d.customer?.name || ""}`.toLowerCase().includes(query.toLowerCase()));

  const stats = useMemo(() => {
    const inv = docs.filter((d) => d.type === "invoice");
    return { q: docs.filter((d) => d.type === "quotation").length, i: inv.length,
      invoiced: inv.reduce((s, d) => s + Number(d.total || 0), 0), outstanding: inv.reduce((s, d) => s + Number(d.balance || 0), 0) };
  }, [docs]);

  const title = { dashboard: "Business overview", editor: "Document editor", settings: "Settings", customers: "Customers", quotations: "Quotations", invoices: "Invoices", payments: "Payments & dues" }[page] || "";

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><div className="brandmark">PV</div><div><b>PV SOLUTIONS</b><small>BUSINESS MANAGER</small></div></div>
        <div className="navlabel">WORKSPACE</div>
        {[["dashboard", "Overview", LayoutDashboard], ["quotations", "Quotations", FileText], ["invoices", "Invoices", Receipt],
          ["payments", "Payments & dues", Wallet], ["customers", "Customers", Users], ["settings", "Settings", Settings]
        ].map(([id, label, Icon]) => (
          <button key={id} className={`nav ${page === id ? "active" : ""}`} onClick={() => { setPage(id); setEditing(null); }}><Icon size={18} />{label}</button>
        ))}
        <div className="sidebottom">
          <span className={`dot ${g.connected && online ? "green" : ""}`}></span>
          <span>{g.connected ? (online ? "Synced to Drive" : "Offline — will sync") : "On this device"}</span>
          <small>PV Solutions · local + Google Drive</small>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div><span className="eyebrow">PV SOLUTIONS / {page.toUpperCase()}</span><h1>{title}</h1></div>
          <div className="topactions">
            {!online && <span className="offline"><CloudOff size={15} /> Offline</span>}
            {g.connected && <SyncChip g={g} online={online} onClick={() => gsync.syncNow()} />}
            {installEvt && <button className="btn secondary" onClick={doInstall}><Smartphone size={15} /> Install app</button>}
            <div className="avatar">PV</div>
          </div>
        </header>

        {page === "dashboard" && (
          <>
            <div className="welcome">
              <div><h2>Good day.</h2><p>Create quotations and GST invoices in your established PV Solutions format.</p></div>
              <div className="quick">
                <button className="btn secondary" onClick={() => create("quotation")}><Plus size={16} /> New quotation</button>
                <button className="btn primary" onClick={() => create("invoice")}><Plus size={16} /> New invoice</button>
              </div>
            </div>
            <div className="stats">
              <Stat icon={FileText} label="Quotations created" value={stats.q} />
              <Stat icon={Receipt} label="Invoices created" value={stats.i} />
              <Stat icon={IndianRupee} label="Total invoiced" value={"₹" + money(stats.invoiced)} />
              <Stat icon={Wallet} label="Outstanding" value={"₹" + money(stats.outstanding)} warn={stats.outstanding > 0} />
            </div>
            <section className="panel">
              <div className="panelhead"><div><h3>Recent documents</h3><p>Your latest quotations and invoices</p></div><button className="textbtn" onClick={() => setPage("quotations")}>View all documents →</button></div>
              <DocumentTable docs={docs.slice(0, 6)} open={open} remove={remove} />
            </section>
          </>
        )}

        {(page === "quotations" || page === "invoices") && (
          <section className="panel">
            <div className="panelhead"><div><h3>All {page}</h3><p>Manage, edit and print your documents</p></div>
              <button className="btn primary" onClick={() => create(page === "quotations" ? "quotation" : "invoice")}><Plus size={16} /> Create {page === "quotations" ? "quotation" : "invoice"}</button></div>
            <div className="search"><Search size={17} /><input placeholder="Search document number or customer..." value={query} onChange={(e) => setQuery(e.target.value)} /></div>
            <DocumentTable docs={filtered} open={open} remove={remove} convert={convert} showStatus={page === "invoices"} />
          </section>
        )}

        {page === "payments" && <PaymentsView docs={docs} open={open} />}
        {page === "customers" && <Customers docs={docs} />}
        {page === "settings" && <SettingsPage company={company} save={saveCompany} g={g} notify={notify} reload={() => { loadDocs(); loadSettings(); }} />}
        {page === "editor" && editing && (
          <Editor key={(editing._id || "new") + editing.number} doc={editing} company={company}
            onSave={save} onCancel={() => { setEditing(null); setPage("dashboard"); }}
            onRecordPayment={recordPayment} onRemovePayment={removePayment} notify={notify} />
        )}
      </main>

      {toast.msg && <div className={`toast ${toast.bad ? "bad" : ""}`}>{toast.bad ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}{toast.msg}</div>}
    </div>
  );
}

function SyncChip({ g, online, onClick }) {
  const label = g.syncing ? "Syncing…" : g.error ? "Sync error" : g.pending ? "Sync pending" : "Synced";
  return (
    <button className={`syncchip ${g.error ? "err" : g.pending ? "pending" : "ok"}`} onClick={onClick} title={g.error || (g.lastSyncAt ? "Last synced " + new Date(g.lastSyncAt).toLocaleString() : "")}>
      <RefreshCw size={14} className={g.syncing ? "spin" : ""} />{label}
    </button>
  );
}

/* ---------------- dashboard + lists ---------------- */
function Stat({ icon: Icon, label, value, warn }) {
  return <div className="stat"><div className={`staticon ${warn ? "warn" : ""}`}><Icon size={19} /></div><div><span>{label}</span><strong>{value}</strong></div></div>;
}
function StatusPill({ status }) {
  const map = { paid: "Paid", partial: "Part-paid", unpaid: "Unpaid", quotation: "—" };
  return <span className={`statuspill ${status}`}>{map[status] || status}</span>;
}
function DocumentTable({ docs, open, remove, convert, showStatus }) {
  if (!docs.length) return <div className="empty"><FileText size={28} /><b>No documents yet</b><span>Create your first quotation or invoice to see it here.</span></div>;
  return (
    <div className="tablewrap"><table>
      <thead><tr><th>DOCUMENT</th><th>CUSTOMER</th><th>DATE</th><th>TYPE</th><th>TOTAL</th>{showStatus && <th>STATUS</th>}<th>ACTIONS</th></tr></thead>
      <tbody>{docs.map((d) => (
        <tr key={d._id}>
          <td><b>{d.number}</b></td><td>{d.customer?.name || "—"}</td><td>{fmtDate(d.date)}</td>
          <td><span className={`pill ${d.type}`}>{d.type}</span></td><td>₹{money(d.total)}</td>
          {showStatus && <td><StatusPill status={d.status} /></td>}
          <td><div className="actions">
            <button title="Open / edit" onClick={() => open(d)}><Eye size={16} /></button>
            {convert && d.type === "quotation" && <button title="Convert to invoice" onClick={() => convert(d)}><Copy size={16} /></button>}
            <button title="Delete" onClick={() => remove(d._id)}><Trash2 size={16} /></button>
          </div></td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
function PaymentsView({ docs, open }) {
  const invoices = docs.filter((d) => d.type === "invoice");
  const dues = invoices.filter((d) => Number(d.balance) > 0.01);
  const totalDue = dues.reduce((s, d) => s + Number(d.balance || 0), 0);
  return (
    <>
      <div className="stats">
        <Stat icon={Receipt} label="Invoices" value={invoices.length} />
        <Stat icon={CheckCircle2} label="Fully paid" value={invoices.filter((d) => d.status === "paid").length} />
        <Stat icon={Wallet} label="Outstanding amount" value={"₹" + money(totalDue)} warn={totalDue > 0} />
      </div>
      <section className="panel">
        <div className="panelhead"><div><h3>Outstanding invoices</h3><p>Open an invoice to record a payment.</p></div></div>
        {dues.length ? (
          <div className="tablewrap"><table>
            <thead><tr><th>INVOICE</th><th>CUSTOMER</th><th>DATE</th><th>TOTAL</th><th>PAID</th><th>BALANCE</th><th>STATUS</th><th></th></tr></thead>
            <tbody>{dues.map((d) => (
              <tr key={d._id}><td><b>{d.number}</b></td><td>{d.customer?.name || "—"}</td><td>{fmtDate(d.date)}</td>
                <td>₹{money(d.total)}</td><td>₹{money(d.paid)}</td><td><b className="due">₹{money(d.balance)}</b></td>
                <td><StatusPill status={d.status} /></td><td><div className="actions"><button title="Open" onClick={() => open(d)}><Eye size={16} /></button></div></td></tr>
            ))}</tbody>
          </table></div>
        ) : <div className="empty"><CheckCircle2 size={28} /><b>All settled</b><span>No outstanding invoice balances.</span></div>}
      </section>
    </>
  );
}
function Customers({ docs }) {
  const cs = [...new Map(docs.filter((d) => d.customer?.name).map((d) => [d.customer.name, d.customer])).values()];
  return (
    <section className="panel">
      <div className="panelhead"><div><h3>Customer directory</h3><p>Collected automatically from your saved documents.</p></div></div>
      {cs.length ? <div className="customergrid">{cs.map((c) => (
        <div className="customer" key={c.name}><div className="avatar">{c.name.slice(0, 2).toUpperCase()}</div><b>{c.name}</b><span>{c.contact || "No contact added"}</span><small>{c.gstin || "GSTIN not provided"}</small></div>
      ))}</div> : <div className="empty">Customer records will appear here after you save a document.</div>}
    </section>
  );
}

/* ---------------- settings ---------------- */
function SettingsPage({ company, save, g, notify, reload }) {
  const [c, setC] = useState(company);
  useEffect(() => { setC(company); }, [company]);
  const field = (k, label) => <label key={k}>{label}<input value={c[k] || ""} onChange={(e) => setC({ ...c, [k]: e.target.value })} /></label>;
  const readImage = (file, key, max = 400000) => {
    if (!file) return; if (file.size > max) { notify(`Image too large (keep under ${Math.round(max / 1000)} KB)`, true); return; }
    const r = new FileReader(); r.onload = () => setC((x) => ({ ...x, [key]: r.result })); r.readAsDataURL(file);
  };
  const numbering = c.numbering || {};
  const nextInvoice = (numbering.seeds?.invoice ?? 9) + 1;
  const nextQuote = (numbering.seeds?.quotation ?? 20) + 1;
  const setNumbering = (patch) => setC((x) => ({ ...x, numbering: { ...(x.numbering || {}), ...patch } }));
  const onSave = () => save({ ...c, numbering: {
    prefix: numbering.prefix || "PVSOL.PV", autoFinancialYearRollover: numbering.autoFinancialYearRollover !== false,
    seeds: { invoice: Math.max(0, Number(nextInvoice) - 1), quotation: Math.max(0, Number(nextQuote) - 1) } } });

  return (
    <>
      <GooglePanel g={g} notify={notify} reload={reload} />
      <section className="panel formpanel">
        <div className="panelhead"><div><h3>Company profile</h3><p>These details appear on generated quotations and invoices.</p></div></div>
        <div className="formgrid">
          {field("name", "Business name")}{field("gstin", "GSTIN")}
          <label className="wide">Registered / business address<input value={c.address || ""} onChange={(e) => setC({ ...c, address: e.target.value })} /></label>
          {field("phone", "Phone number")}{field("email", "Footer email")}{field("headerEmail", "Quotation header email")}{field("contact", "Authorised contact name")}
          {field("bank", "Bank name")}{field("branch", "Bank branch")}{field("account", "Account number")}{field("ifsc", "IFSC code")}
        </div>
      </section>
      <section className="panel formpanel">
        <div className="panelhead"><div><h3>Logo &amp; signature</h3><p>Shown on printed documents. Keep images under 400&nbsp;KB (stored on this device).</p></div></div>
        <div className="brandingrow">
          {[["logo", "Company logo"], ["signature", "Signature"]].map(([key, label]) => (
            <div className="brandingbox" key={key}>
              <span>{label}</span>
              {c[key] ? <img src={c[key]} alt={label} className="brandpreview" /> : <div className="brandph">No {label.toLowerCase()}</div>}
              <div className="brandbtns">
                <label className="btn secondary"><UploadCloud size={15} /> Upload<input type="file" accept="image/*" hidden onChange={(e) => readImage(e.target.files[0], key)} /></label>
                {c[key] && <button className="btn secondary" onClick={() => setC({ ...c, [key]: "" })}>Remove</button>}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="panel formpanel">
        <div className="panelhead"><div><h3>Document numbering</h3><p>Numbers are assigned automatically and locked once a document is saved.</p></div></div>
        <div className="formgrid">
          <label>Number prefix<input value={numbering.prefix || "PVSOL.PV"} onChange={(e) => setNumbering({ prefix: e.target.value })} /></label>
          <label>Financial-year rollover<select value={numbering.autoFinancialYearRollover === false ? "off" : "on"} onChange={(e) => setNumbering({ autoFinancialYearRollover: e.target.value === "on" })}>
            <option value="on">Automatic (every April)</option><option value="off">Off</option></select></label>
          <label>Next invoice number<input type="number" min="1" value={nextInvoice} onChange={(e) => setNumbering({ seeds: { ...(numbering.seeds || {}), invoice: Math.max(0, Number(e.target.value) - 1) } })} /></label>
          <label>Next quotation number<input type="number" min="1" value={nextQuote} onChange={(e) => setNumbering({ seeds: { ...(numbering.seeds || {}), quotation: Math.max(0, Number(e.target.value) - 1) } })} /></label>
        </div>
        <p className="muted" style={{ textAlign: "left" }}>Preview: invoice <b>{numPreview("invoice", numbering, nextInvoice)}</b> · quotation <b>{numPreview("quotation", numbering, nextQuote)}</b>.</p>
      </section>
      <button className="btn primary" onClick={onSave}>Save settings</button>
    </>
  );
}
function numPreview(type, numbering, nextSeq) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const start = m >= 3 ? y : y - 1, fy = `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
  const prefix = numbering.prefix || "PVSOL.PV", n = String(nextSeq).padStart(3, "0");
  return type === "invoice" ? `${prefix}/${fy}/IN - ${n}` : `${prefix}/${fy}/Q N-${n}`;
}

function GooglePanel({ g, notify, reload }) {
  const [cid, setCid] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { gsync.init(); }, []);
  const saveId = async () => { try { await gsync.saveClientId(cid); notify("Client ID saved"); } catch (e) { notify(e.message, true); } };
  const connect = async () => { setBusy(true); try { await gsync.connect(); await reload(); notify("Connected to Google Drive"); } catch (e) { notify(e.message || "Connect failed", true); } finally { setBusy(false); } };
  const disconnect = async () => { if (!confirm("Disconnect Google? Your data stays on this device.")) return; await gsync.disconnect(); notify("Disconnected"); };
  const pull = async () => { if (!confirm("Pull from Google Drive and REPLACE the data on this device?")) return; setBusy(true); try { await gsync.pullNow(); await reload(); notify("Pulled latest from Drive"); } catch (e) { notify(e.message, true); } finally { setBusy(false); } };
  const syncNow = async () => { setBusy(true); try { await gsync.syncNow(); notify("Synced to Drive"); } catch (e) { notify(e.message, true); } finally { setBusy(false); } };

  return (
    <section className="panel formpanel google">
      <div className="panelhead"><div><h3>Backup &amp; sync — Google Drive</h3>
        <p>{g.connected ? <>Your data is mirrored to a Google Sheet in your Drive{g.email ? <> ({g.email})</> : ""}.</> : "Your data is saved on this device. Connect Google to also keep a copy in your Drive and use it across devices."}</p></div>
        <span className={`dot ${g.connected ? "green" : ""}`}></span>
      </div>

      {!g.connected && (
        <>
          <div className="gnote"><AlertCircle size={16} /><div>One-time setup: paste your Google <b>Client ID</b> (no secret needed). See <b>SETUP-GOOGLE.md</b> — about 5 minutes. The app works fully without this; Google is only for cloud backup &amp; multi-device.</div></div>
          <div className="formgrid"><label className="wide">Google OAuth Client ID<input value={cid} onChange={(e) => setCid(e.target.value)} placeholder="xxxxxxxx.apps.googleusercontent.com" /></label></div>
          <div className="gbtns">
            <button className="btn secondary" disabled={!cid} onClick={saveId}>Save Client ID</button>
            <button className="btn primary" disabled={!g.configured || busy} onClick={connect}><Link2 size={16} /> Connect Google</button>
          </div>
        </>
      )}

      {g.connected && (
        <>
          <p className="connected"><CheckCircle2 size={16} /> Connected{g.email ? <> as <b>{g.email}</b></> : ""}{g.lastSyncAt ? <span className="muted"> · last synced {new Date(g.lastSyncAt).toLocaleString()}</span> : ""}</p>
          {g.error && <p className="muted" style={{ color: "#bb2d2d", textAlign: "left" }}>Last sync error: {g.error}</p>}
          <div className="gbtns">
            <button className="btn primary" disabled={busy} onClick={syncNow}><Cloud size={15} /> Sync now (this device → Drive)</button>
            <button className="btn secondary" disabled={busy} onClick={pull}><DownloadCloud size={15} /> Pull from Drive</button>
            {gsync.spreadsheetUrl() && <a className="btn secondary" href={gsync.spreadsheetUrl()} target="_blank" rel="noreferrer"><FileText size={15} /> Open the Sheet</a>}
            <button className="btn secondary danger" onClick={disconnect}><LogOut size={15} /> Disconnect</button>
          </div>
          <p className="muted" style={{ textAlign: "left" }}>Tip: edits on this device sync to Drive automatically. On another device, tap <b>Pull from Drive</b> to get the latest.</p>
        </>
      )}
    </section>
  );
}

/* ---------------- editor ---------------- */
function Editor({ doc, company, onSave, onCancel, onRecordPayment, onRemovePayment, notify }) {
  const [d, setD] = useState(() => JSON.parse(JSON.stringify(doc)));
  const [preview, setPreview] = useState(false);
  const update = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const customer = (k, v) => setD((x) => ({ ...x, customer: { ...x.customer, [k]: v } }));

  useEffect(() => {
    if (d._saved) return; let alive = true;
    repo.previewNextNumber(d.type, d.date).then((n) => { if (alive) setD((x) => ({ ...x, number: n })); }).catch(() => {});
    return () => { alive = false; };
  }, [d.date]);

  const addItem = () => update("items", [...d.items, { description: "", ...(d.type === "invoice" ? { hsn: "" } : {}), qty: 1, rate: 0 }]);
  const patchItem = (i, k, v) => update("items", d.items.map((x, n) => n === i ? { ...x, [k]: v } : x));
  const removeItem = (i) => update("items", d.items.filter((_, n) => n !== i));
  const { subtotal, tax } = totalsOf(d);
  const same = d.customer.stateCode === "36";
  const mode = d.taxMode === "auto" ? (same ? "split" : "igst") : d.taxMode;
  const taxA = mode === "split" ? tax / 2 : 0, taxB = mode === "split" ? tax / 2 : tax;
  const addBomSection = () => update("bom", [...(d.bom || []), { section: "New section", rows: [{ description: "", qty: "", unit: "Nos", make: "" }] }]);
  const patchBom = (si, ri, k, v) => update("bom", d.bom.map((s, i) => i !== si ? s : { ...s, rows: s.rows.map((r, j) => j === ri ? { ...r, [k]: v } : r) }));
  const patchSection = (si, v) => update("bom", d.bom.map((s, i) => i === si ? { ...s, section: v } : s));
  const addBomRow = (si) => update("bom", d.bom.map((s, i) => i === si ? { ...s, rows: [...s.rows, { description: "", qty: "", unit: "Nos", make: "" }] } : s));
  const delBomRow = (si, ri) => update("bom", d.bom.map((s, i) => i === si ? { ...s, rows: s.rows.filter((_, j) => j !== ri) } : s));

  return (
    <div className="editor">
      <div className="editorbar">
        <button className="back" onClick={onCancel}><ArrowLeft size={17} /> Back</button>
        <div className="editorbuttons">
          <button className="btn secondary" onClick={() => setPreview(!preview)}><Eye size={16} />{preview ? "Close preview" : "Preview / PDF"}</button>
          <button className="btn primary" onClick={() => onSave(d)}>Save document</button>
        </div>
      </div>
      {preview ? (
        <PrintDocument doc={d} company={company} mode={mode} subtotal={subtotal} taxA={taxA} taxB={taxB} total={subtotal + tax} notify={notify} />
      ) : (
        <>
          <div className="formintro"><span className="pill">{d.type}</span><h2>{d.type === "quotation" ? "Build a quotation" : "Create a GST invoice"}</h2>
            <p>{d._fromQuote ? `Converted from quotation ${d._fromQuote}. ` : ""}The PDF preview follows your PV Solutions format.</p></div>
          <div className="panel formpanel"><h3>Document information</h3>
            <div className="formgrid">
              <label>Document number <span className="autobadge">auto</span><input value={d.number} readOnly className="readonly" title="Assigned automatically and locked once saved" /></label>
              <label>Document date<input type="date" value={d.date} onChange={(e) => update("date", e.target.value)} /></label>
              {d.type === "quotation" && <label className="wide">Project / subject<input value={d.subject || ""} onChange={(e) => update("subject", e.target.value)} placeholder="e.g. UPS Panel" /></label>}
            </div>
          </div>
          <div className="panel formpanel"><h3>Customer details</h3>
            <div className="formgrid">{[["name", "Customer / company name"], ["address", "Billing address"], ["contact", "Contact number"], ["email", "Email address"], ["gstin", "Customer GSTIN"], ["state", "State"], ["stateCode", "State code"]].map(([k, l]) => (
              <label key={k} className={k === "address" ? "wide" : ""}>{l}<input value={d.customer[k] || ""} onChange={(e) => customer(k, e.target.value)} /></label>))}</div>
          </div>
          <div className="panel formpanel">
            <div className="panelhead"><div><h3>{d.type === "quotation" ? "Quoted items" : "Invoice items"}</h3><p>Line totals calculate automatically.</p></div><button className="btn secondary" onClick={addItem}><Plus size={15} /> Add line</button></div>
            <div className="lineitems">{d.items.map((x, i) => (
              <div className="lineitem" key={i}>
                <label className="desc">Description<input value={x.description} onChange={(e) => patchItem(i, "description", e.target.value)} /></label>
                {d.type === "invoice" && <label>HSN<input value={x.hsn || ""} onChange={(e) => patchItem(i, "hsn", e.target.value)} /></label>}
                <label>Qty<input type="number" min="0" value={x.qty} onChange={(e) => patchItem(i, "qty", e.target.value)} /></label>
                <label>Rate (₹)<input type="number" min="0" value={x.rate} onChange={(e) => patchItem(i, "rate", e.target.value)} /></label>
                <div className="lineamount"><span>Amount</span><b>₹{money(Number(x.qty || 0) * Number(x.rate || 0))}</b></div>
                <button className="iconbtn" onClick={() => removeItem(i)}><Trash2 size={16} /></button>
              </div>))}</div>
            <div className="totals"><span>Subtotal</span><b>₹{money(subtotal)}</b></div>
            {d.type === "invoice" && (<>
              <div className="formgrid taxcontrols">
                <label>GST rate (%)<input type="number" value={d.taxRate} onChange={(e) => update("taxRate", e.target.value)} /></label>
                <label>Tax type<select value={d.taxMode || "auto"} onChange={(e) => update("taxMode", e.target.value)}><option value="auto">Automatic (based on state)</option><option value="split">CGST + SGST</option><option value="igst">IGST</option></select></label>
              </div>
              <div className="totals"><span>{mode === "split" ? "CGST" : "IGST"} ({mode === "split" ? Number(d.taxRate) / 2 : d.taxRate}%)</span><b>₹{money(mode === "split" ? taxA : taxB)}</b></div>
              {mode === "split" && <div className="totals"><span>SGST ({Number(d.taxRate) / 2}%)</span><b>₹{money(taxB)}</b></div>}
              <div className="grandtotal"><span>Grand total</span><b>₹{money(subtotal + tax)}</b></div>
              <p className="muted">In words: {amountWords(subtotal + tax)}</p>
            </>)}
          </div>
          {d.type === "invoice" && (
            <PaymentsPanel doc={d} total={subtotal + tax}
              onRecord={(p) => d._saved ? onRecordPayment(d._id, p) : notify("Save the invoice first, then record payments", true)}
              onRemove={(pid) => onRemovePayment(d._id, pid)} canEdit={d._saved} />
          )}
          {d.type === "quotation" ? (<>
            <div className="panel formpanel"><h3>Terms &amp; conditions</h3>
              <div className="formgrid">{["firm", "taxNote", "transport", "payment", "delivery", "validity"].map((k) => (
                <label key={k}>{({ firm: "Firm / delivery basis", taxNote: "Taxes", transport: "Transport", payment: "Payment terms", delivery: "Delivery", validity: "Validity" })[k]}<input value={d[k] || ""} onChange={(e) => update(k, e.target.value)} /></label>))}</div>
            </div>
            <div className="panel formpanel">
              <div className="panelhead"><div><h3>Bill of Material</h3><p>Organise components into sections, matching your existing pages.</p></div><button className="btn secondary" onClick={addBomSection}><Plus size={15} /> Add section</button></div>
              {(d.bom || []).map((s, si) => (
                <div className="bomsection" key={si}>
                  <label>Section title<input value={s.section} onChange={(e) => patchSection(si, e.target.value)} /></label>
                  <div className="bomhead"><span>Description</span><span>Quantity</span><span>Unit</span><span>Make</span><span></span></div>
                  {s.rows.map((r, ri) => (
                    <div className="bomrow" key={ri}>
                      <input placeholder="e.g. 250A 4P MCCB" value={r.description} onChange={(e) => patchBom(si, ri, "description", e.target.value)} />
                      <input placeholder="2" value={r.qty} onChange={(e) => patchBom(si, ri, "qty", e.target.value)} />
                      <input placeholder="Nos" value={r.unit} onChange={(e) => patchBom(si, ri, "unit", e.target.value)} />
                      <input placeholder="LK" value={r.make} onChange={(e) => patchBom(si, ri, "make", e.target.value)} />
                      <button className="iconbtn" onClick={() => delBomRow(si, ri)}><Trash2 size={15} /></button>
                    </div>))}
                  <button className="textbtn" onClick={() => addBomRow(si)}>+ Add BOM item</button>
                </div>))}
            </div>
          </>) : (
            <div className="panel formpanel"><h3>Invoice notes</h3><label>Additional notes<textarea value={d.notes || ""} onChange={(e) => update("notes", e.target.value)} /></label></div>
          )}
          <div className="editorfooter"><button className="btn secondary" onClick={onCancel}>Cancel</button><button className="btn primary" onClick={() => onSave(d)}>Save {d.type}</button></div>
        </>
      )}
    </div>
  );
}

function PaymentsPanel({ doc, total, onRecord, onRemove, canEdit }) {
  const [amount, setAmount] = useState(""); const [date, setDate] = useState(today());
  const [mode, setMode] = useState("Bank transfer"); const [note, setNote] = useState("");
  const paid = paidOf(doc.payments); const balance = Math.max(0, total - paid); const status = statusOf(doc);
  const submit = () => { const amt = Number(amount); if (!amt || amt <= 0) return; onRecord({ amount: amt, date, mode, note, docNumber: doc.number }); setAmount(""); setNote(""); };
  return (
    <div className="panel formpanel">
      <div className="panelhead"><div><h3>Payments &amp; status</h3><p>Record part or full payments against this invoice.</p></div><StatusPill status={status} /></div>
      <div className="paysummary">
        <div><span>Invoice total</span><b>₹{money(total)}</b></div>
        <div><span>Received</span><b>₹{money(paid)}</b></div>
        <div className={balance > 0.01 ? "due" : ""}><span>Balance</span><b>₹{money(balance)}</b></div>
      </div>
      {!canEdit && <p className="muted" style={{ textAlign: "left" }}>Save the invoice to start recording payments.</p>}
      {canEdit && (<>
        {(doc.payments || []).length > 0 && (
          <div className="tablewrap"><table>
            <thead><tr><th>DATE</th><th>AMOUNT</th><th>MODE</th><th>NOTE</th><th></th></tr></thead>
            <tbody>{doc.payments.map((p) => (<tr key={p.id}><td>{fmtDate(p.date)}</td><td>₹{money(p.amount)}</td><td>{p.mode}</td><td>{p.note}</td><td><button className="iconbtn" onClick={() => onRemove(p.id)}><Trash2 size={15} /></button></td></tr>))}</tbody>
          </table></div>
        )}
        <div className="payform">
          <label>Amount (₹)<input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label>Mode<select value={mode} onChange={(e) => setMode(e.target.value)}><option>Bank transfer</option><option>UPI</option><option>Cash</option><option>Cheque</option><option>Card</option></select></label>
          <label>Note<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="optional" /></label>
          <button className="btn primary" onClick={submit}><Plus size={15} /> Record</button>
          {balance > 0.01 && <button className="btn secondary" onClick={() => setAmount(String(round2(balance)))}>Full balance</button>}
        </div>
      </>)}
    </div>
  );
}

/* ---------------- print / PDF ---------------- */
function LogoMark({ company }) {
  if (company.logo) return <div className="pvlogo"><img src={company.logo} alt="logo" className="pvlogo-img" /></div>;
  return <div className="pvlogo">PV<small>SOLUTIONS</small></div>;
}
function Signature({ company }) {
  return <>{company.signature && <img src={company.signature} alt="signature" className="sign-img" />}<b>For {company.name}</b><strong>Authorised Signatory</strong></>;
}
function PrintDocument({ doc, company, mode, subtotal, taxA, taxB, total, notify }) {
  const inv = doc.type === "invoice"; const areaRef = useRef(null); const [busy, setBusy] = useState(false);
  const download = async () => { setBusy(true); try { await exportElementToPdf(areaRef.current, safeFileName(doc.number || doc.type) + ".pdf"); } catch (e) { notify && notify("PDF export failed: " + e.message, true); } finally { setBusy(false); } };
  return (
    <div className="printarea">
      <div className="printtoolbar"><span>Document preview · A4</span>
        <div className="editorbuttons">
          <button className="btn secondary" onClick={() => window.print()}><Printer size={16} /> Print</button>
          <button className="btn primary" onClick={download} disabled={busy}><Download size={16} /> {busy ? "Preparing…" : "Download PDF"}</button>
        </div>
      </div>
      <div ref={areaRef}>
        {!inv ? (<>
          <article className="paper quotationpaper">
            <header className="qhead"><LogoMark company={company} /><div><h1>{company.name}</h1><b>{company.address}</b><b>EMAIL : {company.headerEmail}</b></div></header>
            <h2 className="doctitle">QUOTATION</h2>
            <div className="docmeta"><b>{doc.number}</b><b>DATE : {fmtDate(doc.date)}</b></div>
            <p>Dear Sir, {doc.customer.name}{doc.customer.address ? ", " + doc.customer.address : ""}.</p>
            <p className="intro">{doc.intro || "We thank for your enquiry and as per your request here is the quotation for your project."}</p>
            <table className="qtable"><thead><tr><th>S.NO</th><th>Description</th><th>Quantity</th><th>Unit Rate</th><th>Total Amount</th></tr></thead>
              <tbody>{doc.items.map((x, i) => (<tr key={i}><td>{i + 1}.</td><td>{x.description}</td><td>{x.qty}</td><td>{money(x.rate)}</td><td>{money(Number(x.qty || 0) * Number(x.rate || 0))}</td></tr>))}</tbody></table>
            <div className="termsign">
              <div><h3>Terms &amp; Conditions :</h3>{[["Firm", doc.firm], ["Taxes", doc.taxNote], ["Transport", doc.transport], ["Payment", doc.payment], ["Delivery", doc.delivery], ["Validity", doc.validity]].map(([a, b], i) => (<p key={i}>{i + 1}.<b>{a} :</b> {b}</p>))}</div>
              <div><Signature company={company} /></div>
            </div>
            <div className="bankbox"><b>Bank Details :</b><p><b>Name :</b> {company.name}</p><p><b>Bank Name :</b> {company.bank}</p><p><b>Branch Name :</b> {company.branch}</p><p><b>A/c No :</b> {company.account}</p><p><b>IFSC Code :</b> {company.ifsc}</p></div>
            <Footer company={company} />
          </article>
          {(doc.bom || []).map((section, si) => (
            <article className="paper bompaper" key={si}>
              <table className="bomtable"><thead><tr><th colSpan="5" className="yellow center">Bill of Material</th></tr><tr><th>S.NO</th><th>Description</th><th>Quantity</th><th>Units</th><th>Make</th></tr></thead>
                <tbody><tr><td></td><td className="yellow"><b>{section.section}</b></td><td></td><td></td><td></td></tr>
                  {section.rows.map((r, ri) => (<tr key={ri}><td>{ri + 1}</td><td>{r.description}</td><td>{r.qty}</td><td>{r.unit}</td><td>{r.make}</td></tr>))}</tbody></table>
              <Footer company={company} />
            </article>))}
        </>) : (
          <article className="paper invoicepaper">
            <header className="invhead"><div><h1>{company.name}</h1><h2>INVOICE</h2></div><LogoMark company={company} /></header>
            <div className="invmeta"><b>{doc.number}</b><b>Issued Date : {fmtDate(doc.date)}</b></div>
            <div className="parties">
              <div><b>FROM :</b><h3>{company.name}</h3><p>{company.address}</p><b>GSTIN - {company.gstin}</b></div>
              <div><b>ISSUED TO :</b><h3>{doc.customer.name}</h3><p>{doc.customer.address}</p><p>State Name : {doc.customer.state || "Telangana"}, Code : {doc.customer.stateCode || "36"}</p><p>Contact No. : {doc.customer.contact}</p><p>Email : {doc.customer.email}</p><b>GSTIN - {doc.customer.gstin}</b></div>
            </div>
            <table className="invtable"><thead><tr><th>DESCRIPTION</th><th>HSN</th><th>QTY</th><th>PRICE</th><th>AMOUNT</th></tr></thead>
              <tbody>{doc.items.map((x, i) => (<tr key={i}><td>{i + 1}. {x.description}</td><td>{x.hsn}</td><td>{Number(x.qty).toFixed(2)}</td><td>{money(x.rate)}</td><td>{money(Number(x.qty || 0) * Number(x.rate || 0))}</td></tr>))}</tbody></table>
            <div className="invtotal"><div><b>Subtotal</b><span>{money(subtotal)}</span></div>
              {mode === "split" ? (<><div><b>CGST</b><span>{money(taxA)}</span></div><div><b>SGST</b><span>{money(taxB)}</span></div></>) : <div><b>IGST</b><span>{money(taxB)}</span></div>}
              <div className="grand"><b>Total</b><b>{money(total)}</b></div></div>
            <p className="words"><b>IN WORDS :</b> {amountWords(total)}</p>
            {doc.notes && <p>{doc.notes}</p>}
            <div className="payment"><div><b>PAYMENT TO :</b><p>{company.name}</p><p>Account No. : {company.account}</p><p>Account Name : {company.name}</p><p>Branch : {company.branch}</p><p>IFSC CODE : {company.ifsc}</p></div><div className="sign"><Signature company={company} /></div></div>
            <Footer company={company} />
          </article>
        )}
      </div>
    </div>
  );
}
function Footer({ company }) {
  return <footer className="docfooter"><span>Location : Hyderabad<br />Mail : {company.email}</span><span>PH.NO : {company.phone}<br />{company.contact}</span></footer>;
}
