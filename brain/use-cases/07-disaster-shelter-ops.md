---
id: use-case-disaster-shelter-ops
type: use-case
title: "避難所受付・名簿・物資受払管理 (Disaster Shelter Intake & Relief Supply Ops)"
category: disaster-welfare
pii_level: critical
my_number_risk: true
offline_required: true
tags: [disaster, 避難所運営, 災害救助法, offline-first, qr-checkin, relief-supplies, pii]
related: ["[[regulations/appi-local-gov]]", "[[regulations/my-number-act]]", "[[regulations/three-layer-separation]]", "[[use-cases/01-evacuation-roster]]"]
---

# 避難所受付・名簿・物資受払管理 (Disaster Shelter Intake & Relief Supply Ops)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Chaotic Paper Reception Lines:** When an earthquake, typhoon, or landslide evacuation order (`避難指示`) triggers at 2:00 AM, hundreds of drenched, panicked residents arrive at elementary school gyms (`指定避難所`). Following traditional paper kits, clerks and volunteer `自主防災組織` staff hand out clipboards and paper `避難者カード` (household registration cards). Long bottlenecks form at the entrance while elderly or injured residents wait in the dark.
- **Manual Transcription Exhaustion:** Exhausted municipal clerks—many disaster victims themselves—spend hours copying scribbled kanji names, ages, allergies, and medical needs from hundreds of paper cards into a master `避難者名簿` and faxing or reading totals over municipal disaster radio (`防災行政無線`) to the Emergency Operations Center (`災害対策本部` / EOC).
- **Hidden Vulnerable Needs & Supply Mismatches:** Critical individual needs (insulin refrigeration, infant formula, celiac/egg allergies, adult diapers, dialysis transport) vanish inside stacks of paper cards. Meanwhile, residents shift in and out (`在宅避難`, `車中泊` car-sleeping evacuees coming only for meals, hospital transfers, staying with relatives). Because paper counts lag by 12–24 hours, shelters over-order bentos for one gym while another runs out of milk and blankets.
- **Disaster Relief Act Audit Trail (`災害救助法`精算):** Every meal, blanket, cardboard bed (`段ボールベッド`), and hygiene kit distributed under the Disaster Relief Act (`災害救助法`) requires verifiable headcount and inventory receipts (`物資受払簿`) for national/prefectural cost reimbursement (`国庫負担精算`). Paper chaos leaves towns absorbing disallowed costs months later.
- **Zero-Internet Reality:** Major disasters routinely take down fiber backhaul, cellular towers, and commercial power for 24–72+ hours. Any pure cloud shelter app becomes a brick right when lives depend on it.

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* / Paper Form Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `世帯番号` / `区画番号` | Household Card No. / Gym Zone (`A-12`, `車中泊-04`) | Needed to physically locate someone inside a crowded gym |
| `氏名` / `フリガナ` / `性別` / `年齢` | Name / Furigana / Sex / Age | Unreadable wet handwriting; missing furigana stalls safety inquiries (`安否確認`) |
| `住所` / `連絡先` | Home Address / Mobile Phone | Required to verify municipal residency & post-disaster `罹災証明書` follow-up |
| `入所日時` / `退所・外泊状況` | Check-In / Check-Out / Temporary Leave (`滞在中`, `車中泊`, `一時帰宅`, `退所`) | Almost never kept current on paper |
| `安否情報公開同意` | Consent for Safety Inquiry Disclosure (`同意` / `非公開`) | **CRITICAL:** DV victims (`支援措置`) or privacy-requesting evacuees MUST be hidden from external family/press safety lookups! |
| `要配慮・医療・アレルギー` | Medical / Allergy / Nursing / Infant Needs (`糖尿病`, `卵アレルギー`, `乳児ミルク`, `車椅子`) | **`要配慮個人情報`** (APPI Art. 68 critical trigger) |
| `個人番号` *(BLOCKED)* | **My Number** | **NEVER collect at shelters!** Evacuees sometimes show My Number Cards for ID—staff must never copy/type the 12-digit back-side number! |
| `物資受払ログ` | Supply Ledger (`水500ml`, `毛布`, `弁当`, `紙おむつ`) | Separate paper notebook; impossible to reconcile against live headcount |

