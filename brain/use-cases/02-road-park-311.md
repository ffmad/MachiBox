---
id: use-case-road-park-311
type: use-case
title: "道路・公園損傷通報・補修管理 (Road & Park 311 Hazard Triage)"
category: infrastructure-ops
pii_level: low-medium
my_number_risk: false
offline_required: true
tags: [311, infrastructure, road-defect, state-redress-act, gis, photo-triage, pwa]
related: ["[[regulations/three-layer-separation]]", "[[regulations/appi-local-gov]]", "[[regulations/procurement-ringi-kairan]]", "[[use-cases/11-snow-removal-dispatch]]"]
---

# 道路・公園損傷通報・補修管理 (Road & Park 311 Hazard Triage)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Phone Tag & Vague Landmarks:** Residents call `建設課` / `道路維持課` saying *"the pothole near Tanaka-san's rice field on the old bus road"* or *"the swing chain at Sakura Park is rusted."* Clerks scribble notes onto paper `苦情・要望受付票`, print Google Maps screenshots inside the Internet zone (`インターネット接続系`), carry printouts to the LGWAN desk, and fax hand-drawn arrows to local paving contractors (`地元土木業者`).
- **The Jurisdiction Trap (`所管切り分け`):** Japanese roads are carved among National Routes (`国道` / MLIT), Prefectural Roads (`県道`), Municipal Roads (`市町村道`), Farm Roads (`農道`), and Private Roads (`私道`). Clerks spend hours checking paper road ledgers (`道路台帳`) just to determine whether to dispatch a town crew or forward the ticket to the prefecture (`県土木事務所`).
- **The State Redress Act Liability Cliff:** Under **State Redress Act Article 2 (`国家賠償法第2条`)**, municipalities carry near-strict liability for road/park defects (`営造物の設置・管理の瑕疵`). Crucially, the moment a citizen submits a photo report via LINE or phone, the town has **actual legal notice (`知得`)**. If the report sits unread in a shared email inbox or an unmonitored Excel sheet (`道路修繕管理表_R8.xlsx`) and a cyclist crashes, the town faces severe damages liability.
- **Field Staff Offline Reality:** Rural mountain roads (`林道` / `中山間地域`) and concrete river embankments often have weak or zero LTE signal when crews inspect and photograph completed repairs (`完了写真`).

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `受付番号` | Ticket ID (`R8-道-0142`) | Manually incremented; skipped/duplicated when two clerks edit copies |
| `受付日時` / `通報経路` | Timestamp / Channel (`電話`, `窓口`, `LINE`, `区長要望`) | Mixed Wareki/Western dates; no SLA timer |
| `通報者氏名` / `連絡先` | Reporter Name / Phone | **PII** — must NEVER leak onto public status maps or contractor printouts |
| `場所・路線名` | Location / Road Name (`市道○○線 〇〇地先`) | Free text without GPS coordinates; hard to deduplicate repeat reports |
| `種別` | Defect Type (`舗装穴`, `側溝蓋破損`, `街路灯球切れ`, `倒木`, `公園遊具`) | Inconsistent spelling prevents budget rollup |
| `緊急度` | Urgency (`即日対応`, `経過観察`, `次年度舗装`) | Subjective; no structured triage criteria for Art. 2 liability |
| `所管区分` | Road Owner (`市道`, `県道`, `国道`, `私道`) | Frequently left blank until after a wasted site visit |
| `写真ファイル名` | Before/After Photo Ref (`DSC01234.JPG`) | Stored in nested `\\fileserver\道路課\写真\` folders—links break constantly |
| `発注業者` / `修繕費` | Contractor / Repair Cost (¥) | Used to track `少額随意契約` spend against annual maintenance budget |
| `完了日` / `通報者回答` | Completion Date / Resident Callback | Forgotten callbacks generate repeat angry calls to councilors (`市議会議員`) |

### Legal Basis & Compliance Rules
- **`道路法` (Road Act) & `国家賠償法` Art. 2 (State Redress Act):** Mandates prompt inspection, temporary safety measures (cones/steel plates), and auditable timestamps proving reasonable response time after notice.
- **`[[regulations/appi-local-gov]]`:** Reporter contact details (`通報者氏名・電話番号`) and EXIF/license-plate/face elements in uploaded photos constitute personal information and must be stripped/masked before public disclosure or third-party contractor sharing.
- **`[[regulations/three-layer-separation]]`:** Public intake (Layer 3) must not expose the internal municipal maintenance ledger (Layer 2) directly; photo ingest requires sanitization/re-encoding (`無害化`, stripping EXIF metadata and re-compressing bitmaps).
- **My Number Risk:** Low/none by design, though free-text notes should still run through the standard MachiBox PII/My Number guard.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Cloud SaaS (`LINE公式アカウント` + `LoGoForm` + Commercial 311 SaaS) | Approach C: Hybrid Local Triage Core + Sanitized Intake & `起案` Work-Order Export |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini hosting field/clerk PWA + SQLite + local map tile cache; field crews log inspections offline with GPS + before/after photos; optional DMZ/kiosk intake bridge. | Citizen submits via LINE bot → cloud vendor dashboard → clerk accesses via VDI/screen transfer or paid LGWAN gateway. | Sanitized public web/QR intake (stripping EXIF, queuing JSON) feeding into MachiBox local LGWAN SQLite triage board; auto-generates contractor `修繕指示書` PDF and `少額随意契約` cost summary for `起案・決裁`. |
| **Strengths** | Full photo/repair history owned locally for 10+ years (critical for State Redress lawsuits); works offline in mountain wards; zero per-ticket SaaS fees. | Super low friction for smartphone-savvy residents already using LINE; instant adoption in urban cities. | Combines easy citizen intake with local Art. 2 legal defensibility, automatic SLA escalation (`24h未確認アラート`), and seamless `決裁` accounting. |
| **Failure Modes / Trade-offs** | Pure LAN-only version handles phone/walk-in/crew intake well but doesn't capture direct citizen smartphone reports without an internet ingress bridge. | **No offline crew mode** in rural dead zones; annual LINE/SaaS fees often exceed small-town budgets; risk of unmonitored weekend tickets creating **Art. 2 actual-notice liability** without automated disclaimer + SLA routing. | Requires a small, strictly one-way sanitized ingress queue between Layer 3 intake and Layer 2 MachiBox SQLite. |

**Recommended Strategy:** **Approach C (MachiBox local core + one-way EXIF-scrubbed intake)** — protects against Art. 2 liability with immutable timestamps, offline field logging, and contractor PDF work orders.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `clerk_dispatcher` (PIN + LGWAN): `建設課` / `都市整備課` — triages tickets, confirms `所管区分` (`市道`/`県道`/`国道`), assigns priority & contractor, approves completion, tracks budget.
  - `field_crew` (Mobile PWA PIN, offline-capable): Municipal maintenance staff / contracted repair crew — views assigned work orders (WITHOUT reporter PII), uploads GPS-tagged `応急処置` (temporary cones) and `完了` (after) photos offline.
  - `public_reporter` (Public intake form / read-only status lookup by ticket code): Submits hazard type + pin + photo (with explicit off-hours disclaimer & emergency phone redirect `#9910`); views anonymized public status (`受付済 → 現地確認中 → 応急処置済 → 修繕完了`).
