import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_TOWN_PRESET, TOWN_PRESETS, getTownPresetBySlug, buildGoogleMapsUrl } from './town-presets.mjs';

/**
 * Local Town Hall Directory & Auth Database (`data/town.sqlite`).
 * 100% local on the town hall's computer (Mac, Windows, or Linux).
 * Default Municipality: ニセコ町 (Niseko Town, Hokkaido, JIS 01395-1 — Demo Sandbox).
 * Stores:
 *   - town_profile   (real municipality metadata, JIS code, Maps URL, local photos, offline map)
 *   - departments    (municipal divisions)
 *   - staff_accounts (real employees with SHA-256 PIN hashes & roles: manager | clerk)
 *   - sessions       (HttpOnly local session tokens for real Login / Logout)
 */

const DATA_DIR = path.resolve(process.cwd(), 'data');
const TOWN_DB_PATH = path.join(DATA_DIR, 'town.sqlite');

export function hashStaffPin(pin) {
  return crypto.createHash('sha256').update(`machibox_pin_v1:${String(pin ?? '')}`).digest('hex');
}

function ensureTownProfileColumns(db) {
  const existing = new Set(db.prepare('PRAGMA table_info(town_profile)').all().map((c) => c.name));
  const additions = [
    ["municipality_code", "TEXT NOT NULL DEFAULT '01395-1'"],
    ["official_url", "TEXT NOT NULL DEFAULT 'https://www.town.niseko.lg.jp/'"],
    ["lat", "REAL NOT NULL DEFAULT 42.805"],
    ["lng", "REAL NOT NULL DEFAULT 140.68792"],
    ["maps_url", "TEXT NOT NULL DEFAULT 'https://www.google.com/maps/search/?api=1&query=42.8050,140.68792'"],
    ["hero_photo_url", "TEXT NOT NULL DEFAULT '/town/niseko-yotei.jpg'"],
    ["hall_photo_url", "TEXT NOT NULL DEFAULT '/town/niseko-hall.jpg'"],
    ["landmark_photo_url", "TEXT NOT NULL DEFAULT '/town/niseko-station.jpg'"],
    ["map_image_url", "TEXT NOT NULL DEFAULT '/town/niseko-map.png'"],
    ["photo_credit", "TEXT NOT NULL DEFAULT 'Photos: Wikimedia Commons (Public Domain / CC BY-SA 4.0) · Map: © OpenStreetMap contributors'"],
    ["is_demo_sandbox", "INTEGER NOT NULL DEFAULT 1"],
  ];
  for (const [col, def] of additions) {
    if (!existing.has(col)) {
      db.exec(`ALTER TABLE town_profile ADD COLUMN ${col} ${def}`);
    }
  }
}

function openTownDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(TOWN_DB_PATH);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS town_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      slug TEXT NOT NULL,
      name_ja TEXT NOT NULL,
      name_en TEXT NOT NULL,
      prefecture_ja TEXT NOT NULL,
      prefecture_en TEXT NOT NULL,
      municipality_code TEXT NOT NULL DEFAULT '01395-1',
      population INTEGER NOT NULL DEFAULT 5061,
      mayor_ja TEXT NOT NULL DEFAULT '',
      mayor_en TEXT NOT NULL DEFAULT '',
      address_ja TEXT NOT NULL DEFAULT '',
      address_en TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      domain TEXT NOT NULL DEFAULT '',
      official_url TEXT NOT NULL DEFAULT '',
      lat REAL NOT NULL DEFAULT 42.805,
      lng REAL NOT NULL DEFAULT 140.68792,
      maps_url TEXT NOT NULL DEFAULT '',
      slogan_ja TEXT NOT NULL DEFAULT '',
      slogan_en TEXT NOT NULL DEFAULT '',
      crest_url TEXT NOT NULL DEFAULT '/mascots/sakuragawa-crest.png',
      hero_photo_url TEXT NOT NULL DEFAULT '/town/niseko-yotei.jpg',
      hall_photo_url TEXT NOT NULL DEFAULT '/town/niseko-hall.jpg',
      landmark_photo_url TEXT NOT NULL DEFAULT '/town/niseko-station.jpg',
      map_image_url TEXT NOT NULL DEFAULT '/town/niseko-map.png',
      photo_credit TEXT NOT NULL DEFAULT '',
      is_demo_sandbox INTEGER NOT NULL DEFAULT 1,
      setup_completed INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      slug TEXT PRIMARY KEY,
      name_ja TEXT NOT NULL,
      name_en TEXT NOT NULL,
      floor_ja TEXT NOT NULL DEFAULT '',
      extension TEXT NOT NULL DEFAULT '',
      description_ja TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS staff_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name_ja TEXT NOT NULL,
      name_en TEXT NOT NULL,
      title_ja TEXT NOT NULL DEFAULT '担当',
      title_en TEXT NOT NULL DEFAULT 'Staff',
      department_slug TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('manager', 'clerk')),
      pin_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      staff_id INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      expires_at INTEGER NOT NULL,
      FOREIGN KEY (staff_id) REFERENCES staff_accounts(id) ON DELETE CASCADE
    );
  `);
  ensureTownProfileColumns(db);
  return db;
}

export function ensureTownDbSeeded() {
  const db = openTownDb();
  try {
    const existingTown = db.prepare('SELECT id FROM town_profile WHERE id = 1').get();
    if (!existingTown) {
      const p = DEFAULT_TOWN_PRESET;
      db.prepare(`
        INSERT INTO town_profile (
          id, slug, name_ja, name_en, prefecture_ja, prefecture_en, municipality_code,
          population, mayor_ja, mayor_en, address_ja, address_en,
          phone, domain, official_url, lat, lng, maps_url,
          slogan_ja, slogan_en, crest_url,
          hero_photo_url, hall_photo_url, landmark_photo_url, map_image_url, photo_credit,
          is_demo_sandbox, setup_completed
        ) VALUES (
          1, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, 1
        )
      `).run(
        p.slug, p.nameJa, p.nameEn, p.prefectureJa, p.prefectureEn, p.municipalityCode,
        p.population, p.mayorJa, p.mayorEn, p.addressJa, p.addressEn,
        p.phone, p.domain, p.officialUrl, p.lat, p.lng, p.mapsUrl,
        p.sloganJa, p.sloganEn, p.crestUrl,
        p.heroPhotoUrl, p.hallPhotoUrl, p.landmarkPhotoUrl, p.mapImageUrl, p.photoCredit,
        p.isDemoSandbox ? 1 : 0
      );
    }

    const deptCount = db.prepare('SELECT COUNT(*) AS c FROM departments').get().c;
    if (deptCount === 0) {
      const insertDept = db.prepare(`
        INSERT INTO departments (slug, name_ja, name_en, floor_ja, extension, description_ja, description_en)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const depts = [
        ['bousai-fukushi', '防災・町民生活課', 'Disaster & Resident Welfare', '本庁舎 1階', '内線 110', '避難支援・高齢者見守り・防災無線を担当', 'Evacuation rosters, elder care & emergency preparedness'],
        ['kensetsu-kanri', '建設・除雪管理課', 'Public Works & Snow Control', '本庁舎 2階', '内線 210', '町道・街灯・冬期除雪パトロールの維持管理', 'Town roads, streetlights & winter snowplow patrol'],
        ['soumu-kanzai', '総務・企画環境課', 'General Affairs & Planning', '本庁舎 2階', '内線 201', '町民センター・公用車・住民自治DX推進', 'Community center, town fleet & local DX'],
        ['toshi-ryokka', '商工観光・公園緑化課', 'Tourism, Parks & Greenery', '本庁舎 1階', '内線 305', '公園・駅前花壇の水やり・地域景観と鳥獣対策', 'Parks, station flowerbeds, scenery & wildlife safety'],
      ];
      for (const d of depts) insertDept.run(...d);
    }

    const staffCount = db.prepare('SELECT COUNT(*) AS c FROM staff_accounts').get().c;
    if (staffCount === 0) {
      const insertStaff = db.prepare(`
        INSERT INTO staff_accounts (email, name_ja, name_en, title_ja, title_en, department_slug, role, pin_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const staff = [
        ['sato@niseko.machibox.jp', '佐藤 健一', 'Kenichi Sato', '課長', 'Division Manager', 'bousai-fukushi', 'manager', hashStaffPin(process.env.MANAGER_PIN || '8888')],
        ['takahashi@niseko.machibox.jp', '高橋 美穂', 'Miho Takahashi', '係長', 'Chief Clerk', 'bousai-fukushi', 'clerk', hashStaffPin('2026')],
        ['suzuki@niseko.machibox.jp', '鈴木 大輔', 'Daisuke Suzuki', '主査', 'Field Lead', 'kensetsu-kanri', 'clerk', hashStaffPin('2031')],
        ['watanabe@niseko.machibox.jp', '渡辺 久美', 'Kumi Watanabe', '課長', 'Division Manager', 'soumu-kanzai', 'manager', hashStaffPin('8420')],
        ['aoki@niseko.machibox.jp', '青木 良子', 'Ryoko Aoki', '担当', 'Parks Officer', 'toshi-ryokka', 'clerk', hashStaffPin('2045')],
        ['yamamoto@niseko.machibox.jp', '山本 誠', 'Makoto Yamamoto', '担当', 'Town Clerk', 'soumu-kanzai', 'clerk', hashStaffPin('2059')],
      ];
      for (const s of staff) insertStaff.run(...s);
    }
  } finally {
    db.close();
  }
}

function mapTownRow(r) {
  if (!r) return null;
  const preset = getTownPresetBySlug(r.slug) || DEFAULT_TOWN_PRESET;
  const lat = Number(r.lat ?? preset.lat);
  const lng = Number(r.lng ?? preset.lng);
  return {
    slug: r.slug,
    nameJa: r.name_ja,
    nameEn: r.name_en,
    prefectureJa: r.prefecture_ja,
    prefectureEn: r.prefecture_en,
    municipalityCode: r.municipality_code || preset.municipalityCode || '',
    population: Number(r.population || 0),
    mayorJa: r.mayor_ja,
    mayorEn: r.mayor_en,
    addressJa: r.address_ja,
    addressEn: r.address_en,
    phone: r.phone,
    domain: r.domain,
    officialUrl: r.official_url || preset.officialUrl || '',
    lat,
    lng,
    mapsUrl: r.maps_url || buildGoogleMapsUrl({ lat, lng, query: r.address_ja }),
    sloganJa: r.slogan_ja,
    sloganEn: r.slogan_en,
    crestUrl: r.crest_url || '/mascots/sakuragawa-crest.png',
    heroPhotoUrl: r.hero_photo_url || preset.heroPhotoUrl,
    hallPhotoUrl: r.hall_photo_url || preset.hallPhotoUrl,
    landmarkPhotoUrl: r.landmark_photo_url || preset.landmarkPhotoUrl,
    mapImageUrl: r.map_image_url || preset.mapImageUrl,
    photoCredit: r.photo_credit || preset.photoCredit,
    isDemoSandbox: Boolean(r.is_demo_sandbox ?? 1),
    districts: preset.districts || [],
    setupCompleted: Boolean(r.setup_completed),
    updatedAt: r.updated_at,
  };
}

function mapStaffRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    email: r.email,
    nameJa: r.name_ja,
    nameEn: r.name_en,
    titleJa: r.title_ja,
    titleEn: r.title_en,
    departmentSlug: r.department_slug,
    departmentJa: r.dept_name_ja || '',
    departmentEn: r.dept_name_en || '',
    role: r.role,
    active: Boolean(r.active),
    createdAt: r.created_at,
  };
}

export function getTownProfile() {
  ensureTownDbSeeded();
  const db = openTownDb();
  try {
    const row = db.prepare('SELECT * FROM town_profile WHERE id = 1').get();
    return mapTownRow(row);
  } finally {
    db.close();
  }
}

export function getTownDirectory() {
  ensureTownDbSeeded();
  const db = openTownDb();
  try {
    const town = mapTownRow(db.prepare('SELECT * FROM town_profile WHERE id = 1').get());
    const departments = db.prepare('SELECT * FROM departments ORDER BY slug').all().map((d) => ({
      slug: d.slug,
      nameJa: d.name_ja,
      nameEn: d.name_en,
      floorJa: d.floor_ja,
      extension: d.extension,
      descriptionJa: d.description_ja,
      descriptionEn: d.description_en,
    }));
    const staff = db
      .prepare(`
        SELECT s.*, d.name_ja AS dept_name_ja, d.name_en AS dept_name_en
        FROM staff_accounts s
        LEFT JOIN departments d ON d.slug = s.department_slug
        WHERE s.active = 1
        ORDER BY CASE WHEN s.role = 'manager' THEN 0 ELSE 1 END, s.id ASC
      `)
      .all()
      .map(mapStaffRow);
    return { town, departments, staff, presets: TOWN_PRESETS };
  } finally {
    db.close();
  }
}

function safeLocalAsset(url, fallback) {
  const s = String(url || '').trim();
  if (/^\/(town|mascots|app-icons)\/[a-zA-Z0-9._-]+$/.test(s)) return s;
  return fallback;
}

function safeHttpUrl(url, fallback = '') {
  const s = String(url || '').trim().slice(0, 300);
  if (/^https?:\/\//i.test(s)) return s;
  return fallback;
}

export function updateTownProfile(patch = {}) {
  ensureTownDbSeeded();
  const current = getTownProfile();
  const lat = Number.isFinite(Number(patch.lat)) ? Number(patch.lat) : current.lat;
  const lng = Number.isFinite(Number(patch.lng)) ? Number(patch.lng) : current.lng;
  const next = {
    slug: String(patch.slug || current.slug).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 32) || current.slug,
    nameJa: String(patch.nameJa ?? current.nameJa).trim().slice(0, 40) || current.nameJa,
    nameEn: String(patch.nameEn ?? current.nameEn).trim().slice(0, 60) || current.nameEn,
    prefectureJa: String(patch.prefectureJa ?? current.prefectureJa).trim().slice(0, 24),
    prefectureEn: String(patch.prefectureEn ?? current.prefectureEn).trim().slice(0, 40),
    municipalityCode: String(patch.municipalityCode ?? current.municipalityCode).trim().slice(0, 16),
    population: Math.max(0, Number(patch.population ?? current.population) || 0),
    mayorJa: String(patch.mayorJa ?? current.mayorJa).trim().slice(0, 40),
    mayorEn: String(patch.mayorEn ?? current.mayorEn).trim().slice(0, 60),
    addressJa: String(patch.addressJa ?? current.addressJa).trim().slice(0, 120),
    addressEn: String(patch.addressEn ?? current.addressEn).trim().slice(0, 140),
    phone: String(patch.phone ?? current.phone).trim().slice(0, 32),
    domain: String(patch.domain ?? current.domain).trim().slice(0, 80),
    officialUrl: safeHttpUrl(patch.officialUrl ?? current.officialUrl, current.officialUrl),
    lat,
    lng,
    mapsUrl: safeHttpUrl(patch.mapsUrl, '') || buildGoogleMapsUrl({ lat, lng, query: patch.addressJa ?? current.addressJa }),
    sloganJa: String(patch.sloganJa ?? current.sloganJa).trim().slice(0, 100),
    sloganEn: String(patch.sloganEn ?? current.sloganEn).trim().slice(0, 120),
    crestUrl: safeLocalAsset(patch.crestUrl ?? current.crestUrl, '/mascots/sakuragawa-crest.png'),
    heroPhotoUrl: safeLocalAsset(patch.heroPhotoUrl ?? current.heroPhotoUrl, current.heroPhotoUrl),
    hallPhotoUrl: safeLocalAsset(patch.hallPhotoUrl ?? current.hallPhotoUrl, current.hallPhotoUrl),
    landmarkPhotoUrl: safeLocalAsset(patch.landmarkPhotoUrl ?? current.landmarkPhotoUrl, current.landmarkPhotoUrl),
    mapImageUrl: safeLocalAsset(patch.mapImageUrl ?? current.mapImageUrl, current.mapImageUrl),
    photoCredit: String(patch.photoCredit ?? current.photoCredit).trim().slice(0, 160),
    isDemoSandbox: patch.isDemoSandbox !== undefined ? (patch.isDemoSandbox ? 1 : 0) : (current.isDemoSandbox ? 1 : 0),
  };
  const db = openTownDb();
  try {
    db.prepare(`
      UPDATE town_profile
      SET slug = ?, name_ja = ?, name_en = ?, prefecture_ja = ?, prefecture_en = ?, municipality_code = ?,
          population = ?, mayor_ja = ?, mayor_en = ?, address_ja = ?, address_en = ?,
          phone = ?, domain = ?, official_url = ?, lat = ?, lng = ?, maps_url = ?,
          slogan_ja = ?, slogan_en = ?, crest_url = ?,
          hero_photo_url = ?, hall_photo_url = ?, landmark_photo_url = ?, map_image_url = ?, photo_credit = ?,
          is_demo_sandbox = ?, setup_completed = 1, updated_at = datetime('now')
      WHERE id = 1
    `).run(
      next.slug, next.nameJa, next.nameEn, next.prefectureJa, next.prefectureEn, next.municipalityCode,
      next.population, next.mayorJa, next.mayorEn, next.addressJa, next.addressEn,
      next.phone, next.domain, next.officialUrl, next.lat, next.lng, next.mapsUrl,
      next.sloganJa, next.sloganEn, next.crestUrl,
      next.heroPhotoUrl, next.hallPhotoUrl, next.landmarkPhotoUrl, next.mapImageUrl, next.photoCredit,
      next.isDemoSandbox
    );
    return getTownProfile();
  } finally {
    db.close();
  }
}

export function applyTownPreset(presetSlug) {
  const preset = getTownPresetBySlug(presetSlug);
  if (!preset) throw new Error(`Unknown municipality preset: ${presetSlug}`);
  return updateTownProfile(preset);
}

/**
 * Live local hardware & SQLite storage readout — proves MachiBox runs locally on this computer.
 */
export function getLocalMachineTelemetry() {
  let totalBytes = 0;
  let sqliteFileCount = 0;
  let latestMtime = 0;

  function scanDir(dir) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        scanDir(full);
      } else if (ent.isFile()) {
        try {
          const st = fs.statSync(full);
          if (ent.name.endsWith('.sqlite') || ent.name.endsWith('.sqlite-wal')) {
            totalBytes += st.size;
            if (ent.name.endsWith('.sqlite')) sqliteFileCount++;
            if (st.mtimeMs > latestMtime) latestMtime = st.mtimeMs;
          }
        } catch {}
      }
    }
  }
  scanDir(DATA_DIR);

  const platformMap = { darwin: 'macOS', linux: 'Linux', win32: 'Windows' };
  const osLabel = `${platformMap[process.platform] || process.platform} (${os.arch()})`;
  return {
    osLabel,
    hostname: os.hostname().replace(/\.local$/, ''),
    nodeVersion: process.versions.node,
    sqliteFileCount,
    sqliteSizeKb: Math.max(1, Math.round(totalBytes / 1024)),
    lastDbWriteAt: latestMtime ? new Date(latestMtime).toISOString() : null,
    dataDirRelative: 'data/',
  };
}

export function addStaffMember({ email, nameJa, nameEn = '', titleJa = '担当', titleEn = 'Staff', departmentSlug = 'soumu-kanzai', role = 'clerk', pin }) {
  ensureTownDbSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(nameJa || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Valid staff email is required');
  if (!cleanName) throw new Error('Staff name is required');
  const cleanRole = role === 'manager' ? 'manager' : 'clerk';
  const cleanPin = String(pin ?? '').trim();
  if (cleanPin.length < 4) throw new Error('PIN must be at least 4 characters (4桁以上のPINを設定してください)');

  const db = openTownDb();
  try {
    const info = db
      .prepare(`
        INSERT INTO staff_accounts (email, name_ja, name_en, title_ja, title_en, department_slug, role, pin_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        cleanEmail,
        cleanName.slice(0, 40),
        (String(nameEn || cleanName).trim()).slice(0, 60),
        String(titleJa || (cleanRole === 'manager' ? '課長' : '担当')).slice(0, 24),
        String(titleEn || (cleanRole === 'manager' ? 'Manager' : 'Staff')).slice(0, 40),
        String(departmentSlug || 'soumu-kanzai'),
        cleanRole,
        hashStaffPin(cleanPin)
      );
    const created = db
      .prepare(`
        SELECT s.*, d.name_ja AS dept_name_ja, d.name_en AS dept_name_en
        FROM staff_accounts s
        LEFT JOIN departments d ON d.slug = s.department_slug
        WHERE s.id = ?
      `)
      .get(info.lastInsertRowid);
    return mapStaffRow(created);
  } finally {
    db.close();
  }
}

