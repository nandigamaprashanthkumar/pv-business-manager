# PV Solutions Business Manager — PWA

An installable **web app (PWA)** for PV Solutions: create quotations and GST invoices on
your **laptop and phone**, from one browser-based app. Every document is saved **on the
device** (works fully offline) and can be **synced to a Google Sheet in your Google Drive**
as the cloud copy. Invoice/quotation numbers are generated automatically.

No server to run or host logic — it's a static app plus your own Google account for sync.

---

## Features

- **Quotations** — commercial items + multi-section Bill of Material, in your PV Solutions layout.
- **GST invoices** — HSN, automatic CGST/SGST vs IGST by customer state, amount in words.
- **Automatic numbering** — `PVSOL.PV/2026-27/IN - 010` and `.../Q N-021`, auto April
  financial-year rollover, **locked once saved** (never duplicated or reused).
- **Payment tracking** — record part/full payments, Paid / Part-paid / Unpaid, outstanding totals.
- **Direct PDF export** — one-tap A4 PDF download, plus Print.
- **Logo & signature** — upload images that appear on documents (stored on the device).
- **Works offline** — local-first storage in the browser (IndexedDB); open and work with no internet.
- **Google Drive sync** — mirrors everything to a readable Google Sheet in your Drive; use the
  same data on another device by pulling it there.
- **Installable** — "Install" on laptop (Chrome/Edge) and "Add to Home Screen" on phone, so it
  opens like a normal app.

---

## Run it on your computer (development)

Requires **Node.js 20+** (https://nodejs.org).

```bash
npm install
npm run dev        # open the printed URL, usually http://localhost:5173
```

It works immediately, offline, saving to this browser. Google is optional (for cloud + phone).

Build the static app for hosting:

```bash
npm run build      # outputs the 'dist/' folder (static files)
npm run preview    # preview the built app locally
```

---

## Put it on your phone (and laptop) — hosting

A PWA must be served over **HTTPS** to install on a phone (localhost is fine on a computer).
Host the `dist/` folder on any static host — **Netlify, Vercel, Cloudflare Pages, GitHub
Pages, Firebase Hosting** all work and have free tiers. Then:

- **Laptop (Chrome/Edge):** open the URL → click the **Install** icon in the address bar
  (the app also shows an **Install app** button).
- **Phone (Android Chrome):** open the URL → menu → **Add to Home screen / Install app**.
- **iPhone (Safari):** open the URL → Share → **Add to Home Screen**.

> Want me to deploy it for you and hand back a ready URL? I can publish `dist/` to Netlify.

---

## Local *and* Google Drive — how storage works

- **Local (always on):** every quotation/invoice is stored on the device in the browser
  database. This is the primary copy and works with no internet.
- **Google Drive (optional cloud copy):** once you connect Google (Settings → Backup & sync),
  the app keeps a Google **Sheet** in your Drive — tabs for Documents, Payments, Settings,
  Counters — that you can open and read directly.
  - Edits on a device **sync up to Drive automatically**.
  - On another device, tap **Pull from Drive** to load the latest, then keep working.
  - Logo/signature images stay on the device (not copied into the Sheet) to keep it tidy.

One-time Google setup (about 5 minutes) is in **[SETUP-GOOGLE.md](./SETUP-GOOGLE.md)** — you
only need a **Client ID** (no secret, no backend).

---

## Numbering & financial year

Edit prefix and the "Next invoice/quotation number" in **Settings → Document numbering**.
Numbers continue within the current Indian financial year (Apr–Mar) and roll over
automatically every April. A saved document's number can't be changed or reused.

---

## Backups & safety

- With Google connected, your data lives in your Drive (versioned by Google) as well as on
  the device.
- Without Google, your data is in this browser only — install the app and connect Google, or
  use **Pull/Sync** to keep a Drive copy, so clearing browser data can't lose your records.
- Verify GST treatment, HSN codes, numbering and terms with your accountant before issuing
  real documents.

---

## Tech

React + Vite, `vite-plugin-pwa` (service worker + manifest), IndexedDB (`idb`) for local
storage, Google Identity Services + Sheets/Drive REST for sync, jsPDF + html2canvas for PDF.
Everything runs in the browser.
