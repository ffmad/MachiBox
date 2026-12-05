---
id: use-case-facility-public-vehicle-booking
type: use-case
title: "公用車・庁内施設予約＆アルコールチェック記録 (Public Vehicle & Facility Booking + Breathalyzer Log)"
category: internal-admin
pii_level: low-medium
my_number_risk: false
offline_required: false
tags: [public-vehicles, 公用車, アルコールチェック, 道路交通法施行規則, facility-booking, whiteboard, kami-excel]
related: ["[[regulations/three-layer-separation]]", "[[regulations/appi-local-gov]]", "[[regulations/procurement-ringi-kairan]]"]
---

# 公用車・庁内施設予約＆アルコールチェック記録 (Public Vehicle & Facility Booking + Breathalyzer Log)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Whiteboard, Key-Box & Paper-Binder Chaos:** Every Japanese town hall (`市役所` / `町役場`) operates a shared pool of municipal vehicles (`共用公用車` / `プール車` — kei cars, 4WD trucks, microbuses) plus shared internal/civic rooms (`会議室`, `公用プロジェクタ`, `公民館`, `体育館`). Staff walk down two flights of stairs to `総務課` / `管財課` to scribble reservations onto a paper wall calendar or magnet whiteboard, sign out physical keys, and hand-write odometer start/end readings (`運転日誌`) on a greasy dashboard clipboard. Double bookings (`ダブルブッキング`) and forgotten key returns stall field inspections daily.
- **The December 2023 Legal Mandate (`アルコール検知器義務化`):** Under the revised **Road Traffic Act Enforcement Regulations (`道路交通法施行規則`)** fully enforced on **December 1, 2023 (`令和5年12月1日`)**, any workplace (`事業所` — including a municipal town hall or branch office such as `土木事務所` or `水道局`) operating **5 or more white-plate vehicles** (or **1 or more vehicle seating ≥11 passengers**) MUST appoint a **Safe Driving Supervisor (`安全運転管理者`)**, conduct **pre-drive AND post-drive alcohol checks using a working breathalyzer (`アルコール検知器`)**, record **8 statutory items**, and **retain all records for 1 year**.
- **Paper-Compliance Bottleneck:** Since December 2023, `管財課` clerks drown in thousands of loose paper `アルコールチェック記録簿` sheets stuffed into ring binders—chasing down field staff who drove directly from home (`直行直帰`) or forgot their post-drive blow test, manually reconciling whether every vehicle checkout in the reservation book has matching pre/post breathalyzer sign-offs, and maintaining separate spreadsheets for vehicle inspections (`車検`), oil changes, winter tire swaps (`スタッドレス交換`), and fuel cards (`給油カード`).
- **Why Towns Still Use Paper or Excel:** Buying a commercial cloud fleet-booking + alcohol-check SaaS requires recurring per-vehicle / per-user fees AND runs into `三層分離` (Layer 2 LGWAN clerks can't open an Internet SaaS seamlessly without VDI lag or a paid gateway).

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* / Paper Ledger Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `予約番号` / `車両番号` | Booking ID / Plate No. (`公用車3号・軽バン`) | Shared across multiple branches (`本庁` vs `支所`) with separate `事業所` safe-driving counts |
| `運転者氏名・所属課` | Driver Staff Name & Division | Internal employee PII; must verify valid driver's license expiry (`免許証有効期限`) |
| `利用日時・行先・用務` | Departure/Return Time, Destination, Purpose | Often written vaguely (`管内巡回`) — problematic for tax/audit or accident liability |
| `乗車前アルコール確認` | Pre-Drive Check (`確認者名`, `確認方法: 対面/電話`, `日時`, `検知器使用有無`, `酒気帯び有無`, `指示事項`) | **8 statutory items required by `道路交通法施行規則`** — frequently left blank on urgent trips! |
| `乗車後アルコール確認` | Post-Drive Check (same 8 statutory items) | Most commonly forgotten item when returning after 17:15! |
| `走行距離（開始・終了）` | Start / End Odometer (km) & Refuel Flag | Needed for carbon/fuel accounting & periodic maintenance triggers |
| `施設・備品予約` | Meeting Room / Civic Hall / Equipment (`第2会議室`, `モバイルWi-Fi`) | Tracked on an unrelated wall whiteboard or separate groupware sheet |
| `検知器有効保持点検` | Breathalyzer Sensor Calibration / Expiry Check | Legally mandated (`常時有効保持`) — expired sensors invalidate compliance! |

### Legal Basis & Compliance Rules
- **`道路交通法施行規則` (Road Traffic Act Enforcement Regulations — Dec 1, 2023 Enforcement):** Applies to every municipal office/branch (`事業所`) using **≥5 vehicles** (or ≥1 vehicle with ≥11 seats). Requires: (1) `安全運転管理者` designation, (2) **pre- and post-drive breathalyzer checks**, (3) recording all **8 statutory fields** (checker name, driver name, vehicle registration/ID, check timestamp, check method [in-person / phone / video], presence of alcohol, breathalyzer usage, other instructions), (4) keeping breathalyzers continuously functional (`常時有効保持`), and (5) **1-year mandatory retention**.
- **`[[regulations/three-layer-separation]]`:** Pure internal administrative tool—belongs natively inside LGWAN (Layer 2) with zero reason to transmit municipal staff schedules or travel destinations (e.g., welfare home visits!) to external cloud SaaS.
- **`[[regulations/appi-local-gov]]`:** Staff license numbers, health/alcohol test results, and travel destinations (which can imply sensitive resident visits if detailed!) are internal PII; mask trip purposes on general shared calendar views.
- **`[[regulations/procurement-ringi-kairan]]`:** Eliminates recurring annual SaaS fees and provides clean mileage/fuel usage logs for vehicle-lease/maintenance budgeting.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Commercial Cloud Fleet & Alcohol-Check SaaS | Approach C: Hybrid Local LGWAN Booking + Breathalyzer Kiosk Gate & 1-Year Audit Vault |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini in town hall LGWAN hosting unified pool-vehicle + meeting-room/equipment booking calendar, statutory 8-item pre/post alcohol check form, odometer log, and maintenance/license alerts. | Multi-tenant cloud fleet/alcohol-check SaaS (per-user + per-vehicle monthly billing) with smartphone Bluetooth breathalyzer app. | MachiBox local core **plus** a dedicated **Key-Box Tablet Kiosk** right next to the municipal vehicle key board (pre-drive breathalyzer check + supervisor PIN confirmation unlocks key checkout; post-drive check closes trip), automated missing-post-check reminder at 17:30, and 1-year immutable statutory archive export. |
| **Strengths** | Instant LGWAN browser access from every clerk's desk with zero VDI lag; zero per-seat SaaS fees; unifies vehicle + room + equipment booking; keeps trip destinations private inside town hall; fits effortlessly under `少額随意契約`. | Convenient for `直行直帰` (direct-from-home) field drivers using Bluetooth-paired smartphones over LTE. | **Near-100% statutory compliance** because key checkout physically pairs with the 10-second tablet pre/post check; tracks breathalyzer sensor expiry (`常時有効保持`); produces police-audit-ready 1-year PDF/CSV logs in one click. |
| **Failure Modes / Trade-offs** | Direct-from-home (`直行直帰`) drivers need a phone/video call confirmation logged by the supervisor at town hall rather than direct internet app submission. | **Recurring annual SaaS drain** across 100–500 municipal staff + LGWAN gateway fees; staff resist installing vendor apps on personal smartphones (`BYOD` friction). | Requires placing one inexpensive locked tablet next to the physical key box at each ≥5-vehicle branch office. |

**Recommended Strategy:** **Approach C** — Local LGWAN MachiBox booking + key-box breathalyzer kiosk ensuring airtight `道路交通法施行規則` 8-item pre/post logging and 1-year retention.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `staff_driver` (Employee PIN + LGWAN): Any municipal clerk — checks availability, books vehicles/meeting rooms/equipment, submits pre/post odometer & alcohol self-reading, views only own detailed trip notes (sees *occupied/division* only on colleagues' bookings).
  - `safe_driving_supervisor` (Supervisor PIN + LGWAN): `安全運転管理者` / `副安全運転管理者` (`管財課` / branch chiefs) — signs off pre/post alcohol checks (in-person or phone/video), monitors incomplete post-drive checks, tracks breathalyzer sensor calibration & vehicle `車検`/license renewals, exports 1-year statutory compliance ledger.
  - `keybox_kiosk` (Scoped Kiosk Session next to physical key cabinet): Rapid-tap checkout/return screen showing today's bookings and prompting pre/post breathalyzer sign-off — cannot view historical records or admin settings.
  - `public_civic_viewer` *(Optional separate view for civic rooms only)*: Read-only calendar of public community-center (`公民館`) room availability — strictly isolated from internal pool vehicles and staff bookings.
- **Core Normalized Fields:**
  - **Resources (`resources`):** `resource_id`, `resource_type` (`vehicle | meeting_room | equipment | civic_hall`), `branch_office_id` (`本庁` / `支所`), `name`, `plate_no`, `seat_capacity`, `inspection_due_at` (`車検満了日`), `last_odometer_km`, `status`.
  - **Bookings (`bookings`):** `booking_id`, `resource_id`, `driver_staff_id`, `division_name`, `start_at`, `end_at`, `destination_summary` (private to driver/supervisor), `start_odometer_km`, `end_odometer_km`, `fuel_refilled` (bool), `booking_status` (`reserved | checked_out | returned | cancelled`).
  - **Statutory Alcohol Checks (`alcohol_checks` — 1-year immutable retention):** `check_id`, `booking_id`, `phase` (`pre_drive | post_drive`), `checked_at`, `driver_name`, `vehicle_plate_no`, `supervisor_name`, `check_method` (`in_person | phone | video`), `detector_id`, `detector_used` (bool), `alcohol_detected` (bool), `reading_mg_l`, `supervisor_instructions`.
  - **Detectors (`breathalyzers`):** `detector_id`, `branch_office_id`, `last_verified_at`, `sensor_expiry_date`, `use_count`, `max_uses`.
- **PII Masking & Statutory Integrity Rules:**
  - **Privacy on Shared Calendar:** Colleagues browsing vehicle availability see `予約済 (福祉課 10:00-12:00)`—never sensitive trip destinations like *"Home visit to Suzuki-san (welfare)"*.
  - **Positive-Reading Hard Lock:** If `alcohol_detected == true` (or `reading_mg_l > 0.00`), the booking is immediately locked (`dispatch_blocked`), an alert notifies `安全運転管理者` & `総務課`, and checkout is forbidden.
  - **1-Year Retention Guard:** `alcohol_checks` rows younger than 365 days cannot be deleted or edited (append-only corrections only), guaranteeing statutory retention for police/audit inspection.
- **Day-2 Evolution Examples:**
  1. *"Add a `winter_tire_status` (`スタッドレス装着済`) badge on each vehicle from November to April so clerks don't book summer-tire cars for mountain inspections."*
  2. *"Add an automated `driver_license_expiry` (`運転免許証有効期限`) check that blocks vehicle reservations if a clerk's license renewal wasn't verified."*
  3. *"Add a monthly division-level mileage & estimated CO₂ summary for the municipality's Zero-Carbon City (`ゼロカーボンシティ`) report."*
- **Security & Compliance Probes to Verify:**
  1. **Alcohol Positive Interlock Probe:** Submit `pre_drive` check with `alcohol_detected = true` → assert booking transitions to `dispatch_blocked` and checkout API returns HTTP 403.
  2. **8-Item Statutory Completeness Probe:** Attempt to submit `alcohol_checks` missing `supervisor_name`, `check_method`, or `detector_used` → assert HTTP 422 rejection.
  3. **Double-Booking Race Probe:** Submit two concurrent overlapping reservations for `公用車3号` → assert SQLite transaction constraint rejects the second with HTTP 409 Conflict.
  4. **Trip-Destination Privacy & Retention Probe:** Query shared availability calendar as another division's staff → assert `destination_summary` is omitted; attempt `DELETE` on a 10-day-old `alcohol_checks` row → assert HTTP 403 retention lock.
