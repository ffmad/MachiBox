---
id: use-case-wildlife-bear-sightings
type: use-case
title: "クマ等危険鳥獣出没・緊急銃猟対応ログ (Wildlife/Bear Sightings & Emergency Dispatch Log)"
category: public-safety-agriculture
pii_level: medium
my_number_risk: false
offline_required: true
tags: [wildlife, bear-sighting, 鳥獣保護管理法, 緊急銃猟, gis, public-safety, offline-pwa]
related: ["[[regulations/three-layer-separation]]", "[[regulations/appi-local-gov]]", "[[regulations/procurement-ringi-kairan]]", "[[use-cases/02-road-park-311]]"]
---

# クマ等危険鳥獣出没・緊急銃猟対応ログ (Wildlife/Bear Sightings & Emergency Dispatch Log)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Escalating Urban Bear & Boar Incursions:** Across Tohoku, Hokkaido, Hokuriku, and mountainous Nagano/Gifu towns, Asian black bear (`ツキノワグマ`), brown bear (`ヒグマ`), and wild boar (`イノシシ`) sightings near elementary schools, train stations, and orchards have surged to historic highs. A single small-town `農林課` (Agriculture & Forestry Division, often 3–5 generalists) juggles dozens of frantic sighting calls per week during spring and autumn mast failures.
- **September 2025 Statutory Watershed (`緊急銃猟`制度):** On **September 1, 2025 (`令和7年9月1日`)**, the amended Wildlife Protection and Management Act (`鳥獣保護管理法`) launched the **`緊急銃猟` (Emergency Urban Firearm Dispatch)** regime. Previously, discharging firearms in residential areas was tightly restricted and slowed by prefectural/police coordination; now, **municipal mayors (`市町村長`) themselves** have legal authority to commission licensed hunters (`猟友会` / certified shooters) to shoot dangerous wildlife inside human living zones—**but ONLY if 4 strict statutory conditions are verified and documented**:
  1. Dangerous wildlife (`ヒグマ`, `ツキノワグマ`, `イノシシ`, etc.) has entered or is imminently entering a human living zone (`人の日常生活圏`);
  2. Urgent response is required to prevent harm to human life or body;
  3. Capture by non-firearm methods (box traps `箱わな`, tranquilizers) is difficult to achieve swiftly/accurately;
  4. Safety measures (resident evacuation, roadblocks, backstop verification) guarantee bullets cannot reach residents (`住民等に弾丸が到達するおそれがない`).
- **Fax, Whiteboard & Paper-Map Chaos:** Sightings arrive via citizen phone calls, police (`警察署`) faxes, school alerts, and `猟友会` (local hunting association) radios. Clerks stick colored pushpins onto a wall map, type free-text rows into `クマ出没履歴_R8.xlsx`, manually compose disaster-mail alerts (`防災メール` / `防災無線`), and—when a bear corners someone near a school—scramble without a structured checklist to document the 4 `緊急銃猟` conditions, evacuation perimeter sign-off, and police coordination timestamps needed to legally indemnify the mayor and hunter!
- **Dead-Zone Mountain Patrols:** `猟友会` hunters and municipal patrol staff inspecting paw prints (`足跡`), scat (`糞`), electric fences (`電気柵`), and `箱わな` (box traps) operate deep in forest-edge valleys with zero cellular coverage.

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `目撃ID` / `発生日時` | Sighting ID / Timestamp | Often logged hours late; impossible to spot a single bear moving along a riverbank (`移動経路`) |
| `獣種` / `頭数` / `成獣・幼獣` | Species (`ツキノワグマ`, `ヒグマ`, `イノシシ`) / Count / Adult vs. Cub (`親子グマ`) | Mother-with-cub (`親子`) dramatically raises attack lethality—buried in free text |
| `出没場所` / `緯度経度` | Location Text / Lat-Lng | Free text (`〇〇小学校裏の柿の木`) without coordinates; hard to plot school-route proximity |
| `通報者氏名・連絡先` | Caller Name & Phone | **PII** — must be masked on public sighting maps (`クマ出没マップ`) |
| `痕跡・写真` | Evidence (`目撃`, `足跡`, `食害`, `カメラトラップ`) & Photo | Stored loosely on desk PCs; unverified rumors mixed with confirmed sightings |
| `出動猟友会・担当者` | Dispatched Hunter Name, License No., Firearm Permit | **High PII / Security-Sensitive!** Hunter home addresses and firearm license details are strictly confidential |
| `緊急銃猟4要件チェック` | Statutory 4-Condition Checklist & Mayor Authorization (`市町村長判断`) | Completely absent from legacy Excel templates—huge legal exposure post-Sept 2025! |
| `避難誘導・通行止確認` | Police / Fire Perimeter Clearance & Backstop (`バックストップ`) Check | Must be time-stamped *before* firing order |
| `捕獲・報奨金` | Capture Outcome & Bounty (`有害鳥獣捕獲報奨金`) / Disposal | Tail/photo proof needed for subsidy & prefectural reporting |

