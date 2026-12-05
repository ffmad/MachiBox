---
id: use-case-elderly-welfare-checkin
type: use-case
title: "独居高齢者見守り・民生委員連携台帳 (Elderly Welfare Check-In & Volunteer Coordination)"
category: disaster-welfare
pii_level: critical
my_number_risk: true
offline_required: true
tags: [elderly-care, 民生委員, 地域包括支援センター, 見守り, pii, offline-pwa, welfare]
related: ["[[regulations/appi-local-gov]]", "[[regulations/my-number-act]]", "[[regulations/three-layer-separation]]", "[[use-cases/01-evacuation-roster]]"]
---

# 独居高齢者見守り・民生委員連携台帳 (Elderly Welfare Check-In & Volunteer Coordination)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Super-Aging Municipalities & Lonely Deaths (`孤独死`):** In rural Japanese towns where 40–55% of residents are aged 65+, `地域包括支援センター` (Community General Support Centers—public health nurses `保健師`, social workers `社会福祉士`, senior care managers `主任ケアマネ`) and **`民生委員` (Commissioned Welfare Volunteers**, unpaid special local public servants appointed per neighborhood) form the front line preventing solitary deaths, heatstroke (`熱中症`), dementia wandering (`認知症徘徊`), and consumer scams.
- **Paper Binder & Home-Storage Risk:** Historically, each `民生委員` keeps a thick ring binder of handwritten household cards (`高齢者実態調査票` / `見守り台帳`) inside a home cabinet. When a volunteer steps down after a 3-year term (often in their late 70s themselves!), handover is a pile of illegible handwritten notes; if a fire, flood, or burglary hits a volunteer's home, `要配慮個人情報` for 40 elderly neighbors is exposed or destroyed.
- **The Confidentiality-vs-Coordination Trap:** Under **Article 15 of the Commissioned Welfare Volunteers Act (`民生委員法第15条`)**, volunteers carry a strict legal duty of confidentiality (`守秘義務`). Out of fear of violating privacy rules, volunteers hesitate to share warning signs (uncollected newspapers, sudden cognitive decline, unpaid utilities) with `地域包括支援センター` or `福祉課`—while the municipality simultaneously holds welfare/care data it fails to feed back cleanly.
- **Fragmented Check-In Logs:** Routine visits, phone calls, meal-delivery alerts (`配食サービス`), and water-meter/utility partner flags (`見守り協定事業者`) are logged across paper slips, faxes, and disconnected *Kami-Excel* sheets (`独居高齢者一覧_R8.xlsx`), leaving high-risk residents overdue for check-ins for months.

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `対象者ID` / `担当地区` | Resident ID / Welfare District (`第3地区・〇〇班`) | District boundaries drift when `民生委員` seats go vacant (`欠員地区`) |
| `個人番号` *(ACCIDENTAL)* | **My Number (12 digits)** | **MUST BE BLOCKED!** Sometimes carried over from `介護保険` / `後期高齢者医療` CSV extracts |
| `氏名` / `年齢` / `世帯構成` | Name / Age / Household Type (`独居`, `高齢者のみ`, `老老介護`) | Changes abruptly when a spouse passes away or enters a facility |
| `住所` / `緊急連絡先（親族）` | Address / Kin Contact | Kin phone numbers frequently disconnected or outdated |
| `要介護度` / `認知症・持病` | Care Grade / Cognitive & Health Notes | **`要配慮個人情報`** (APPI Art. 68 critical trigger) |
| `かかりつけ医` / `担当ケアマネ` | Primary Physician / Care Manager | Written in unstructured `備考` column |
| `情報共有同意書` | Multi-Agency Consent Signed (`同意済` / `未取得`) | Legally unlocks structured sharing among `福祉課`, `地域包括`, and `民生委員` |
| `最終訪問日` / `安否状態` | Last Visit Date / Status (`異常なし`, `不在`, `要経過観察`, `緊急連携`) | Stored only in paper notebooks—municipality has zero visibility into missed visits |
| `見守り協定通報` | Partner Utility/Mail/Delivery Alert (`新聞溜まり`, `水道異常`) | Arrives via phone/fax; rarely matched to the right caseworker immediately |

