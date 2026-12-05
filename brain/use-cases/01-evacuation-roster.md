---
id: use-case-evacuation-roster
type: use-case
title: "避難行動要支援者名簿 (Evacuation-Assistance Roster & Individual Evacuation Plans)"
category: disaster-welfare
pii_level: critical
my_number_risk: true
offline_required: true
tags: [kami-excel, pwa, pii, disaster, evacuation, welfare, kobetsu-hinan-keikaku]
related: ["[[regulations/my-number-act]]", "[[regulations/three-layer-separation]]", "[[regulations/appi-local-gov]]", "[[use-cases/06-elderly-welfare-checkin]]", "[[use-cases/07-disaster-shelter-ops]]"]
---

# 避難行動要支援者名簿 (Evacuation-Assistance Roster & Individual Evacuation Plans)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Statutory Burden Without Budget:** Since 2013 (`平成25年`), the Disaster Countermeasures Basic Act (`災害対策基本法` Art. 49-10) has mandated every municipality to maintain a `避難行動要支援者名簿` (roster of residents who cannot self-evacuate—frail elderly, wheelchair/bedridden residents, disability certificate holders, oxygen-dependent patients). The **2021 (`令和3年`) amendment** added a best-effort duty to draft an individualized **`個別避難計画` (Individual Evacuation Plan)** for each person naming specific local helpers, evacuation route, and welfare shelter.
- **Classic *Kami-Excel* Chaos:** Small towns (50–150 total clerks, often 1–2 staff in `防災安全課` + 1–2 in `福祉課`) maintain the master roster in a fragile password-protected Excel file (`要支援者名簿_R8最新版_修正済_最終.xlsx`). Merged cells span multi-line care notes (`備考`), full-width/half-width address mismatches (`１－２－３` vs `1丁目2番3号`) break lookup formulas, and paper consent postcards (`同意確認書`) returned by mail take months to hand-key.
- **Siloed & Stale Data:** Welfare (`福祉課`) holds long-term care grades (`要介護度`), Health (`健康増進課`) tracks dialysis/oxygen equipment, and Disaster Management (`防災課`) mails paper binders to `自主防災組織` (neighborhood disaster groups) and `民生委員` (welfare volunteers). By the time a typhoon hits, 15–20% of the printed binder is outdated (resident hospitalized, moved to nursing home, or deceased), and volunteers risk their lives knocking on empty doors.
- **Disaster Outage Reality:** During major earthquakes or floods, cell backhaul and fiber uplinks drop; cloud dashboards go dark exactly when field teams need to verify who has been evacuated.

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `整理番号` / `世帯番号` | Roster ID / Household ID | Often auto-reformatted or duplicated across annual tabs (`R6`, `R7`, `R8`) |
| `個人番号` *(ACCIDENTAL EXPORT)* | **My Number (12 digits)** | **ILLEGAL outside Layer 1!** Frequently leaks into CSV exports from core `住基`/welfare systems |
| `氏名` / `フリガナ` | Full Name / Furigana | Half-width katakana, legacy kanji variants (`旧字体`) |
| `生年月日` / `年齢` | DOB / Age | Mixed Japanese era (`昭12.4.5`) and Western dates (`1937/04/05`) |
| `住所` / `行政区` | Address / Ward-District | Merged cells for apartment rooms; inconsistent `大字` prefixes |
| `電話番号` / `緊急連絡先` | Phone / Family Emergency Contact | Multiple numbers stuffed into one cell with `（娘・携帯）` notes |
| `要支援区分` | Support Category (`要介護3`, `身体障害1級`, `難病`) | **`要配慮個人情報`** (APPI Art. 68 trigger for even 1 record) |
| `医療・配慮事項` | Medical / Accessibility Notes (`在宅酸素`, `車椅子`, `認知症`) | **`要配慮個人情報`** — buried in free-text merged cells |
| `平常時提供同意` | Normal-Time Sharing Consent (`同意` / `不同意` / `未回答`) | Determines whether volunteers may view record *before* disaster strikes |
| `避難支援等関係者` | Assigned Local Helper(s) & Shelter (`避難先`) | Often blank or referencing a retired `民生委員` |

