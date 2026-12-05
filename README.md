# MachiBox (まちボックス)

**A Software Factory in a Box for Japanese Town Halls.**  
Turn messy municipal *Kami-Excel* (`神Excel`) spreadsheets into security-verified, spec-driven **Vue 3 PWAs + local SQLite** running on a single **\$599 Mac Mini** inside City Hall — with **garrytan/gbrain (PGLite)** municipal legal knowledge, live HTTP red-team security probes, a Japanese **Ringi / Kairan (`稟議書` / `回覧`) Hanko `承認`** deploy gate, and **shadow SQLite Day-2 migrations with 1-click rollback**.

> **Synthetic Data Notice:** All bundled sample spreadsheets (`sample-data/hinan-yoshien-meibo-kami-excel.xlsx`, `sample-data/road-repair-kami-excel.xlsx`) contain **100% synthetic resident records, phone numbers, addresses, and check-digit-valid synthetic My Numbers** for demonstration and testing only. Zero real citizen data is included.

---

## 60-Second Judge Setup (No Docker, No Postgres, Works With or Without API Keys)

**Requirement:** Node.js `>= 24` (uses built-in `node:sqlite`).

```bash
git clone <repo-url> && cd compile15
npm install
npm run verify      # Runs all 7 real end-to-end verification gates (~3s)
npm run build && npm run start
```

Open **`http://localhost:3150`** in your browser.

* **Zero-Key Replay Mode (Default if `.env` has no keys):** Every single pipeline step—Kami-Excel parsing, My Number check-digit refusal, SQLite provisioning, real HTTP red-team exploit probes (`RED → fix → GREEN`), Ringi `承認` stamp deploy, isolated PWA + QR code, `VACUUM INTO` shadow DB migration, and 1-click rollback—runs **100% for real** on your laptop with clearly labeled Replay Mode for LLM calls.
* **Live LLM Mode:** Copy `.env.example` to `.env` and add **any one** key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENROUTER_API_KEY`), or enter it in the UI **Keys/QR** settings modal.
* **Full `garrytan/gbrain` + PGLite Index:**
  ```bash
  bash gbrain-engine/install.sh   # Installs official standalone gbrain binary + PGLite
  npm run brain:index             # Indexes all 17 Japanese municipal .md playbooks & laws
  ```
* **Optional Private Phone PWA Install over HTTPS (Tailscale Serve):**
  ```bash
  tailscale serve --bg --https=3150 http://127.0.0.1:3150
  ```
  MachiBox automatically detects the active Tailscale Serve HTTPS endpoint and encodes it into the QR code so field staff phones can install the generated municipal app as a real offline-capable PWA without exposing citizen PII to the public internet.

---

## What's Real vs. Scoped (Judge Verification Table)

| Capability | Status | Proof / Implementation |
|---|---|---|
| **Kami-Excel (`神Excel`) Local Parser** | **100% Real** | `server/kami-excel.mjs` — strips merged banners, converts `和暦` (昭和/平成/令和) → ISO dates, normalizes full-width → half-width, fills `〃` ditto marks |
| **Local PII & My Number (`マイナンバー`) Refusal** | **100% Real** | Validates official 12-digit Modulo-11 check digit (`平成26年総務省令第85号`) locally; hard-refuses My Number columns before SQLite write; **0 raw rows ever leave City Hall** |
| **Spec-Driven Hardened Runtime** | **100% Real** | **"AI writes `civic-spec.json`; MachiBox owns the runtime."** Validated by `server/spec-validator.mjs`, rendered as standalone Vue 3 PWA (`/a/:slug`) with dedicated `prod.sqlite` + manifest + offline Service Worker |
| **Live HTTP Red-Team Probes & Auto-Harden** | **100% Real** | `server/redteam.mjs` executes actual `fetch()` requests (`AUTH_BYPASS`, `PII_LEAK`, `MY_NUMBER_ZERO`, `SQLI_AND_AUDIT`) → fails `RED` on draft → patches spec → passes `4/4 GREEN` |
| **Ringi / Kairan (`稟議書`) Deploy Gate** | **100% Real** | `POST /api/factory/approve/:slug` refuses publishing unless `4/4` live probes pass; saves `ringi.json` + SQLite snapshot + immutable `audit_log` + updates GBrain |
| **Day-2 Shadow DB Migration & 1-Click Rollback** | **100% Real** | `server/app-runtime.mjs` clones `prod.sqlite` via **`VACUUM INTO shadow.sqlite`**, executes additive SQL migration, verifies `0 rows lost`, applies on `承認` stamp, and restores both DB + spec on rollback |
| **`garrytan/gbrain` + PGLite Municipal Brain** | **100% Real** | 17 verified Japanese municipal `.md` files (12 use cases + 4 Japanese legal guides + index) indexed into embedded PGLite (`84 chunks`, `66 [[wikilinks]]`, native CJK Japanese FTS) |
| **Backups Beyond Local Disk** | **Documented** | Snapshots live in `data/apps/<slug>/history/vN/snapshot.sqlite`; in production, sync to encrypted USB or a second municipal box (`Export Sovereign Pack` included) |

---

## Why This Matters for Japanese Municipalities

* **Hero Use Case — Evacuation-Assistance Roster (`避難行動要支援者名簿`):** Legally mandated list of elderly/disabled residents needing evacuation help (`災害対策基本法`). Today it lives in fragile *Kami-Excel* sheets, contains critical PII, must be usable on phones in the field, and **must survive when the internet goes down after an earthquake**—justifying a local Mac Mini box + offline PWA.
* **Three-Layer Network Separation (`三層分離`) & My Number Act:** Defaults to City Hall LAN / private Tailnet (never exposing PII to the open web) and mathematically blocks My Number columns locally before any write or LLM call.
* **Why not kintone?** kintone is cloud SaaS and still requires staff or consultants to manually build and maintain every app. MachiBox goes from raw *Kami-Excel* to a security-probed, offline-capable local appliance app with safe Day-2 migrations.
* **Who pays?** Japan's ~200 *"ひとり情シス"* (0–1 IT staff) small towns (*町村*), purchased via existing local IT vendors well below Japan's raised **¥1.5M small-contract threshold (`少額随意契約`, `令和7年政令第94号`)**—no public tender required.

---

## Architecture

* `server/` — Node 24 native `http` + `node:sqlite` backend (`kami-excel.mjs`, `spec-validator.mjs`, `app-runtime.mjs`, `redteam.mjs`, `gbrain-bridge.mjs`, `llm.mjs`, `index.mjs`)
* `src/` — 50+-friendly Vue 3 PWA (`StudioApp.vue`, `MunicipalPwaApp.vue`, Konpe-inspired `MachibakoSays.vue`, animated `RingiStamp.vue`)
* `brain/` — 17 GBrain-formatted Markdown files (`12 use-cases/`, `4 regulations/`, `index.md`, plus auto-recorded `apps/`)
* `gbrain-engine/` — Official standalone `garrytan/gbrain` installer, Node 24 warm MCP-stdio PGLite client, and smoke test
* `scripts/` — `preflight.mjs`, `generate-kami-excel.mjs`, `index-gbrain.mjs`, `verify-e2e.mjs`
