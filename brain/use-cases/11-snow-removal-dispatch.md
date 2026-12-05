---
id: use-case-snow-removal-dispatch
type: use-case
title: "除排雪出動・運行日報・苦情対応管理 (Snow Removal Dispatch & Operator Daily Logs)"
category: infrastructure-ops
pii_level: low-medium
my_number_risk: false
offline_required: true
tags: [snow-removal, 除雪, 排雪, 豪雪地帯, gps, daily-log, offline-pwa, contractors]
related: ["[[regulations/three-layer-separation]]", "[[regulations/appi-local-gov]]", "[[regulations/procurement-ringi-kairan]]", "[[use-cases/02-road-park-311]]"]
---

# 除排雪出動・運行日報・苦情対応管理 (Snow Removal Dispatch & Operator Daily Logs)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **3:00 AM Snow-Emergency Chaos:** In Japan's Heavy Snowfall Areas (`豪雪地帯` — Hokkaido, Tohoku, Niigata, Toyama, Nagano, Northern Gifu/Hyogo), municipal `建設課` / `除雪対策本部` clerks wake at 2:30–3:30 AM to check snow-depth gauges (`積雪深`), decide whether to issue the town-wide dispatch order (`除雪出動指令`, e.g., ≥10cm snowfall), and phone or fax 15–40 local construction contractors (`地元建設業者`) covering dozens of municipal road routes.
- **Brutal Hardware & Signal Reality:** Snowplows (`除雪ドーザ`・`ロータリ除雪車`・`グレーダ`) run with tire chains and minimal suspension in -15°C blizzards through mountain valleys. Dedicated commercial GPS trackers routinely suffer vibration failures, cigarette-lighter power disconnects, and LTE dropouts (`データ欠落`), while aging operators (many in their 60s–70s) struggle with tiny complex menus.
- **Rigid Single-Route Systems vs. Fluid Field Reality:** On heavy dump days (`ドカ雪`), one operator plows Route A (`除雪`) at 4:00 AM, switches to snow-hauling (`排雪`) at 9:00 AM, and crosses into Route B (`応援出動`) when another truck breaks down. Legacy GPS/billing tools force "1 terminal = 1 route = 1 job type," leaving contractors and clerks spending hours hand-editing messy *Kami-Excel* daily reports (`除雪運転日報_R8年1月.xlsx`) and reconciling hourly machine billing (`稼働時間精算`) for monthly municipal payouts.
- **Morning Hotline Meltdown:** At 7:30 AM, hundreds of residents flood town hall phones yelling *"The plow hasn't cleared Sakura-cho yet!"* or *"The plow dumped a wall of ice in front of my driveway (`置き雪`)!"* Without a live route completion board, clerks put callers on hold to call contractor offices, interrupting actual plowing.

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `出動日` / `指令時刻` | Dispatch Date / Order Time (`03:30 出動指令`) | Anchors contractor standby vs. active hourly billing rates |
| `業者名` / `車両番号` / `車種` | Contractor / Vehicle ID / Machine Class (`ドーザ11t`, `ロータリ`, `ダンプ`) | Hourly unit rate (`時間単価`) depends strictly on machine class & day/night tier (`夜間割増`) |
| `担当路線名` / `作業区分` | Route Code (`市道12号線`) / Mode (`除雪`, `排雪`, `拡幅`, `凍結防止剤散布`, `応援`) | Operators switch modes mid-shift; single-row Excel templates break billing splits |
| `稼働開始・終了・休憩` | Start / End / Break Timestamps | Handwritten paper `運転日報` rounded to rough 30-min blocks—audit headache (`監査指摘`) |
| `GPS軌跡・異常欠損メモ` | GPS Track Ref / Signal-Drop Explanation | Manual justification notes needed when mountain dead zones drop points |
| `苦情・要望受付` | Resident Complaint (`未除雪`, `置き雪`, `ガードレール破損`, `高齢者宅間口`) | Includes caller name/phone (**PII**) — must not appear on public plow map |
| `道路・施設損傷報告` | Plow-Induced Damage (`カーブミラー破損`, `側溝蓋ズレ`) | Needed for spring repair budgeting & contractor insurance claims |
| `月次出来高金額` | Monthly Contract Payout Total (¥) | Audited closely under municipal `契約規則` & disaster snow-removal subsidies |

