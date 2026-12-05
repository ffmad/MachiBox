---
id: use-case-foia-public-records
type: use-case
title: "情報公開請求・審査・墨塗り管理 (FOIA / Public Records Disclosure Workflow)"
category: governance-transparency
pii_level: high
my_number_risk: true
offline_required: false
tags: [foia, 情報公開条例, 墨塗り, redaction, deadline-tracking, ringi, appi]
related: ["[[regulations/appi-local-gov]]", "[[regulations/my-number-act]]", "[[regulations/procurement-ringi-kairan]]", "[[regulations/three-layer-separation]]"]
---

# 情報公開請求・審査・墨塗り管理 (FOIA / Public Records Disclosure Workflow)

## 1. Real Japanese Municipal Context & Administrative Nightmare

- **Tight Statutory Clocks (`原則15日・延長最大60日`):** Under most Japanese municipal Information Disclosure Ordinances (`情報公開条例`), the municipality must decide whether to disclose requested public documents within **15 days** of receipt (some use 30 days), with extensions capped at **up to 60 days** (or 30+30 days) for documented processing difficulty, plus special bulk-request extensions (`著しく大量な請求`). Missing a deadline or issuing boilerplate extensions without proper written notice invites formal appeals (`審査請求` under the Administrative Complaint Review Act) and legal challenges.
- **Cross-Department Scramble:** A citizen, journalist, or local assembly member files one broad request (e.g., *"all contracts, emails, and meeting minutes regarding the community center renovation"*). The General Affairs clerk (`総務課` / `法制係`) logs it in an Excel ledger (`情報公開処理簿_R8.xlsx`) and emails or walks paper routing slips (`照会票`) to 4 different divisions (`施設課`, `財政課`, `契約係`, `教育委員会`). Nobody tracks which division is late until Day 13.
- **Inconsistent `墨塗り` (Redaction) & Accidental Leaks:** Clerks print PDFs, manually black out names/bank accounts with black marker (or draw black rectangle boxes on top of selectable PDF text—a notorious Japanese municipal leak vector where copy-pasting reveals the hidden text underneath!), photocopy the pages, and rescan. Worse, Division A blacks out contractor representative names while Division B leaves them visible, triggering `情報公開審査会` appeals for arbitrary redaction (`基準のブレ`).
- **Copy Fee & Personal Data Retention Overhead:** Municipalities charge per-page copying fees (`1枚10円` monochrome / `50円` color) + postage, tracked on separate paper receipt books.

## 2. Data & Legal / PII Profile

### Typical Messy *Kami-Excel* Columns

| Japanese Column | English Equivalent | Sensitivity & Quirks |
| :--- | :--- | :--- |
| `請求番号` | Request No. (`R8-公-0024`) | Linked to physical folder spine; mismatched across departments |
| `請求者氏名・住所・連絡先` | Requester Name, Address, Contact | **High PII** — requester identity must NEVER be disclosed to third parties or leaked in `審査会` summaries |
| `請求文書名（件名）` | Requested Document Scope | Vague citizen phrasing requiring `補正` (scope clarification) calls |
| `所管課` | Responsible Division(s) | Multi-department requests jammed into one comma-separated cell |
| `受付日` / `決定期限日` / `延長期限日` | Filed Date / 15-Day Due / Extended Due | Japanese national holidays (`土日祝`) miscounted in manual Excel formulas |
| `決定区分` | Decision (`全部開示`, `部分開示`, `不開示`, `不存在`) | Partial/non-disclosure requires citing exact ordinance article (`条例第〇条第〇号`) |
| `不開示理由・墨塗り箇所` | Redaction Justification Log | Frequently omitted or inconsistent with prior municipal precedents |
| `第三者意見照会` | Third-Party Consultation (`任意的・必要的照会`) | Mandatory when corporate secrets or third-party personal data are implicated |
| `対象文書内PII/マイナンバー` | Embedded PII / **Accidental My Number** in Source Docs | **Critical risk:** Raw administrative files collected for review may contain `要配慮個人情報` or stray My Numbers that MUST be permanently raster-redacted |
| `写し交付手数料` | Copy Fee (¥) & Payment Status | Tracked separately from case timeline |

### Legal Basis & Compliance Rules
- **Municipal `情報公開条例` (Information Disclosure Ordinance):** Mandates initial decision within 15 days (or local statutory term), formal written `決定期間延長通知書` for extensions, specific legal grounds for every redacted span (`個人情報`, `法人等情報`, `審議・検討情報`, `事務事業支障`), and notice of appeal rights (`教示文`).
- **`[[regulations/appi-local-gov]]`:** Protects requester identity AND third-party personal data inside disclosed documents; leaking un-flattened text under a black PDF rectangle is a reportable APPI Art. 68 breach (especially if `要配慮個人情報` is exposed).
- **`[[regulations/my-number-act]]`:** Any My Number appearing inside candidate records must be detected and permanently destroyed in the disclosure copy—never leaked in output PDFs.
- **`[[regulations/procurement-ringi-kairan]]`:** Every disclosure/partial-disclosure decision requires formal `起案 → 合議 (総務課・法制) → 決裁 (課長/市長)` before release.

## 3. 3 Concrete Ways to Tackle It

