import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

/**
 * Local Town Hall Directory & Auth Database (`data/town.sqlite`).
 * 100% local on the town hall's computer (Mac, Windows, or Linux).
 * Stores:
 *   - town_profile   (editable town metadata, crest, domain, hardware-neutral setup)
 *   - departments    (municipal divisions)
 *   - staff_accounts (real employees with SHA-256 PIN hashes & roles: manager | clerk)
 *   - sessions       (HttpOnly local session tokens for real Login / Logout)
 */

const DATA_DIR = path.resolve(process.cwd(), 'data');
const TOWN_DB_PATH = path.join(DATA_DIR, 'town.sqlite');

export function hashStaffPin(pin) {
  return crypto.createHash('sha256').update(`machibox_pin_v1:${String(pin ?? '')}`).digest('hex');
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
      population INTEGER NOT NULL DEFAULT 8420,
      mayor_ja TEXT NOT NULL DEFAULT '',
      mayor_en TEXT NOT NULL DEFAULT '',
      address_ja TEXT NOT NULL DEFAULT '',
      address_en TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      domain TEXT NOT NULL DEFAULT '',
      slogan_ja TEXT NOT NULL DEFAULT '',
      slogan_en TEXT NOT NULL DEFAULT '',
      crest_url TEXT NOT NULL DEFAULT '/mascots/sakuragawa-crest.png',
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
  return db;
}

