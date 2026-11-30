# Inventra

An inventory, batch and expiry-date management platform for small grocery stores. It uses machine learning to forecast demand and suggest well-founded order quantities, so stores throw away less food and run out of stock less often.

Built for the "John Atanasoff" National Autumn IT Tournament, category "Distributed Applications".

## Status

The project is under active development. This section lists only what actually works today.

| Part | Status |
|---|---|
| Products REST API (create, read, search, update, barcode lookup) | ✅ working |
| Barcode validation (EAN-8, UPC-A, EAN-13, GTIN-14) | ✅ working |
| PostgreSQL database with migrations (Alembic) | ✅ working |
| Automated backend tests (pytest) | ✅ 598 tests |
| Automated browser tests (Playwright) | ✅ 128 scenarios: login, registration, password reset, dashboard, products, inventory, deliveries, suppliers, sales, CSV import, forecast, orders, roles, settings and invitations |
| Web platform shell (top navigation bar, layout, page transitions, quick search with Ctrl K, dark theme) | ✅ working |
| The whole site in Bulgarian (the default) and English, switched with one button; server errors and emails follow the chosen language | ✅ working |
| Accounts API: registration, email verification, login/logout, sessions, forgotten password | ✅ working. Emails are sent through Brevo over SMTP; without SMTP settings they are printed in the backend terminal |
| Login, Register, Forgot/Reset password and email confirmation pages; every platform page requires login | ✅ working |
| Roles (owner, manager, staff) and what each may do, checked by the API on every request | ✅ working |
| Team API: inviting employees by email, changing roles, stopping access; a store always keeps an active owner | ✅ working |
| Settings page: your account and what your role can do, changing your password, the store's name, and the people of the store with invitations | ✅ working |
| The web platform shows each role only what it can use: staff see the till and the shelves, not the dashboard, orders or profit | ✅ working |
| Products page: table with search, Active/Archived/All filter, sorting, pagination, markup and margin | ✅ working (real data from the API) |
| A product's story: everything that happened to it, day by day, and what needs doing now | ✅ working |
| Adding products in the web platform, with a category picker and a markup field that fills in the sale price | ✅ working |
| Editing, archiving and restoring products in the web platform | ✅ working |
| Batches REST API: receiving goods, waste, corrections, expiry filters, stock history, stock per product | ✅ working |
| Inventory page: batches in shelf order, expiry filters, receiving goods, writing off waste, count corrections, batch history, and a calendar of what expires when; stock column on Products | ✅ working |
| Suppliers: REST API and page with contacts, search, archiving; every product can have a supplier | ✅ working |
| Deliveries: ordering from a supplier, receiving what really arrived into batches in one transaction, cancelling; a delivery can't be received twice | ✅ working |
| Sales REST API: recording sales from the batch that expires first, revenue, cost and profit, period summary | ✅ working |
| Sales page: new sale with barcode search, list by period, revenue and profit totals, batches behind each sale | ✅ working. Returns are planned |
| Dashboard page: revenue and profit chart, week over week comparison, stock value, expired and expiring stock, what needs attention | ✅ working (real data from the API) |
| Today's briefing on the dashboard: expired stock, goods that will expire unsold, products that run out before a delivery, late deliveries and weeks far above the forecast, the most money first, each with its action | ✅ working. Found by rules over the forecast, not written by a language model |
| Reports on the dashboard: waste by reason, products running out, top products, sales by category | ✅ working |
| CSV import of sales: current sales that take stock, and old history for the forecast, with a check before anything is written | ✅ working |
| Forecast page and API: expected sales per product, shortages, models measured on the store's own past | ✅ working |
| Orders page: what to order and why, counting only stock that will sell before it expires and goods already on the way, with a safety buffer, CSV download and one delivery per supplier | ✅ working. Pack sizes are planned |
| Machine learning demand model, used only where it beats the simple models on the store's own sales | ✅ working, see `ml/README.md`. Trained on public data, not on real Bulgarian stores |
| Live at https://inventra.day: the site on Cloudflare, the API on a laptop through a Cloudflare Tunnel | ✅ working, see "Live site" below |
| Mobile app (Expo, iOS and Android): the website in the same look, plus a barcode scanner, one-tap selling, stock changes by a sentence, ordering and price requests by text message, markdowns, expiry reminders, the weather and an offline demo | ✅ working in the browser preview, not yet tried on real phones. Links from emails open the website |