### Legal Basis & Compliance Rules
- **`豪雪地帯対策特別措置法` (Heavy Snowfall Areas Special Measures Act) & `道路法`:** Underpins winter road maintenance duties, school-route clearing priorities, and national/prefectural special snow-removal grant audits (`特別交付税` / emergency snow grants).
- **`[[regulations/procurement-ringi-kairan]]`:** Contractor hourly snow-removal contracts (`除雪業務委託単価契約`) require verifiable machine-class operating logs (`運転日報` + `稼働実績証明`) for `検査・支出決裁` and local audit (`監査委員`).
- **`[[regulations/appi-local-gov]]`:** Resident complaint caller identities and operator personal mobile numbers are PII; public plow-progress maps must show only route-level status (`作業中` / `完了 06:40`) without caller complaints or driver names.
- **My Number Risk:** None by design; guarded by standard validator.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Commercial Heavy-Equipment GPS Telemetry SaaS | Approach C: Hybrid Local Dispatch Core + Glove-Friendly Offline Cab PWA & Public Status Feed |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini in `建設課` LGWAN hosting dispatch order log, route status board, complaint triage queue, hourly machine billing calculator, and giant-button offline cab PWA for contractor tablets/phones. | Dedicated in-cab hardware trackers + annual per-vehicle telemetry SaaS (¥5,000–¥15,000/vehicle/month + hardware install + recurring cloud map fees). | MachiBox local core **plus** ultra-simple **4-button offline cab PWA** (`除雪開始` / `排雪切替` / `応援路線` / `作業完了`) caching local GPS breadcrumbs every 30s and syncing automatically whenever signal returns, paired with anonymized route-status JSON for municipal homepage and audit-ready `運転日報` billing PDFs. |
| **Strengths** | Zero per-vehicle hardware/telemetry lock-in; handles mid-shift `除雪 → 排雪 → 応援` splits natively; survives mountain LTE dead zones via local GPS buffer; giant high-contrast UI built for 65+ operators wearing work gloves. | High-precision continuous engine/blade-down telemetry via CAN-bus sensors for large snow-belt cities (Sapporo, Niigata, Aomori). | Cuts 7:30 AM resident phone panic (clerks & residents instantly see completed routes); eliminates handwritten billing disputes; keeps hardware & software well within small-town `少額随意契約` caps. |
| **Failure Modes / Trade-offs** | Phone/tablet GPS relies on operator tapping start/switch/stop (or mounting on dash charger) rather than hardwired hydraulic blade-down sensors. | **Cost prohibitive** for small mountain towns (30 plows × multi-year SaaS + rugged install); rigid "1 device = 1 job" limits break during `ドカ雪` cross-route backup; loses live view in dead zones. | Requires pre-winter contractor briefing (`除雪出陣式`) and rugged dash-mount/12V charger distribution so batteries don't die in -15°C cabs. |

**Recommended Strategy:** **Approach C** — Local MachiBox dispatch, billing, and complaint hub paired with a glove-friendly, offline-buffering operator PWA that supports mid-shift mode/route switching.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `clerk_snow_hq` (PIN + LGWAN): `建設課` / `除雪対策本部` — issues dispatch orders (`出動指令`), monitors live route completion & complaint pins, approves contractor `運転日報` hour splits, generates monthly `出来高検査` & `支出決裁` summaries.
  - `plow_operator` (Simple Vehicle/Contractor PIN, giant-font offline PWA): Contractor driver — selects machine ID, taps single giant button to start/switch mode (`除雪` / `排雪` / `凍結防止` / `応援`) or pause/end, logs `施設破損` photo if a mirror/curb is clipped. Sees assigned route complaints **WITHOUT caller phone/name** (only street landmark & issue tag).
  - `contractor_manager` (Scoped Contractor PIN): Local construction company office — reviews/confirms its own fleet's daily logs (`運転日報`) and submits monthly invoice summary.
  - `public_status_board` (Read-only anonymized feed): Shows per-route progress (`待機中`, `出動中`, `除雪完了 06:15`), snow-depth reading, and driveway-snow etiquette notice — zero caller or driver PII.
- **Core Normalized Fields:**
  - **Dispatch Sessions (`snow_sessions`):** `session_id`, `dispatch_order_id`, `contractor_id`, `vehicle_id`, `machine_class` (`dozer_11t | rotary | grader | dump | salt_spreader`), `route_code`, `work_mode` (`plowing | hauling | widening | salting | backup_assist`), `started_at`, `ended_at`, `night_premium_minutes` (auto-split 22:00–05:00), `gps_breadcrumbs_local` (compressed array), `signal_gap_flag` (bool), `operator_note`, `contractor_confirmed_at`, `clerk_approved_at`, `calculated_cost_jpy`.
  - **Snow Complaints (`snow_tickets`):** `ticket_id`, `received_at`, `route_code`, `issue_type` (`unplowed | driveway_berm | ice_patch | elderly_entrance | property_damage`), `caller_name` (PII), `caller_phone` (PII), `landmark_note`, `assigned_contractor_id`, `status`, `resolved_at`.
- **PII Masking & Audit Rules:**
  - **Public & Operator Minimization:** `caller_name` and `caller_phone` are never returned to `public_status_board` or `plow_operator`; operators only see `route_code`, `issue_type`, and `landmark_note`.
  - **Billing Audit Trail:** Any manual clerk adjustment to `started_at`/`ended_at` (e.g., due to cab battery failure) preserves the original operator timestamp alongside `adjusted_reason` for `監査委員` inspection.
- **Day-2 Evolution Examples:**
  1. *"Add a `senior_driveway_volunteer_flag` (`高齢者等間口除雪支援対象`) overlay linked by district so community snow-shovel teams prioritize frail elderly homes."*
  2. *"Add `salt_tonnage_used` (`凍結防止剤散布量 kg`) input on `salting` sessions to track warehouse salt inventory automatically."*
  3. *"Export annual snowfall-season cost summary formatted for national/prefectural `特別交付税` snow-grant claims."*
- **Security & Compliance Probes to Verify:**
  1. **Cross-Contractor Isolation Probe:** Log in as Contractor A (`contractor_manager`) → request Contractor B's `snow_sessions` or billing totals → assert HTTP 403.
  2. **Mid-Shift Mode Split Probe:** Start a `plowing` session at 04:00, switch to `hauling` at 08:00, end at 11:00 → verify clean 2-segment split with 1 hour `night_premium_minutes` (04:00–05:00) and zero overlapping billable minutes.
  3. **Caller PII Masking Probe:** Inspect `plow_operator` and `public_status_board` endpoints → verify `caller_name` and `caller_phone` are strictly absent.
  4. **Blizzard Offline Buffer Probe:** Record start, 10 GPS points, mode switch, and completion while offline → verify clean ordered sync and idempotency (no duplicate billable sessions on retry).
