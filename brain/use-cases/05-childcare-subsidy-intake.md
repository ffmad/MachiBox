---
id: use-case-childcare-subsidy-intake
type: use-case
title: "保育所利用調整・子育て給付受付 (Childcare Placement Scoring & Subsidy Intake)"
category: family-welfare
pii_level: critical
my_number_risk: true
offline_required: false
tags: [childcare, 保育所利用調整, 選考指数, 子ども子育て支援法, 児童手当, kami-excel, pii]
related: ["[[regulations/my-number-act]]", "[[regulations/appi-local-gov]]", "[[regulations/three-layer-separation]]", "[[regulations/procurement-ringi-kairan]]"]
---

# 保育所利用調整・子育て給付受付 (Childcare Placement Scoring & Subsidy Intake)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Annual `保活` (Daycare Admission) Crunch:** Every October–January, small and medium municipalities process hundreds to thousands of paper `教育・保育給付認定申請書` (childcare admission applications) plus paper `就労証明書` (employer work-hour certificates—often stamped or faxed in inconsistent formats), sibling preference forms, and special-circumstance affidavits (`ひとり親`, `介護`, `疾病`, `育児休業復帰`).
- **Fragile *Kami-Excel* & Black-Box VBA Macros:** Under the Child and Childcare Support Act (`子ども・子育て支援法`), municipalities rank applicants using local point schedules (`選考指数`: base points `基準指数` + adjustment points `調整指数` + tie-breaker rules `優先順位` such as prior waitlist duration and municipal tax bracket `市民税所得割額`). Many towns run this entire high-stakes allocation inside a brittle 20-sheet Excel workbook (`R8_4月一斉入所選考_確定版.xlsm`) built by a clerk who transferred to `水道課` (Waterworks) three years ago! One broken `VLOOKUP` or un-sorted tie-breaker column triggers angry appeals (`不服申立て`) and front-page local news.
- **October 2024 Child Allowance Expansion Ripples:** The October 2024 (`令和6年10月`) Child Allowance Act (`児童手当法`) reform extended payments through high-school age and revised multi-child (`第3子以降`) counting to include university-age siblings up to age 22 (`監護相当・生計費負担確認書`). Childcare/welfare clerks (`こども課` / `子育て支援課`, often 3–6 staff) now juggle cross-checking household sibling counts and tax brackets across paper applications and separate spreadsheets.
- **Extreme My Number & `要配慮個人情報` Danger:** Paper `支給認定申請書` forms legally include a **My Number (`個人番号`) box** for statutory tax verification inside Layer 1 (`マイナンバー利用事務系`). When clerks transcribe or export intake data into LGWAN Excel workbooks to compute placement scores (`利用調整`), My Number columns and sensitive family data (`生活保護`, `DV避難`, `障害児枠`, `ひとり親`) routinely bleed into LGWAN shared drives!

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `申込番号` / `児童氏名` | Application ID / Child Name | Duplicate rows for twins (`双子同時申込`) or sibling chains (`兄弟同園希望`) |
| `保護者・児童個人番号` *(HIGH RISK)* | **My Number (12 digits)** | **MUST NEVER leave Layer 1!** Appears on paper application header and core exports |
| `生年月日` / `クラス年齢` | DOB / April-1 Class Age (`0歳児`–`5歳児`) | Japanese school-year cutoff (`4月2日〜翌4月1日`) error-prone in manual formulas |
| `父・母就労時間` | Parents' Monthly Work Hours | Transcribed from paper `就労証明書` (`月120時間以上` = full score) |
| `基準指数` / `調整指数` / `合計指数` | Base Score / Adjustment / Total Score | Complex nested `IF()` chains; manual overrides undocumented |
| `第1〜第5希望園` | Ranked Preferred Facilities (1st–5th) | Facility names spelled inconsistently (`〇〇保育園` vs `〇〇保育所`) |
| `特記事項` | Special Circumstances (`ひとり親`, `生活保護`, `障害・医療的ケア`, `DV支援措置`) | **`要配慮個人情報`** (APPI Art. 68 critical trigger — DV address leak is life-threatening!) |
| `市民税所得割額区分` | Municipal Tax Tier (Tie-Breaker / Fee Band) | Financial PII; should be imported as an opaque tier band, never raw tax dump |
| `内定園` / `保留理由` | Matched Facility / Waitlist Status (`保留`) | Drives legally required `利用調整結果通知書` (acceptance or `保留通知書` needed for parental-leave extension `育休延長`) |

