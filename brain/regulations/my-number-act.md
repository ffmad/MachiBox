---
id: regulation-my-number-act
type: regulation
title: "マイナンバー法 (Act on the Use of Numbers to Identify a Specific Individual / 番号法)"
category: legal-compliance
jurisdiction: national-japan
applies_to: all-municipalities
tags: [my-number, 特定個人情報, 番号法, check-digit, criminal-penalties, pii]
related: ["[[regulations/three-layer-separation]]", "[[regulations/appi-local-gov]]", "[[use-cases/01-evacuation-roster]]", "[[use-cases/05-childcare-subsidy-intake]]"]
---

# マイナンバー法 (My Number Act / 番号法)

> **Official Name:** 行政手続における特定の個人を識別するための番号の利用等に関する法律 (Act No. 27 of 2013)  
> **Relevance to MachiBox:** Any municipal app running outside the air-gapped **My Number Utilization Zone (`マイナンバー利用事務系`)**—including local LGWAN servers, field PWAs, and cloud SaaS—must **hard-block and quarantine** 12-digit My Numbers (`個人番号`) at ingest.

## 1. Strict Prohibition on Collection & Storage

- **Principle Prohibition:** No person or municipal clerk may collect, request, copy, or store another individual's My Number (`特定個人情報`, Specific Personal Information) unless explicitly authorized by statute—**even with the resident's explicit consent**.
- **Authorized Scope Only (`個人番号利用事務` / `個人番号関係事務`):** Municipalities act as `個人番号利用事務実施者` strictly for tasks listed in the Act's appended tables (`別表`) or enacted via municipal ordinance (`独自利用事務`)—primarily resident registry (`住民基本台帳`), local taxes, national health/long-term care insurance, social welfare, and disaster-related internal linkage.
- **Accidental Contamination Vector (*Kami-Excel* Leak):** In daily municipal operations, clerks export CSV/Excel lists from core resident/tax/welfare systems (`基幹系`) to manage ad-hoc tasks (evacuation rosters, daycare scoring, subsidy lists, vacant-house owner lookups). Those exports frequently retain a hidden or trailing `個人番号` column. Uploading that spreadsheet into a non-My-Number-zone database or cloud SaaS illegally creates an unauthorized `特定個人情報ファイル` outside statutory controls.

## 2. Criminal Penalties (Much Harsher Than APPI)

Unlike general personal data breaches under `[[regulations/appi-local-gov]]`, My Number Act violations carry direct personal criminal liability for municipal staff (`事務従事者` and former staff):

| Offense | Legal Target | Maximum Penalty |
| :--- | :--- | :--- |
| **Unjustified disclosure of a Specific Personal Information File (`特定個人情報ファイル`)** | Staff / former staff handling My Number tasks | **Up to 4 years imprisonment or ¥2,000,000 fine** (or both) |
| **Provision or theft of My Number for illicit gain** | Staff / former staff | **Up to 3 years imprisonment or ¥1,500,000 fine** (or both) |
| **Acquisition by fraud, threat, theft, or unauthorized access** | Any person | **Up to 3 years imprisonment or ¥1,500,000 fine** |
| **Abuse of authority (`職権濫用`) to collect My Number documents outside official duty** | National / local government officials | **Up to 2 years imprisonment or ¥1,000,000 fine** |

## 3. Statutory Check-Digit Validation (`検査用数字`)

Under **Article 5 of Ministry of Internal Affairs and Communications Ordinance No. 85 of 2014 (`平成26年総務省令第85号`)**, every valid 12-digit My Number consists of 11 body digits (`P_11 .. P_1`, indexed right-to-left) plus a trailing 12th check digit:

- **Weights (`Q_n` from right to left, `n = 1..11`):**
  - `1 <= n <= 6`: `Q_n = n + 1` → `[2, 3, 4, 5, 6, 7]`
  - `7 <= n <= 11`: `Q_n = n - 5` → `[2, 3, 4, 5, 6]`
- **Formula:**
  - `X = sum(P_n * Q_n)` for `n = 1..11`
  - `Z = X mod 11`
  - If `Z == 0` or `Z == 1`, check digit = `0`; otherwise check digit = `11 - Z`.

## 4. MachiBox Enforcement Rules

1. **Ingest Gate (Excel/CSV/Form Scanner):** Scan every column header (`個人番号`, `マイナンバー`, `my_number`, `個人識別番号`) AND every cell value (after stripping hyphens, full-width digits `０-９`, and whitespace) for 12-digit numbers passing the **Ordinance No. 85 check-digit formula**.
2. **Quarantine, Never Persist:** On detection, abort persistence into SQLite, drop/mask the column in memory, log a redacted compliance event (`my_number_blocked`), and instruct the clerk to strip the column inside the `マイナンバー利用事務系` before re-exporting.
3. **Evacuation Roster Nuance:** Under `災害対策基本法` Art. 49-10 and the My Number Act, municipalities *may* use My Number **internally inside the My Number zone** to cross-link welfare/disability data when updating `避難行動要支援者名簿`, but **must never** include My Number in LGWAN operational tools or rosters provided to `避難支援等関係者` (community welfare volunteers, fire corps, neighborhood associations).
