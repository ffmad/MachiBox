import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve(process.cwd(), 'demo-video/audio');
fs.mkdirSync(OUT_DIR, { recursive: true });

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
if (!OPENAI_API_KEY) {
  console.error('Missing OPENAI_API_KEY in .env');
  process.exit(1);
}

const SEGMENTS = [
  {
    id: '01_shot1_overload',
    text: '紙の書類に、複雑なエクセル、高すぎる専用ソフト… もう大変！',
    instructions: 'Friendly, expressive Japanese commercial narrator voice. Slightly empathetic and lively, crisp Tokyo Japanese.',
  },
  {
    id: '02_shot2_rescue',
    text: 'そんな時は「まちばこ」におまかせ！どれもぜんぶ、あなたの町のアプリに早変わり。',
    instructions: 'Warm, cheerful, upbeat Japanese commercial narrator voice. Clear bright emphasis on まちばこ and 早変わり.',
  },
  {
    id: '03_shot3_logo',
    text: 'まちボックス。さあ、動かしてみましょう。',
    instructions: 'Warm, confident, clean brand-signoff Japanese narrator voice with a brief natural pause after まちボックス.',
  },
  {
    id: '04_ui_frontdoor',
    text: 'こちらはニセコ町役場のまちボックス。職員が「公園の水やり当番をスマホで管理したい」と普段の言葉で入力するだけ。コードもエクセルも不要です。まちばこが庁内のパソコンだけでデータベースと三つの確認項目を組み立てます。',
    instructions: 'Calm, clear, trustworthy Japanese product demo narrator voice, natural moderate-brisk pace.',
  },
  {
    id: '05_ui_safety_ringi',
    text: 'AIが設計し、安全な実行基盤が自動で守ります。六つの実通信・ディスク検査が個人情報漏れや認証抜けを検知し、ワンクリックで全項目合格へ修復。最後は課長専用ピンによる稟議書の「承認」ハンコが公開ゲートとなり、即座にスマホへ配布されます。',
    instructions: 'Calm, clear, authoritative yet warm Japanese product demo narrator voice, natural brisk pace.',
  },
  {
    id: '06_ui_day2_rollback',
    text: '「あなたのアプリ」では各業務が独立したローカルSQLiteで稼働。神エクセルからマイナンバー二十件をローカル除外した避難支援名簿も、運用開始後に「車椅子介助の項目を追加して」と頼むだけ。シャドウ検証で即時反映し、データ消失ゼロでいつでも元に戻せます。',
    instructions: 'Calm, clear, trustworthy Japanese product demo narrator voice, natural brisk pace.',
  },
  {
    id: '07_closer',
    text: '十七件の自治体ナレッジを積んだGBrainと全自動検証を備え、庁内のパソコンだけで完結するまちボックス。ぜひお試しください。',
    instructions: 'Warm, confident closing Japanese narrator voice, clean finish.',
  },
];

async function synthesize(seg) {
  const outPath = path.join(OUT_DIR, `${seg.id}.mp3`);
  for (const model of ['gpt-4o-mini-tts', 'tts-1-hd']) {
    const body = model === 'gpt-4o-mini-tts'
      ? { model, voice: 'coral', input: seg.text, instructions: seg.instructions, response_format: 'mp3' }
      : { model, voice: 'nova', input: seg.text, response_format: 'mp3', speed: 1.06 };
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(outPath, buf);
      console.log(`[OK] ${seg.id}.mp3 (${model}, ${buf.length} bytes)`);
      return;
    }
    const errText = await res.text();
    console.warn(`[WARN] ${seg.id} with ${model} failed (${res.status}): ${errText.slice(0, 160)}`);
  }
  throw new Error(`TTS failed for ${seg.id}`);
}

for (const seg of SEGMENTS) {
  await synthesize(seg);
}
console.log('All Japanese VO segments generated.');
