# MachiBox — 90-Second Demo Video Storyboard (`c0mpiled-15`)

> **Format:** Japanese UI with clean burned-in English captions (or EN toggle), crisp 16:9 screen recording at `1280x800` on `http://localhost:3150`.
> **Prep before recording:**
> 1. Run `npm run start` (port `3150`). Optional for live phone capture: `tailscale serve --bg --https=3150 http://127.0.0.1:3150`.
> 2. Open `http://localhost:3150` in Chrome with a clean window. Reset `data/apps/` (`rm -rf data/apps`) so Step 1 starts fresh!

---

## Shot-by-Shot Script (90 Seconds Exact)

### 0:00 – 0:10 · Cold Open: The *Kami-Excel* & Earthquake Reality
* **Visual:** Show `sample-data/hinan-yoshien-meibo-kami-excel.xlsx` briefly (merged headers, `昭和14年`, `０９０－…`, `〃`, `マイナンバー`), then cut straight to **MachiBox** with Machibako saying *"まかせて！神Excel、入れてみて！"*
* **Voiceover:** *"Every Japanese town must maintain an Evacuation-Assistance Roster for elderly residents. Today it lives in messy Kami-Excel—and must work even when the internet dies after an earthquake. Meet **MachiBox**: a \$599 Mac Mini software factory for City Hall."*

### 0:10 – 0:26 · Step 1: Drop Kami-Excel → Local Cleaning + My Number Refusal
* **Visual:** Click **"避難行動要支援者名簿（神Excel）を読み込む"**. Point at:
  1. Machibako switching to **Alert pose** (*"ちょっと待った！マイナンバー発見！"*),
  2. Red banner: **`マイナンバー` column (20/20 valid check-digits) REFUSED locally**,
  3. Green badges: **`20 和暦→ISO`**, **`13 〃 filled`**, **`89 full-width normalized`**,
  4. Toggle **"🔍 工場内部 (Judge Inspector)"** for 2 seconds to show `0 resident rows leave the Mac Mini`.
* **Voiceover:** *"A 50-year-old clerk drops the spreadsheet in. MachiBox cleans Japanese era dates and ditto marks 100% locally—and mathematically catches and refuses the My Number column on the spot. Zero resident data ever leaves the building."*

### 0:26 – 0:38 · Step 2: 3 Checkboxes + GBrain Municipal Knowledge
* **Visual:** Click **"次へ"** → show the **GBrain PGLite citations** (`[[use-cases/01-evacuation-roster]]`, `[[regulations/my-number-act]]`), 3 simple checkbox cards, click a calm theme (Machibako whispers *"いいデザインだね！"*), click **"アプリを生成してセキュリティ攻撃テストを実行"**.
* **Voiceover:** *"Grounded in a local `garrytan/gbrain` PGLite knowledge graph of 12 Japanese municipal playbooks and laws, the clerk answers 3 plain questions—which compile into a validated `civic-spec.json`. The AI writes the spec; we own the hardened runtime."*

### 0:38 – 0:54 · Step 3: Live Red-Team Probes (`RED → GREEN`) + Ringi Hanko `承認` Gate
* **Visual:** Show **real HTTP probes failing RED** (`AUTH_BYPASS HTTP 200 FAIL`, `PII_LEAK FAIL`). Click **"🛡️ セキュリティ自動修正して再検証"** → probes flip **`4/4 ALL GREEN`** (`HTTP 401`, PII masked, SQLi blocked). Scroll to the **3-stamp Ringi sheet (`起案 まちばこ · 検証済 4/4合格 · 決裁 未押印`)** → click **"💮 承認印を押して公開"** → vermilion **`承認`** Hanko slams down + QR code appears!
* **Voiceover:** *"Before publishing, real HTTP probes attack the staging app—catching exposed phones and missing auth. One click patches the spec until all 4 probes pass green. We didn't fight Japanese bureaucracy: we made the manager's **Ringi Hanko stamp** the deploy gate."*

### 0:54 – 1:18 · Day-2 Shadow Migration (`0 rows lost`) + Live Split-Screen Phone PWA + Rollback
* **Visual:** Click **"Day-2変更・ロールバックを試す"** → see the **embedded live mobile PWA** right beside the Day-2 box! Click **"♿ 車椅子介助を追加"** → **"🧪 シャドウDBで事前テスト"** → shows **`20 / 20 rows migrated · 0 lost`** (`VACUUM INTO` shadow SQLite) → stamp **`承認`** → watch the **embedded phone PWA live-reload with the new `車椅子介助` field**! Unlock Clerk PIN (`2026`), toggle **`📡 Offline ON`** (or turn off Wi-Fi!), tap **`避難完了`** while offline (`未同期キュー: 1件`), toggle back online to sync—then click **`⏪ v1へ復元`** to show instant rollback!
* **Voiceover:** *"Day-2 is where real city software breaks. The clerk asks in plain Japanese to add a Wheelchair column. MachiBox clones SQLite via `VACUUM INTO`, verifies all 20 rows survive with zero loss, stamps 承認, and updates field phones live—still working offline after a quake, with 1-click rollback."*

### 1:18 – 1:30 · Closer: Sovereignty & 60-Second Judge Clone
* **Visual:** Brief flash of Tab ③ **GBrain PGLite Graph (`17 pages · 84 chunks · 66 [[wikilinks]]`)**, then terminal/README line: `git clone ... && npm install && npm run verify && npm run start`.
* **Voiceover:** *"MachiBox: AI builds and evolves it; your town owns the Mac Mini, the SQLite database, and the code—zero cloud lock-in. Clone it and run `npm run verify` on your own laptop in 60 seconds."*
