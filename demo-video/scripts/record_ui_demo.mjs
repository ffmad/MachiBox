/**
 * Dependency-free Node 24 + Google Chrome CDP 1280x720 Live UI Screen Recorder.
 * Records the REAL running MachiBox Studio on http://127.0.0.1:3150 with smooth visible cursor,
 * real typing, real 6-probe RED -> 6/6 GREEN hardening, real Ringi 承認 hanko slam,
 * live phone preview iframe, Your Apps -> Evacuation Roster Day-2 VACUUM INTO migration + Rollback,
 * and GBrain Municipal Knowledge modal.
 *
 * Writes exact timestamped frames + beat timing manifest (ui_beats.json) and encodes to
 * 1280x720 @ 24fps H.264 MP4 via bundled ffmpeg.
 */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FFMPEG = '/Applications/Blockout.app/Contents/Resources/ffmpeg/ffmpeg';
const APP_URL = 'http://127.0.0.1:3150';
const CDP_PORT = 9234;
const OUT_MP4 = path.resolve(process.cwd(), 'demo-video/clips/part2_live_ui.mp4');
const BEATS_JSON = path.resolve(process.cwd(), 'demo-video/clips/ui_beats.json');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'machibox-rec-'));
const profileDir = path.join(tmpDir, 'chrome-profile');
const framesDir = path.join(tmpDir, 'frames');
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync(framesDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromeProc = null;

async function startChrome() {
  chromeProc = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${profileDir}`,
      '--window-size=1280,720',
      '--force-device-scale-factor=2',
      '--hide-scrollbars',
      '--disable-gpu-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await sleep(200);
  }
  throw new Error('Timed out waiting for Chrome CDP');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method && this.handlers.has(msg.method)) {
        for (const fn of this.handlers.get(msg.method)) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`JS error: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function run() {
  const wsUrl = await startChrome();
  const cdp = new CdpClient(wsUrl);
  await cdp.ready;

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 2,
    mobile: false,
  });

  // Navigate to MachiBox and sign in cleanly as Manager Sato before recording begins
  await cdp.send('Page.navigate', { url: APP_URL });
  await sleep(1600);

  const loginRes = await cdp.eval(`(async () => {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'sato@niseko.machibox.jp', pin: '8888' }),
    });
    return { status: r.status, body: await r.json() };
  })()`);
  console.log('Manager login:', loginRes.status, loginRes.body?.user?.nameJa || loginRes.body?.error);

  await cdp.send('Page.reload', { ignoreCache: false });
  await sleep(1600);

  // Inject subtle polished demo cursor overlay (does not affect clicks because pointer-events:none)
  await cdp.eval(`(() => {
    if (document.getElementById('demo-cursor')) return;
    const el = document.createElement('div');
    el.id = 'demo-cursor';
    el.style.cssText = [
      'position:fixed', 'left:640px', 'top:360px', 'width:22px', 'height:22px',
      'border-radius:50%', 'background:rgba(31,100,72,0.22)', 'border:2.5px solid #1F6448',
      'box-shadow:0 2px 10px rgba(0,0,0,0.18)', 'pointer-events:none', 'z-index:999999',
      'transform:translate(-50%,-50%) scale(1)', 'transition:transform 0.14s ease, background 0.14s ease'
    ].join(';');
    document.body.appendChild(el);
    window.__moveCursor = (x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
    window.__pulseCursor = () => {
      el.style.transform = 'translate(-50%,-50%) scale(0.75)';
      el.style.background = 'rgba(184,50,39,0.38)';
      setTimeout(() => {
        el.style.transform = 'translate(-50%,-50%) scale(1)';
        el.style.background = 'rgba(31,100,72,0.22)';
      }, 180);
    };
  })()`);

  // Helper: smooth cursor move + real CDP mouse click
  let curX = 640, curY = 360;
  async function moveTo(tx, ty, steps = 16, durMs = 420) {
    const sx = curX, sy = curY;
    for (let i = 1; i <= steps; i++) {
      const p = i / steps;
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      curX = sx + (tx - sx) * e;
      curY = sy + (ty - sy) * e;
      await cdp.eval(`window.__moveCursor && window.__moveCursor(${curX.toFixed(1)}, ${curY.toFixed(1)})`);
      await sleep(durMs / steps);
    }
  }

  async function findAndClick(jsFindExpr, waitAfterMs = 600) {
    const rect = await cdp.eval(`(() => {
      const el = ${jsFindExpr};
      if (!el) return null;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return true;
    })()`);
    if (!rect) throw new Error(`Element not found: ${jsFindExpr}`);
    await sleep(450);
    const box = await cdp.eval(`(() => {
      const el = ${jsFindExpr};
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, text: (el.innerText || '').trim().slice(0, 40) };
    })()`);
    if (!box) throw new Error(`Element vanished: ${jsFindExpr}`);
    await moveTo(box.x, box.y, 16, 400);
    await cdp.eval(`window.__pulseCursor && window.__pulseCursor()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
    await sleep(60);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
    console.log(`Clicked [${box.text}] @ (${Math.round(box.x)}, ${Math.round(box.y)})`);
    await sleep(waitAfterMs);
    return box;
  }

  async function typeText(selector, text, charDelayMs = 68) {
    await findAndClick(`document.querySelector(${JSON.stringify(selector)})`, 220);
    await cdp.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (el) { el.focus(); el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); }
    })()`);
    for (const ch of text) {
      await cdp.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (el) {
          el.value += ${JSON.stringify(ch)};
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      })()`);
      await sleep(charDelayMs);
    }
  }

  async function smoothScrollTo(targetY, steps = 20, durMs = 650) {
    const startY = await cdp.eval(`window.scrollY`);
    for (let i = 1; i <= steps; i++) {
      const p = i / steps;
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      await cdp.eval(`window.scrollTo(0, ${Math.round(startY + (targetY - startY) * e)})`);
      await sleep(durMs / steps);
    }
  }

  async function waitUntil(jsCond, timeoutMs = 15000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      if (await cdp.eval(jsCond)) return true;
      await sleep(150);
    }
    throw new Error(`Timed out waiting for: ${jsCond}`);
  }

  // Start continuous high-res screenshot loop at 15–20fps real-time -> exact timestamps resampled to 24fps!
  const captured = [];
  let recording = true;
  let recStart = Date.now();
  const beats = {};
  const mark = (name) => {
    beats[name] = Number(((Date.now() - recStart) / 1000).toFixed(3));
    console.log(`[BEAT] ${name} @ ${beats[name]}s`);
  };

  let frameIdx = 0;
  const captureLoop = (async () => {
    while (recording) {
      const tNow = (Date.now() - recStart) / 1000;
      try {
        const res = await cdp.send('Page.captureScreenshot', {
          format: 'jpeg',
          quality: 92,
          fromSurface: true,
        });
        const fname = path.join(framesDir, `raw_${String(frameIdx++).padStart(5, '0')}.jpg`);
        fs.writeFileSync(fname, Buffer.from(res.data, 'base64'));
        captured.push({ t: tNow, file: fname });
      } catch {
        break;
      }
      await sleep(30);
    }
  })();

  try {
    // =========================================================================
    // UI BEAT 1: Prompt-First Front Door -> Plant Watering Starter App (~17s)
    // =========================================================================
    mark('ui1_start');
    await sleep(2200);

    await typeText('#town-goal-input', '公園の水やり当番をスマホで管理したい', 82);
    await sleep(1300);

    // Click 'いっしょに作る'
    await findAndClick(
      `[...document.querySelectorAll('button')].find(b => b.innerText.includes('いっしょに作る'))`,
      400
    );
    await waitUntil(`document.body.innerText.includes('この内容で組み立てる')`, 15000);
    mark('ui1_step2_loaded');
    await sleep(2600);

    // Smoothly scroll to show starter table + 3 plain operational checkboxes + theme picker
    await smoothScrollTo(420, 22, 850);
    await sleep(2400);
    await smoothScrollTo(840, 20, 750);
    await sleep(1200);

    // Click 'この内容で組み立てる'
    await findAndClick(
      `[...document.querySelectorAll('button')].find(b => b.innerText.includes('この内容で組み立てる'))`,
      500
    );
    await waitUntil(`document.body.innerText.includes('公開まえの安心チェック')`, 15000);

    // =========================================================================
    // UI BEAT 2: 6-Point Safety Check (RED -> 6/6 GREEN) + Ringi 承認 + Phone (~22s)
    // =========================================================================
    mark('ui2_safety_red');
    await smoothScrollTo(0, 12, 350);
    await sleep(3200);

    // Click 'まちばこに自動で直してもらう'
    await findAndClick(
      `[...document.querySelectorAll('button')].find(b => b.innerText.includes('自動で直してもらう'))`,
      500
    );
    await waitUntil(`document.body.innerText.includes('6つの安全項目をすべてクリアしました')`, 15000);
    mark('ui2_safety_green');
    await sleep(2200);

    // Peek at technical verification log (<details><summary>)
    await findAndClick(`document.querySelector('details.tech-disclosure summary')`, 2500);
    await findAndClick(`document.querySelector('details.tech-disclosure summary')`, 400);

    // Scroll cleanly to Paper Ringi & slam vermilion 承認!
    await smoothScrollTo(520, 20, 700);
    await sleep(1400);
    mark('ui2_ringi_slam');
    await findAndClick(
      `[...document.querySelectorAll('button')].find(b => b.innerText.includes('承認印を押して公開する'))`,
      400
    );
    await sleep(2000);
    await waitUntil(`document.body.innerText.includes('スマホ画面プレビュー') || document.body.innerText.includes('公開中')`, 15000);
    mark('ui2_step4_live');
    await smoothScrollTo(0, 14, 400);
    await sleep(3400);

    // =========================================================================
    // UI BEAT 3: Your Apps + Evacuation Roster Day-2 Wheelchair + Rollback (~22s)
    // =========================================================================
    mark('ui3_your_apps');
    await findAndClick(
      `[...document.querySelectorAll('nav button.nav-pill')].find(b => b.innerText.includes('あなたのアプリ'))`,
      1800
    );

    // Click '管理・変更' on 避難行動要支援者名簿
    await findAndClick(`(() => {
      const cards = [...document.querySelectorAll('article.town-app-card')];
      const evac = cards.find(c => c.innerText.includes('避難行動要支援者名簿'));
      return evac ? [...evac.querySelectorAll('button')].find(b => b.innerText.includes('管理・変更')) : null;
    })()`, 1200);
    await waitUntil(`document.body.innerText.includes('まちばこに改善を頼む')`, 10000);
    mark('ui3_evac_open');
    await sleep(1400);

    // Scroll to Day-2 prompt box & type Wheelchair Assistance request
    await smoothScrollTo(520, 20, 700);
    await typeText('.day2-row input.field-input', '車椅子介助が必要かどうかの項目を追加して', 65);
    await sleep(400);
    await findAndClick(
      `[...document.querySelectorAll('button')].find(b => b.innerText.includes('変更案を確認'))`,
      500
    );
    await waitUntil(`document.body.innerText.includes('承認して反映する')`, 12000);
    mark('ui3_shadow_plan');
    await sleep(2400);

    // Apply v2
    await findAndClick(
      `[...document.querySelectorAll('button')].find(b => b.innerText.includes('承認して反映する'))`,
      500
    );
    await waitUntil(`document.body.innerText.includes('ひとつ前')`, 12000);
    mark('ui3_v2_live');
    await sleep(2600);

    // 1-click non-destructive Rollback to v1
    await findAndClick(
      `[...document.querySelectorAll('button')].find(b => b.innerText.includes('ひとつ前'))`,
      2200
    );
    mark('ui3_rollback_done');
    await sleep(1400);

    // =========================================================================
    // UI BEAT 4: Footer GBrain Municipal Knowledge Modal (~7s; closer card adds ~4.5s)
    // =========================================================================
    mark('ui4_gbrain');
    await findAndClick(
      `[...document.querySelectorAll('footer button')].find(b => b.innerText.includes('GBrain'))`,
      2800
    );
    // Open one GBrain playbook briefly to show real wikilinks & Japanese regulatory grounding
    await findAndClick(`document.querySelector('.brain-list .brain-item')`, 2600);
    mark('ui4_end');
    await sleep(600);
  } finally {
    recording = false;
    await captureLoop;
    cdp.close();
    if (chromeProc) chromeProc.kill('SIGTERM');
  }

  const totalDur = Number(((Date.now() - recStart) / 1000).toFixed(3));
  beats.total_ui_s = totalDur;
  beats.captured_frames = captured.length;
  fs.writeFileSync(BEATS_JSON, JSON.stringify(beats, null, 2));
  console.log(`Captured ${captured.length} frames over ${totalDur}s -> resampling to exact 24fps 1280x720 MP4...`);

  // Resample timestamped frames to exact CFR 24fps using a lightweight concat demuxer file
  const concatTxt = path.join(tmpDir, 'frames.txt');
  const lines = [];
  for (let i = 0; i < captured.length; i++) {
    const dt = i + 1 < captured.length ? Math.max(0.015, captured[i + 1].t - captured[i].t) : 0.08;
    lines.push(`file '${captured[i].file}'`);
    lines.push(`duration ${dt.toFixed(4)}`);
  }
  if (captured.length) lines.push(`file '${captured[captured.length - 1].file}'`);
  fs.writeFileSync(concatTxt, lines.join('\n') + '\n');

  execFileSync(
    FFMPEG,
    [
      '-y',
      '-f', 'concat', '-safe', '0', '-i', concatTxt,
      '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo:d=${totalDur}`,
      '-vf', 'fps=24,scale=1280:720:flags=lanczos,format=yuv420p',
      '-c:v', 'libx264', '-crf', '16', '-preset', 'medium',
      '-c:a', 'aac', '-b:a', '128k', '-shortest',
      OUT_MP4,
    ],
    { stdio: 'pipe' }
  );

  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log(`Encoded live UI capture: ${OUT_MP4} (${totalDur}s)`);
}

run().catch((err) => {
  console.error(err);
  if (chromeProc) chromeProc.kill('SIGTERM');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  process.exit(1);
});
