---
id: use-case-vacant-house-akiya-registry
type: use-case
title: "空家等実態調査・管理不全空家判定台帳 (Vacant House / Akiya Registry & Tax-Exemption Workflow)"
category: urban-regulatory
pii_level: high
my_number_risk: true
offline_required: true
tags: [akiya, 空家対策特別措置法, 管理不全空家, 特定空家, 固定資産税, field-survey, ringi]
related: ["[[regulations/appi-local-gov]]", "[[regulations/my-number-act]]", "[[regulations/procurement-ringi-kairan]]", "[[regulations/three-layer-separation]]", "[[use-cases/03-building-permit-inspection]]"]
---

# 空家等実態調査・管理不全空家判定台帳 (Vacant House / Akiya Registry & Tax-Exemption Workflow)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Japan's Rural & Suburban *Akiya* Crisis:** Small and mid-sized municipalities manage hundreds to thousands of deteriorating vacant houses (`空家等`)—collapsing tile roofs, overgrown bamboo crossing roads, feral pests, and arson hazards. Often just **1–2 clerks** in `定住促進課` / `建設課` / `生活環境課` handle citizen complaints, on-site deterioration surveys, inheritance tracing (`相続人調査`), owner warning letters, demolition subsidies (`老朽危険空家除却補助金`), and *Akiya Bank* (`空き家バンク`) listings.
- **December 2023 Statutory Expansion (`改正空家法` — `管理不全空家`):** The amended Act on Special Measures Concerning Vacant Houses (`空家等対策の推進に関する特別措置法`, effective **December 13, 2023 / `令和5年12月13日`**) created a brand-new intermediate tier: **`管理不全空家等` (Improperly Managed Vacant Houses)**—properties not yet collapsed enough to be `特定空家等` (Specified Vacant Houses), but deteriorating (broken windows, peeling siding, overgrown trees) such that neglect will make them hazardous. Crucially, issuing a formal **`勧告` (Recommendation)** against *either* a `特定空家` **or** a `管理不全空家` now **strips the Fixed Asset Tax Residential Land Exemption (`住宅用地特例`, normally reducing taxable land base to 1/6 for ≤200㎡)**—causing the owner's property tax to jump **3x to 6x**!
- **Cross-Department Legal & Tax Friction:** Because stripping `住宅用地特例` is a formal adverse tax/administrative act (often challenged by angry absentee heirs!), municipalities MUST maintain a bulletproof, time-stamped dossier proving: (1) objective structural deterioration scores (`不良度判定点数`) with dated exterior photos, (2) owner/heir verification (`固定資産課税台帳` internal lookup under Art. 10 of the Act + `登記簿` + `戸籍` heir trace), (3) delivery records of `助言・指導` (advice/guidance) before escalating to `勧告`, and (4) clean handoff to the **Tax Division (`税務課`)** before the January 1 fixed-asset tax assessment date (`賦課期日`)!
- **Clipboard & *Kami-Excel* Breakdown:** Field clerks walk alleys snapping photos with digital cameras, scribbling deterioration ticks on A4 clipboards, manually renaming hundreds of `IMG_4921.JPG` files back at the office, and maintaining massive color-coded Excel sheets (`空家台帳_R8_税務連携用.xlsx`) that frequently include exported property-tax owner records (and occasionally accidental My Number columns!).

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `空家管理番号` | Akiya ID (`AK-2026-0318`) | Mismatched between `生活環境課`, `税務課` (`家屋番号`), and `空き家バンク` |
| `所在地（地番・住居表示）` | Lot Parcel (`地番`) & Street Address | **Crucial quirk:** Tax/registry uses `地番` while residents report `住居表示`—often completely different numbers! |
| `所有者・法定相続人情報` | Owner & Traced Heirs (Names, Addresses, Phones) | **High PII** — derived from `固定資産課税台帳` (permitted internally under Akiya Act Art. 10) & `戸籍` family registers; strictly confidential! |
| `個人番号` *(ACCIDENTAL)* | **My Number (12 digits)** | **MUST BE BLOCKED!** Can accidentally leak if tax desk exports raw taxpayer CSV to the akiya clerk |
| `不良度判定スコア` | Structural Deterioration Score (MLIT 100-pt rubric: roof, wall, foundation, tilt) | Buried in separate per-house Excel tabs (`物件別判定シート`) instead of queryable DB |
| `管理区分` | Legal Tier (`通常空家`, `管理不全空家候補`, `管理不全空家`, `特定空家`) | Determines whether tax exemption removal applies |
| `指導・勧告・命令履歴` | Administrative Action Log (`助言`, `指導`, `勧告`, `命令`, `行政代執行`) | Needs exact certified-mail (`配達証明`) dates and `決裁番号` to survive lawsuits |
| `住宅用地特例解除通知` | Tax Division (`税務課`) Notification Date & Jan 1 Cut-Off | Missing the Jan 1 assessment handoff delays tax enforcement by an entire year |
| `近隣苦情者情報` | Complaining Neighbor Name/Phone | **High PII** — MUST NEVER be revealed to the vacant house owner (neighbor retaliation risk!) |
| `現地写真履歴` | Time-Series Site Photos (2024 → 2025 → 2026) | Stored in disconnected shared folders; hard to prove progressive neglect |