export function deactivateStaffMember(id) {
  ensureTownDbSeeded();
  const db = openTownDb();
  try {
    const managers = db.prepare("SELECT COUNT(*) AS c FROM staff_accounts WHERE role = 'manager' AND active = 1").get().c;
    const target = db.prepare('SELECT id, role FROM staff_accounts WHERE id = ?').get(Number(id));
    if (!target) throw new Error('Staff member not found');
    if (target.role === 'manager' && managers <= 1) {
      throw new Error('At least one active Manager account is required');
    }
    db.prepare('UPDATE staff_accounts SET active = 0 WHERE id = ?').run(Number(id));
    db.prepare('DELETE FROM sessions WHERE staff_id = ?').run(Number(id));
    return { ok: true };
  } finally {
    db.close();
  }
}

export function authenticateStaff(email, pin) {
  ensureTownDbSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const candidateHash = hashStaffPin(pin);
  const db = openTownDb();
  try {
    const row = db
      .prepare(`
        SELECT s.*, d.name_ja AS dept_name_ja, d.name_en AS dept_name_en
        FROM staff_accounts s
        LEFT JOIN departments d ON d.slug = s.department_slug
        WHERE lower(s.email) = ? AND s.active = 1
      `)
      .get(cleanEmail);
    if (!row) return null;
    const a = Buffer.from(candidateHash);
    const b = Buffer.from(row.pin_hash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    // Issue fresh 7-day local session token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    db.prepare('INSERT INTO sessions (token, staff_id, expires_at) VALUES (?, ?, ?)').run(token, row.id, expiresAt);
    return { token, user: mapStaffRow(row) };
  } finally {
    db.close();
  }
}

export function verifyAnyManagerPin(pin) {
  ensureTownDbSeeded();
  const candidateHash = hashStaffPin(pin);
  const db = openTownDb();
  try {
    const managers = db
      .prepare(`
        SELECT s.*, d.name_ja AS dept_name_ja, d.name_en AS dept_name_en
        FROM staff_accounts s
        LEFT JOIN departments d ON d.slug = s.department_slug
        WHERE s.role = 'manager' AND s.active = 1
      `)
      .all();
    const a = Buffer.from(candidateHash);
    for (const m of managers) {
      const b = Buffer.from(m.pin_hash);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return mapStaffRow(m);
      }
    }
    return null;
  } finally {
    db.close();
  }
}

export function getSessionUser(token) {
  if (!token) return null;
  ensureTownDbSeeded();
  const db = openTownDb();
  try {
    const row = db
      .prepare(`
        SELECT s.*, d.name_ja AS dept_name_ja, d.name_en AS dept_name_en, sess.expires_at
        FROM sessions sess
        JOIN staff_accounts s ON s.id = sess.staff_id
        LEFT JOIN departments d ON d.slug = s.department_slug
        WHERE sess.token = ? AND s.active = 1
      `)
      .get(String(token));
    if (!row) return null;
    if (Date.now() > Number(row.expires_at)) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(String(token));
      return null;
    }
    return mapStaffRow(row);
  } finally {
    db.close();
  }
}

export function destroySession(token) {
  if (!token) return;
  ensureTownDbSeeded();
  const db = openTownDb();
  try {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(String(token));
  } finally {
    db.close();
  }
}
