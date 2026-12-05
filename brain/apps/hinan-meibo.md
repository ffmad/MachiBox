---
id: app-hinan-meibo
type: project
title: "さくら町 避難行動要支援者名簿アプリ (Sakura Town Evacuation-Assistance Roster)"
aliases: ["さくら町 避難行動要支援者名簿アプリ", "hinan-meibo"]
tags: [machibox, deployed-app, local-sqlite, pwa]
related: ["[[regulations/my-number-act]]", "[[regulations/appi-local-gov]]", "[[regulations/three-layer-separation]]"]
---

# さくら町 避難行動要支援者名簿アプリ (Sakura Town Evacuation-Assistance Roster)

## State
- **App Slug:** `hinan-meibo`
- **Version:** v1
- **PII-Protected Columns:** full_name, name_kana, birth_date, postal_code, address, phone_number, support_category
- **My Number Blocked:** Enforced locally at import
- **Last Ringi / Kairan Note:** Rolled back from v2 to v1

## Active Fields
- `full_name` (氏名) — type: `text`, pii: `name`, public: `masked`
- `name_kana` (フリガナ) — type: `text`, pii: `name`, public: `masked`
- `birth_date` (生年月日) — type: `date`, pii: `birthdate`, public: `clerk_only`
- `postal_code` (郵便番号) — type: `text`, pii: `postal`, public: `district_only`
- `address` (住所) — type: `text`, pii: `address`, public: `district_only`
- `phone_number` (電話番号) — type: `tel`, pii: `phone`, public: `masked`
- `support_category` (支援区分) — type: `text`, pii: `sensitive_health`, public: `clerk_only`
- `district` (担当地区) — type: `text`, pii: `none`, public: `public`
- `evacuation_status` (安否・避難状況) — type: `select`, pii: `none`, public: `public`

---

## Timeline
- **2026-12-05** | MachiBox Ringi Gate — Rolled back from v2 to v1