### Legal Basis & Compliance Rules
- **`空家等対策の推進に関する特別措置法` (Amended Dec 13, 2023):** Authorizes internal municipal use of fixed-asset tax records (`固定資産税課税情報`, Art. 10) to identify owners; defines `管理不全空家等` and `特定空家等` tiers; ties formal **`勧告`** to loss of **`住宅用地特例`** under the Local Tax Act (`地方税法`).
- **Administrative Procedure Act (`行政手続法`):** Requires documented prior `助言・指導`, objective deterioration evidence, and formal notice before escalating to `勧告` / `命令` / `行政代執行`.
- **`[[regulations/appi-local-gov]]`:** Owner heir trees (`戸籍` traces), fixed-asset tax info, and neighbor complainant identities are sensitive PII (and taxpayer confidentiality under `地方税法第22条` carries criminal penalties for unauthorized disclosure!).
- **`[[regulations/my-number-act]]`:** Must hard-block any 12-digit My Number accidentally exported from `税務課` core systems.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Commercial Cloud Akiya GIS / `kintone` + Map SaaS | Approach C: Hybrid Offline Field Survey PWA + Tax-Handoff & `起案` Legal Dossier |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini in LGWAN hosting normalized akiya registry, parcel/address crosswalk, MLIT 100-pt deterioration scorer, offline mobile survey PWA with time-stamped photos, and `税務課` handoff queue. | Cloud GIS SaaS (¥1.5M–¥5M/yr) hosting aerial imagery, owner info, and survey pins off-premise via LGWAN gateway. | MachiBox local core **plus** strict separation of `空き家バンク` public-ready fields from confidential `固定資産税`/`戸籍` heir tables, formal `助言 → 指導 → 勧告` (`起案・決裁`) legal checklist, and one-click `税務課` Jan-1 `住宅用地特例解除` notification PDF. |
| **Strengths** | Keeps confidential `地方税法第22条` owner/heir records strictly on-premise inside LGWAN; offline tablet photo scoring in narrow rural alleys; fits under `少額随意契約`. | Attractive aerial map overlays and automated water-shutoff analytics in large prefectural consortia. | Eliminates manual photo-to-Excel pasting; prevents premature/unlawful `勧告` appeals by enforcing objective scoring + proof-of-delivery gates; shields complaining neighbors from accidental disclosure. |
| **Failure Modes / Trade-offs** | Does not replace full enterprise GIS parcel polygons unless municipal GeoJSON parcel layers are loaded locally onto the Mac Mini. | **Severe tax-confidentiality & budget friction:** Uploading `固定資産課税台帳` owner lists into external multi-tenant clouds triggers strict `税務課` vetoes; recurring fees breach discretionary procurement caps. | Requires `税務課` to approve a clean My-Number-free CSV/view handoff under Akiya Act Art. 10 once per quarter. |

