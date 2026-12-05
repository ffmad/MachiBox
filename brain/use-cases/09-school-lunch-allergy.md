---
id: use-case-school-lunch-allergy
type: use-case
title: "学校給食食物アレルギー対応・ヒヤリハット管理 (School Lunch Food Allergy & Serving Verification)"
category: education-health
pii_level: critical
my_number_risk: false
offline_required: true
tags: [school-lunch, food-allergy, epipen, 生活管理指導表, 教育委員会, 誤配食防止, pii]
related: ["[[regulations/appi-local-gov]]", "[[regulations/three-layer-separation]]", "[[regulations/procurement-ringi-kairan]]"]
---

# 学校給食食物アレルギー対応・ヒヤリハット管理 (School Lunch Food Allergy & Serving Verification)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Life-or-Death Daily Precision (`誤配食ゼロ`):** Municipal Boards of Education (`教育委員会`) and central school lunch kitchens (`給食センター` / `共同調理場`) prepare hundreds to thousands of daily meals across elementary and junior high schools (`小中学校`). Following fatal school-lunch anaphylaxis tragedies (notably the 2012 Chofu incident), MEXT's **`学校給食における食物アレルギー対応指針` (March 2015)** mandates physician-certified **`学校生活管理指導表` (School Life Management Certificate)**, formal parent interviews, school Allergy Response Committees (`アレルギー対応委員会`), and strict double-checking of allergen-free (`除去食` / `代替食`) trays.
- **Paper-Highlighter & Fax Nightmare:** Every month, nutrition teachers (`栄養教諭`) print detailed ingredient tables (`詳細献立表` — 30+ pages of tiny font covering 28 regulated allergens including egg, milk, wheat, buckwheat, peanut, walnuts, shrimp, crab, kiwi, sesame, etc.), mail them home so parents can circle unsafe dishes with red pen, collect them back, and hand-copy daily removal instructions into *Kami-Excel* sheets (`R8_5月_除去食一覧表_確定.xlsx`).
- **The Multi-Handoff Failure Chain:** A single allergen tray passes through 4+ hands: (1) central `給食センター` cooking & sealed-container labeling, (2) delivery truck to school, (3) school serving room (`配膳室`) verification, and (4) classroom teacher (`担任`) & student handoff—often complicated by substitute teachers (`代替教員`), sudden menu substitutions (supplier runs out of cabbage or switches soy sauce brands!), or student absences/transfers. A single missed fax update or misread printed sheet risks anaphylaxis.
- **Annual Teacher Rotation & EpiPen® Expiry Stress:** Japanese teachers and nutritionists rotate across schools every April (`人事異動`). Paper folders of student allergy profiles, emergency action plans, and **EpiPen® (`エピペン`) storage locations & expiration dates** are easily outdated, while near-miss incidents (`ヒヤリハット`) go under-recorded across schools.
- **Board of Education APPI Liability:** Under `[[regulations/appi-local-gov]]`, the `教育委員会` is an **independent administrative organ**. Medical diagnosis sheets and student allergy records are `要配慮個人情報`—losing a printed allergy roster or emailing an unencrypted Excel sheet triggers mandatory 3–5 day PPC breach reporting.

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `学校名` / `学年・組` | School / Grade & Class (`〇〇小 3年2組`) | Shifts every April (`進級処理`) — manual copy-paste between school-year tabs causes mismatches! |
| `児童生徒氏名` | Student Full Name | **PII** (minor); must be hidden on general hallway posters (`匿名記号` or tray code recommended where policy requires) |
| `原因食物（28品目）` | Allergens (`卵`, `乳`, `小麦`, `そば`, `落花生`, `くるみ`, `甲殻類` etc.) | **`要配慮個人情報`** — free-text qualifiers like *"baked OK, raw NG"* vs *"strict trace-free"* buried in merged notes |
| `対応区分` | Service Tier (`詳細献立表のみ`, `除去食`, `代替食`, `完全弁当持参`) | Must match physician's `学校生活管理指導表` exactly |
| `指導表提出日・有効期限` | Physician Certificate Date & Annual Renewal Due | Expired certificates (`1年更新`) slip through paper folders |
| `エピペン処方・保管場所・使用期限` | EpiPen® Prescribed / Storage Location / Expiry Date | **`要配慮個人情報`** & life-safety critical; expiration dates routinely tracked on sticky notes |
| `緊急連絡先・搬送先病院` | Parent Emergency Phone & Designated ER Hospital | Needs instant offline access during anaphylaxis drill or real emergency |
| `日次献立チェック・二重確認` | Daily Tray Prep & Dual-Signoff (`調理員` + `配膳員` + `担任`) | Currently paper clipboards stuffed in cardboard boxes; impossible to audit near-misses (`ヒヤリハット`) |
| `ヒヤリハット記録` | Near-Miss Incident Log | Rarely aggregated centrally across schools so systemic vendor/labeling bugs repeat |

