---
id: regulation-procurement-ringi-kairan
type: regulation
title: "自治体調達・少額随意契約・起案決裁 (Procurement Thresholds, Ringi & Kairan)"
category: governance-procurement
jurisdiction: national-japan
applies_to: all-municipalities
tags: [procurement, 少額随意契約, 地方自治法施行令, 起案, 決裁, 専決, 回覧, 稟議, hanko]
related: ["[[regulations/three-layer-separation]]", "[[regulations/appi-local-gov]]"]
---

# 自治体調達・少額随意契約・起案決裁 (Municipal Procurement, Ringi & Kairan)

> **Primary Statute:** Local Autonomy Act Enforcement Order (`地方自治法施行令`) Article 167-2(1)(i) & Appended Table 5 (`別表第5`), amended by **Cabinet Order No. 94 of 2025 (`令和7年政令第94号`)**, effective **April 1, 2025 (`令和7年4月1日`)**.

## 1. Small-Value Discretionary Procurement (`少額随意契約`) Thresholds

Under Japanese local government procurement law, contracts above statutory caps require formal competitive bidding (`一般競争入札` / `指名競争入札`)—a 3–9 month cycle requiring budget assembly approval, RFPs, and vendor qualification. Below the `少額随意契約` cap, a department can purchase directly via simple quotes (`見積合わせ` / single-source justification).

On **April 1, 2025**, Japan raised these statutory caps for the **first time in ~50 years** to offset inflation and reduce administrative burden:

| Contract Type (`契約の種類`) | Prefectures & Designated Cities (`都道府県・指定都市`) | Municipalities (`市区町村`, excl. designated cities) |
| :--- | :---: | :---: |
| **Construction / Manufacturing (`工事又は製造の請負`)** | ¥2.5M → **¥4.0M** | ¥1.3M → **¥2.0M** |
| **Purchase of Property / Hardware (`財産の買入れ`)** | ¥1.6M → **¥3.0M** | ¥800k → **¥1.5M** |
| **Leasing / Rental (`物件の借入れ`)** | ¥800k → **¥1.5M** | ¥400k → **¥800k** |
| **Sale of Property (`財産の売払い`)** | ¥300k → **¥500k** | ¥300k → **¥500k** |
| **Lending of Property (`物件の貸付け`)** | ¥300k → **¥300k** (unchanged) | ¥300k → **¥300k** (unchanged) |
| **Other: Services / Consulting / IT Outsourcing (`前各号以外：委託・役務提供等`)** | ¥500k → **¥2.0M** | ¥500k → **¥1.0M** |

> **Critical Municipal Caveat:** The Cabinet Order raises the legal *ceiling*, but each municipality must revise its own **Financial Rules (`財務規則`) / Contract Rules (`契約規則`)** to apply the new limits. Several towns adopted them in April 2025, others in October 2025 or FY2026; until amended locally, legacy limits (¥800k hardware / ¥500k service) still bind that town.

### Why This Matters Directly for MachiBox
- **Hardware Purchase Fits Under Even Legacy Caps:** A Mac Mini appliance (¥100k–¥350k) sits comfortably below both the legacy ¥800k and revised **¥1.5M** `財産の買入れ` cap—often within a Division Chief's (`課長`) discretionary approval (`専決`)!
- **Recurring SaaS Traps vs. Local Appliance:** Multi-year cloud SaaS subscriptions (per-seat licenses + LGWAN gateway + plugin add-ons) frequently exceed the `委託・役務提供` cap (¥500k legacy / ¥1.0M revised) or require multi-year `債務負担行為` (debt-bearing assembly authorization), stalling small-town DX for 12–18 months.

## 2. Internal Decision-Making: `起案`, `回覧`, `合議`, `専決`, `決裁`

Japanese municipal governance is strictly document-driven (`公文書管理`) and authority-scoped under each municipality's **Administrative Decision-Making Regulations (`事務決裁規程` / `専決規程`)**:

1. **`起案` (Drafting / Originating a Case):** A clerk (`担当者`) creates a formal decision sheet (`起案書` / `稟議書`) stating purpose, legal basis, budget code (`予算科目`), and attached evidence.
2. **`回覧` / `合議` (Circulation & Cross-Department Consultation):** The dossier circulates sequentially up the chain (`係長` Section Chief → `課長補佐` Deputy Director → `課長` Director) and sideways (`合議`) to Finance (`財政課`), General Affairs (`総務課`), or IT (`情報政策課`) when budget or policy intersects.
3. **`専決` (Delegated Standing Authority):** Rather than sending every minor order to the Mayor (`市長`/`町長`), the `専決規程` permanently delegates routine decisions below defined monetary/policy thresholds to Directors (`課長専決`) or Department Heads (`部長専決`).
4. **`決裁` (Final Approval):** The authorized decision-maker signs/stamps (`押印` or electronic `電子決裁`), legally finalizing the administrative act and fixing the public-record retention clock (`保存年限`: 1, 3, 5, 10, or 30 years).

## 3. Design Implications for Municipal Software (`civic-spec`)

- **Never Bypass `決裁`:** Software that silently mutates official records (e.g., designating a `管理不全空家`, approving a FOIA redaction, or awarding a subsidy) without an auditable `起案 → 確認 → 決裁` state machine will be rejected by auditors (`監査委員`).
- **Support Paper/PDF Export for Legacy `文書管理システム`:** Even when field intake and triage run in a modern PWA, clerks still need one-click generation of a clean, printable `起案添付資料` (evidence summary PDF / A4 register) so it attaches cleanly to their existing `文書管理` / electronic `稟議` system without retyping.
- **Avoid Multi-Year Budget Lock-In:** Self-contained open-spec tools built on a single locally owned Mac Mini eliminate annual per-seat SaaS escalation and align cleanly with single-fiscal-year (`単年度予算`) municipal accounting.
