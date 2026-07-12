# MaintainIQ — AI-Powered QR Maintenance & Asset History Platform

SMIT Final Hackathon submission — **Track B (Batch 18, Supabase Backend-as-a-Service)**.

Scan. Report. Diagnose. Maintain.

Vanilla HTML/CSS/JavaScript frontend + Supabase (Auth, Postgres, Storage, Realtime). No build step, no framework — open the files in a browser or serve them with any static file server.

---

## 1. Tech Stack

| Layer          | Choice |
|----------------|--------|
| Frontend       | HTML5, CSS3 (custom design system, no Tailwind/Bootstrap), vanilla JavaScript |
| Backend        | Supabase (Postgres + Row Level Security + Auth + Realtime + Storage) |
| QR Codes       | `qrcodejs` (client-side generation, CDN) |
| AI Triage      | Deterministic rule-based engine by default; pluggable Supabase Edge Function for a real LLM |

## 2. Project Structure

```
maintainiq/
├── index.html          # Staff sign-in
├── register.html       # Staff sign-up (admin/technician)
├── dashboard.html       # Main app: overview, assets, issues
├── public.html          # Public QR landing page (no login)
├── css/style.css        # Design system
├── js/
│   ├── supabase-client.js  # <-- put your project URL + anon key here
│   ├── utils.js             # toasts, auth guard, formatters
│   ├── qr.js                 # QR generation/download
│   ├── ai-triage.js          # AI Issue Triage engine
│   ├── dashboard.js          # staff app logic
│   └── public.js             # public page logic
└── sql/schema.sql        # full database schema, RLS, triggers
```

## 3. Setup

### Step 1 — Create a Supabase project
Go to [supabase.com](https://supabase.com) → New Project.

### Step 2 — Run the schema
Open **SQL Editor** in your Supabase dashboard, paste the entire contents of `sql/schema.sql`, and run it. This creates:
- `profiles`, `assets`, `issues`, `maintenance_records`, `asset_history`
- All RLS policies (staff-only writes, safe public read views)
- Triggers for auto profile creation, status-sync, history logging, and business rules (no negative cost, next-service-date validation, etc.)
- A public `evidence` storage bucket for photo/video uploads

### Step 3 — Connect the frontend
Open `js/supabase-client.js` and paste your project's **URL** and **anon public key** (Project Settings → API):

```js
const SUPABASE_URL = "https://xxxx.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOi...";
```

### Step 4 — Run it
No build tools needed. Easiest options:
- VS Code "Live Server" extension → right-click `index.html` → Open with Live Server
- Or: `npx serve .` from the project folder

### Step 5 — Create your admin account
1. Open `register.html`, sign up, choose role **Administrator**.
2. That's it — the `handle_new_user()` trigger creates your `profiles` row automatically from the role you picked at signup.

### Step 6 — Try the full demo flow
1. Sign in → **Register Asset** (e.g. "Classroom Projector 01", code `PRJ-CR01`).
2. Click the asset → copy/open its **public link** (this is what the QR encodes).
3. Open that link in a new tab (simulates scanning the QR) → **Report an Issue** → describe a complaint → **Get AI Suggestions** → review/edit → **Submit Report**.
4. Back in the dashboard → **Issues** tab → open the new issue → assign a technician.
5. Sign in as that technician (or use the same admin account) → move the issue through **Assigned → Inspection Started → Maintenance In Progress → Add Maintenance & Resolve**.
6. Open the asset again → its status is back to **Operational** and the full timeline is in **Asset History**.

## 4. Demo Credentials

Create your own via `register.html` — no seed accounts are hardcoded (a real product would never ship default passwords). Suggested demo set:

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@maintainiq.demo | Demo@1234 |
| Technician | tech@maintainiq.demo | Demo@1234 |

## 5. AI Issue Triage

`js/ai-triage.js` ships a safe, zero-secret **rule-based structured triage engine** so the product works instantly with no API key exposed in the browser (a hard requirement of the brief). It maps complaint keywords → category, priority, possible causes, and initial safety checks, and raises a recurring-issue warning when an asset has multiple past reports.

To upgrade to a real LLM: create a Supabase Edge Function called `triage-issue` that holds your AI provider's API key **server-side**, then set `USE_EDGE_FUNCTION = true` at the top of `js/ai-triage.js`. The function contract is already wired: it receives `{ complaint, assetContext }` and should return `{ title, category, priority, possible_causes, initial_checks, recurring_warning }`.

## 6. Business Rules Implemented

- Duplicate asset codes rejected (unique constraint)
- Issue → asset status auto-sync via trigger (Reported → Issue Reported, Resolved → Operational, etc.)
- Resolving an issue requires a maintenance note (enforced in the UI before the resolve action is allowed)
- Maintenance cost cannot be negative (DB check constraint)
- Next service date cannot precede last service date (DB trigger)
- Technicians can only act on issues assigned to them; admins have full control
- Public asset page exposes only safe fields — no private notes, no costs, no internal identifiers
- Every meaningful action (asset created, issue reported, status changed, maintenance recorded) writes an immutable `asset_history` row

## 7. Bonus Features Included

- Realtime dashboard updates (Supabase Realtime — no refresh needed when issues/assets change)
- Downloadable QR + printable asset label
- Search + multi-filter on both Assets and Issues
- "Assigned to me" quick filter for technicians
- Recurring-issue AI warning

## 8. Track B Compliance Checklist

- [x] Supabase Auth (email/password)
- [x] Create & manage assets
- [x] Unique asset code + generated QR + public page linked correctly
- [x] Report issues against an asset (public, no login)
- [x] Persist assets/issues/maintenance in Postgres
- [x] Update issue status + technician notes
- [x] Evidence storage bucket wired (ready for photo/video upload)
- [x] Asset history / activity timeline
- [x] Search/filter on assets and issues
- [x] Responsive layout (mobile-first breakpoints in `style.css`)
- [x] GenAI: structured AI Issue Triage, no exposed API keys