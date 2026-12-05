---
id: machibox-brain-index
type: index
title: "MachiBox Municipal Knowledge Base (自治体業務・法制度リファレンス)"
category: overview
tags: [index, gbrain, machibox, civic-spec, municipalities, japan]
related:
  - "[[regulations/my-number-act]]"
  - "[[regulations/three-layer-separation]]"
  - "[[regulations/appi-local-gov]]"
  - "[[regulations/procurement-ringi-kairan]]"
  - "[[use-cases/01-evacuation-roster]]"
  - "[[use-cases/02-road-park-311]]"
  - "[[use-cases/03-building-permit-inspection]]"
  - "[[use-cases/04-foia-public-records]]"
  - "[[use-cases/05-childcare-subsidy-intake]]"
  - "[[use-cases/06-elderly-welfare-checkin]]"
  - "[[use-cases/07-disaster-shelter-ops]]"
  - "[[use-cases/08-wildlife-bear-sightings]]"
  - "[[use-cases/09-school-lunch-allergy]]"
  - "[[use-cases/10-vacant-house-akiya-registry]]"
  - "[[use-cases/11-snow-removal-dispatch]]"
  - "[[use-cases/12-facility-public-vehicle-booking]]"
---

# MachiBox Municipal Knowledge Base (`自治体業務・法制度ナレッジベース`)

This local GBrain knowledge base grounds **MachiBox** (`civic-spec` generation, PII guardrails, *Kami-Excel* ingestion, and security verification probes) in verified Japanese municipal realities across Japan's ~1,741 municipalities (`市区町村`)—especially small and mid-sized towns operating under `ひとり情シス` (0–1 dedicated IT staff, ~200 municipalities nationwide) and strict `三層分離` network rules.

---

## 1. Governance & Regulatory Reference Notes (`regulations/`)

| Note | Scope | Key MachiBox Rule / Verified Threshold |
| :--- | :--- | :--- |
| [[regulations/my-number-act]] | My Number Act (`番号法`) | Hard-block 12-digit My Numbers (`平成26年総務省令第85号` check digit) outside Layer 1; up to **4 yrs / ¥2M fine** for unjustified `特定個人情報ファイル` disclosure. |
| [[regulations/three-layer-separation]] | MIC `三層分離` (`α` / `α'` / `β` / `β'`) | Native Layer-2 LGWAN Mac Mini appliance needs zero internet egress or paid cloud gateways; reflects **Oct 2024 `α'` revision** and ~200 `ひとり情シス` towns. |
| [[regulations/appi-local-gov]] | Unified Local Gov APPI (`令和5年4月施行`) | Ended the `2000個問題`; **Art. 68** mandates **3–5 day `速報`** & **30-day (60-day cyber) `確報`** for even **1 leaked `要配慮個人情報`** record or >1,000 people. |
| [[regulations/procurement-ringi-kairan]] | `少額随意契約` & `起案・決裁` | **April 1, 2025 (`令和7年政令第94号`)** raised municipal caps: Property purchase ¥800k → **¥1.5M**; Services ¥500k → **¥1.0M** (subject to local `契約規則` update). |

---

## 2. Japanese Municipal Software Use Cases (`use-cases/`)

| # | Use Case | Category | PII Level | My Number Risk | Offline Req. | Primary Legal / Policy Anchor |
| :-: | :--- | :--- | :---: | :---: | :---: | :--- |
| 01 | [[use-cases/01-evacuation-roster]] | `disaster-welfare` | **critical** | **Yes** | **Yes** | `災害対策基本法` Art. 49-10/11 (2021 `個別避難計画`), [[regulations/my-number-act]] |
| 02 | [[use-cases/02-road-park-311]] | `infrastructure-ops` | low-medium | No | **Yes** | `道路法`, `国家賠償法` Art. 2 (`管理の瑕疵` & actual-notice SLA) |
| 03 | [[use-cases/03-building-permit-inspection]] | `urban-regulatory` | medium | No | **Yes** | `建築基準法` (**Apr 2025 `4号特例縮小` / `新2号建築物`**) |
| 04 | [[use-cases/04-foia-public-records]] | `governance-transparency` | **high** | **Yes** | No | Municipal `情報公開条例` (15-day / 60-day clock, `墨塗り`), [[regulations/appi-local-gov]] |
| 05 | [[use-cases/05-childcare-subsidy-intake]] | `family-welfare` | **critical** | **Yes** | No | `子ども・子育て支援法` (`利用調整`), Oct 2024 `児童手当法`, [[regulations/my-number-act]] |
| 06 | [[use-cases/06-elderly-welfare-checkin]] | `disaster-welfare` | **critical** | **Yes** | **Yes** | `民生委員法` Art. 15 (`守秘義務`), `介護保険法` (`地域包括支援センター`) |
| 07 | [[use-cases/07-disaster-shelter-ops]] | `disaster-welfare` | **critical** | **Yes** | **Yes** | `災害救助法`, Cabinet Office `避難所運営ガイドライン` |
| 08 | [[use-cases/08-wildlife-bear-sightings]] | `public-safety-agriculture` | medium | No | **Yes** | `鳥獣保護管理法` (**Sept 1, 2025 `緊急銃猟` 4-condition Mayor gate**) |
| 09 | [[use-cases/09-school-lunch-allergy]] | `education-health` | **critical** | No | **Yes** | MEXT `学校給食における食物アレルギー対応指針` (`生活管理指導表`), [[regulations/appi-local-gov]] |
| 10 | [[use-cases/10-vacant-house-akiya-registry]] | `urban-regulatory` | **high** | **Yes** | **Yes** | `改正空家法` (**Dec 13, 2023 `管理不全空家`** & `住宅用地特例` removal) |
| 11 | [[use-cases/11-snow-removal-dispatch]] | `infrastructure-ops` | low-medium | No | **Yes** | `豪雪地帯対策特別措置法`, `道路法`, [[regulations/procurement-ringi-kairan]] |
| 12 | [[use-cases/12-facility-public-vehicle-booking]] | `internal-admin` | low-medium | No | No | `道路交通法施行規則` (**Dec 1, 2023 ≥5-vehicle breathalyzer 8-item / 1-yr log**) |

---

## 3. Cross-Cutting MachiBox `civic-spec` Patterns

- **Universal Ingest Guard (`My Number Quarantine`):** All 12 apps—especially the **6 My-Number-risk workflows** (`01`, `04`, `05`, `06`, `07`, `10`)—validate every CSV/Excel cell and free-text field against the **Ordinance No. 85 12-digit check-digit formula** before any SQLite write.
- **Offline-First Resilience (`9 of 12` use cases):** Disaster ops (`01`, `07`), field welfare (`06`), infrastructure & snow (`02`, `11`), wildlife patrols (`08`), inspections (`03`, `10`), and school kitchens (`09`) run cleanly as LAN/offline PWAs backed by local IndexedDB queues and a single locally owned Mac Mini.
- **`要配慮個人情報` & DV Shielding:** Critical welfare/education/shelter apps (`01`, `05`, `06`, `07`, `09`) enforce strict server-side role scoping, DV (`支援措置`) non-confirming lookups, and immutable audit trails aligned with APPI Article 68.
- **`起案・決裁` Compatibility:** Adverse administrative actions and public releases (`03`, `04`, `05`, `08`, `10`, `11`) embed statutory prerequisite checks and export clean A4 `起案添付資料` PDFs for existing municipal `文書管理` systems.
