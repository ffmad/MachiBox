# MachiBox — Tight 90-Second Demo Video Storyboard (~195 Spoken Words)

> **Format:** Japanese UI with clean burned-in English captions, 16:9 screen recording at `1280x800` on `http://localhost:3150`.  
> **Prep:** `rm -rf data/apps && npm run build && npm run start` (port `3150`). Optional real phone capture: `tailscale serve --bg --https=3150 http://127.0.0.1:3150`.

---

### 0:00 – 0:10 · Cold Open (*Kami-Excel* Reality) — ~25 words
* **Visual:** 4s peek at `hinan-yoshien-meibo-kami-excel.xlsx` (merged banners, `昭和14年`, `０９０－…`, `〃`, `マイナンバー`), cut to **MachiBox** with Machibako saying *"こんにちは！まちばこですばこ！"*
* **VO:** *"Every Japanese town keeps an Evacuation-Assistance Roster in messy Kami-Excel—and it must work when the internet dies after a quake. Meet **MachiBox**."*

### 0:10 – 0:25 · Drop Excel → Local Cleaning + My Number Refusal + GBrain — ~35 words
* **Visual:** Click **"避難行動要支援者名簿（神Excel）を読み込む"**. Machibako switches to **Alert pose** (*"たいへん！マイナンバー列を見つけましたばこ！"*), red banner blocks 20/20 check-digit My Numbers locally, tap `💬 なぜマイナンバーを除外？` for 2s showing `[[regulations/my-number-act]]` from local GBrain.
* **VO:** *"A 50-year-old clerk drops the Excel in. MachiBox normalizes Japanese era dates and ditto marks locally—and catches and refuses the My Number column on the spot, citing our local GBrain regulation graph. Zero resident rows leave the building."*

### 0:25 – 0:48 · 3 Checkboxes → 6 Live Red-Team Probes (`RED → GREEN`) → Manager Ringi Stamp — ~55 words
* **Visual:** Quick click through Step 2 → Step 3. Show **6 real HTTP probes failing RED** (`AUTH_BYPASS 200`, `PII_LEAK`, `SEARCH_ORACLE`, `PIN_BRUTE_FORCE`) with Machibako alarmed (*"たいへん！電話番号が丸見えですばこ！"*). Click **Auto-Harden** → **`6/6 ALL GREEN`** (*"よかった！ぜんぶ安全になりましたばこ！"*). Show the **3-slot Ringi grid** (`起案 · 検証済 · 決裁`), Manager enters separate Manager PIN (`8888`), slams **`承認`** Hanko!
* **VO:** *"Three plain checkboxes compile into `civic-spec.json`. The AI writes the spec; we own the runtime. Six live probes catch unauthenticated reads, a blind search oracle, and missing PIN lockouts—then patch and re-verify green. We didn't fight Japanese bureaucracy: we made the manager's Ringi stamp—with its own PIN—the deploy gate."*

### 0:48 – 1:15 · Day-2 Shadow Migration + Live Phone PWA + Non-Destructive Rollback — ~50 words
* **Visual:** Tab ② split-screen with live phone preview. Click **"♿ 車椅子介助を追加"** → **"シャドウDBで事前テスト"** (`20/20 migrated · 0 lost · public privacy: clerk_only`). Stamp **`承認`** → embedded phone reloads to **`v2`** with `車椅子介助`! Unlock Clerk PIN (`2026`), turn off Mac Wi-Fi for real (optional), tap **`避難完了`** while offline.
* **VO:** *"Day-2 is where real city software breaks. The clerk asks in plain Japanese to add Wheelchair Assistance. MachiBox clones SQLite via `VACUUM INTO`, verifies zero data loss and automatic PII masking, stamps 承認, and updates field phones live—running offline after a quake, with non-destructive rollback that never loses rescue updates."*

### 1:15 – 1:30 · Closer & 60-Second Judge Clone — ~30 words
* **Visual:** Flash `git clone && npm install && npm run verify` (all 9 gates PASS) + Machibako waving (`おつかれさまでした！`).
* **VO:** *"MachiBox: a \$599 Mac Mini software factory for City Hall. AI builds and evolves it; your town owns the box and SQLite forever. Clone it and run `npm run verify` in 60 seconds."*