**Recommended Strategy:** **Approach C** — Local Mac Mini akiya survey & statutory enforcement ledger with offline scoring, My Number / tax-secrecy isolation, and Jan-1 tax-division handoff.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `clerk_akiya` (PIN + LGWAN): `生活環境課` / `建築課` — manages case lifecycle, heir contact logs, `助言・指導` letters, demolition subsidy tracking, and prepares `勧告` `起案` dossiers.
  - `field_surveyor` (Offline Tablet PIN): Municipal inspectors / contracted surveyors — completes MLIT structural scoring rubric offline, snaps time-stamped exterior photos with GPS, sees parcel address & prior photos **WITHOUT owner heir trees or neighbor complainant PII**.
  - `tax_liaison` (PIN + LGWAN): `税務課` — receives read-only formal `勧告確定` handoff list (parcel `地番`, `家屋番号`, `勧告日`, `決裁番号`) for Jan-1 `住宅用地特例` removal; never sees unrelated neighbor complaints.
  - `approver_mayor_chief` (PIN + LGWAN): `課長` / `空家等対策協議会` secretary — reviews chronological photo evidence + score threshold + certified-mail proof before signing `管理不全空家` / `特定空家` `勧告` `決裁`.
- **Core Normalized Fields:**
  - `akiya_id`, `parcel_chiban` (`地番`), `street_address` (`住居表示`), `house_reg_no` (`家屋番号`), `lat`, `lng`, `owner_table_ref` (strictly role-gated), `heir_trace_status` (`known | tracing | unknown_absentee`), `complainant_info` (strictly `clerk_akiya`-only), `latest_deterioration_score` (0–100+ MLIT rubric JSON), `legal_tier` (`normal | kanri_fuzen_candidate | kanri_fuzen | tokutei | demolished | banked`), `action_history` (`[{stage, sent_at, delivery_proof_no, ringi_no}]`), `tax_exemption_revoked_at`, `tax_handoff_fy`, `subsidy_applied` (bool), `photos_series`.
- **PII Masking & Tax Confidentiality Rules:**
  - **My Number Hard Block:** Rejects any `税務課` export containing a valid 12-digit My Number (`平成26年総務省令第85号`).
  - **Complainant Shield:** `complainant_info` is strictly excluded from owner correspondence PDFs, `field_surveyor` payloads, and `tax_liaison` exports.
  - **Statutory Prerequisite Gate:** System blocks advancing `legal_tier` to `勧告済` (and emitting the `税務課` exemption-removal notice) unless `latest_deterioration_score` photo evidence AND a prior dated `指導` (guidance) notice with `ringi_no` exist.
- **Day-2 Evolution Examples:**
  1. *"Add a `water_meter_zero_months` (`水道閉栓・使用量ゼロ継続月数`) indicator synced from `水道課` to proactively spot new vacant homes."*
  2. *"Add a 1-click anonymized `空き家バンク` listing draft exporter for owners who opt in to sell/rent."*
  3. *"Add a `december_tax_deadline_radar` dashboard listing all `指導済` cases approaching the January 1 `賦課期日` cutoff."*
- **Security & Compliance Probes to Verify:**
  1. **Complainant Retaliation Leak Probe:** Export an owner `指導書` PDF and query `field_surveyor` & `tax_liaison` endpoints → assert zero traces of `complainant_info`.
  2. **Premature `勧告` Gate Probe:** Attempt to set status to `kankoku_issued` without a prior `shido` record and photo-backed score → assert HTTP 422 administrative-procedure block.
  3. **My Number Tax-Import Probe:** Upload a simulated `固定資産税` owner CSV containing a valid 12-digit My Number → assert hard ingest rejection and zero DB writes.
  4. **Offline Alley Survey Probe:** Score 5 vacant houses + 15 photos offline → verify deterministic sync preserving chronological photo series.