### Legal Basis & Compliance Rules
- **`災害対策基本法` Art. 49-10 & 49-11:** Normal-time provision to `避難支援等関係者` (police, fire, `民生委員`, `自主防災組織`, social welfare councils) requires **prior resident consent** (unless a local ordinance specifies otherwise). During an **actual or imminent disaster (`災害発生・切迫時`)**, the mayor may share records **without consent** to protect life and body.
- **`[[regulations/my-number-act]]`:** While internal cross-linking inside Layer 1 (`マイナンバー利用事務系`) is permitted by statute for roster compilation, **My Number MUST NEVER enter LGWAN apps or field rosters**. Any 12-digit Ordinance No. 85 match must be hard-blocked on import.
- **`[[regulations/appi-local-gov]]`:** Medical/disability fields are `要配慮個人情報`. Leaking even a single unencrypted Excel file triggers mandatory 3–5 day PPC preliminary reporting (`速報`).
- **`[[regulations/three-layer-separation]]`:** Must operate inside LGWAN (Layer 2) without leaking PII to unvetted public clouds.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Cloud SaaS (`kintone` + `LoGoForm` + GIS Plugin) | Approach C: Hybrid Offline-First PWA + `起案・決裁` Disaster-Mode Switch |
| :--- | :--- | :--- | :--- |
| **Architecture** | On-prem Mac Mini inside LGWAN running spec-generated PWA + encrypted SQLite; automatic *Kami-Excel* normalizer + My Number blocker; service-worker offline cache for tablets. | Multi-tenant cloud SaaS accessed from LGWAN via paid secure browser gateway (`moconavi` etc.) + annual map/print plugins. | MachiBox local core in LGWAN **plus** formal `災害モード切替` (`決裁` workflow) that unlocks non-consent records only upon official disaster declaration and exports signed `個別避難計画` PDFs for paper binders. |
| **Strengths** | Zero cloud PII egress; survives WAN outage on generator; instant schema tweaks; Mac Mini hardware sits under ¥1.5M `少額随意契約` cap (`[[regulations/procurement-ringi-kairan]]`). | Familiar no-code vendor ecosystem; easy external form collection via `LoGoForm` (LGWAN-ASP). | Legally airtight split between normal-time consent gating and disaster-time Art. 49-11 override; bridges digital tablets and elderly volunteers who still carry printed district sheets. |
| **Failure Modes / Trade-offs** | Requires intentional tablet sync protocol before storms hit; pure LAN-only setup needs a controlled sync kiosk for community volunteers. | **Fails offline** when disaster cuts fiber/LTE; storing `要配慮個人情報` in external cloud triggers heavy security review; recurring seat + gateway + plugin fees breach ¥500k–¥1.0M discretionary limits. | Slightly more operational choreography (Mayor/Crisis Chief must trigger Disaster Mode PIN/approval and sync field tablets at EOC activation). |

**Recommended Strategy:** **Approach C (built on Approach A's MachiBox appliance)** — Local Mac Mini sovereignty + offline PWA + statutory Normal/Disaster Mode consent gate.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `clerk_admin` (PIN + LGWAN session): `防災安全課` / `福祉課` staff — full CRUD, *Kami-Excel* import, consent status management, and Disaster Mode activation (`災害時緊急提供モード`).
  - `field_responder` (scoped district PIN + offline-cached PWA): `民生委員`, `消防団`, `自主防災組織` — read/update evacuation check-in status **strictly for their assigned `行政区` (district)**; in Normal Mode, sees *only* `consent_status == "consented"` rows.
  - `public_resident` (none / optional intake kiosk): No access to roster records; optional self-update intake form queued for clerk verification.
- **Core Normalized Fields:**
  - `roster_id` (UUID), `district_code` (`行政区`), `full_name`, `furigana`, `birth_year_month` (normalized ISO), `address_normalized`, `geo_lat`, `geo_lng`, `phone_primary`, `emergency_contact`, `care_grade` (`要介護度`), `disability_flags` (enum array), `medical_needs` (`在宅酸素`, `透析`, `車椅子`), `consent_status` (`consented | declined | pending`), `helper_name`, `designated_shelter`, `evacuation_status` (`unconfirmed | evacuating | safe_at_shelter | safe_at_home | hospital_transfer`), `updated_at`.
- **PII Masking & Quarantine Rules:**
  - **Hard Ingest Block:** Reject and quarantine any column/cell matching 12-digit My Number check digit (`平成26年総務省令第85号`).
  - **Normal Mode Masking:** Rows with `consent_status != "consented"` are completely omitted from `field_responder` queries (never sent to client DOM/JSON).
  - **Audit Logging:** Every view/export of `medical_needs` or Disaster Mode override logs `{actor_id, role, record_id, mode, timestamp}`.
- **Day-2 Evolution Examples:**
  1. *"Add a `requires_wheelchair_van` (`福祉車両要否`) boolean and filter dashboard by evacuation vehicle demand per district."*
  2. *"Add `pet_accompaniment` (`同行避難ペット有無`) and `power_dependent_device` (`電源必須医療機器`) flags for shelter generator planning."*
  3. *"Generate A4 waterproof-sleeve district cards grouped by `行政区` with masked DOB."*
- **Security & Compliance Probes to Verify:**
  1. **My Number Probe:** Upload a fixture CSV containing a mathematically valid 12-digit My Number in an unlabeled column (`備考`) → assert HTTP 422 / quarantine block and zero rows written to SQLite.
  2. **Consent Isolation Probe:** Authenticate as `field_responder` in Normal Mode → assert zero `declined` or `pending` records appear in API payloads or offline IndexedDB cache.
  3. **Cross-District IDOR Probe:** Request `/api/roster/{id}` belonging to District B using District A volunteer credentials → assert HTTP 403.
  4. **Offline Survival Probe:** Disconnect network in browser DevTools → confirm field responder can mark a resident `safe_at_shelter`, queue sync, and flush cleanly on reconnect.