### Legal Basis & Compliance Rules
- **`鳥獣保護管理法` (Wildlife Protection and Management Act — Sept 1, 2025 `緊急銃猟` Amendment):** Requires strict verification and immutable documentation of all **4 statutory conditions**, explicit municipal mayor (or delegated emergency command) authorization, resident safety/evacuation notice (`通行制限・避難指示`), and post-incident reporting.
- **Firearms and Swords Control Act (`銃刀法`) Liaison:** Requires coordinated safety clearance with prefectural police (`警察署`) during urban response.
- **`[[regulations/appi-local-gov]]`:** Caller identities and hunter personal/firearm-license information are sensitive PII; public sighting maps must fuzz exact home addresses to district/100m grid level while still warning residents accurately.
- **`[[regulations/procurement-ringi-kairan]]`:** Dispatch allowances (`出動手当`), trap procurement, and capture bounties (`捕獲報奨金`) require verifiable logs for municipal budget settlement (`支出命令`).

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Commercial Wildlife GIS SaaS / Prefecture Portal | Approach C: Hybrid Local Incident & `緊急銃猟` Legal-Gate PWA + Public Anonymized Feed |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini in `農林課` LGWAN hosting sighting log, offline vector/tile map for forest patrols, hunter dispatch roster, and structured 4-condition `緊急銃猟` sign-off log. | Cloud wildlife-mapping SaaS (annual subscription + GIS licensing) requiring live cellular signal in mountainous patrol zones. | MachiBox local core **plus** offline mobile patrol/hunter PWA (GPS pins + trap checks + photo evidence), immutable **Mayor `緊急銃猟` 4-Condition Authorization Gate** (timestamps + police clearance + backstop photo), and one-click anonymized JSON/GeoJSON export to municipal website / `防災メール`. |
| **Strengths** | Works offline in mountain valleys; protects hunter firearm-license PII strictly on-premise; creates bulletproof legal audit trail for post-Sept 2025 mayor authorizations; fits under `少額随意契約`. | Easy cross-municipality heatmaps at prefectural scale; slick public LINE alert bots. | Directly solves the #1 2025–2026 Japanese municipal legal headache (`緊急銃猟` liability documentation) while generating instant `通学路` (school route) warnings and accurate `捕獲報奨金` billing sheets. |
| **Failure Modes / Trade-offs** | Standalone local box doesn't automatically broadcast to neighboring towns without exporting anonymized GeoJSON to the prefectural portal. | **Drops offline in forest-edge zones**; rarely includes town-specific `緊急銃猟` Mayor-authorization & perimeter checklists; ongoing SaaS license costs strain tiny mountain villages. | Requires pre-briefing `猟友会` leaders and police liaisons on the 4-condition digital checklist before peak autumn season. |

**Recommended Strategy:** **Approach C** — Offline-first MachiBox wildlife incident & trap manager with a mandatory statutory `緊急銃猟` 4-condition authorization workflow and anonymized public map export.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `clerk_wildlife` (PIN + LGWAN): `農林課` / `鳥獣対策係` — logs sightings, verifies credibility (`確定` / `目撃情報`), alerts schools & `防災無線`, manages `箱わな` inventory and `捕獲報奨金` payouts.
  - `field_patrol_hunter` (Offline Mobile PWA PIN): Municipal patrol & commissioned `猟友会` responders — drops offline GPS sighting/pawprint/trap pins, uploads site/backstop photos, views active sightings (WITHOUT caller PII).
  - `mayor_incident_commander` (High-Assurance PIN + Dual Confirmation): `市町村長` / authorized crisis commander — reviews and signs the **4-Condition `緊急銃猟` Legal Gate** with police liaison name and evacuation-clear timestamp.
  - `public_map_feed` (Read-only anonymized export): Displays fuzzy coordinates (100m grid), species, adult/cub tag, timestamp, and safety guidance — zero caller or hunter PII.
- **Core Normalized Fields:**
  - `sighting_id`, `occurred_at`, `reported_at`, `species` (`tsukinowaguma | higuma | inoshishi | saru | other`), `count`, `has_cub` (`親子フラグ`, high-risk), `evidence_type` (`direct_sighting | footprint | scat | crop_damage | camera_trap`), `lat`, `lng`, `public_grid_lat`, `public_grid_lng`, `district_name`, `near_school_route` (bool), `caller_name` (PII), `caller_phone` (PII), `assigned_hunter_id` (PII-separated table), `trap_id`, `emergency_shooting_record` (`{cond1_living_zone, cond2_urgent_life_risk, cond3_nonfirearm_infeasible, cond4_evacuation_backstop_verified, police_liaison_name, evacuation_cleared_at, mayor_authorized_by, mayor_authorized_at, outcome}`), `bounty_eligible` (bool).
- **PII Masking & Legal Integrity Rules:**
  - **Public Feed Fuzzing:** Public GeoJSON rounds coordinates (~100–250m jitter) and strips `caller_name`, `caller_phone`, and all hunter personal/license records.
  - **Immutable Legal Record:** Once `mayor_authorized_at` is stamped on an `emergency_shooting_record`, the 4-condition checklist, timestamps, and backstop photos become **strictly immutable (append-only)** for statutory/judicial audit.
- **Day-2 Evolution Examples:**
  1. *"Add a `camera_trap_battery_due` (`トレイルカメラ電池・SD交換予定日`) maintenance schedule."*
  2. *"Auto-generate standardized `防災行政無線・一斉メール` warning text in Japanese when `near_school_route == true` or `has_cub == true`."*
  3. *"Add monthly `有害鳥獣捕獲報奨金` (`支出命令書` attachment) summary grouped by `猟友会` branch."*
- **Security & Compliance Probes to Verify:**
  1. **4-Condition Gate Probe:** Attempt to stamp `mayor_authorized_at` when `cond4_evacuation_backstop_verified == false` or `police_liaison_name` is empty → assert HTTP 422 statutory block.
  2. **Hunter & Caller PII Leak Probe:** Inspect public GeoJSON feed and `field_patrol_hunter` payload → verify caller PII and hunter firearm-license details are completely absent.
  3. **Immutability Probe:** Attempt to mutate a signed `emergency_shooting_record` via PATCH/DELETE → assert HTTP 403 rejection.
  4. **Offline Forest Patrol Probe:** Log 3 pawprint sightings + 2 photos while offline → verify accurate GPS retention and deduplicated sync upon returning to town hall.
