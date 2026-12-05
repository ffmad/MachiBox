# MachiBox — Part 2 Live App Demo Brief (`0:15.2 – 1:30.0`)

Prepared from the main MachiBox engineering session (`http://127.0.0.1:3150` is **LIVE RIGHT NOW**, pushed to `ffmad/MachiBox@main` commit `9be5f17`, `12/12` verification gates passing, all 5 apps running bespoke AI-generated standalone UIs with **0 console errors**).

---

## Key Updates vs. the Earlier `vo-script-90s.md` Draft
1. **Municipality is now `北海道 ニセコ町` (Niseko Town)** (not Sakuragawa). Login is real staff auth:
   - Manager: **`佐藤 健一`** (`sato.k@niseko.lg.jp`, PIN **`8888`**) — unlocks Ringi approval, branding, and deletion.
2. **Hero Build Flow is now 5 conversational steps** (use **Bear Radar** as the hero build!):
   - Step 1 (`相談`): Type `"通学路のクマ目撃レーダーアプリを作りたい"` → click `いっしょに作る →`
   - Step 2 (`ヒアリング`): 3 domain questions + starter table → click `回答をもとにロゴと画面案を見る →`
   - Step 3 (`ロゴ・画面案`): Machibako shows **3 parallel AI-generated logos** (`Gemini 3.1`, **`GPT Image 2.6`**, `Gemini 2.5`) + **3 genuinely different UI architecture proposals** (`インタラクティブ警戒マップ型` dark radar miniature vs `緊急タイムライン速報型` vs `防災コマンド・2ペイン指揮盤`). Select the **GPT Image 2.6** logo + **`インタラクティブ警戒マップ型`**.
   - Step 4 (`生成・承認`): Animated generation progress (`SQLite構築 → AI専用UIコード新規生成・構文検証 → 6項目セキュリティ監査`) → `1/6 RED` → click `まちばこに自動で直してもらう` → `6/6 GREEN` → Paper Ringi **`承認`** hanko slam!
   - Step 5 (`完成`): Published card with QR code + live phone preview!
3. **THE BIGGEST JUDGE DIFFERENTIATOR: Every App Has a Completely Different AI-Generated Standalone UI (`data/apps/<slug>/ui.html`)** — NOT a shared CRUD table!
   - All 5 live Niseko apps ALREADY have verified, syntax-checked, 0-console-error bespoke UIs running right now on `http://127.0.0.1:3150`:
     1. **`/a/niseko-bear-radar`** — **Dark Tactical Niseko SVG Radar Map** (`gpt-5.4-mini`, 824 lines): 6 Niseko district polygons, pulsing red 500m sighting pins, interactive chip filter (`全件 6件 → 要確認 3件`), live `公開` PII-masking switch (`公開ビュー（個人情報保護済）`).
     2. **`/a/park-watering-app`** — **Sunlit Botanical Moisture Rings Dashboard** (`gemini-3.5-flash`, 1,306 lines): hero hydration percentage ring + per-park circular SVG water rings + 1-tap `💧 今すぐ水やり完了を記録` (updates SQLite live & refills ring!).
     3. **`/a/hinan-meibo`** — **2-Pane Navy/Crimson Disaster HQ Command Console** (`gpt-5.4-mini`, 257 lines): interactive `65歳+ / 75歳+ / 85歳+` cohort filter (`85歳+ → 9名`) + quartier triage progress bars + urgent medical-need cards.
     4. **`/a/niseko-facilities`** — **Architectural Indigo/Teal Time-Slot Schedule Board** (`gpt-5.4-mini`, 608 lines): morning/afternoon/evening visual availability lanes + 1-tap reserve/release.
     5. **`/a/road-repair`** — **Charcoal & Safety-Amber Photo Kanban Board** (`gemini-3.5-flash`, 1,108 lines): 3 status columns (`受付済 / 現場確認中 / 対応完了`) with real Niseko field photos.

---

## Recommended 75-Second Part 2 Shot Plan (`0:15.2 – 1:30.0`)

