# MachiBox — Tight 90-Second Demo Video Storyboard (~195 Spoken Words)

> **Format:** Quiet Japanese civic UI (`桜川町 MachiBox`) with clean burned-in English captions, 16:9 screen recording at `1280x800` on `http://localhost:3150`.  
> **Prep:** `rm -rf data/apps/* && npm run build && npm run start` (seeds Sakuragawa Town's 3 live SQLite apps on port `3150`, leaving plant-watering ready to create fresh on camera). Optional real phone capture: `tailscale serve --bg --https=3150 http://127.0.0.1:3150`.

---

### 0:00 – 0:15 · Cold Open — User-First Front Door (`はじめる`) — ~35 words
* **Visual:** Open `http://localhost:3150`. Quiet warm paper canvas, Sakuragawa Town crest, Machibako sitting at a wooden desk (`こんにちは！まちばこですばこ`). Type **`"I need something to water my city's plants"`** — watch Machibako react warmly — OR show the 6 GBrain-backed town proposals below.
* **VO:** *"Small Japanese town halls don't want another DevOps console. Meet **MachiBox**: a \$599 Mac Mini studio for Sakuragawa Town. A clerk can simply type 'I need something to water my city's plants'—or drop a messy Kami-Excel."*

### 0:15 – 0:35 · Kami-Excel Proposal → Local My Number Refusal + 3 Plain Questions — ~45 words
* **Visual:** Click the **`避難行動要支援者名簿`** proposal card. Step 2 opens immediately with Machibako holding a clipboard and the calm green shield banner: **`マイナンバー 20件をこのMacの中で安全に除外しました`**, Japanese era dates normalized, 3 plain checkboxes.
* **VO:** *"Drop an Evacuation-Assistance Roster in Kami-Excel: MachiBox normalizes Japanese era dates locally and strips all 20 check-digit My Numbers before anything touches SQLite or an AI model. Three plain checkboxes compile into `civic-spec.json`—the AI writes the spec, we own the hardened runtime."*

### 0:35 – 0:58 · 6-Point Safety Check (`RED → 6/6 GREEN`) → Paper Ringi (`稟議書`) Stamp — ~50 words
* **Visual:** Step 3 shows the plain-language 6-point safety checklist catching real leaks on the raw draft, Machibako alerting gently. Click **`まちばこに自動で直してもらう`** → **`6 / 6 確認済`**. Peek at `<details>技術的な検証ログを見る</details>` for 2s (real HTTP 401/429 & 0-leak proof). Enter separate Manager PIN (`8888`) on the paper `稟議書` and slam vermilion **`承認`**!
* **VO:** *"Six live HTTP and disk probes verify PIN authentication, zero PII leaks, search-oracle defense, and brute-force lockouts—then patch automatically. We didn't fight Japanese bureaucracy: the manager's Ringi stamp—with its own PIN—is the deploy gate."*

### 0:58 – 1:18 · `"あなたのアプリ"` (Sakuragawa Town) + Day-2 Plain-Language Update + Phone PWA — ~40 words
* **Visual:** Switch to **`あなたのアプリ`** showing Sakuragawa Town's live SQLite apps (`hinan-meibo`, `road-repair`, `sakuragawa-facilities`). Click **`管理・変更`**, type `車椅子介助が必要かどうかの項目を追加して` → **`変更案を確認`** (`これまでの記録 20件はそのまま残ります`) → apply `v2` → show live phone preview updating & urgency-sorted `要緊急支援` card at the top, unlocking Staff PIN `2026` with clickable `tel:` link.
* **VO:** *"In Your Apps, every tool runs on its own local SQLite database. On Day 2, staff ask in plain Japanese to add Wheelchair Assistance: MachiBox shadow-tests via `VACUUM INTO`, verifies zero data loss, updates field phones live—and rolls back without losing rescue updates."*

### 1:18 – 1:30 · Closer & 60-Second Judge Clone — ~25 words
* **Visual:** Flash footer **`技術仕様` / `GBrain ナレッジ`** modal (17 pages, 145 pgvector chunks), then terminal `npm run verify` (`ALL 10 HARDENED VERIFICATION GATES PASSED`) + Machibako holding the phone (`完成しましたばこ！`).
* **VO:** *"MachiBox: calm civic software on a \$599 Mac Mini, backed by GBrain and verified end to end. Clone it and run `npm run verify` in 60 seconds."*