### Legal Basis & Compliance Rules
- **`災害対策基本法` & Cabinet Office `避難所運営ガイドライン`:** Mandates structured evacuee rosters, privacy protection (locked storage / multi-person custody), dedicated support for `要配慮者` (including `福祉避難所` triage), and explicit consent before releasing safety status (`安否情報`) to third-party inquiries.
- **`災害救助法` (Disaster Relief Act):** Requires accurate daily evacuee counts (including `在宅避難`/`車中泊` meal recipients) and auditable supply distribution ledgers (`受払簿`) for treasury settlement.
- **`[[regulations/appi-local-gov]]`:** Evacuee medical conditions, allergies, and DV non-disclosure flags are `要配慮個人情報`. Paper rosters left unattended on reception folding tables are a recurring breach hazard.
- **`[[regulations/my-number-act]]`:** Even if a resident presents a My Number Card (`マイナンバーカード`) for visual name verification, **recording the 12-digit personal number in a shelter roster is illegal** outside authorized statutory linkage—must be blocked by UI and validator.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Cloud Disaster SaaS / National Digital Shelter App | Approach C: Hybrid Local Shelter Box (Battery/LAN) + QR Fast-Pass + Paper Fallback |
| :--- | :--- | :--- | :--- |
| **Architecture** | Portable/EOC Mac Mini (plus battery UPS + local Wi-Fi AP) running offline-first MachiBox PWA + SQLite; shelter reception tablets sync over local Wi-Fi even with zero WAN/LTE, syncing to EOC when uplink/USB shuttle returns. | Cloud SaaS (`避難所管理システム`) requiring mobile data/internet from evacuees' smartphones and clerk tablets to write to Tokyo/Osaka cloud DB. | MachiBox local offline-first shelter hub **plus** pre-printed/phone QR check-in codes for speed, rapid-entry clerk mode for elderly/paper cards, live `要配慮者` triage board, `災害救助法` supply ledger, and one-way EOC summary export (USB/Starlink/LAN sync). |
| **Strengths** | **100% functional during complete telecom blackout** on portable battery/generator; instant real-time headcount & allergy/milk totals; zero per-shelter SaaS fees; fits under `少額随意契約`. | Seamless prefecture-wide dashboards *if* telecom infrastructure stays intact; supports pre-registration via resident smartphones. | Handles both tech-savvy families (15-second QR scan) and panicking seniors (clerk quick-card entry); respects `安否非公開` (DV) flags immediately; produces `災害救助法` reimbursement CSV/PDF automatically. |
| **Failure Modes / Trade-offs** | Multi-shelter rollups during a total WAN blackout require either Starlink/satellite backhaul or periodic encrypted USB/radio summary sync to EOC. | **Catastrophic SPOF during major quakes/floods** when LTE and fiber die (as repeatedly seen in Noto / Kumamoto / Typhoon disasters); elderly residents without charged smartphones get stuck in queue. | Requires periodic disaster-drill (`防災訓練`) battery/kit readiness checks so clerks know how to boot the local box in 60 seconds. |

**Recommended Strategy:** **Approach C** — Battery-backed local MachiBox shelter appliance (zero internet dependency) with hybrid QR + clerk rapid-intake, `要配慮者` triage, and `災害救助法` supply accounting.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `shelter_clerk` (Local PIN on shelter tablet): Municipal staff / shelter lead — checks evacuees in/out, edits household/medical needs, logs supply receipts/distributions, triggers `福祉避難所` transfer requests.
  - `medical_welfare_team` (Local PIN): `保健師` / DMAT / JMAT liaison — views filtered `要配慮者` medical/allergy triage queue only; logs nurse check-ins.
  - `eoc_commander` (EOC LGWAN PIN): `災害対策本部` — views aggregated shelter occupancy, critical supply deficits (`水・食料・ミルク・おむつ`), and anonymous medical counts across shelters; never needs bulk raw PII for logistics.
  - `self_checkin_kiosk` (Write-only public intake mode on reception tablet/local Wi-Fi): Evacuee enters household info once to generate a local check-in QR/ticket number — **strictly write-only**, cannot read or search other evacuees.
- **Core Normalized Fields:**
  - **Evacuees (`evacuees`):** `evacuee_id`, `household_code`, `shelter_id`, `zone_slot` (`A-12`), `full_name`, `furigana`, `age_band` / `dob`, `home_address`, `phone`, `stay_mode` (`in_shelter | car_camp | at_home_meals | transferred | departed`), `safety_inquiry_consent` (`allow | deny_dv_strict`), `care_needs_flags` (`insulin | oxygen | dialysis | wheelchair | infant_formula | food_allergy | pregnant | dementia`), `allergy_detail` (`要配慮個人情報`), `checked_in_at`, `last_seen_at`, `departed_at`.
  - **Supplies (`supply_ledger`):** `tx_id`, `shelter_id`, `item_category` (`water | bento | alpha_rice | blanket | cardboard_bed | formula | diaper_adult | diaper_baby | sanitary`), `tx_type` (`inbound | distributed | damaged`), `quantity`, `recorded_by`, `timestamp`, `disaster_relief_act_ref`.
- **PII Masking & Emergency Compliance Rules:**
  - **Write-Only Kiosk Isolation:** Self-check-in endpoint returns only `{household_code, qr_token}`—never allows searching names or viewing roster lists.
  - **DV / Non-Disclosure Hard Lock (`安否非公開`):** Any `safety_inquiry_consent == "deny_dv_strict"` record returns identical "not found / unconfirmed" (`確認できません`) response on safety-desk lookup to prevent confirming presence to stalkers/abusers.
  - **My Number Blocker:** Input sanitizer actively rejects 12-digit Ordinance No. 85 check-digit matches in ID/notes fields with an explicit warning: *"マイナンバー（個人番号）は入力しないでください"*.
- **Day-2 Evolution Examples:**
  1. *"Add a `pet_shelter_zone` (`ペット同行避難区画`) tracker with animal count and pet-food stock."*
  2. *"Add an `infection_isolation_room` (`発熱・感染症隔離室`) bed tracker for flu/norovirus/COVID outbreaks inside the gym."*
  3. *"Export `災害救助法` daily reimbursement summary table (meals served by breakfast/lunch/dinner x headcount + supply receipts)."*
- **Security & Compliance Probes to Verify:**
  1. **Blackout Continuity Probe:** Cut all external internet/WAN access → check in 20 households, log 10 supply distributions, toggle 3 departures, and generate EOC summary JSON → assert 100% operation with zero external network errors.
  2. **DV Safety-Lookup Oracle Probe:** Query safety lookup for a `deny_dv_strict` evacuee vs. a nonexistent name → assert byte-identical non-confirming response (`確認できません`).
  3. **Write-Only Kiosk Probe:** Using `self_checkin_kiosk` session, attempt `GET /api/evacuees` → assert HTTP 403.
  4. **My Number Input Probe:** Submit valid 12-digit My Number in `allergy_detail` or `household_code` → assert HTTP 422 rejection.