### Legal Basis & Compliance Rules
- **MEXT `学校給食における食物アレルギー対応指針` (March 2015) & Japan Society of School Health Guidelines:** Mandates diagnosis-backed `学校生活管理指導表`, organizational committee approval (`アレルギー対応委員会`), strict verification against `詳細献立表`, and emergency EpiPen® response readiness.
- **`[[regulations/appi-local-gov]]`:** Student medical/allergy diagnoses and EpiPen prescriptions are `要配慮個人情報`. The `教育委員会` holds independent APPI Art. 68 breach-reporting duty (even 1 leaked record).
- **`[[regulations/three-layer-separation]]`:** School-affairs networks (`校務系` / LGWAN) are strictly segmented from classroom/student internet networks (`学習系`). Running a local MachiBox server inside `教育委員会` / `給食センター` LAN respects `校務系` isolation completely.
- **My Number Risk:** None by design; guarded by default check-digit filter.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Commercial Cloud School-Lunch / `校務支援` SaaS | Approach C: Hybrid Local `給食センター` Hub + Offline Dual-Check Serving PWA & Near-Miss Loop |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini in `教育委員会` / `給食センター` LAN hosting normalized student allergy registry (`生活管理指導表` linked), daily menu allergen matrix, EpiPen expiry monitor, and offline kitchen/classroom verification PWA. | Multi-tenant cloud school-lunch SaaS billed per student/school; faces `校務系` vs `学習系` network separation hurdles and cloud storage of minors' `要配慮個人情報`. | MachiBox local core **plus** mandatory **2-person digital sign-off** (`給食センター封入確認 → 学校配膳室確認 → 担任確認`) via QR/code on dedicated allergen tray labels, instant red banner on last-minute menu ingredient swaps, offline emergency EpiPen action card, and structured `ヒヤリハット` root-cause log. |
| **Strengths** | Zero cloud exposure of minors' medical data; works offline in stainless-steel school kitchens & basements with bad Wi-Fi; catches expired `指導表` and EpiPens automatically; fits under `少額随意契約`. | Bundled with enterprise `統合型校務支援システム` in large cities; may offer parent smartphone monthly confirmation portals. | Eliminates manual red-pen transcription errors; catches unexpected ingredient substitutions before trays leave the kitchen; creates cross-school `ヒヤリハット` learning loop; preserves clean April `進級` rollover. |
| **Failure Modes / Trade-offs** | Parent monthly confirmation remains paper/QR-return unless paired with an external sanitized parent portal. | **Expensive annual per-school licensing**; slow to customize to small-town kitchen tray workflows; storing minors' medical diagnoses in external cloud invites intense PTA & Board of Education pushback. | Requires kitchen/classroom staff discipline to tap dual-confirm on school tablets (or print daily QR check-sheets synced back at noon). |