## Architecture

A modular three-layer application. The web platform and the mobile app share **one REST API** and **one database**.

```
  Web (React)      Mobile (Expo)
        \              /
         \   HTTPS    /
          ▼          ▼
   ┌──────────────────────────┐
   │  FastAPI backend         │
   │                          │
   │  routes        ← Presentation: HTTP, input validation
   │    ▼                     │
   │  services      ← Business logic: rules, transactions
   │    ▼                     │
   │  repositories  ← Data: SQL queries, always scoped to a store
   └────────────┬─────────────┘
                ▼
           PostgreSQL
```

The demand model is trained separately (`ml/`) and used only through backend services.

## Project structure

```
inventra/
├── apps/
│   ├── api/                    # Backend: Python + FastAPI
│   │   ├── app/
│   │   │   ├── api/v1/routes/  # HTTP endpoints
│   │   │   ├── services/       # Business logic
│   │   │   ├── repositories/   # Database access
│   │   │   ├── models/         # Database tables (SQLAlchemy)
│   │   │   ├── schemas/        # Request/response shapes and validation (Pydantic)
│   │   │   ├── core/           # Settings, errors, barcode validation
│   │   │   └── db/             # Database connection
│   │   ├── migrations/         # Alembic migrations
│   │   ├── scripts/            # Seed script and initial SQL setup
│   │   └── tests/              # pytest tests
│   ├── web/                    # Web platform: React + TypeScript + Vite
│   │   └── src/
│   │       ├── config/         # App name and the navigation list (drives the menu + routes)
│   │       ├── components/
│   │       │   ├── layout/     # Top bar, language switch, page transition
│   │       │   └── ui/         # shadcn/ui components (generated by the shadcn CLI)
│   │       ├── i18n/           # Every text of the site in English and Bulgarian
│   │       ├── pages/          # One component per page
│   │       └── router.tsx      # Which URL opens which page
│   └── mobile/                 # Mobile app: Expo + React Native
│       ├── src/app/            # Expo Router: which address opens which screen
│       ├── src/pages/          # The screens, named like the website's
│       └── metro.config.js     # Shares texts, API calls and formatting with web/src
├── ml/                         # Trains the demand model (see ml/README.md)
├── brand/                      # Original logo files (web and mobile icons are exported from here)
└── docker-compose.yml          # Optional: PostgreSQL in Docker
```

## Tech stack

**Backend:** Python 3.12+, FastAPI, SQLAlchemy 2, Alembic, Pydantic, PostgreSQL 17, pytest, Ruff

**Web:** React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui (Radix), React Router, TanStack Query (server data and caching), Lucide icons, GSAP (subtle page transitions, disabled for reduced-motion users), Recharts (charts, added together with real data), oxlint

**Mobile:** Expo SDK 58, React Native, Expo Router, TypeScript, TanStack Query, Lucide icons, react-native-svg (the chart and drawings)

## Running locally

Run the commands in a terminal. Where they differ, both **macOS** and **Windows (PowerShell)** versions are given.

### 1. Prerequisites

