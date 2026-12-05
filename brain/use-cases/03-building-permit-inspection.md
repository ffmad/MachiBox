---
id: use-case-building-permit-inspection
type: use-case
title: "建築確認申請・完了検査管理 (Building Permit & Inspection — 2025 新2号対応)"
category: urban-regulatory
pii_level: medium
my_number_risk: false
offline_required: true
tags: [building-standards-act, 4go-tokurei, inspection, checklist, offline-tablet, kami-excel]
related: ["[[regulations/three-layer-separation]]", "[[regulations/appi-local-gov]]", "[[regulations/procurement-ringi-kairan]]", "[[use-cases/10-vacant-house-akiya-registry]]"]
---

# 建築確認申請・完了検査管理 (Building Permit & Inspection — 2025 `新2号`対応)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **The April 2025 Statutory Shock (`4号特例縮小`):** Under the revised Building Standards Act (`建築基準法`) and Building Energy Efficiency Act enforced on **April 1, 2025 (`令和7年4月1日`)**, the longstanding "Category 4 Exemption" (`4号特例`) was drastically narrowed. Most two-story wooden homes and single-story wooden buildings over 200㎡ were reclassified as **New Category 2 (`新2号建築物`)**, newly requiring full municipal review of **structural calculations (`構造関係規定` / wall-ratio checks)** and **energy-efficiency plans (`省エネ基準適合`)**, plus permits for major renovations (`大規模修繕・模様替え`). Only single-story wooden structures ≤200㎡ (`新3号建築物`) retain the old simplified track.
- **Severe Municipal Backlog:** Prefectural offices and `特定行政庁` (municipalities with building administration authority, plus `限定特定行政庁` municipalities handling smaller builds) are overwhelmed. Specialists (`建築基準適合判定資格者`) are scarce, review queues (`審査着手待機`) have ballooned from days to weeks/months, and defect-clarification loops (`質疑・補正やり取り`) with local architects (`設計士`/`工務店`) are tracked in chaotic spreadsheets (`建築確認進行表_R8.xlsx`).
- **Clipboard & Fax Inspection Hell:** Inspectors drive out to residential construction sites for interim (`中間検査`) and completion inspections (`完了検査`) carrying paper checklists and a digital camera. Back at city hall, they manually rename dozens of site photos (`配管貫通部_01.jpg`), paste them into *Kami-Excel* inspection reports with tiny merged cells, and fax hand-annotated defect lists (`是正指摘書`) back to builders.
- **Strict Statutory Review Clocks:** Missing legal review deadlines or losing track of a `補正通知` (correction pause) exposes the municipality to formal complaints and delays local housing starts.

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `確認申請番号` | Permit Application No. (`第R8確認建築〇〇号`) | Must stay synchronized with official `建築計画概要書` ledger |
| `建築物区分` | Building Tier (`新2号`, `新3号`, `1号`) | Legacy Excel sheets still hardcoded for old `4号` checkboxes |
| `建築主氏名・住所` | Owner Name & Address | **PII** (private homeowner identity, though limited items appear in statutory `建築計画概要書` public inspection register) |
| `代理者・設計者` | Architect / Builder & License No. (`一級/二級建築士`) | Contact info for `質疑応答` (RFI / correction loops) |
| `敷地面積・延床面積` | Site Area / Floor Area (㎡) | Drives `新2号` vs `新3号` threshold (`>200㎡` or `>=2 stories`) |
| `構造審査・省エネ適合` | Structural & Energy Review Status | Added hastily as extra right-hand columns (`AA`–`AF`) after April 2025, breaking print margins |
| `受付日` / `法定審査期限` | Filing Date / Statutory Deadline | Manual calendar math fails to pause/resume clock during `補正` (applicant correction) holds |
| `質疑・是正履歴` | Clarification / Defect Log | Crammed into a single cell separated by Alt+Enter line breaks |
| `中間・完了検査日` | Interim / Final Inspection Date & Inspector | Separate paper wall calendar causes double-booked inspectors |
| `検査済証交付日` | Certificate of Inspection Issue Date | Critical permanent record (needed decades later for resale/bank loans) |

