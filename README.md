# MachiBox (まちボックス)

**A Calm Software Studio in a Box for Japanese Town Halls (`桜川町` / Sakuragawa Town).**  
Start from a plain sentence (*"I need something to water my city's plants"*), one of 6 GBrain-backed town proposals, or a messy *Kami-Excel* (`神Excel`) spreadsheet — and watch **Machibako** work alongside you to build a security-verified, spec-driven **Vue 3 PWA + local SQLite** running on a **\$599 Mac Mini** inside City Hall, complete with **garrytan/gbrain (PGLite + pgvector)**, **6 live HTTP & disk security probes**, a Japanese **Ringi (`稟議書`) Hanko `承認`** deploy gate, and **shadow SQLite Day-2 updates with 1-click non-destructive undo**.

> **Synthetic Data Notice:** All bundled sample spreadsheets (`sample-data/hinan-yoshien-meibo-kami-excel.xlsx`, `sample-data/road-repair-kami-excel.xlsx`) contain **100% synthetic resident records, phone numbers, addresses, and check-digit-valid synthetic My Numbers** for demonstration and testing only. Zero real citizen data is included.

---

## 60-Second Judge Setup (No Docker, No Postgres, Works With or Without API Keys)

**Requirement:** Node.js `>= 24` (uses built-in `node:sqlite`; enforced by `npm run preflight`).

```bash
npm install
npm run build
npm run verify      # Runs all 10 hardened E2E verification gates (~4s)
npm run start       # Seeds Sakuragawa Town (3 live SQLite apps) & launches http://localhost:3150
```

Open **`http://localhost:3150`** in your browser:
* **`はじめる` (Let's Start):** Type any plain-language town request (*"I need something to water my city's plants"*), pick one of 6 GBrain-backed town proposals, or attach an optional Excel/CSV.
* **`あなたのアプリ` (Your Apps):** Explore **Sakuragawa Town (`桜川町`)**, pre-seeded with 3 live local SQLite apps (`hinan-meibo`, `road-repair`, `sakuragawa-facilities`), live QR codes, phone preview, and plain-language Day-2 updates.
* **`技術仕様` / `自治体ナレッジ（GBrain）`:** Tucked discreetly in the footer & gear icon so judges can inspect `civic-spec.json`, redacted live probe commands, and the 17-page PGLite GBrain graph without cluttering the clerk UI.

*(Demo PINs for local testing: Field Clerk PIN = `2026`, Manager Ringi Approval PIN = `8888` — strict separation of duties; both are SHA-256 hashed on disk and never exposed in public API responses or the public PWA UI.)*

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
| **Spec-Driven Hardened Runtime** | **100% Real** | Validated `civic-spec.json` (`server/spec-validator.mjs`) rendered by a fixed hardened Vue 3 PWA (`/a/:slug` with server-side dynamic PWA manifest injection) + dedicated `prod.sqlite`. Clerk & Manager PINs are never returned in public APIs, rate-limited globally (HTTP 429 after 5 failed attempts on all Clerk & Manager endpoints; cannot be disabled by AI specs), and Service Worker never caches `/api/*`. |
| **6 Real Security Probes & Auto-Harden** | **100% Real** | `server/redteam.mjs`: (1) `AUTH_BYPASS` (401), (2) `PII_LEAK` (dynamic diff against ALL real DB PII values + `clerkPin` absence), (3) `SEARCH_ORACLE` (public `?search=` restricted to public columns only), (4) `MY_NUMBER_ZERO` (direct `prod.sqlite` + `meta.json` scan), (5) `PIN_BRUTE_FORCE` (HTTP `429` lockout after 5 wrong PINs), (6) `AUDIT_AND_CSP` (real `audit.sqlite` append + CSP `'self'`). |
| **Ringi / Kairan (`稟議書`) Deploy Gate** | **100% Real** | Staging apps refuse normal traffic (`HTTP 403`) until `POST /api/factory/approve/:slug` verifies the separate **Manager PIN (`X-Manager-Pin`)** + `6/6` probes GREEN, writes `ringi.json` + snapshot, stamps animated `承認` in the 3-slot Kairan grid, and flips `status: live`. |
| **Day-2 Shadow Migration, Conflict-Safe Offline Sync & Rollback** | **100% Real** | Clones `prod.sqlite` via `VACUUM INTO shadow.sqlite`, verifies `0 rows lost` **and** PII masking of newly added columns, requires Manager PIN to apply, blocks stale offline replays from downgrading `避難完了`/`要緊急支援`, and performs **non-destructive 1-click Rollback** (reverts schema while keeping 100% of field rescue updates + separate append-only `audit.sqlite`). |
| **`garrytan/gbrain` + PGLite Municipal Brain** | **100% Real** | 17 tracked Markdown files (`12 use-cases/`, `4 regulations/`, `index.md`) indexed into embedded PGLite (`17 pages`, `145 chunks`, `66 [[wikilinks]]`, `99 tags`). Only municipal playbooks + anonymized schema headers are ever embedded—**zero resident rows**—and keyless local fallback works out of the box. |
| **Sovereign Export & Offsite Backups** | **Real JSON + Local SQLite** | `GET /api/apps/:slug/export` exports `summary`, `spec` (PIN-free), `auditLog`, and `records` (masked publicly, or full with `X-Clerk-Pin`). Local snapshots live in `data/apps/<slug>/history/vN/snapshot.sqlite`; for real town halls, copy `data/apps/<slug>/` to encrypted USB or a second box. |

> **Prototype Security Boundary Note:** In this hackathon prototype, the offline PWA roster cache sits unencrypted in device `localStorage` behind a local PIN gate, and server-side PINs use SHA-256. Production deployment upgrades offline storage to WebCrypto AES-GCM encryption keyed from the user PIN (plus remote wipe) and uses `scrypt` / Argon2id for PIN KDF. Internal staging probe elevation uses a per-boot 24-byte random in-memory token so even Tailscale-proxied loopback callers cannot spoof probe headers.

---

## Why This Matters for Japanese Municipalities

* **Hero Use Case — Evacuation-Assistance Roster (`避難行動要支援者名簿`):** Legally mandated list of residents needing help evacuating (`災害対策基本法`). It lives in messy *Kami-Excel*, holds sensitive PII, must be usable on field phones, and **must keep working when the internet dies after an earthquake**—justifying a local Mac Mini box + offline-queued PWA.
* **Three-Layer Network Separation (`三層分離`) & My Number Act:** Defaults to Town Hall LAN / private Tailnet (no public internet exposure) and mathematically blocks My Number columns locally before any write or LLM call.
* **Why not kintone?** kintone is cloud SaaS and still requires staff or consultants to build and maintain every app. MachiBox goes from raw *Kami-Excel* to a security-probed, offline-capable local appliance app with safe Day-2 migrations.
* **Who pays?** Small Japanese towns (*町村*) with tiny IT teams (often 1–3 staff), deployed through local IT vendors below small-contract procurement thresholds (*少額随意契約*, see `brain/regulations/procurement-ringi-kairan.md`).