**Recommended Strategy:** **Approach C** — Local MachiBox school-lunch allergy verification hub inside `教育委員会` LAN with offline kitchen/classroom dual-signoff and EpiPen/menu-swap safety interlocks.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `nutrition_admin` (PIN + `校務系` LAN): `栄養教諭` / `教育委員会給食担当` — manages master student allergy profiles (`指導表` verification), monthly menu ingredient matrix (28 allergens), supplier substitution alerts, and cross-school `ヒヤリハット` analytics.
  - `kitchen_staff` (Kitchen Tablet PIN, offline-capable): `給食センター調理員` — views today's `除去食`/`代替食` production queue (scoped to student code/name + dish + allergen warning), completes dual-staff container-seal sign-off, prints high-contrast color-coded tray labels.
  - `school_teacher_nurse` (School-Scoped PIN, offline-capable): `養護教諭` (school nurse) & `担任` (homeroom teacher) — sees **only their assigned school/class**, performs classroom handoff check, and holds 1-tap offline Emergency Action Card (EpiPen location, emergency phone, 119 script).
  - `parent_public` (None on internal DB): Receives clean generated monthly `詳細献立表` personalized PDF for review & signature.
- **Core Normalized Fields:**
  - **Student Allergy Profile (`student_allergies`):** `student_code`, `school_id`, `grade`, `class_no`, `student_name` (PII), `allergens_strict` (enum array of 28 MEXT allergens), `service_tier` (`menu_only | removal | substitute | bento`), `certificate_doctor_date`, `certificate_expires_at`, `epipen_prescribed` (bool), `epipen_location`, `epipen_expires_at`, `emergency_contact` (PII), `emergency_hospital`, `committee_approved_at`.
  - **Daily Verification (`daily_tray_checks`):** `date`, `school_id`, `student_code`, `menu_version`, `ingredient_swap_alert` (bool), `kitchen_checker_1`, `kitchen_checker_2`, `school_receiver_check`, `classroom_handoff_check`, `student_absent` (bool), `timestamp`.
  - **Near-Miss Log (`hiyari_hatto`):** `incident_id`, `date`, `school_id`, `stage` (`menu | kitchen | label | delivery | classroom`), `root_cause`, `corrective_action`, `reported_by`.
- **PII Masking & Safety Rules:**
  - **Strict School/Class Scoping:** Homeroom teacher at School A Class 3-2 can NEVER query students in Class 3-1 or School B.
  - **Ingredient-Swap Interlock:** Updating any daily menu ingredient automatically invalidates prior kitchen prep approvals (`kitchen_checker_1/2` reset) and flashes a mandatory red re-verification alert on kitchen & school tablets.
  - **Expiry Watchdog:** Flags `epipen_expires_at` and `certificate_expires_at` 60/30/7 days in advance.
- **Day-2 Evolution Examples:**
  1. *"Add `walnut` (`くるみ`) and `macadamia` (`マカダミアナッツ`) allergen alert badges matching updated Consumer Affairs Agency labeling rules."*
  2. *"Add a `field_trip_override` (`校外学習・給食停止日`) batch toggle per class so kitchen production counts drop automatically."*
  3. *"Add an April `進級ウィザード` (grade-rollover wizard) that promotes students cleanly while flagging every graduating 6th/9th grader for archival."*
- **Security & Compliance Probes to Verify:**
  1. **Cross-School Isolation Probe:** Authenticate as School A `school_teacher_nurse` → request School B student allergy profile → assert HTTP 403 and zero leakage in list endpoints.
  2. **Ingredient-Swap Invalidation Probe:** Complete `kitchen_checker_1` sign-off for Tuesday's stew, then add `egg` to Tuesday's menu allergen matrix → assert sign-off state resets to `recheck_required` and `ingredient_swap_alert == true`.
  3. **Single-Checker Block Probe:** Attempt to mark tray `ready_for_dispatch` with identical `kitchen_checker_1 == kitchen_checker_2` → assert HTTP 422 (true 2-person verification required).
  4. **Offline Emergency Card Probe:** Disconnect tablet Wi-Fi → open student emergency card → verify EpiPen location, allergens, and emergency hospital load instantly from local cache.
