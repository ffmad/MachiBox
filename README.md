# MachiBox (まちボックス)

**Live Demo:** **[https://machibox.jp](https://machibox.jp)** *(click **`English`** → **`Connect to Niseko`** to enter Niseko Town Hall Studio at [`/studio`](https://machibox.jp/studio) signed in as Division Manager `Kenichi Sato`)*

**A Sovereign Local Software Factory in a Box for Japanese Town Halls — Demo Sandbox pre-configured for `ニセコ町` (Niseko Town, Hokkaido · JIS `01395-1`, Pop. 5,061) with 1-click presets for Obuse & Kamiyama.**

Start from a plain sentence (*"I want a bear radar app for school routes"*), one of 6 GBrain-backed town proposals, or a messy *Kami-Excel* (`神Excel`) spreadsheet. **Machibako** walks town clerks through a **5-step conversational flow**:
1. **Describe / Attach** (plain Japanese or messy Kami-Excel) →
2. **3 Discovery Questions** + local starter schema →
3. **3 Parallel AI Logos** (`OpenAI gpt-image-2.6-flare` + `Gemini 3.1/2.5 Image`) **& 3 Distinct UI Architecture Proposals** →
4. **Live Bespoke Frontend Compilation** (`Gemini 3.5 Flash` / `OpenAI gpt-5.4-mini` writes a standalone `data/apps/<slug>/ui.html` syntax-checked by Node `vm.Script` and wired to a server-injected hardened `window.MachiBox` SDK) + **6 live HTTP & disk security probes** + Japanese **Ringi (`稟議書`) Hanko `承認`** deploy gate →
5. **Ready on Phone & Desktop** with QR code, offline sync, UTF-8 BOM Excel CSV, Manager pause/resume & verified deletion, and `VACUUM INTO` Day-2 shadow migrations with 1-click non-destructive rollback.

### Live Bespoke AI-Generated Apps Running on `https://machibox.jp`
Every app has a **completely different AI-generated standalone frontend** backed by the same server-enforced SQLite, PII masking, auth, and `audit.sqlite` harness:

| Live App | Architecture & Visual Design | AI Frontend Generator | Direct URL |
|---|---|---|---|
| **Niseko Bear Watch Radar** (`くま見守りレーダー`) | Dark tactical Niseko SVG radar map, 6 quartier polygons, pulsing 48h pins, school-route alerts, public PII masking | OpenAI `gpt-5.4-mini` (824 lines) + `gpt-image-2.6` logo | [machibox.jp/a/niseko-bear-radar](https://machibox.jp/a/niseko-bear-radar) |
| **Park Watering Tracker** (`公園水やりアプリ`) | Sunlit botanical dashboard with circular SVG moisture rings per park & 1-tap watering refill | Gemini `3.5-flash` (1,306 lines) | [machibox.jp/a/park-watering-app](https://machibox.jp/a/park-watering-app) |
| **Evacuation-Assistance Roster** (`避難行動要支援者名簿`) | 2-pane navy/crimson Disaster HQ console, `65+ / 75+ / 85+` senior cohort switcher, quartier triage bars | OpenAI `gpt-5.4-mini` (257 lines) | [machibox.jp/a/hinan-meibo](https://machibox.jp/a/hinan-meibo) |
| **Town Hall & Vehicle Booking** (`町民センター・公用車予約`) | Architectural indigo/teal time-slot schedule lanes (morning/afternoon/evening) & 1-tap toggle | OpenAI `gpt-5.4-mini` (608 lines) | [machibox.jp/a/niseko-facilities](https://machibox.jp/a/niseko-facilities) |
| **Road, Snow & Streetlight Ledger** (`道路・除雪・街灯台帳`) | Charcoal & safety-amber 3-column photo-first Kanban work-order board with Niseko field photos | Gemini `3.5-flash` (1,108 lines) | [machibox.jp/a/road-repair](https://machibox.jp/a/road-repair) |

> **Synthetic Data Notice:** All bundled sample spreadsheets (`sample-data/hinan-yoshien-meibo-kami-excel.xlsx`, `sample-data/road-repair-kami-excel.xlsx`) and Niseko sandbox records contain **100% synthetic resident records, phone numbers, addresses, and check-digit-valid synthetic My Numbers** for demonstration and testing only. Zero real citizen data is included.

---

## 60-Second Judge Setup (No Docker, No Postgres, Works With or Without API Keys)

**Requirement:** Node.js `>= 24` (uses built-in `node:sqlite`; enforced by `npm run preflight`).

```bash
npm install
npm run build
(cd landing && npm install && npm run build)
npm run verify      # Runs all 12 hardened E2E verification gates (~4s)
npm run start       # Launches Landing at http://localhost:3150/ and Niseko Studio at /studio
```

Open **`http://localhost:3150`** (Landing Portal → Connect to Niseko) or **`http://localhost:3150/studio`** directly:
* **`はじめる` (Let's Start):** 5-step conversational app builder — plain-language prompt or Kami-Excel → 3 questions → **3 parallel AI logos + 3 distinct UI architectures** → live AI frontend compilation (`ui.html`) + 6-point security audit + Ringi `承認` hanko deploy.
* **`あなたのアプリ` (Your Apps):** Manage all isolated local SQLite apps (`✨ Bespoke AI`, `6/6 Safe`, `Live` / `Paused`), on-demand AI UI architecture regenerator, fleet-wide 1-click security audit, sticky live phone preview, QR codes + URL copy, **UTF-8 BOM `Excel用CSV`** & JSON sovereign backups, Manager-verified safe deletion, and plain-language Day-2 shadow migrations.
* **`町の情報` (Town & Staff):** Real municipality profile (`全国地方公共団体コード 01395-1`, Town Hall photos, offline OpenStreetMap area map + Google Maps link, live local computer & SQLite telemetry, 1-click presets for `ニセコ町` / `小布施町` / `神山町`, 4 divisions, and 6 staff accounts protected behind sign-in).
* **`技術仕様` / `自治体ナレッジ（GBrain）`:** Tucked discreetly in the footer & gear icon so judges can inspect `civic-spec.json`, redacted live probe commands, and the 18-page PGLite GBrain graph without cluttering the clerk UI.

### Demo Accounts (`data/town.sqlite`, local Niseko Town Demo Sandbox seed)

All accounts use distinct per-staff SHA-256 PINs stored locally in `data/town.sqlite` (zero credentials printed in the UI or exposed in unauthenticated APIs). Signed-in staff cookies also automatically unlock `/a/:slug` apps and attribute every record edit in `audit.sqlite` to the real employee name.

| Name | Email | Division | Role | Demo PIN |
|---|---|---|---|---|
| **佐藤 健一** (Kenichi Sato) | `sato@niseko.machibox.jp` | 防災・町民生活課 | **Manager (`課長`)** — Ringi approval, branding, staff CRUD | `8888` |
| **渡辺 久美** (Kumi Watanabe) | `watanabe@niseko.machibox.jp` | 総務・企画環境課 | **Manager (`課長`)** — Ringi approval, branding, staff CRUD | `8420` |
| **高橋 美穂** (Miho Takahashi) | `takahashi@niseko.machibox.jp` | 防災・町民生活課 | **Clerk (`係長`)** — Build & update field records | `2026` |
| **鈴木 大輔** (Daisuke Suzuki) | `suzuki@niseko.machibox.jp` | 建設・除雪管理課 | **Clerk (`主査`)** — Build & update field records | `2031` |
| **青木 良子** (Ryoko Aoki) | `aoki@niseko.machibox.jp` | 商工観光・公園緑化課 | **Clerk (`担当`)** — Build & update field records | `2045` |
| **山本 誠** (Makoto Yamamoto) | `yamamoto@niseko.machibox.jp` | 総務・企画環境課 | **Clerk (`担当`)** — Build & update field records | `2059` |

*(Standalone field phones without a Studio cookie can still unlock individual apps via the app's Field Clerk PIN `2026`.)*

* **Zero-Key Replay Mode (Default when `.env` has no keys):** Every pipeline step—Kami-Excel parsing, local My Number check-digit refusal, isolated SQLite provisioning, 6 real HTTP & disk security probes (`RED → fix → 6/6 GREEN`), Ringi `承認` stamp deploy, standalone per-app PWA + QR code, `VACUUM INTO` shadow DB migration, and 1-click rollback—runs **100% locally** with clearly labeled Replay Mode for LLM calls.
* **Live LLM Mode:** Copy `.env.example` to `.env` and add **any one** key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENROUTER_API_KEY`), or paste a runtime key in the UI **Keys/QR** settings modal.
* **Full `garrytan/gbrain` + PGLite (+ optional `pgvector` HNSW):**
  ```bash
  bash gbrain-engine/install.sh   # Installs official standalone gbrain binary + embedded PGLite
  npm run brain:index             # Keyless PGLite + Japanese CJK FTS + [[wikilinks]] graph
  npm run brain:embed             # Optional: embeds ONLY municipal playbooks + schema headers (0 resident rows!) into PGLite pgvector HNSW (needs GEMINI or OPENAI key)
  ```
  *(Without installing the binary, MachiBox automatically uses its built-in local Markdown + `[[wikilinks]]` graph fallback over `brain/`.)*
* **Optional Private Phone PWA Install over HTTPS (Tailscale Serve):**
  ```bash
  tailscale serve --bg --https=3150 http://127.0.0.1:3150
  ```
  MachiBox detects a `tailscale serve` HTTPS endpoint pointing at its port and encodes it into the QR code so field staff phones can install `/a/<slug>` as a real offline-capable PWA without exposing citizen PII to the public internet.

---

## What's Real vs. Scoped (Judge Verification Table)

| Capability | Status | Exact Implementation & Verification |
|---|---|---|
| **Kami-Excel (`神Excel`) Local Parser** | **100% Real** | `server/kami-excel.mjs` (using patched SheetJS `xlsx@0.20.3`, 0 `npm audit` vulns) — strips merged title banners, converts `和暦` (`昭和/平成/令和`) → ISO dates, normalizes full-width → half-width (preserving katakana `ー`), fills `〃` ditto marks |
| **Local PII & My Number (`マイナンバー`) Refusal** | **100% Real** | Validates official 12-digit Modulo-11 check digit (`平成26年総務省令第85号`), including embedded free-text (`備考`) detection. Refuses My Number columns & redacts previews before anything touches disk (`prod.sqlite` or `meta.json`). **0 raw resident rows sent to cloud LLMs.** |
| **Bespoke AI Standalone UI + Hardened SDK** | **100% Real** | `server/ui-generator.mjs` generates a bespoke standalone HTML/CSS/SVG/JS frontend (`data/apps/<slug>/ui.html`) via Gemini `3.5-flash` / OpenAI `gpt-5.4-mini` across 6 architectures (`interactive-map`, `botanical-rings`, `split-command`, `schedule-grid`, `photo-dispatch`, `alert-timeline`), validates every `<script>` block with Node `vm.Script` + zero-egress CSP, and injects the server-owned `window.MachiBox` SDK so PII masking, auth, SQLite, and `audit.sqlite` stay strictly server-enforced (with classic Vue fallback for offline/replay). |
| **3 Parallel Multi-Provider AI Logos** | **100% Real** | `POST /api/factory/proposals` invokes OpenAI `gpt-image-2.6-flare`, Gemini `3.1-flash-lite-image`, and Gemini `2.5-flash-image` in parallel (only anonymized app title/theme sent—0 resident rows) alongside 3 distinct UI architecture proposals. |
| **Spec-Driven Hardened Runtime & Governance** | **100% Real** | Validated `civic-spec.json` (`server/spec-validator.mjs`), server-side dynamic PWA manifest injection (`/a/:slug`), dedicated `prod.sqlite`, Manager pause/resume (`HTTP 423`), exact-slug verified safe deletion (archives to `data/trash/` + `APP_DELETED` audit entry), global PIN rate limiting (`HTTP 429` after 5 failures), and fleet-wide 1-click audit (`POST /api/apps/audit-all`). |
| **6 Real Security Probes & Auto-Harden** | **100% Real** | `server/redteam.mjs`: (1) `AUTH_BYPASS` (401), (2) `PII_LEAK` (dynamic diff against ALL real DB PII values + `clerkPin` absence), (3) `SEARCH_ORACLE` (public `?search=` restricted to public columns only), (4) `MY_NUMBER_ZERO` (direct `prod.sqlite` + `meta.json` scan), (5) `PIN_BRUTE_FORCE` (HTTP `429` lockout after 5 wrong PINs), (6) `AUDIT_AND_CSP` (real `audit.sqlite` append + CSP `'self'`). |
| **Ringi / Kairan (`稟議書`) Deploy Gate** | **100% Real** | Staging apps refuse normal traffic (`HTTP 403`) until `POST /api/factory/approve/:slug` verifies the separate **Manager PIN (`X-Manager-Pin`)** + `6/6` probes GREEN, writes `ringi.json` + snapshot, stamps animated `承認` in the 3-slot Kairan grid, and flips `status: live`. |
| **Day-2 Shadow Migration, Conflict-Safe Offline Sync & Rollback** | **100% Real** | Clones `prod.sqlite` via `VACUUM INTO shadow.sqlite`, verifies `0 rows lost` **and** PII masking of newly added columns, requires Manager PIN to apply, blocks stale offline replays from downgrading `避難完了`/`要緊急支援`, and performs **non-destructive 1-click Rollback** (reverts schema while keeping 100% of field rescue updates + separate append-only `audit.sqlite`). |
| **`garrytan/gbrain` + PGLite Municipal Brain** | **100% Real** | 17 tracked Markdown files (`12 use-cases/`, `4 regulations/`, `index.md`) indexed into embedded PGLite (`17 pages`, `145 chunks`, `66 [[wikilinks]]`, `99 tags`). Only municipal playbooks + anonymized schema headers are ever embedded—**zero resident rows**—and keyless local fallback works out of the box. |
| **Sovereign Export & Offsite Backups** | **Real CSV + JSON + Local SQLite** | `GET /api/apps/:slug/export.csv` exports **UTF-8 BOM (`\uFEFF`) Excel-ready CSV** with formula-injection neutralization (zero mojibake in Japanese Excel). `GET /api/apps/:slug/export` exports full JSON (`summary`, `spec`, `auditLog`, `records`). Local snapshots live in `data/apps/<slug>/history/vN/snapshot.sqlite`. |

> **Prototype Security Boundary Note:** In this hackathon prototype, the offline PWA roster cache sits unencrypted in device `localStorage` behind a local PIN gate, and server-side PINs use SHA-256. Production deployment upgrades offline storage to WebCrypto AES-GCM encryption keyed from the user PIN (plus remote wipe) and uses `scrypt` / Argon2id for PIN KDF. Internal staging probe elevation uses a per-boot 24-byte random in-memory token so even Tailscale-proxied loopback callers cannot spoof probe headers.

---

## Why This Matters for Japanese Municipalities

* **Hero Use Case — Evacuation-Assistance Roster (`避難行動要支援者名簿`):** Legally mandated list of residents needing help evacuating (`災害対策基本法`). It lives in messy *Kami-Excel*, holds sensitive PII, must be usable on field phones, and **must keep working when the internet dies after an earthquake**—justifying a local Mac Mini box + offline-queued PWA.
* **Three-Layer Network Separation (`三層分離`) & My Number Act:** Defaults to Town Hall LAN / private Tailnet (no public internet exposure) and mathematically blocks My Number columns locally before any write or LLM call.
* **Why not kintone?** kintone is cloud SaaS and still requires staff or consultants to build and maintain every app. MachiBox goes from raw *Kami-Excel* to a security-probed, offline-capable local appliance app with safe Day-2 migrations.
* **Who pays?** Small Japanese towns (*町村*) with tiny IT teams (often 1–3 staff), deployed through local IT vendors below small-contract procurement thresholds (*少額随意契約*, see `brain/regulations/procurement-ringi-kairan.md`).