- **Git**
- **Python 3.12 or newer** from [python.org](https://www.python.org/downloads/). On Windows, make sure to tick **"Add python.exe to PATH"** during installation.
- **PostgreSQL 17** (see step 2)
- **Node.js 22 LTS or newer** from [nodejs.org](https://nodejs.org/) (for the web platform)

### 2. PostgreSQL

Pick **one** option.

**macOS (Homebrew)**
```bash
brew install postgresql@17
brew services start postgresql@17
psql -d postgres -f apps/api/scripts/create-local-db.sql
```

**Windows**
1. Download the installer from [postgresql.org/download/windows](https://www.postgresql.org/download/windows/) and run it. Remember the password you set for the `postgres` user and keep the port at `5432`.
2. From the project root, run:
   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -f apps/api/scripts/create-local-db.sql
   ```
   It asks for the `postgres` password from step 1.

**Docker (any OS)**
```bash
docker compose up -d
```
This option creates the user and databases automatically.

All three options give you a user `inventra` and two databases: `inventra` (development) and `inventra_test` (tests only).

### 3. Backend

```bash
cd apps/api
```

Create a virtual environment and install the packages (once):

| macOS | Windows |
|---|---|
| `python3 -m venv .venv` | `py -m venv .venv` |
| `.venv/bin/pip install -e ".[dev]"` | `.venv\Scripts\pip install -e ".[dev]"` |
| `cp .env.example .env` | `Copy-Item .env.example .env` |

Create the tables and the demo data:

| macOS | Windows |
|---|---|
| `.venv/bin/alembic upgrade head` | `.venv\Scripts\alembic upgrade head` |
| `.venv/bin/python -m scripts.seed_demo` | `.venv\Scripts\python -m scripts.seed_demo` |

Start the server:

| macOS | Windows |
|---|---|
| `.venv/bin/uvicorn app.main:app --reload` | `.venv\Scripts\uvicorn app.main:app --reload` |

Open **http://localhost:8000/docs** for the interactive API documentation, where every endpoint can be tried with "Try it out". Stop the server with `Ctrl+C`.

### 4. Tests

| macOS | Windows |
|---|---|
| `.venv/bin/pytest` | `.venv\Scripts\pytest` |

The tests use the separate `inventra_test` database and never touch development data.

Browser tests run a real browser against the real web app, API and PostgreSQL. Install the browser once:

```bash
cd apps/web
npx playwright install chromium
```

Then run them (Playwright starts its own servers on ports 8010 and 5183, so your development servers can keep running):

```bash
npm run test:e2e
```

They rebuild the `inventra_test` database, so don't run them at the same time as `pytest`. After a failure, `npx playwright show-report` shows a step-by-step recording.

### 5. Web platform

In a **second** terminal (the backend keeps running in the first one). The commands are the same on macOS and Windows:

```bash
cd apps/web
npm install        # once, and again whenever package.json changes
npm run dev
```

Open **http://localhost:5173**. You land on the login page; in development a "Fill demo account" button fills in the test account.

The dev server forwards every `/api/...` request to the backend at `http://localhost:8000`, so for the browser the web app and the API share one address and the session cookie works without cross-site setup. To use a backend on another address, start the dev server with `API_PROXY_TARGET`, e.g. `API_PROXY_TARGET=http://localhost:8001 npm run dev`.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with instant reload |
| `npm run build` | Type-checks with TypeScript and builds the production version into `dist/` |
| `npm run lint` | Checks the code with oxlint |

New shadcn/ui components are added with `npx shadcn@latest add <name>` (for example `table`).

### 6. Mobile app

Install **Expo Go** (SDK 58) from the App Store or Google Play on your phone, and connect the phone to the same Wi-Fi as the computer.

The phone calls the API over the Wi-Fi, so the backend must listen on every address, not only on this computer:

| macOS | Windows |
|---|---|
| `.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0` | `.venv\Scripts\uvicorn app.main:app --reload --host 0.0.0.0` |

(Windows asks once whether Python may use the network: allow it on private networks.)

In a second terminal:

```bash
cd apps/mobile
npm install        # once, and again whenever package.json changes
npm start
```

Scan the QR code with the phone's camera (iPhone) or inside Expo Go (Android). In development the app finds the API by itself, on port 8000 of the computer that runs `npm start`. To use another address, for example the live site, type it under **Server** on the login page or in Settings, or copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_URL`.

Without a server, **Try the offline demo** on the login page opens the app with invented data. Nothing is saved there, and closing the app ends it.

Two outside services are used, both without an account: [Open Food Facts](https://openfoodfacts.org) gets a scanned barcode that isn't in the catalog, and [Open-Meteo](https://open-meteo.com) gets the coordinates of the town chosen in Settings (nothing until one is chosen). Open-Meteo's free service is for non-commercial use only. A markdown's old price, suppliers' answers and snoozed cards are kept on the phone, because the API has no place for them.

| Command | What it does |
|---|---|
| `npm start` | Development server with instant reload |
| `npm run typecheck` | Type-checks with TypeScript |
| `npx expo-doctor` | Checks packages and settings |

`npm run web` opens the app in a browser, which is handy while developing; the backend then needs `http://localhost:8081` in `CORS_ORIGINS`.

The texts only the app has are in `src/i18n/mobile-texts.ts`, and the demo's data is in `src/lib/demo.ts`.

The app has no copies of the website's texts, API calls and number formats: an import such as `@/lib/format` is looked for in `apps/mobile/src` first and in `apps/web/src` second. Files that need a browser have a mobile version with the same name. The colours are the one exception: `src/theme/colors.ts` repeats `apps/web/src/index.css`.

## Day-to-day work

After `git pull`, if someone changed the database schema or the dependencies:

```bash
alembic upgrade head        # apply new migrations
pip install -e ".[dev]"     # install new packages (if pyproject.toml changed)
```

(prefix with `.venv/bin/` on macOS or `.venv\Scripts\` on Windows)

Check code style:
```bash
ruff check .
```

## Live site

The web app is on **https://inventra.day**, built and served by Cloudflare Workers from `apps/web` (`wrangler.jsonc`, `worker/index.ts`) on every push to `main`. The worker passes `/api/...` on to `api.inventra.day`, so for the browser the API stays on the site's own address and the session cookie works without cross-site setup.

The API and the database run on a laptop, and a Cloudflare Tunnel connects `api.inventra.day` to it. One command starts it, once the tunnel exists (see below):

```bash
cd apps/api
.venv/bin/python -m scripts.serve            # inventra.day works while this runs
.venv/bin/python -m scripts.serve --offline  # no internet: only this computer, with npm run dev
```

It checks PostgreSQL, applies migrations, starts the tunnel and runs the API in production mode (cookies only over HTTPS, email links to inventra.day), with one readable line per request. Ctrl+C stops everything.

Emails go out through Brevo when `apps/api/.env` has the SMTP settings (see `.env.example`); the domain is authenticated in Brevo, so they come from `noreply@inventra.day`.

Setting up the tunnel, once per laptop:

```bash
brew install cloudflared                                  # Windows: winget install Cloudflare.cloudflared
cloudflared tunnel login                                  # pick inventra.day in the browser
cloudflared tunnel create inventra
cloudflared tunnel route dns inventra api.inventra.day
```

The files in `~/.cloudflared/` are the tunnel's keys: never commit or share them.

## Test accounts

After running the seed script you can log in as each role of the demo store:

| Role | Email | Password |
|---|---|---|
| Owner | `owner@inventra.example` | `Inventra-demo-2026` |
| Manager | `manager@inventra.example` | `Inventra-demo-2026` |
| Staff | `staff@inventra.example` | `Inventra-demo-2026` |

`.example` is a domain reserved for examples, so these addresses can never belong to a real person.

## Security

- Passwords are stored only as **Argon2id** hashes.
- Sessions are stored on the server; the browser keeps only a random token in an **httpOnly, SameSite=Lax** cookie (not readable by JavaScript). Logging out deletes the session on the server.
- Only SHA-256 hashes of session and email tokens are stored in the database.
- New accounts must **confirm their email** before they can log in. Verification links are single-use and expire after 24 hours.
- After 5 wrong passwords in a row the account is locked for 15 minutes.
- Forgotten passwords are reset through a single-use emailed link valid for 1 hour. A reset ends every session of the account and notifies the owner by email.
- Register, login and "resend link" give the same answer whether or not an email is registered, so accounts can't be discovered.
- Every data query is scoped to the logged-in user's store.

## Data sources

The mobile app's Bulgarian headings are drawn with letterforms from [Lora](https://github.com/cyrealtype/Lora-Cyrillic) (SIL Open Font License 1.1), see `apps/mobile/scripts/make_bulgarian_serif.py`.

The demand model is trained on [FreshRetailNet-50K](https://huggingface.co/datasets/Dingdong-Inc/FreshRetailNet-50K) by Dingdong-Inc, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The model file is derived from this data. See [ml/README.md](ml/README.md).

## Demo data

`scripts/seed_demo.py` creates a store named "Демо магазин (демо данни)" ("Demo store (demo data)") with 10 fictional products and batches whose expiry dates are counted from the day you run it, including one already expired, plus 12 weeks of past sales that follow real sales from FreshRetailNet-50K (from stores the forecast's model never learned from, see `ml/README.md`), and invented write-offs. To replace aged demo data with fresh data, run the script with `--fresh-demo`; this deletes the demo store's batches, sales and their history. Their barcodes start with `200`, a GS1 prefix reserved for in-store use that is never assigned to real retail products, so demo data can never be confused with a real scan.