### Legal Basis & Compliance Rules
- **`民生委員法` Art. 15 (Commissioned Welfare Volunteers Act):** Imposes strict confidentiality (`守秘義務`) on `民生委員` regarding personal matters learned in duty; structured written **`情報共有同意書` (Information-Sharing Consent)** obtained from the resident establishes clear lawful sharing with `地域包括支援センター` and municipal welfare desks.
- **`介護保険法` (Long-Term Care Insurance Act):** Governs `地域包括支援センター` comprehensive consultation and preventive care coordination (`地域包括ケアシステム`).
- **`[[regulations/appi-local-gov]]`:** Health, dementia, care-grade, and welfare vulnerability logs are `要配慮個人情報`. Eliminating paper binders stored at private residences directly reduces APPI Art. 68 loss/theft exposure.
- **`[[regulations/my-number-act]]`:** Strictly forbid My Number in the check-in ledger; block at Excel ingest.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Commercial Elderly-Watch SaaS / Cloud Care Portal | Approach C: Hybrid Local Welfare Core + Scoped Offline Tablet & Consent-Gated Alerts |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini in `福祉課` / `地域包括支援センター` LAN hosting resident check-in registry, overdue-visit alerts, and large-font offline-first tablet PWA for `民生委員` & visiting nurses. | Cloud welfare SaaS billed per seat + per registered senior; requires LTE everywhere and storing sensitive dementia/health histories on external vendor servers. | MachiBox local core **plus** strict district-scoped zero-persistence volunteer mode (auto-wipe local PIN timeout so a lost tablet leaks nothing), explicit `情報共有同意書` status gate, and one-tap escalation to `地域包括` + link to `[[use-cases/01-evacuation-roster]]`. |
| **Strengths** | Zero paper binders in private homes; oversized senior-friendly UI (for 70+ `民生委員` users); works offline in rural hamlets; keeps `要配慮個人情報` inside town hall. | Polished mobile push alerts and optional IoT smart-plug/water-meter integrations in wealthy urban wards. | Solves both the `守秘義務` boundary (consent-gated fields) and hardware-loss fear (short PIN lock + encrypted local cache); fits well within small-town budgets (`少額随意契約`). |
| **Failure Modes / Trade-offs** | Requires municipal-owned loaner tablets (or controlled sync kiosk at community center `公民館`) rather than unmanaged personal volunteer phones. | **High recurring fees** per volunteer/senior; elderly volunteers struggle with complex multi-screen SaaS apps + MFA; cloud storage of dementia/solitary-living flags raises high APPI risk. | Still requires periodic orientation sessions for `民生委員` transitions every 3 years and paper fallback slips for volunteers who refuse tablets. |

**Recommended Strategy:** **Approach C** — Accessible, giant-button offline PWA backed by local MachiBox SQLite, scoped strictly per district with consent gating and instant `地域包括` escalation.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `clerk_welfare` (PIN + LGWAN): `福祉課` / `地域包括支援センター` (`保健師`・`社会福祉士`) — manages master roster, consent forms, care-manager linkages, and escalations; sees full medical/care history.
  - `minsei_volunteer` (Scoped District PIN, large-font simplified PWA): `民生委員` — sees **only assigned district residents with active consent**, views basic check-in card (name, address, emergency kin, non-clinical care note), taps one of 4 giant status buttons (`元気`, `不在`, `少し心配`, `至急連絡`), and records short voice/text memo.
  - `partner_alert_intake` (Kiosk / Clerk-assisted): Logs incoming flags from `見守り協定` partners (newspaper, postal, water/gas, meal delivery) directly onto the resident's timeline.
- **Core Normalized Fields:**
  - `resident_id`, `district_code`, `assigned_volunteer_id`, `full_name`, `birth_year`, `household_type` (`solo | elderly_couple | other`), `address`, `kin_contact`, `consent_sharing_signed` (bool), `consent_signed_at`, `care_grade` (clerk-only), `clinical_notes` (`要配慮個人情報`, clerk-only), `volunteer_guidance_note` (minimized safe summary), `risk_tier` (`high_weekly | medium_biweekly | standard_monthly`), `last_checkin_at`, `last_status` (`ok | absent | concern | urgent`), `overdue_days` (computed), `escalation_open` (bool), `linked_evacuation_roster_id`.
- **PII Masking & Safety Rules:**
  - **Field Minimization (`民生委員` View):** Never sends `clinical_notes` or raw `care_grade` details unless covered by explicit multi-agency consent; defaults to concise `volunteer_guidance_note` (e.g., *"Hearing impaired—ring bell twice"*).
  - **Session Auto-Lock & Remote Wipe Flag:** Volunteer tablet PWA enforces 5-minute idle PIN lock and clears cached IndexedDB immediately if revoked by `福祉課` upon lost tablet or term end.
  - **My Number Quarantine:** Hard-block any 12-digit Ordinance No. 85 match on CSV import or notes.
- **Day-2 Evolution Examples:**
  1. *"Add a `heatstroke_alert_campaign` (`熱中症警戒アラート発令時・エアコン確認`) checklist toggle during July–September."*
  2. *"Flag `vacant_volunteer_district` (`民生委員欠員地区`) households automatically so `地域包括` nurses prioritize direct visits."*
  3. *"Generate quarterly anonymized activity counts (`訪問件数・電話件数・相談連携数`) for `民生委員協議会` statutory reporting."*
- **Security & Compliance Probes to Verify:**
  1. **District & Consent Boundary Probe:** Log in as District 3 `minsei_volunteer` → verify District 4 residents AND unconsented District 3 residents return zero results and HTTP 403 on direct ID access.
  2. **Clinical Field Stripping Probe:** Inspect raw JSON returned to `minsei_volunteer` → confirm `clinical_notes` and `care_grade` keys are strictly absent.
  3. **Revocation Wipe Probe:** Mark volunteer token revoked on server → on next sync/reload, verify PWA purges IndexedDB local cache and forces lock screen.
  4. **My Number Ingest Probe:** Upload Excel containing a valid 12-digit My Number → confirm hard reject and audit log entry.