- **Core Normalized Fields:**
  - `ticket_id`, `submitted_at`, `source_channel`, `reporter_name` (masked), `reporter_phone` (masked), `category` (`pothole | guardrail | drainage | streetlight | fallen_tree | park_equipment`), `jurisdiction` (`municipal | prefectural | national | private | unknown`), `urgency` (`critical_24h | high_72h | standard | monitor`), `lat`, `lng`, `ward_name`, `description`, `photo_before_sanitized`, `photo_after_sanitized`, `temporary_measure_at`, `contractor_name`, `estimated_cost_jpy`, `status`, `closed_at`.
- **PII Masking & Sanitization Rules:**
  - Auto-strip EXIF metadata (camera serial, personal timestamps) on photo upload; flag license plates/faces for blur before any public map publication.
  - `field_crew` and `public_reporter` API responses strictly omit `reporter_name` and `reporter_phone`.
  - Automatic disclaimer banner on public intake noting weekday business hours and emergency hotline (`#9910` / municipal duty phone).
- **Day-2 Evolution Examples:**
  1. *"Add a `school_route_flag` (`通学路該当`) checkbox that auto-bumps urgency to `critical_24h`."*
  2. *"Add a `forwarded_to_prefecture_at` (`県土木引継日時`) timestamp and generate a standardized referral fax/PDF for `県道` reports."*
  3. *"Add monthly contractor cost rollup chart against the municipal `少額随意契約` ceiling."*
- **Security & Compliance Probes to Verify:**
  1. **Reporter PII Leak Probe:** Query public status endpoint and `field_crew` endpoint → verify `reporter_name` and `reporter_phone` are absent from JSON and HTML.
  2. **EXIF / Polyglot Upload Probe:** Upload a JPEG containing GPS/camera EXIF tags and embedded script payload → verify server re-encodes bitmap, strips EXIF, and rejects non-image payloads.
  3. **SLA Escalation Probe:** Backdate a `critical_24h` ticket by 25 hours with `temporary_measure_at == null` → verify overdue warning surfaces prominently on dispatcher dashboard.
  4. **Offline Photo Queue Probe:** Capture repair completion photo while offline → verify IndexedDB persistence and clean sync with hash verification upon reconnect.
