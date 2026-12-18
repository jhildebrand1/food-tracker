# Google Cloud & AI Studio Setup Guide

## Why Two Credentials?
1. **Google OAuth Web Client ID**: Lets the browser app sign you in with Google and read/write your `FoodTracker` folder & Sheet via the `drive.file` scope (and optional hidden `drive.appdata` scope).
2. **Google AI Studio Gemini API Key**: Powers **Ask Gemini** (food photo + text macro estimation). Stored in browser `localStorage` and optionally synced via Drive's hidden `appDataFolder` — never checked into Git.

---

## Step-by-Step: Google OAuth Client ID

1. **Create Project**:
   - Open https://console.cloud.google.com/
   - Click the project dropdown → **New Project** → name it `MacroLedger` → **Create**.

2. **Enable APIs**:
   - Open **APIs & Services → Library**.
   - Search **Google Drive API** → **Enable**.
   - Search **Google Sheets API** → **Enable**.

3. **Configure Consent Screen**:
   - Open **APIs & Services → OAuth consent screen** (or **Google Auth Platform** in the newer console UI).
   - Select **External**, enter App name (`MacroLedger`) and your email.
   - Under **Audience / Test users**, add your Gmail address (and any friends/family if you share the app while in Testing status; up to 100 test users are supported without needing Google App Verification).
   - Under **Data Access / Scopes**, the app requests at sign-in:
     - `openid`, `profile`, `email`
     - `https://www.googleapis.com/auth/drive.file`
     - `https://www.googleapis.com/auth/drive.appdata`

4. **Create OAuth Client ID**:
   - Go to **Credentials → Create Credentials → OAuth client ID**.
   - Type: **Web application**.
   - **Authorized JavaScript origins**:
     - `http://localhost:5173`
     - `https://jhildebrand1.github.io`
   - Leave **Authorized redirect URIs** blank (Google Identity Services token flow uses popup/origins).
   - Click **Create** and copy the Client ID (`*.apps.googleusercontent.com`).

---

## Step-by-Step: Gemini API Key

1. Open https://aistudio.google.com/
2. Click **Get API key** → **Create API key**.
3. Copy the key (`AIza...`).
4. Paste it in **MacroLedger → Settings → Ask Gemini API Key** and click **Save & Test**.

> **Note on Google AI Plus / Pro Plans:** Consumer Gemini web subscriptions (`gemini.google.com`) do not issue API keys automatically, but Google AI Studio provides a generous **free tier** for `gemini-2.5-flash` suitable for personal daily food logging.

---

## Troubleshooting

- **`redirect_uri_mismatch` or `origin_mismatch`**: Ensure `http://localhost:5173` (without trailing slash) and `https://jhildebrand1.github.io` (without `/food-tracker/` path!) are in **Authorized JavaScript origins**.
- **"Reconnect" pill appears after ~1 hour**: Google's browser OAuth access tokens last 1 hour. Click **Reconnect** in the header — edits you made offline or while expired are safely queued in IndexedDB and flush automatically once reconnected.
- **Multi-user support**: Each person who signs in with their Google account gets their own `FoodTracker` folder and `FoodTracker Data` spreadsheet in their own Google Drive, and their own isolated cache key (`sub`) in IndexedDB.
