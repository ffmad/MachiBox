---
id: regulation-appi-local-gov
type: regulation
title: "個人情報保護法・地方公共団体適用 (APPI Unified Local Government Regime)"
category: legal-compliance
jurisdiction: national-japan
applies_to: all-municipalities
tags: [appi, 個人情報保護法, 2000-ordinance-problem, 要配慮個人情報, breach-reporting, ppc]
related: ["[[regulations/my-number-act]]", "[[regulations/three-layer-separation]]", "[[use-cases/01-evacuation-roster]]", "[[use-cases/04-foia-public-records]]", "[[use-cases/06-elderly-welfare-checkin]]", "[[use-cases/09-school-lunch-allergy]]"]
---

# 個人情報保護法・地方公共団体適用 (APPI for Local Governments)

> **Legal Milestone:** 2021 Amendment to the Act on the Protection of Personal Information (`個人情報保護法`), **fully enforced for local governments on April 1, 2023 (`令和5年4月1日`)**.  
> **Supervisory Authority:** Personal Information Protection Commission (`個人情報保護委員会` / PPC).

## 1. End of the "2,000-Ordinance Problem" (`2000個問題`)

- **Pre-April 2023:** Each of Japan's ~1,741 municipalities plus prefectures and special-purpose unions (~2,000 local bodies) governed personal data under its own standalone `個人情報保護条例`, producing conflicting definitions of "personal information," inconsistent rules on external cloud use, and separate advisory panels (`個人情報保護審議会`).
- **Post-April 2023:** National APPI applies **directly** to all local government organs (`行政機関等`—including mayors, boards of education `教育委員会`, assemblies, and municipal hospitals). Local `法施行条例` may only fill narrow statutory slots (e.g., fee amounts, disclosure timelines, and specific local registers) and may no longer impose contradictory baseline definitions.

## 2. Special Care-Required Personal Information (`要配慮個人情報`)

APPI establishes strict baseline handling for `要配慮個人情報`—data whose mishandling risks unfair discrimination or prejudice:
- **Key Municipal Examples:** Medical history & diagnoses (`病歴`), health checkups (`健診結果`), disability certificates (`障害者手帳`), long-term care grades (`要介護度`), food allergy / EpiPen prescriptions, livelihood protection (`生活保護`) status, DV/stalker shelter flags (`支援措置対象者`), and criminal/victim records.
- **Core Rule:** Even **1 single leaked record** containing `要配慮個人情報` triggers mandatory statutory breach reporting to the PPC.

## 3. Mandatory Breach Reporting & Resident Notification (APPI Article 68)

Under **APPI Article 68**, local government organs (`地方公共団体の機関`) must report to the PPC and notify affected individuals whenever a data breach, loss, or destruction poses a significant risk to individual rights.

### The 4 Statutory Reporting Triggers
1. **Involves `要配慮個人情報`** (regardless of headcount—even 1 person).
2. **Risk of financial harm** from unauthorized use (e.g., payment credentials, bank account/auth details).
3. **Suspected unauthorized purpose (`不正の目的`)** (cyberattack, ransomware, unauthorized access, theft, or malicious staff exfiltration).
4. **Affects more than 1,000 individuals (`1,000人超`)**.

### Statutory Deadlines
- **Preliminary Report (`速報`):** Within approximately **3 to 5 days** of becoming aware of the incident (reporting known facts; unknowns marked "under investigation").
- **Final Report (`確報`):** Within **30 days** of discovery—extended to **60 days** for Trigger #3 (suspected unauthorized purpose / cyberattack).
- **Independent Organs:** The Mayor's office (`首長部局`) and the Board of Education (`教育委員会`) are legally distinct administrative organs, meaning a school lunch allergy spreadsheet leak creates an independent reporting duty for the Board of Education.

## 4. Safety Management & MachiBox Design Implications

- **Paper & *Kami-Excel* Exposure Risk:** Unencrypted spreadsheets emailed across departments, USB sticks carried home, and paper binders kept at volunteer residences (`民生委員`) routinely cause reportable Art. 68 incidents (especially when `要配慮個人情報` is inside).
- **Mandatory Controls in Every `civic-spec` App:**
  1. **Role-Based Field Masking:** Public and field views never receive raw `要配慮個人情報` or full addresses/phone numbers unless explicitly authorized by role and operational state (e.g., disaster mode).
  2. **Audit Trail (`アクセスログ`):** Every read, export, and edit of PII-tagged fields is appended to an immutable SQLite audit table with actor ID, timestamp, and reason—giving instant forensics if an Art. 68 investigation is ever needed.
  3. **Minimal Export & Watermarked Print:** Eliminate ad-hoc raw CSV dumps; mask sensitive columns by default on exports.
  4. **Local-First Retention:** Keeping SQLite encrypted on municipal premises eliminates third-party cloud sub-processor exposure and accidental public bucket misconfigurations.