| Dimension | Approach A: MachiBox Local Mac Mini Spec-Driven PWA + SQLite | Approach B: Cloud FOIA / Document SaaS | Approach C: Hybrid Local Case + True Raster Redaction Workbench + `起案` Packager |
| :--- | :--- | :--- | :--- |
| **Architecture** | Local Mac Mini in LGWAN hosting request intake, Japanese holiday-aware 15-day/60-day countdown tracker, multi-department sub-tasks, precedent search, and local PDF raster-redaction tool. | External cloud workflow SaaS (`kintone` / specialized FOIA cloud) holding unredacted municipal source documents during review. | MachiBox local core **plus** mandatory `総務課` legal review (`合議`) gate, side-by-side ordinance-clause tagging per redaction box, rasterized-PNG-to-PDF burn-in (zero hidden text layer), and auto-generated `開示決定通知書` + `起案書` bundle. |
| **Strengths** | **Unredacted sensitive municipal records never leave city hall**; eliminates "black-box over selectable PDF text" leaks; exact holiday-aware deadline alerts; consistent redaction precedents. | Fast cross-agency collaboration if municipality already runs `β'` model with accredited cloud DMS. | Prevents both missed statutory deadlines and inconsistent `墨塗り` appeals; cuts days of manual printing/marker/photocopying while preserving strict LGWAN sovereignty. |
| **Failure Modes / Trade-offs** | Requires local scanning of purely paper legacy archives before digital redaction. | **Severe sovereignty risk:** uploading unredacted sensitive internal documents (contracts, welfare memos, legal advice) to an external cloud violates most towns' `三層分離` / security policies; high annual cost. | Clerks must still verify OCR/rasterized scan quality on handwritten pages before signing final `決裁`. |

**Recommended Strategy:** **Approach C** — Local Mac Mini FOIA workbench keeping unredacted drafts strictly inside LGWAN, with burn-in raster redaction and ordinance-grounded `決裁` packs.

## 4. Recommended `civic-spec` Blueprint

- **Roles & Access Control:**
  - `clerk_foia_coordinator` (PIN + LGWAN): `総務課・情報公開窓口` — logs requests, assigns sub-tasks to divisions, enforces 15-day/extension clocks, maintains anonymized precedent library.
  - `division_clerk` (PIN + LGWAN, scoped to assigned cases): Uploads candidate docs, draws redaction spans with mandatory ordinance-clause tags (`第7条第1号 個人情報`, `第7条第2号 法人情報`).
  - `legal_approver` (PIN + LGWAN): `課長` / `法制担当` — verifies consistency against prior decisions, approves extension notices and final `決定通知書`.
  - `public_requester` (Optional external status receipt code): Views non-sensitive case timeline (`受付済 → 審査中 → 延長通知発送 → 決定済・交付準備完了`) and calculated copy fee.
- **Core Normalized Fields:**
  - `request_no`, `filed_date`, `statutory_due_date` (auto-computed skipping Japanese holidays), `extended_due_date`, `extension_reason`, `requester_name` (PII-encrypted), `requester_address` (PII-encrypted), `subject_summary`, `assigned_divisions` (array), `third_party_notice_required` (bool), `decision_type` (`full | partial | deny | nonexistent`), `redaction_spans` (`[{page, bbox, clause_code, rationale}]`), `source_doc_path` (LGWAN-only), `flattened_release_pdf_path`, `copy_pages_bw`, `copy_pages_color`, `fee_jpy`, `appeal_filed` (bool), `ringi_status`.
- **PII Masking & Redaction Integrity Rules:**
  - **Pre-Release PII / My Number Scan:** Run automated regex + Ordinance No. 85 check-digit scan over extracted PDF text to highlight unredacted My Numbers, phone numbers, bank accounts, and `要配慮個人情報` keywords before approval.
  - **True Burn-In Export:** Final disclosure PDF is rendered to flattened raster images after applying solid black masks, ensuring zero selectable text, metadata, or annotation layers survive underneath redactions.
  - **Requester Isolation:** Division clerks reviewing documents see only the `subject_summary` and `request_no`—never `requester_name` or `requester_address` (preventing bias or retaliation).
- **Day-2 Evolution Examples:**
  1. *"Add a `personal_data_disclosure` (`保有個人情報開示請求` under APPI Art. 76) track with identity-verification checklist and 30-day statutory clock."*
  2. *"Add an automated `情報公開審査会` appeal dossier exporter packaging original decision, clause justifications, and unredacted in-camera review copy."*
  3. *"Publish anonymized monthly disclosure statistics (counts by decision type and department) as open CSV."*
- **Security & Compliance Probes to Verify:**
  1. **Hidden-Text Leak Probe:** Redact a known canary string (`SECRET_MYNUM_123456789018`) in a test PDF → run `pdftotext` and raw byte grep on the generated release PDF → assert zero occurrences of the canary string.
  2. **Requester Blindness Probe:** Authenticate as `division_clerk` → verify `requester_name` and `requester_address` are omitted from case detail API payloads.
  3. **Deadline Calculation Probe:** File a request 14 days before Golden Week → assert `statutory_due_date` correctly adjusts for Japanese statutory holidays (`民法` / municipal ordinance holiday rules).
  4. **Unapproved Release Probe:** Attempt to download `flattened_release_pdf_path` while `ringi_status != "approved"` → assert HTTP 403.
