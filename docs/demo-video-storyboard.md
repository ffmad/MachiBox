# MachiBox — Tight 90-Second Demo Video Storyboard (~195 Spoken Words)

> **Format:** Quiet Japanese civic UI (`桜川町 MachiBox`) with clean burned-in English captions, 16:9 screen recording at `1280x800` on `http://localhost:3150`.  
> **Prep:** `rm -rf data/apps/* && npm run build && npm run start` (seeds Sakuragawa Town's 3 live SQLite apps on port `3150`, leaving plant-watering ready to create fresh on camera). Optional real phone capture: `tailscale serve --bg --https=3150 http://127.0.0.1:3150`.

---

### 0:00 – 0:28 · Cold Open — Prompt-First Front Door (`はじめる` → Plant Watering App) — ~55 words
* **Visual:** Open `http://localhost:3150`. Quiet warm paper canvas, Sakuragawa Town crest, Machibako at its oak desk (`こんにちは！まちばこですばこ`). Type **`"I need something to water my city's plants"`** — Machibako responds warmly — click **`いっしょに作る →`**. Step 2 opens with a live starter table (`桜川町 公園・花壇の水やり当番`) + 3 plain operational checkboxes + `保護` privacy tags.
* **VO:** *"Small Japanese town halls don't want another DevOps console. Meet **MachiBox**: a \$599 Mac Mini studio for Sakuragawa Town. A clerk types 'I need something to water my city's plants'—no coding, no spreadsheet required. Machibako sketches a starter database locally and compiles 3 plain checkboxes into `civic-spec.json`."*

### 0:28 – 0:54 · 6-Point Safety Check (`RED → 6/6 GREEN`) → Paper Ringi (`稟議書`) Stamp → Live Phone — ~55 words
* **Visual:** Step 3 shows the plain-language 6-point safety checklist catching real leaks on the draft (volunteer phones exposed, missing PIN lockout). Click **`まちばこに自動で直してもらう`** → **`6 / 6 確認済`** (peek 2s at `<details>技術的な検証ログを見る</details>`). Enter separate Manager PIN (`8888`) on the paper `稟議書`, slam vermilion **`承認`**, land on Step 4 with crisp QR code & live phone preview of the new 4th town app!
* **VO:** *"The AI writes the spec; we own the hardened runtime. Six live HTTP and disk probes verify PIN authentication, zero PII leaks, search-oracle defense, and brute-force lockouts—then patch automatically. We didn't fight Japanese bureaucracy: the manager's Ringi stamp—with its own PIN—is the deploy gate."*

### 0:54 – 1:18 · `"あなたのアプリ"` (Sakuragawa Town) + Day-2 Wheelchair Update + Offline Roster PWA — ~50 words
* **Visual:** Switch to **`あなたのアプリ`** showing all 4 isolated SQLite apps (`避難行動要支援者名簿`, `道路・街灯補修台帳`, `公民館・公用車予約`, and our new `公園・花壇の水やり当番`). Click **`管理・変更`** on **`桜川町 避難行動要支援者名簿`** (built from Kami-Excel with 20 My Numbers stripped locally). Type `車椅子介助が必要かどうかの項目を追加して` → **`変更案を確認`** (`これまでの記録 20件はそのまま残ります`) → apply `v2` → live phone preview updates with urgency-sorted `要緊急支援` resident at the top + clickable `tel:` link (`職員` PIN `2026`) → click **`ひとつ前（v1）にもどす`** preserving all 20 records!
* **VO:** *"In Your Apps, every tool runs on its own local SQLite database—including our Evacuation Roster, cleaned from Kami-Excel with 20 My Numbers stripped locally. On Day 2, staff ask in plain Japanese to add Wheelchair Assistance: MachiBox shadow-tests via `VACUUM INTO`, updates field phones live offline, and rolls back without losing rescue updates."*

### 1:18 – 1:30 · Closer & 60-Second Judge Clone — ~25 words
* **Visual:** Flash footer **`技術仕様` / `GBrain ナレッジ`** modal (17 pages, 145 pgvector chunks), then terminal `npm run verify` (`ALL 10 HARDENED VERIFICATION GATES PASSED`) + Machibako holding the phone (`完成しましたばこ！`).
* **VO:** *"MachiBox: calm civic software on a \$599 Mac Mini, backed by GBrain and verified end to end. Clone it and run `npm run verify` in 60 seconds."*