export function ensureTownDbSeeded() {
  const db = openTownDb();
  try {
    const existingTown = db.prepare('SELECT id FROM town_profile WHERE id = 1').get();
    if (!existingTown) {
      db.prepare(`
        INSERT INTO town_profile (
          id, slug, name_ja, name_en, prefecture_ja, prefecture_en,
          population, mayor_ja, mayor_en, address_ja, address_en,
          phone, domain, slogan_ja, slogan_en, crest_url, setup_completed
        ) VALUES (
          1, 'sakuragawa', '桜川町', 'Sakuragawa Town', '長野県', 'Nagano Pref.',
          8420, '小林 誠一', 'Seiichi Kobayashi',
          '〒390-0002 長野県桜川町中央1-1-1（桜川町役場）',
          '1-1-1 Chuo, Sakuragawa Town, Nagano 390-0002',
          '0263-55-0100', 'sakuragawa.machibox.jp',
          '川と桜が寄り添う、静かな暮らし',
          'A quiet riverside town of 8,420 residents',
          '/mascots/sakuragawa-crest.png', 1
        )
      `).run();
    }

    const deptCount = db.prepare('SELECT COUNT(*) AS c FROM departments').get().c;
    if (deptCount === 0) {
      const insertDept = db.prepare(`
        INSERT INTO departments (slug, name_ja, name_en, floor_ja, extension, description_ja, description_en)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const depts = [
        ['bousai-fukushi', '防災福祉課', 'Disaster & Welfare', '本庁舎 1階', '内線 110', '避難支援・高齢者見守り・防災訓練を担当', 'Evacuation rosters, elder care & emergency drills'],
        ['kensetsu-kanri', '建設管理課', 'Public Works', '本庁舎 2階', '内線 210', '町道・街灯・除雪パトロールの維持管理', 'Roads, streetlights & winter snow patrol'],
        ['soumu-kanzai', '総務管財課', 'General Affairs', '本庁舎 2階', '内線 201', '公民館・公用車・庁内業務システム管理', 'Community halls, town vehicles & administration'],
        ['toshi-ryokka', '都市緑化・公園課', 'Parks & Greenery', '分館 1階', '内線 305', '公園・桜並木・花壇の水やりと地域緑化', 'Parks, sakura avenues & neighborhood greenery'],
      ];
      for (const d of depts) insertDept.run(...d);
    }

    const staffCount = db.prepare('SELECT COUNT(*) AS c FROM staff_accounts').get().c;
    if (staffCount === 0) {
      const insertStaff = db.prepare(`
        INSERT INTO staff_accounts (email, name_ja, name_en, title_ja, title_en, department_slug, role, pin_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const mgrHash = hashStaffPin(process.env.MANAGER_PIN || '8888');
      const clkHash = hashStaffPin('2026');
      const staff = [
        ['sato@sakuragawa.machibox.jp', '佐藤 健一', 'Kenichi Sato', '課長', 'Division Manager', 'bousai-fukushi', 'manager', mgrHash],
        ['takahashi@sakuragawa.machibox.jp', '高橋 美穂', 'Miho Takahashi', '係長', 'Chief Clerk', 'bousai-fukushi', 'clerk', clkHash],
        ['suzuki@sakuragawa.machibox.jp', '鈴木 大輔', 'Daisuke Suzuki', '主査', 'Field Lead', 'kensetsu-kanri', 'clerk', clkHash],
        ['watanabe@sakuragawa.machibox.jp', '渡辺 久美', 'Kumi Watanabe', '課長', 'Division Manager', 'soumu-kanzai', 'manager', mgrHash],
        ['aoki@sakuragawa.machibox.jp', '青木 良子', 'Ryoko Aoki', '担当', 'Parks Officer', 'toshi-ryokka', 'clerk', clkHash],
        ['yamamoto@sakuragawa.machibox.jp', '山本 誠', 'Makoto Yamamoto', '担当', 'Town Clerk', 'soumu-kanzai', 'clerk', clkHash],
      ];
      for (const s of staff) insertStaff.run(...s);
    }
  } finally {
    db.close();
  }
}

function mapTownRow(r) {
  if (!r) return null;
  return {
    slug: r.slug,
    nameJa: r.name_ja,
    nameEn: r.name_en,
    prefectureJa: r.prefecture_ja,
    prefectureEn: r.prefecture_en,
    population: Number(r.population || 0),
    mayorJa: r.mayor_ja,
    mayorEn: r.mayor_en,
    addressJa: r.address_ja,
    addressEn: r.address_en,
    phone: r.phone,
    domain: r.domain,
    sloganJa: r.slogan_ja,
    sloganEn: r.slogan_en,
    crestUrl: r.crest_url || '/mascots/sakuragawa-crest.png',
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
    return { town, departments, staff };
  } finally {
    db.close();
  }
}

export function updateTownProfile(patch = {}) {
  ensureTownDbSeeded();
  const current = getTownProfile();
  const next = {
    slug: String(patch.slug || current.slug).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 32) || current.slug,
    nameJa: String(patch.nameJa ?? current.nameJa).trim().slice(0, 40) || current.nameJa,
    nameEn: String(patch.nameEn ?? current.nameEn).trim().slice(0, 60) || current.nameEn,
    prefectureJa: String(patch.prefectureJa ?? current.prefectureJa).trim().slice(0, 24),
    prefectureEn: String(patch.prefectureEn ?? current.prefectureEn).trim().slice(0, 40),
    population: Math.max(0, Number(patch.population ?? current.population) || 0),
    mayorJa: String(patch.mayorJa ?? current.mayorJa).trim().slice(0, 40),
    mayorEn: String(patch.mayorEn ?? current.mayorEn).trim().slice(0, 60),
    addressJa: String(patch.addressJa ?? current.addressJa).trim().slice(0, 120),
    addressEn: String(patch.addressEn ?? current.addressEn).trim().slice(0, 140),
    phone: String(patch.phone ?? current.phone).trim().slice(0, 32),
    domain: String(patch.domain ?? current.domain).trim().slice(0, 80),
    sloganJa: String(patch.sloganJa ?? current.sloganJa).trim().slice(0, 100),
    sloganEn: String(patch.sloganEn ?? current.sloganEn).trim().slice(0, 120),
    crestUrl: String(patch.crestUrl ?? current.crestUrl).trim().slice(0, 200) || '/mascots/sakuragawa-crest.png',
  };
  const db = openTownDb();
  try {
    db.prepare(`
      UPDATE town_profile
      SET slug = ?, name_ja = ?, name_en = ?, prefecture_ja = ?, prefecture_en = ?,
          population = ?, mayor_ja = ?, mayor_en = ?, address_ja = ?, address_en = ?,
          phone = ?, domain = ?, slogan_ja = ?, slogan_en = ?, crest_url = ?,
          setup_completed = 1, updated_at = datetime('now')
      WHERE id = 1
    `).run(
      next.slug, next.nameJa, next.nameEn, next.prefectureJa, next.prefectureEn,
      next.population, next.mayorJa, next.mayorEn, next.addressJa, next.addressEn,
      next.phone, next.domain, next.sloganJa, next.sloganEn, next.crestUrl
    );
    return getTownProfile();
  } finally {
    db.close();
  }
}

export function addStaffMember({ email, nameJa, nameEn = '', titleJa = '担当', titleEn = 'Staff', departmentSlug = 'soumu-kanzai', role = 'clerk', pin = '2026' }) {
  ensureTownDbSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(nameJa || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Valid staff email is required');
  if (!cleanName) throw new Error('Staff name is required');
  const cleanRole = role === 'manager' ? 'manager' : 'clerk';
  const cleanPin = String(pin || '2026').trim();
  if (cleanPin.length < 4) throw new Error('PIN must be at least 4 characters');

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
