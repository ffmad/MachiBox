# MachiBox — Full 90-Second Japanese-First VO & English Subtitles Script

| Segment | Time | Japanese VO (Primary Audio) | English Subtitle (Burned-In) |
|---|---|---|---|
| **Shot 1 (Intro: Overload)** | `0:00 – 0:04.2` | 紙の書類に、複雑なエクセル、高すぎる専用ソフト… もう大変！ | Overloaded with paper, messy Excels, and expensive software? |
| **Shot 2 (Intro: Rescue)** | `0:04.2 – 0:10.2` | そんな時は『まちばこ』におまかせ！どれもぜんぶ、あなたの町のアプリに早変わり。 | Get help from Machibako — turning every one into your own simple app. |
| **Shot 3 (Intro: Logo)** | `0:10.2 – 0:15.2` | まちボックス。さあ、動かしてみましょう。 | MachiBox. Let's see it in action. |
| **UI 1 (Prompt -> Starter App)** | `0:15.2 – 0:34.0` | こちらは桜川町役場のまちボックス。職員が「公園の水やり当番をスマホで管理したい」と普段の言葉で入力するだけ。コードもエクセルも不要です。まちばこが庁内のパソコンだけでデータベースと3つの確認項目を組み立てます。 | Inside Sakuragawa Town Hall, a clerk types "water city parks on phones"—no code, no spreadsheets. Machibako sketches the local SQLite app and compiles 3 plain choices into civic-spec.json. |
| **UI 2 (6/6 Probes + Ringi `承認`)** | `0:34.0 – 0:55.0` | AIが設計し、私たちが安全な実行基盤を守ります。6つの実通信・ディスク検査が個人情報漏れや認証抜けを自動検知し、ワンクリックで6項目すべて合格へ修復。課長専用PINによる稟議書への「承認」ハンコが公開ゲートとなり、即座にスマホへ配布されます。 | Six live HTTP & disk probes catch real leaks and auto-patch to 6/6 GREEN. The manager's Ringi stamp—with its own PIN—is the deploy gate, publishing live via QR to staff phones. |
| **UI 3 (`あなたのアプリ` + Day-2 + Rollback)** | `0:55.0 – 1:18.0` | 「あなたのアプリ」では各業務が独立したローカルSQLiteで稼働。神エクセルからマイナンバー20件をローカル除外した避難行動要支援者名簿も、運用後に「車椅子介助の項目を追加して」と頼むだけ。シャドウDBで事前検証して即時反映し、データ消失ゼロで元に戻せます。 | Every app runs on isolated local SQLite—including the Evacuation Roster with 20 My Numbers stripped locally. Day-2 updates shadow-test via VACUUM INTO, sync offline phones, and roll back with zero lost rescue data. |
| **Closer (GBrain + `npm run verify`)** | `1:18.0 – 1:30.0` | 17件の自治体ナレッジを積んだGBrainと全自動検証を備え、庁内のパソコンだけで完結するまちボックス。ぜひお試しください。 | Backed by GBrain's 17 municipal playbooks and verified end to end locally. Clone it and run npm run verify in 60 seconds. |
