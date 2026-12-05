---
id: regulation-three-layer-separation
type: regulation
title: "三層分離 (MIC Three-Layer Network Separation & α/α'/β/β' Models)"
category: infrastructure-security
jurisdiction: national-japan
applies_to: all-municipalities
tags: [three-layer-separation, lgwan, alpha-model, alpha-prime, beta-model, zero-trust, hitori-joshis]
related: ["[[regulations/my-number-act]]", "[[regulations/appi-local-gov]]", "[[regulations/procurement-ringi-kairan]]"]
---

# 三層分離 (Three-Layer Network Separation / 自治体情報システム強靭性向上モデル)

> **Issuing Authority:** Ministry of Internal Affairs and Communications (`総務省` / MIC), *Guidelines on Information Security Policies in Local Governments* (`地方公共団体における情報セキュリティポリシーに関するガイドライン`).  
> **Origin:** Mandated nationwide following the 2015 Japan Pension Service (`日本年金機構`) cyber breach to prevent internet-borne malware from reaching resident registries.

## 1. The Three Isolated Network Layers

| Layer | Japanese Name | Scope & Contents | Connectivity Rule |
| :--- | :--- | :--- | :--- |
| **Layer 1** | **マイナンバー利用事務系** (My Number Utilization Zone) | Resident registry (`住基`), local tax, national health/pension, welfare systems holding `特定個人情報`. | **Physically air-gapped** from the internet; two-factor auth; file export requires explicit sanitization/approval. |
| **Layer 2** | **LGWAN接続系** (LGWAN Administrative Zone) | Comprehensive Administrative Network (`総合行政ネットワーク`), internal finance, document management, HR, groupware, and clerk workstations. | Separated from the internet; incoming files require **sanitization (`無害化`)** (e.g., macro stripping, PDF flattening, CDR). |
| **Layer 3** | **インターネット接続系** (Internet Zone) | External email, municipal homepage, public portals, SNS/LINE feeds. | Strictly segmented from LGWAN; clerks historically reach it only via slow **screen-transfer / VDI (`画面転送`)**. |

## 2. Evolution of MIC Network Models (`α`, `α'`, `β`, `β'`)

To address severe usability bottlenecks (laggy screen-transfer browsers, unusable cloud SaaS, inability to telework), MIC expanded the allowed architectures:

| Model | Revision | Primary Terminal Location | Core Data Location | Real-World Adoption & Constraints |
| :--- | :--- | :--- | :--- | :--- |
| **`α` (Alpha)** | Original (2015–) | LGWAN zone | LGWAN zone | Historically **>90% of municipalities**. High security, but SaaS/internet requires clunky screen transfer and file `無害化` hops. |
| **`α'` (Alpha-Dash)** | **Oct 2024 (`令和6年10月`)** | LGWAN zone | LGWAN zone + approved SaaS via **local breakout** | Designed specifically for small/medium municipalities that cannot afford full `β'` migration but need usable cloud apps without VDI lag. Still requires strict firewall/IDP/breakout governance. |
| **`β` (Beta)** | Mar 2022 (`令和4年3月`) | Internet zone | Sensitive core (finance, etc.) kept in LGWAN | Improves everyday SaaS & video-conferencing ergonomics, but splits clerk workflows across two layers. |
| **`β'` (Beta-Dash)** | Mar 2022 (`令和4年3月`) | Internet zone | Core internal systems also moved to Internet/Cloud | Favored by prefectures and designated cities; demands **Zero Trust** (EDR, MFA, SOC/log monitoring) that small towns lack budget and staff to operate. |

## 3. The "Hitori-Joshis" (`ひとり情シス`) Reality

- Japan has approximately **1,741 municipalities (`市区町村`)**.
- Per MIC surveys, **roughly 200 municipalities (~190–198)** have **0 or 1 dedicated IT staff member (`ひとり情シス`)**, and 30–60% of municipalities run their entire information department with **5 or fewer staff** (frequently rotating every 2–3 years under generalist civil-service transfers).
- Even with `α'` (Oct 2024) available on paper, adding cloud SaaS (`kintone`, etc.) in an `α`-model town typically forces extra annual licenses for LGWAN cloud gateways (e.g., `moconavi` / secure browser proxies), complex `無害化` bridges, and vendor lock-in.

## 4. Why Local On-Premise Appliances (MachiBox) Fit Naturally

- **Native Layer 2 Deployment:** A self-contained Mac Mini running MachiBox + local SQLite sits directly inside the **LGWAN zone** (or isolated branch LAN) with **zero external internet egress required**.
- **Zero File-Sanitization Friction:** Staff access generated PWAs natively over LAN/LGWAN browsers without VDI lag or paid LGWAN-to-Internet gateway licenses.
- **Disaster & Field Continuity:** When earthquakes, typhoons, or blizzards sever WAN/fiber uplinks, cloud SaaS in Tokyo/Osaka becomes unreachable; an on-premise appliance + offline-first PWA cache keeps operating on backup generator power.
- **Clean Boundary with Layer 1:** MachiBox explicitly stays out of Layer 1 (`マイナンバー利用事務系`) and enforces My Number rejection (`[[regulations/my-number-act]]`) so it never triggers Layer 1 audit scope.
