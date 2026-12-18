# Project Summary & Build Status (`PLAN.md`)

## Implemented App: MacroLedger
A fast, low-graphics, mobile-first **React + Vite + TypeScript PWA** food, macro, and weight tracker hosted on GitHub Pages (`https://jhildebrand1.github.io/food-tracker/`), backed by a single multi-tab Google Sheet inside a dedicated Google Drive folder (`FoodTracker`).

## Key Features Built
- **Google Auth & Drive/Sheets Isolation** (`src/services/googleAuth.ts`, `src/services/googleSheets.ts`):
  - Uses GIS OAuth (`openid profile email`, `drive.file`, `drive.appdata`).
  - Auto-creates `FoodTracker/` -> `FoodTracker Data` with 4 tabs (`Settings`, `FoodLog`, `WeightLog`, `SavedFoods`) without touching any other Drive files or Sheets.
  - IndexedDB local cache + offline mutation queue (`src/storage/db.ts`, `src/storage/syncEngine.ts`), keyed per Google account `sub` (or `local-demo`) so multi-user switching can be added cleanly later.
  - Includes **Local Demo Mode** (`src/storage/demoSeed.ts`) for immediate testing before setting up Google Cloud credentials.
- **Logical Day (`2:00 AM`) & Smart Launch** (`src/utils/dates.ts`, `src/context/AppStateContext.tsx`):
  - Late-night entries before `2:00 AM` default to the previous logical day.
  - Opens to **Today** (Add Weight front & center + Quick Week Recap) on a new day until food is logged, then opens straight into **Add Data**.
  - `DateNavigator` + `ConfirmDateModal` warn and confirm (`Save to {date}` vs `Switch to Today & Save`) whenever logging to a date other than Today.
- **4 Food Entry Modes** (`src/pages/AddDataPage.tsx`):
  - **Search / Recent**: Personal history (`SavedFoods`) + Open Food Facts web search + `0.5x / 1x / 1.5x / 2x` multiplier + 1-tap Ask Gemini fallback.
  - **Barcode** (`src/components/BarcodeScanner.tsx`): Lazy-loaded `@zxing/browser` live camera scanner + barcode photo upload + Open Food Facts barcode lookup.
  - **Ask Gemini** (`src/components/AskGeminiPanel.tsx`, `src/services/gemini.ts`): Optional photo (compressed client-side) + text description -> editable multi-item breakdown + "Refine" follow-up loop using user-supplied Google AI Studio API key.
  - **Quick Add**: Minimal calories & P/C/F entry.
- **Daily & Weekly Budgets + Settings** (`src/components/RemainingBudgetBar.tsx`, `src/pages/SettingsPage.tsx`, `src/components/TdeeCalculatorModal.tsx`):
  - Tracks daily & weekly remaining Calories, Protein, Carbs, and Fat (`lbs`/`kg`, Monday/Sunday week start, Light/Dark theme, editable Display Name, optional TDEE calculator, JSON & CSV export).
- **Trends & Drill-Down** (`src/pages/TrendsPage.tsx`, `src/components/Charts.tsx`, `src/components/DayDetailDrawer.tsx`):
  - Weight chart (raw points + 7-day rolling trend) and Calorie/Macro chart across **Day / Week / Month / Year**, with tap-to-inspect `DayDetailDrawer`.
- **Docs & Deployment**:
  - `README.md` & `docs/GOOGLE_SETUP.md` (Google OAuth Client ID + Google AI Studio Gemini key instructions).
  - `.github/workflows/deploy.yml` (runs `npm test`, builds `/food-tracker/`, deploys to GitHub Pages).

## Verification
- `npm test`: 5 test files, 15 tests passing (`dates`, `nutrition`, `parsers/serialization`, `smartLaunch`, `App` end-to-end UI flow).
- `npm run build`: `tsc -b && vite build` clean with PWA manifest/service worker generated.
