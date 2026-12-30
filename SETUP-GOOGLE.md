# Connecting Google Drive (one-time, ~5 minutes)

This lets the app keep a copy of your quotations and invoices in a **Google Sheet in your
own Google Drive**, and use the same data across devices. It's free. You only need a
**Client ID** — there's **no secret** and **no server**, because the app signs in directly
from the browser.

You'll paste the Client ID into the app at **Settings → Backup & sync → Google Drive**.

---

## Step 1 — Create a Google Cloud project

1. Go to https://console.cloud.google.com/ and sign in with your business Google account.
2. Project dropdown (top bar) → **New Project** → name it `PV Solutions Manager` → **Create**.
3. Make sure that project is selected.

## Step 2 — Enable the APIs

1. **APIs & Services → Library**.
2. Open **Google Sheets API** → **Enable**.
3. Open **Google Drive API** → **Enable**.

## Step 3 — Configure the consent screen

1. **APIs & Services → OAuth consent screen**.
2. User type **External** → **Create**.
3. App name (`PV Solutions Business Manager`), your support email, and a developer contact
   email at the bottom → **Save and continue**.
4. **Scopes**: skip → **Save and continue**.
5. **Test users**: **Add users** → add your own Gmail → **Save and continue**.
6. For everyday use without weekly re-logins, later click **Publish app** (see note at end).

## Step 4 — Create the Client ID

1. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
2. **Application type: Web application**. Name it `PV Manager Web`.
3. Under **Authorised JavaScript origins**, add **every address you'll open the app from**,
   for example:
   - `http://localhost:5173` (running it on your computer during development)
   - `https://your-app-name.netlify.app` (or wherever you host it — your real HTTPS URL)
   > These are **origins only** — no path, no trailing slash. You do **not** need to add any
   > "redirect URI" for this app.
4. Click **Create** and copy the **Client ID** (looks like `…apps.googleusercontent.com`).
   You can ignore the client secret — it isn't used.

## Step 5 — Connect in the app

1. Open the app → **Settings → Backup & sync — Google Drive**.
2. Paste the **Client ID** → **Save Client ID**.
3. Click **Connect Google** → choose your account → approve.
   - If you see **"Google hasn't verified this app"**, that's expected for your own app:
     **Advanced → Go to … (unsafe) → Allow**.
4. Done — the app creates the Sheet in your Drive and starts syncing. On another device,
   open the app, connect the same Google account, and tap **Pull from Drive**.

---

## Keep yourself signed in (recommended)

While the consent screen is in **Testing**, Google may sign you out about every 7 days.
To avoid that: **OAuth consent screen → Publish app → Confirm** (Production). Because the app
uses a "sensitive" scope (Sheets) and isn't Google-verified, you'll click through the
"unverified app" notice once — normal for a private, single-business tool using your own data.

## What access does it get?

- **Google Sheets** — to read/write your business data in the one spreadsheet.
- **Google Drive (drive.file)** — only files this app creates; it can't see your other files.
- **Email** — to show which account is connected.

## Troubleshooting

- *"redirect_uri_mismatch" or "origin not allowed"* → the address you're opening the app from
  isn't listed under **Authorised JavaScript origins** (Step 4.3). Add the exact origin
  (scheme + host + port, no path) and try again.
- *Signed out after a week* → publish the consent screen to **Production**.
- *Blocked / app not verified* → Advanced → proceed (Step 5).
- *Start over* → Settings → **Disconnect**, then connect again. Your device data is untouched.
