# MacroLedger — Food, Macro & Weight Tracker

A fast, clean, mobile-first **React + TypeScript PWA** (similar in spirit to MyNetDiary, without bloat) that stores all your logs inside a dedicated **`FoodTracker`** folder in your Google Drive / Google Sheets, and deploys directly to **GitHub Pages** at `https://jhildebrand1.github.io/food-tracker/`.

## Features
- **Smart Launch & 2:00 AM Rollover**:
  - Late-night entries before `2:00 AM` count toward the previous day automatically (configurable).
  - Opens to **Today's Dashboard** (Add Weight front & center + Quick Week Recap) on a fresh day, then switches to opening straight into **Add Data** once you've logged food today.
- **Zero-Friction Food Logging**:
  - **Search & Recent**: 1-tap re-logging from your personal history + Open Food Facts web search + portion multipliers (`0.5x`, `1x`, `1.5x`, `2x`).
  - **Scan Barcode**: Live camera scanner or barcode photo upload via `@zxing/browser` + Open Food Facts lookup (with 1-tap Ask Gemini fallback).
  - **Ask Gemini**: Optional meal/label photo + text description -> splits multi-item meals into editable rows with a **"Refine"** prompt loop before logging.
  - **Quick Add**: Fast raw calories & macros entry.
- **Date Guardrail**: Defaults to Today; editing past/future dates shows a banner and asks confirmation (`"Save to Dec 15"` vs `"Switch to Today & Save"`).
- **Daily & Weekly Limits**: Tracks remaining **Calories, Protein, Carbs, and Fat** for both today and the active week, with optional TDEE calculator suggestions.
- **Trends (Display Data)**: Weight (raw + 7-day rolling trend) and Calorie/Macro charts across **Day / Week / Month / Year**, with tap-to-inspect day breakdowns.
- **Safe Google Drive Isolation**: Uses the `drive.file` scope so it can **only** touch the `FoodTracker` folder and `FoodTracker Data` Google Sheet it creates — never your other Drive files or Sheets.
- **Offline-Resilient**: Instant local IndexedDB updates + automatic background sync queue to Google Sheets. Also includes **Local Demo Mode** so you can test right away with zero cloud setup.

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. You can click **Try Local Demo Mode** immediately to explore the UI with sample history, or wire in your Google OAuth Client ID below.

---

## Setting Up Credentials (Google Sign-In + Gemini API Key)

### 1. Creating a Gemini API Key (for "Ask Gemini")
> **Important Note:** A consumer **Google AI Plus / Pro** subscription (for gemini.google.com chat) is separate from API keys, **but** Google AI Studio lets you generate an API key with a **free tier** for Gemini Flash models (no credit card required to get started).

1. Visit **[Google AI Studio](https://aistudio.google.com/)** and sign in with your Google account.
2. Click **Get API key** (left sidebar) → **Create API key**.
3. Create a key in a new or existing Google Cloud project and copy the key (starts with `AIza...`).
4. **Never commit this key to Git.** Open MacroLedger → **Settings → Ask Gemini API Key** (or paste it directly inside the **Ask Gemini** tab).
   - It is saved privately in your browser's `localStorage` and (optionally) synced across your devices inside your hidden Google Drive `appDataFolder`.

### 2. Creating a Google OAuth Client ID (for Google Login & Google Sheets Backend)
A static web app on GitHub Pages needs a free **Google OAuth 2.0 Web Client ID** (this is a public client identifier, not a secret):

1. Go to **[Google Cloud Console](https://console.cloud.google.com/)** and create a new project (e.g. `MacroLedger`).
2. Navigate to **APIs & Services → Library** and enable:
   - **Google Drive API**
   - **Google Sheets API**
3. Navigate to **APIs & Services → OAuth consent screen**:
   - Choose **External** (for personal/multi-user testing) → fill App Name (`MacroLedger`) and your email.
   - Under **Test users**, add your own Gmail address (and any extra user emails if you add family/friends later before publishing!).
4. Navigate to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins** (add both!):
     - `http://localhost:5173`
     - `https://jhildebrand1.github.io`
   - Copy the generated **Client ID** (`xxxxx.apps.googleusercontent.com`).
5. Use the Client ID in either of two ways:
   - **Option A (Recommended for local + GitHub Pages):**
     - Local: copy `.env.example` to `.env` and set `VITE_GOOGLE_CLIENT_ID=your-client-id`.
     - GitHub Pages: in your GitHub repo go to **Settings → Secrets and variables → Actions → Variables** and add variable `VITE_GOOGLE_CLIENT_ID`.
   - **Option B (No rebuild needed):** Paste the Client ID straight into the Welcome screen or **Settings → Google OAuth Client ID** in the app.

See [docs/GOOGLE_SETUP.md](./docs/GOOGLE_SETUP.md) for troubleshooting tips (e.g., testing mode 7-day token behavior and multi-user readiness).

---

## Deploying to GitHub Pages (`jhildebrand1/food-tracker`)

1. Initialize and link your repo (if not yet pushed):
   ```bash
   git add .
   git commit -m "Initial MacroLedger app"
   git branch -M main
   git remote add origin https://github.com/jhildebrand1/food-tracker.git
   git push -u origin main
   ```
2. In GitHub repo **Settings → Pages**:
   - Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Every push to `main` runs `npm test`, builds with `VITE_BASE_PATH=/food-tracker/`, and deploys to `https://jhildebrand1.github.io/food-tracker/`.

---

## Multi-User Architecture Note
Currently designed for single-account daily tracking, while already isolating IndexedDB snapshots, sync queues, and Gemini keys by Google Account ID (`sub`), and creating each user's own `FoodTracker/FoodTracker Data` Google Sheet inside their own Drive. Expanding to an account switcher / multi-profile view later only requires adding a stored-accounts picker on top of the existing keyed store.