### Legal Basis & Compliance Rules
- **`建築基準法` (Building Standards Act, Apr 1, 2025 amendment):** Enforces mandatory structural and energy-efficiency reviews for `新2号建築物`, statutory review periods (7 days for simple / 35 days for structural/larger reviews, with clock suspension during formal correction notices), and `建築計画概要書` public inspection rules.
- **`[[regulations/appi-local-gov]]`:** Separates publicly inspectable statutory summary items (`建築計画概要書`: site location, area, structure, architect) from private floor plans (burglary/security risk) and homeowner phone numbers/emails.
- **`[[regulations/three-layer-separation]]`:** Core permit ledger sits in LGWAN (Layer 2); field inspectors need secure offline tablet sync without exposing private home blueprints on public clouds.
- **My Number Risk:** Low/none by statute, guarded by default check-digit filter on file/notes intake.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Cloud Permitting SaaS / Electronic Filing Portal (`NICE` / Commercial SaaS) | Approach C: Hybrid Local Inspection PWA + Statutory `起案` & `概要書` Generator |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini in `建築指導課` LGWAN hosting permit tracker, `新2号`/`新3号` auto-classifier, clock-pause calculator, and offline tablet field inspection checklist + photo capture. | Commercial cloud building-permit SaaS with architect portal, costing millions of yen per year plus custom interface fees to existing municipal GIS/tax systems. | MachiBox local core managing intake tracking, RFI rounds, and offline field inspections **plus** automated A4 `是正指摘書` (defect notice) PDF, `検査済証` `起案` attachment, and redacted `建築計画概要書` export. |
| **Strengths** | Zero per-application vendor toll; offline-ready on active construction sites (basements/rural lots); adapts instantly when MLIT updates `省エネ` checklists; fits under `少額随意契約`. | Full end-to-end digital blueprint submission from architects; widely used by large designated cities and private inspection agencies (`指定確認検査機関`). | Eliminates the worst small-town bottlenecks (deadline math, photo-to-Excel copy-paste, inspector scheduling) immediately while fitting legally into existing `決裁` workflows. |
| **Failure Modes / Trade-offs** | Architects still submit paper or PDF sets at counter/email unless paired with an external dropbox; no automated CAD/BIM parsing. | **Cost prohibitive** for small `限定特定行政庁` municipalities (multi-million-yen RFP + 12–18 month procurement); cloud blueprint storage raises security and LGWAN `無害化` friction. | Requires clerks to upload/link submitted drawing PDFs once at intake and sync inspector tablets at morning/evening check-in. |

**Recommended Strategy:** **Approach C** — Local MachiBox permit & offline field inspection app tailored for post-April 2025 `新2号` workload, outputting audit-ready `起案` dossiers.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `clerk_reviewer` (PIN + LGWAN): `建築指導課` / `建設課` permit examiners — registers filings, classifies `新2号`/`新3号`, logs `質疑・補正` clock pauses, schedules inspections, submits for `決裁`.
  - `field_inspector` (Offline Tablet PIN): Certified building inspectors — pulls daily site schedule offline, ticks structured checklist items (foundation, framing, fire/insulation, setbacks), captures tagged defect photos, flags Pass / Re-inspect (`再検査`).
  - `approver_chief` (PIN + LGWAN): `建築主事` / `課長` — reviews completed checklist + resolved defects and signs off `確認済証` / `検査済証` readiness.
  - `public_applicant` (Optional status lookup by receipt ID + token): Sees milestone status (`受付 → 構造・省エネ審査中 → 補正待ち → 確認済証交付可`) without seeing internal notes or other filings.
- **Core Normalized Fields:**
  - `permit_no`, `building_class` (`type_1 | new_type_2 | new_type_3`), `work_type` (`new_build | major_renovation | extension`), `floors`, `floor_area_sqm`, `requires_structural_review` (auto-derived), `requires_energy_review` (auto-derived), `owner_name` (PII), `owner_contact` (PII), `architect_name`, `architect_license`, `site_address`, `filed_at`, `statutory_deadline_at`, `clock_paused_days`, `rfi_round_count`, `inspection_stage` (`interim | final`), `inspection_checklist_json`, `defect_photos`, `status`, `certificate_issued_at`.
- **PII Masking & Compliance Rules:**
  - Public `建築計画概要書` export strictly redacts homeowner phone/email and excludes detailed interior floor plans.
  - Clock-pause ledger is append-only (`補正通知日` / `補正受理日`) so statutory deadline compliance is provable in administrative appeals (`建築審査会`).
- **Day-2 Evolution Examples:**
  1. *"Add a `solar_panel_load_check` (`太陽光パネル積載荷重確認`) item to the `新2号` structural checklist."*
  2. *"Auto-flag applications nearing 80% of statutory review days (`法定審査期限アラート`) on the chief examiner's dashboard."*
  3. *"Export monthly `確認済証` completions to `税務課` (fixed-asset tax desk) with owner/area fields for property valuation."*
- **Security & Compliance Probes to Verify:**
  1. **Classification Logic Probe:** Submit a 2-story wooden home of 110㎡ → assert `building_class == "new_type_2"` and both `requires_structural_review` and `requires_energy_review` are `true`; submit a 1-story wooden 180㎡ shed → assert `new_type_3`.
  2. **Public Lookup Isolation Probe:** Query applicant status token → verify private contact fields, internal reviewer comments, and adjacent permit IDs return 403/omitted.
  3. **Audit Immutability Probe:** Attempt to delete a logged `補正通知` or inspection fail photo via API → assert rejection (append-only revision history required).
  4. **Offline Site Inspection Probe:** Record 5 checklist findings + 3 photos while offline → verify deterministic sync without duplicating inspection records.