| Beat | Time | Duration | What to Record on `http://127.0.0.1:3150` | Why Judges Care |
|---|---|---|---|---|
| **UI-1: Bear Radar Builder (Steps 1→3)** | `0:15.2 – 0:32.0` | `16.8s` | Log in as Manager (`8888`) before rolling. Type `"通学路のクマ目撃レーダーアプリを作りたい"` → Step 2 questions (fast cut/speed-up) → **linger 4.5s on Step 3** showing the 3 parallel AI logos (`Gemini 3.1` + `GPT Image 2.6` + `Gemini 2.5`) & 3 distinct architectural wireframes; click GPT Image bear logo + dark `インタラクティブ警戒マップ型` → click `このロゴと画面でアプリを作る →`. | Proves natural Japanese prompt → multi-provider AI logos + real architectural choices (not a rigid template). |
| **UI-2: Build + 6/6 Probes + Ringi `承認`** | `0:32.0 – 0:49.0` | `17.0s` | Brief 2s beat on Step 4 generating checklist → `1/6 RED` live probes → click `まちばこに自動で直してもらう` → `6/6 GREEN` → click `承認印を押して公開` (red **`承認`** hanko slam!) → Step 5 QR + phone preview. | Proves real security harness (live HTTP/disk probes) + Japanese municipal governance (separation-of-duties Ringi gate). |
| **UI-3: Live Bear Radar Map (Hero App)** | `0:49.0 – 1:02.0` | `13.0s` | Cut straight to **`http://127.0.0.1:3150/a/niseko-bear-radar`** (`1280×720`). Click a pulsing red pin on the dark Niseko SVG map, click `要確認` chip (`6件 → 3件`), then click `公開` toggle to show `公開ビュー（個人情報保護済）` (PII masked automatically on server!). | Instant "WAIT, IT ACTUALLY BUILT THAT?!" moment — real interactive dark radar map backed by local SQLite. |
| **UI-4: Bespoke Fleet Montage (4 More Unique UIs!)** | `1:02.0 – 1:16.0` | `14.0s` | Rapid crisp 3.5s cuts across the other 4 live apps:<br>• **`/a/park-watering-app`** (click `💧 今すぐ水やり完了を記録` → watch ring jump!)<br>• **`/a/hinan-meibo`** (click `85歳+ 9名` on 2-pane Disaster HQ console!)<br>• **`/a/niseko-facilities`** (visual time-slot schedule lanes)<br>• **`/a/road-repair`** (3-column photo Kanban board) | Destroys the "every generated app looks the same" objection in 14 seconds flat. |
| **UI-5: Fleet Governance + Sovereignty Closer** | `1:16.0 – 1:30.0` | `14.0s` | Open `あなたのアプリ` on `http://127.0.0.1:3150` showing all 5 apps badged `✨ AI専用UI · 6/6 安全 · 稼働中` + live phone preview → click **`全アプリ一括安全点検`** (`✓ 全5アプリ · 30/30 安全検証合格 · SQLite整合性 OK · 外部送信0件`) → end card (`MachiBox · machibox.jp · 12/12 npm run verify · Local SQLite + GBrain`). | Nails local sovereignty, fleet-wide verification, and clean CTA. |

---

## Pro-Tip for Reusing `niseko-bear-radar` Cleanly During CDP Recording
- **Don't waste 45s waiting for a duplicate AI `ui.html` render inside the live recorder loop** (and don't risk LLM variance on the hero Bear Radar map!):
  1. In `record_ui_demo.mjs`, run Steps 1→2→3 cleanly (Step 3 `POST /api/factory/proposals` takes ~8–13s live for the 3 real AI logos — record the thinking state briefly, pause capture while waiting if needed, then hold 4.5s once the 3 logos + 3 visual wireframes appear!).
  2. In Step 4, if you want a guaranteed fast `provision → 1/6 RED → 6/6 GREEN → Ringi 承認` sequence without regenerating a brand-new `ui.html` for the temporary `niseko-bear-radar-2` slug, you can either let it run live OR abort/short-circuit only the `/api/factory/generate-ui/niseko-bear-radar-2` call during the recording, then cut directly into the **already-verified `http://127.0.0.1:3150/a/niseko-bear-radar`** for UI-3!
  3. **Important cleanup after recording:** Delete the temporary `niseko-bear-radar-2` slug via `DELETE /api/apps/niseko-bear-radar-2` (`{ "confirmSlug": "niseko-bear-radar-2" }`, Manager auth) so `あなたのアプリ` shows the crisp 5 live apps (`hinan-meibo`, `niseko-bear-radar`, `niseko-facilities`, `park-watering-app`, `road-repair`).
  4. **Pre-existing clean screenshots** (if needed as B-roll or verification reference) are already saved in:
     `/Users/quentin/.gemini/antigravity/brain/49067fab-47b8-4dae-b738-0ebd86eaa1a4/e2e-captures/`
     (`step_441_shot_1_flow_02a_step3_3logos.png`, `step_40_shot_1_bespoke_01_bear_radar_clean.png`, `step_18_shot_1_bespoke_02_park_watering_rings.png`, `step_22_shot_1_bespoke_03_hinan_split_command.png`, `step_24_shot_1_bespoke_04_facilities_schedule.png`, `step_26_shot_1_bespoke_05_road_repair_kanban.png`, `step_6_shot_1_bespoke_00_studio_your_apps.png`).
