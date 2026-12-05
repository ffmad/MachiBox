---
title: 公園・街路樹の水やり当番管理（Park & Street Plant Watering）
type: use-case
category: parks-greenery
pii_level: medium
my_number_risk: false
offline_required: true
tags: [parks, plants, watering, volunteers, field-mobile, greenery]
---

# 公園・街路樹の水やり当番管理（Park & Street Plant Watering）

## Municipal Pain Point
Small Japanese towns rely on a mix of municipal parks staff and neighborhood green-space volunteers (*緑化ボランティア*) to water street planters, pocket parks, and newly planted sakura saplings—especially during summer heatwaves. Schedules live on paper clipboards or scattered phone calls, leading to missed flowerbeds or duplicate watering, while volunteer phone lists must not be published openly.

## MachiBox Local Architecture
- **Prompt-First Creation:** Clerks start from a single plain sentence (*"I need something to water my city's plants"*) with zero spreadsheet required.
- **Privacy & Compliance:** Links [[regulations/appi-local-gov]] — volunteer names and personal mobile phone numbers (`volunteer_name`, `phone_number`) are automatically masked in public view and accessible only behind the Staff PIN.
- **Field Mobile & Offline:** Parks with poor reception still allow 1-tap watering status updates (`未実施 / 水やり中 / 完了 / 乾燥・要確認`) that sync back to City Hall's Mac Mini automatically.
- **Related Municipal Workflows:** Shares neighborhood zone routing and field dispatch patterns with [[use-cases/02-road-park-311]].