### Legal Basis & Compliance Rules
- **`子ども・子育て支援法` (Child and Childcare Support Act):** Requires fair, transparent placement (`利用調整`) based on published objective scoring rules (`保育の必要性の認定` & `選考基準`), plus formal written notification (`入所承諾書` / `利用調整結果通知書（保留）`).
- **`[[regulations/my-number-act]]`:** My Number collected on `支給認定申請書` for tax verification MUST remain strictly confined to Layer 1 (`マイナンバー利用事務系`). The placement scoring app in LGWAN (Layer 2) uses only an opaque `application_no` and **hard-blocks any 12-digit My Number**.
- **`[[regulations/appi-local-gov]]`:** Single-parent status, disability/medical care needs, livelihood protection, and DV protection flags (`支援措置`) are critical `要配慮個人情報`. A single leaked row triggers PPC Art. 68 reporting and severe safety risks.
- **`[[regulations/three-layer-separation]]`:** Runs locally in LGWAN so family health/income/DV records never traverse third-party SaaS clouds.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Cloud AI Matching SaaS / `LoGoForm` + `kintone` | Approach C: Hybrid Local Deterministic Scoring Engine + Transparent `起案` Audit Pack |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini in `こども課` LGWAN hosting normalized intake tracker, deterministic versioned point-rule engine (`選考指数計算`), capacity matrix per facility/age class, and deterministic tie-breaker matcher. | External cloud matching SaaS (`保育所利用調整AI` / `kintone`) accessed via LGWAN secure browser gateway; requires uploading full household/sibling/tax-tier tables off-premise. | MachiBox local core **plus** strict Layer-1 separation (My Number stripped before import), explainable per-applicant score breakdown sheet, DV-record shield, and `利用調整委員会` `起案・決裁` sign-off ledger with printable `承諾書`/`保留通知書`. |
| **Strengths** | Zero black-box VBA macros; deterministic, reproducible scoring (run "what-if" sibling simulations safely); zero cloud PII egress; hardware sits under ¥1.5M `少額随意契約`. | Useful for huge cities (50,000+ applicants) needing complex multi-sibling constraint solvers across 200+ centers; `LoGoForm` eases digital `就労証明書` upload. | Full explainability during resident inquiries (*"Why was I waitlisted at 38 points?"*); eliminates formula bugs; protects DV/medical `要配慮個人情報` locally; generates anonymized border-score transparency tables automatically. |
| **Failure Modes / Trade-offs** | Pure deterministic greedy/deferred-acceptance matching in SQLite works great for small/mid towns (50–3,000 kids) but isn't an enterprise cloud MIP cluster. | **High annual SaaS cost** (often ¥2M–¥10M+/yr requiring RFP); storing DV/welfare/disability flags on external cloud faces intense scrutiny; black-box AI scores are hard to defend under administrative appeals. | Clerks still verify physical/PDF `就労証明書` signatures and key or OCR-verify work hours before locking the scoring run. |

**Recommended Strategy:** **Approach C** — Transparent, version-controlled local scoring engine on MachiBox with My Number quarantine, DV masking, and auditable `利用調整` `決裁`.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `clerk_intake` (PIN + LGWAN): `こども課` caseworkers — enters/verifies application details, `就労証明書` hours, and document completeness (`不備チェック`). Cannot view unmasked `dv_protection_flag` addresses unless authorized.
  - `placement_officer` (PIN + LGWAN): Lead placement clerk — locks annual scoring rule table (`選考基準マスタ`), runs deterministic allocation simulation, resolves edge-case sibling ties with logged written rationale.
  - `approver_director` (PIN + LGWAN): `こども課長` — reviews diff report and anonymized borderline scores, approves final `決裁`, triggers batch notice PDF export (`内定通知` / `保留通知`).
  - `public_parent` (Optional read-only calculator / status page): Uses an interactive *anonymous* point self-calculator (`指数シミュレーター`) and anonymized historical cutoff table (`最低内定指数一覧`) — zero access to applicant database.
- **Core Normalized Fields:**
  - `application_no`, `fiscal_year`, `round_type` (`april_primary | april_secondary | mid_year`), `child_name` (PII), `child_dob`, `age_class` (auto-derived Apr 1 rule), `sibling_group_id`, `parent1_work_hours_month`, `parent2_work_hours_month`, `base_score`, `adjustment_flags` (enum array: `single_parent`, `sibling_enrolled`, `caregiver_in_home`, `childcare_worker`, `waitlist_carryover`), `adjustment_score`, `total_score` (computed, never hand-overwritten without audit note), `tax_tiebreak_band` (`1..20`, opaque band only), `dv_shielded` (bool), `medical_care_flag` (`医療的ケア児`, masked), `facility_choices` (ordered array 1–5), `matched_facility_id`, `decision_status` (`pending | docs_incomplete | matched | waitlisted`), `decision_rationale`.
- **PII Masking & Quarantine Rules:**
  - **Hard My Number Gate:** Reject any uploaded Excel/CSV or form note containing a valid 12-digit My Number (`平成26年総務省令第85号`).
  - **DV Shield (`支援措置`):** Records with `dv_shielded == true` automatically mask `address` and `facility_choices` from general clerk views and block standard batch mailing-label exports (routed to sealed manual pickup).
  - **Explainability Audit:** Every manual score adjustment requires selecting a published ordinance clause and entering a mandatory justification string.
- **Day-2 Evolution Examples:**
  1. *"Add a `+2` adjustment rule for `nurse_or_nursery_teacher` (`保育士・看護師優先加算`) for FY2027 without modifying FY2026 historical runs."*
  2. *"Add a `doc_deficiency_sms_checklist` (`書類不備連絡チェック`) tracking employer `就労証明書` resubmission deadlines."*
  3. *"Auto-generate anonymized public CSV showing applicant counts vs. capacity and minimum accepted score per facility and age class."*
- **Security & Compliance Probes to Verify:**
  1. **My Number Reject Probe:** Import a test applicant CSV with a hidden `個人番号` column → assert ingest fails with quarantine alert and zero records saved.
  2. **DV Address Shield Probe:** Authenticate as standard `clerk_intake` and fetch a `dv_shielded` record + run batch mailing-label export → assert address is masked (`[支援措置・非表示]`) and excluded from general export.
  3. **Rule Determinism Probe:** Run placement engine twice on identical input snapshot → assert byte-identical match results and verifiable score breakdown summing cleanly to `total_score`.
  4. **Manual Override Audit Probe:** Attempt to patch `total_score` directly without `decision_rationale` → assert HTTP 400 rejection.
