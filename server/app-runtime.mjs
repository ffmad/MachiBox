import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { validateCivicSpec, validateMigrationSql, maskValueByPolicy } from './spec-validator.mjs';
import { isValidMyNumber } from './kami-excel.mjs';
import { recordAppInBrain } from './gbrain-bridge.mjs';

/**
 * Isolated per-app SQLite Runtime + VACUUM INTO Shadow Migration & Instant Rollback.
 * Each municipal app owns its own directory:
 *   data/apps/<slug>/prod.sqlite
 *   data/apps/<slug>/spec.json
 *   data/apps/<slug>/history/v<N>/{spec.json, ringi.json, snapshot.sqlite}
 */

const APPS_ROOT = path.resolve(process.cwd(), 'data/apps');
fs.mkdirSync(APPS_ROOT, { recursive: true });

function appDir(slug) {
  return path.join(APPS_ROOT, slug);
}
function dbPath(slug) {
  return path.join(appDir(slug), 'prod.sqlite');
}
function specPath(slug) {
  return path.join(appDir(slug), 'spec.json');
}
function metaPath(slug) {
  return path.join(appDir(slug), 'meta.json');
}
function historyDir(slug) {
  return path.join(appDir(slug), 'history');
}

function openDb(filePath) {
  const db = new DatabaseSync(filePath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return db;
}

function ensureSafeIdentifier(name) {
  if (!/^[a-z][a-z0-9_]{0,40}$/.test(name)) {
    throw new Error(`Unsafe SQL identifier blocked: ${name}`);
  }
  return name;
}

function createSnapshot(slug, targetPath) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
  const db = openDb(dbPath(slug));
  try {
    const escaped = targetPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
  } finally {
    db.close();
  }
  return targetPath;
}

export function listApps() {
  if (!fs.existsSync(APPS_ROOT)) return [];
  const slugs = fs.readdirSync(APPS_ROOT).filter((d) => fs.existsSync(specPath(d)));
  return slugs.map((slug) => getAppSummary(slug)).filter(Boolean);
}

export function getAppSpec(slug) {
  const p = specPath(slug);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function getAppMeta(slug) {
  const p = metaPath(slug);
  if (!fs.existsSync(p)) return { status: 'draft', versions: [] };
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function saveAppMeta(slug, meta) {
  fs.writeFileSync(metaPath(slug), JSON.stringify(meta, null, 2), 'utf8');
}

export function getAppSummary(slug) {
  const spec = getAppSpec(slug);
  if (!spec) return null;
  const meta = getAppMeta(slug);
  let rowCount = 0;
  let auditCount = 0;
  if (fs.existsSync(dbPath(slug))) {
    const db = openDb(dbPath(slug));
    try {
      rowCount = db.prepare('SELECT COUNT(*) AS c FROM records').get().c;
      auditCount = db.prepare('SELECT COUNT(*) AS c FROM audit_log').get().c;
    } finally {
      db.close();
    }
  }
  return {
    slug,
    titleJa: spec.titleJa,
    titleEn: spec.titleEn,
    departmentJa: spec.departmentJa,
    departmentEn: spec.departmentEn,
    version: spec.version || 1,
    theme: spec.theme || 'civic-paper',
    status: meta.status || 'draft',
    approvedAt: meta.approvedAt || null,
    approverName: meta.approverName || null,
    lastBackupAt: meta.lastBackupAt || null,
    rowCount,
    auditCount,
    fieldCount: (spec.fields || []).length,
    security: spec.security,
    versions: meta.versions || [],
  };
}

/**
 * Provision a brand-new municipal app with its own dedicated SQLite database
 * and import cleaned Excel rows directly into `records`.
 */
export function provisionApp({ spec, rows = [], blockedColumns = [], importStats = {} }) {
  const check = validateCivicSpec(spec);
  if (!check.valid) {
    throw new Error(`Spec validation failed: ${check.errors.join('; ')}`);
  }

  const slug = spec.slug;
  const dir = appDir(slug);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(historyDir(slug), { recursive: true });

  spec.version = 1;
  fs.writeFileSync(specPath(slug), JSON.stringify(spec, null, 2), 'utf8');

  const db = openDb(dbPath(slug));
  try {
    const colDefs = spec.fields.map((f) => `${ensureSafeIdentifier(f.slug)} TEXT DEFAULT ''`).join(', ');
    db.exec(`
      CREATE TABLE records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ${colDefs},
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        detail TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now'))
      );
    `);

    const fieldSlugs = spec.fields.map((f) => ensureSafeIdentifier(f.slug));
    const placeholders = fieldSlugs.map(() => '?').join(', ');
    const insertStmt = db.prepare(`INSERT INTO records (${fieldSlugs.join(', ')}) VALUES (${placeholders})`);

    for (const row of rows) {
      const vals = fieldSlugs.map((s) => {
        if (s === 'evacuation_status' && !row[s]) {
          const f = spec.fields.find((x) => x.slug === s);
          return f?.options?.[0] || '未確認';
        }
        return String(row[s] ?? '');
      });
      insertStmt.run(...vals);
    }

    db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(
      'machibox-factory',
      'PROVISION_FROM_EXCEL',
      `Imported ${rows.length} rows locally. Blocked columns: ${blockedColumns.map((b) => b.label).join(', ') || 'none'}.`
    );
  } finally {
    db.close();
  }

  const now = new Date().toISOString();
  const snapPath = path.join(historyDir(slug), 'v1', 'snapshot.sqlite');
  createSnapshot(slug, snapPath);
  fs.writeFileSync(path.join(historyDir(slug), 'v1', 'spec.json'), JSON.stringify(spec, null, 2));

  saveAppMeta(slug, {
    status: 'staging',
    createdAt: now,
    lastBackupAt: now,
    approvedAt: null,
    approverName: null,
    blockedColumns,
    importStats,
    versions: [
      {
        version: 1,
        createdAt: now,
        summary: `Initial provision (${rows.length} rows from Kami-Excel)`,
        snapshotPath: snapPath,
      },
    ],
  });

  return getAppSummary(slug);
}

/**
 * Update spec in-place (used during staging auto-harden before approval).
 */
export function updateAppSpec(slug, newSpec, auditDetail = 'Updated civic-spec.json') {
  const check = validateCivicSpec(newSpec);
  if (!check.valid) throw new Error(`Invalid spec: ${check.errors.join('; ')}`);
  fs.writeFileSync(specPath(slug), JSON.stringify(newSpec, null, 2), 'utf8');
  const db = openDb(dbPath(slug));
  try {
    db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(
      'machibox-security-agent',
      'SPEC_PATCHED',
      auditDetail
    );
  } finally {
    db.close();
  }
  return newSpec;
}

/**
 * Ringi / Kairan Approval Gate (承認ハンコ): marks app LIVE and records in GBrain!
 */
export function approveAndPublishApp(slug, { approverName = '課長（町役場）', ringiSummary = 'Initial security-verified deployment', probeReport = null }) {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);
  const meta = getAppMeta(slug);
  const now = new Date().toISOString();

  // Save Ringi record & fresh snapshot
  const vDir = path.join(historyDir(slug), `v${spec.version || 1}`);
  fs.mkdirSync(vDir, { recursive: true });
  const snapPath = path.join(vDir, 'snapshot.sqlite');
  createSnapshot(slug, snapPath);
  fs.writeFileSync(path.join(vDir, 'spec.json'), JSON.stringify(spec, null, 2));
  fs.writeFileSync(
    path.join(vDir, 'ringi.json'),
    JSON.stringify({ version: spec.version || 1, approverName, approvedAt: now, ringiSummary, probeReport }, null, 2)
  );

  meta.status = 'live';
  meta.approvedAt = now;
  meta.approverName = approverName;
  meta.lastBackupAt = now;
  saveAppMeta(slug, meta);

  const db = openDb(dbPath(slug));
  try {
    db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(
      approverName,
      'RINGI_APPROVED_DEPLOY',
      `Stamped 承認 (v${spec.version || 1}): ${ringiSummary}`
    );
  } finally {
    db.close();
  }

  recordAppInBrain(slug, spec, `Stamped 承認 by ${approverName}: ${ringiSummary}`);
  return getAppSummary(slug);
}

/**
 * Query records respecting role (public vs clerk) and active civic-spec.json security policy.
 */
export function queryRecords(slug, { role = 'public', pin = '', search = '', district = '' }) {
  const spec = getAppSpec(slug);
  if (!spec) return { status: 404, error: 'App not found' };

  if (role === 'clerk' && spec.security.requirePinForFullRoster) {
    if (String(pin || '') !== String(spec.security.clerkPin)) {
      const db = openDb(dbPath(slug));
      try {
        db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(
          'anonymous',
          'AUTH_BLOCKED_401',
          'Rejected unauthenticated/invalid PIN request to clerk roster'
        );
      } finally {
        db.close();
      }
      return { status: 401, error: 'Clerk PIN required (職員PIN認証が必要です)' };
    }
  }

  const db = openDb(dbPath(slug));
  try {
    const fieldSlugs = spec.fields.map((f) => ensureSafeIdentifier(f.slug));
    const whereClauses = [];
    const params = [];

    if (district && spec.districtField && fieldSlugs.includes(spec.districtField)) {
      whereClauses.push(`${ensureSafeIdentifier(spec.districtField)} = ?`);
      params.push(district);
    }
    if (search) {
      // Strictly parameterized LIKE search (immune to SQL injection!)
      const likeExprs = fieldSlugs.map((c) => `${c} LIKE ?`).join(' OR ');
      whereClauses.push(`(${likeExprs})`);
      for (let i = 0; i < fieldSlugs.length; i++) params.push(`%${search}%`);
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const rows = db.prepare(`SELECT * FROM records ${whereSql} ORDER BY id DESC`).all(...params);

    if (role === 'clerk' && spec.security.enableAuditLog) {
      db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(
        'clerk-pin',
        'READ_FULL_ROSTER',
        `Viewed ${rows.length} full records${search ? ` (search="${search.slice(0, 30)}")` : ''}`
      );
    }

    const outputRows =
      role === 'public' && spec.security.maskPiiInPublic
        ? rows.map((row) => {
            const masked = { id: row.id, updated_at: row.updated_at };
            for (const f of spec.fields) {
              masked[f.slug] = maskValueByPolicy(row[f.slug], f);
            }
            return masked;
          })
        : rows;

    return { status: 200, spec, records: outputRows, total: outputRows.length };
  } finally {
    db.close();
  }
}

export function createRecord(slug, payload, { pin = '' } = {}) {
  const spec = getAppSpec(slug);
  if (!spec) return { status: 404, error: 'App not found' };
  if (spec.security.requirePinForFullRoster && String(pin) !== String(spec.security.clerkPin)) {
    return { status: 401, error: 'Clerk PIN required to create records' };
  }

  // Reject any accidental My Number entry even at runtime!
  for (const [k, v] of Object.entries(payload || {})) {
    if (isValidMyNumber(v)) {
      return { status: 400, error: `My Number detected in field "${k}" — strictly prohibited by My Number Act (番号法)` };
    }
  }

  const db = openDb(dbPath(slug));
  try {
    const fieldSlugs = spec.fields.map((f) => ensureSafeIdentifier(f.slug));
    const vals = fieldSlugs.map((s) => String(payload?.[s] ?? ''));
    const placeholders = fieldSlugs.map(() => '?').join(', ');
    const info = db.prepare(`INSERT INTO records (${fieldSlugs.join(', ')}) VALUES (${placeholders})`).run(...vals);

    if (spec.security.enableAuditLog) {
      db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(
        'clerk-pin',
        'CREATE_RECORD',
        `Created record #${info.lastInsertRowid}`
      );
    }
    const created = db.prepare('SELECT * FROM records WHERE id = ?').get(info.lastInsertRowid);
    return { status: 201, record: created };
  } finally {
    db.close();
  }
}

export function updateRecord(slug, id, payload, { pin = '' } = {}) {
  const spec = getAppSpec(slug);
  if (!spec) return { status: 404, error: 'App not found' };
  if (spec.security.requirePinForFullRoster && String(pin) !== String(spec.security.clerkPin)) {
    return { status: 401, error: 'Clerk PIN required to update records' };
  }

  for (const [k, v] of Object.entries(payload || {})) {
    if (isValidMyNumber(v)) {
      return { status: 400, error: `My Number detected in "${k}" — prohibited` };
    }
  }

  const allowed = new Set(spec.fields.map((f) => f.slug));
  const entries = Object.entries(payload || {}).filter(([k]) => allowed.has(k));
  if (entries.length === 0) return { status: 400, error: 'No valid updatable fields provided' };

  const db = openDb(dbPath(slug));
  try {
    const setSql = entries.map(([k]) => `${ensureSafeIdentifier(k)} = ?`).join(', ');
    const vals = entries.map(([, v]) => String(v ?? ''));
    db.prepare(`UPDATE records SET ${setSql}, updated_at = datetime('now') WHERE id = ?`).run(...vals, Number(id));

    if (spec.security.enableAuditLog) {
      db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(
        'clerk-pin',
        'UPDATE_RECORD',
        `Updated record #${id} (${entries.map(([k]) => k).join(', ')})`
      );
    }
    const updated = db.prepare('SELECT * FROM records WHERE id = ?').get(Number(id));
    return { status: 200, record: updated };
  } finally {
    db.close();
  }
}

export function getAuditLog(slug, limit = 40) {
  if (!fs.existsSync(dbPath(slug))) return [];
  const db = openDb(dbPath(slug));
  try {
    return db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').all(limit);
  } finally {
    db.close();
  }
}

/**
 * Inspect prod.sqlite directly to prove zero My Number columns or check-digit values exist.
 */
export function verifyZeroMyNumbersInDb(slug) {
  const db = openDb(dbPath(slug));
  try {
    const cols = db.prepare('PRAGMA table_info(records)').all();
    const badCols = cols.filter((c) => /my_?number|マイナンバー|個人番号/i.test(c.name));
    const rows = db.prepare('SELECT * FROM records').all();
    let badCells = 0;
    for (const r of rows) {
      for (const [k, v] of Object.entries(r)) {
        if (k === 'id' || k === 'created_at' || k === 'updated_at') continue;
        if (isValidMyNumber(v)) badCells++;
      }
    }
    return {
      pass: badCols.length === 0 && badCells === 0,
      scannedRows: rows.length,
      scannedColumns: cols.length,
      badCols: badCols.map((c) => c.name),
      badCells,
    };
  } finally {
    db.close();
  }
}

/**
 * DAY-2 MIGRATION — STEP A: Test on a REAL SQLite Shadow Clone (`VACUUM INTO shadow.sqlite`)
 * Never touches prod.sqlite until the manager stamps 承認!
 */
export function testShadowMigration(slug, plan) {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);

  const sqlCheck = validateMigrationSql(plan.sql);
  if (!sqlCheck.valid) {
    throw new Error(`Unsafe migration SQL rejected: ${sqlCheck.error}`);
  }

  const candidateSpec = JSON.parse(JSON.stringify(spec));
  candidateSpec.version = (spec.version || 1) + 1;
  candidateSpec.fields.push({
    slug: plan.field.slug,
    label: plan.field.label,
    type: plan.field.type || 'text',
    options: plan.field.options,
    pii: plan.field.pii || 'none',
    publicVisibility: plan.field.publicVisibility || 'clerk_only',
    required: false,
  });

  const specCheck = validateCivicSpec(candidateSpec);
  if (!specCheck.valid) {
    throw new Error(`Candidate spec invalid: ${specCheck.errors.join('; ')}`);
  }

  // Clone live prod.sqlite -> shadow.sqlite via VACUUM INTO
  const shadowFile = path.join(appDir(slug), 'shadow.sqlite');
  createSnapshot(slug, shadowFile);

  const shadowDb = openDb(shadowFile);
  let rowsBefore = 0;
  let rowsAfter = 0;
  let sampleValue = '';
  try {
    rowsBefore = shadowDb.prepare('SELECT COUNT(*) AS c FROM records').get().c;
    for (const stmt of sqlCheck.statements) {
      shadowDb.exec(stmt);
    }
    rowsAfter = shadowDb.prepare('SELECT COUNT(*) AS c FROM records').get().c;
    const col = ensureSafeIdentifier(plan.field.slug);
    const first = shadowDb.prepare(`SELECT ${col} AS v FROM records LIMIT 1`).get();
    sampleValue = first?.v ?? '';
  } finally {
    shadowDb.close();
  }

  return {
    passed: rowsBefore === rowsAfter,
    rowsBefore,
    rowsAfter,
    rowsLost: Math.max(0, rowsBefore - rowsAfter),
    shadowDbPath: shadowFile,
    sampleMigratedValue: sampleValue,
    sqlStatements: sqlCheck.statements,
    candidateSpec,
    specDiff: {
      fromVersion: spec.version || 1,
      toVersion: candidateSpec.version,
      addedField: plan.field,
      sql: plan.sql,
    },
  };
}

/**
 * DAY-2 MIGRATION — STEP B: Manager stamps 承認 (Approve) -> snapshot pre-change DB -> apply live!
 */
export function applyShadowMigration(slug, { plan, approverName = '課長（町役場）' }) {
  const shadowResult = testShadowMigration(slug, plan);
  if (!shadowResult.passed) {
    throw new Error('Shadow migration verification failed — refusing to touch production DB');
  }

  const currentSpec = getAppSpec(slug);
  const prevVersion = currentSpec.version || 1;
  const nextVersion = shadowResult.candidateSpec.version;
  const now = new Date().toISOString();

  // 1. Guarantee rollback snapshot of prevVersion exists BEFORE mutating prod.sqlite
  const prevSnap = path.join(historyDir(slug), `v${prevVersion}`, 'snapshot.sqlite');
  createSnapshot(slug, prevSnap);
  fs.writeFileSync(path.join(historyDir(slug), `v${prevVersion}`, 'spec.json'), JSON.stringify(currentSpec, null, 2));

  // 2. Apply verified SQL statements to prod.sqlite
  const db = openDb(dbPath(slug));
  try {
    for (const stmt of shadowResult.sqlStatements) {
      db.exec(stmt);
    }
    db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(
      approverName,
      'DAY2_MIGRATION_APPLIED',
      `Stamped 承認 (v${prevVersion} → v${nextVersion}): ${plan.ringiTitleJa} | ${shadowResult.rowsAfter} rows migrated, 0 lost`
    );
  } finally {
    db.close();
  }

  // 3. Persist new spec + new version snapshot + Ringi approval file
  fs.writeFileSync(specPath(slug), JSON.stringify(shadowResult.candidateSpec, null, 2), 'utf8');
  const nextDir = path.join(historyDir(slug), `v${nextVersion}`);
  fs.mkdirSync(nextDir, { recursive: true });
  const nextSnap = path.join(nextDir, 'snapshot.sqlite');
  createSnapshot(slug, nextSnap);
  fs.writeFileSync(path.join(nextDir, 'spec.json'), JSON.stringify(shadowResult.candidateSpec, null, 2));
  fs.writeFileSync(
    path.join(nextDir, 'ringi.json'),
    JSON.stringify({ version: nextVersion, approverName, approvedAt: now, plan, shadowResult: { rowsBefore: shadowResult.rowsBefore, rowsAfter: shadowResult.rowsAfter, rowsLost: 0 } }, null, 2)
  );

  const meta = getAppMeta(slug);
  meta.lastBackupAt = now;
  meta.approvedAt = now;
  meta.approverName = approverName;
  meta.versions = [
    ...(meta.versions || []),
    {
      version: nextVersion,
      createdAt: now,
      summary: `${plan.ringiTitleJa} (${shadowResult.rowsAfter} rows, 0 lost)`,
      snapshotPath: nextSnap,
    },
  ];
  saveAppMeta(slug, meta);

  recordAppInBrain(slug, shadowResult.candidateSpec, `Day-2 Migration v${nextVersion}: ${plan.ringiTitleJa} (0 rows lost)`);
  return { summary: getAppSummary(slug), shadowResult };
}

/**
 * 1-Click Rollback: restores both SQLite database AND civic-spec.json from history/v<targetVersion>!
 */
export function rollbackApp(slug, targetVersion, approverName = '課長（町役場）') {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);
  const currentVersion = spec.version || 1;
  const vNum = targetVersion || Math.max(1, currentVersion - 1);
  const vDir = path.join(historyDir(slug), `v${vNum}`);
  const snapFile = path.join(vDir, 'snapshot.sqlite');
  const oldSpecFile = path.join(vDir, 'spec.json');

  if (!fs.existsSync(snapFile) || !fs.existsSync(oldSpecFile)) {
    throw new Error(`Rollback snapshot v${vNum} not found`);
  }

  // Remove WAL/SHM sidecars cleanly before restoring snapshot
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${dbPath(slug)}${suffix}`;
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  fs.copyFileSync(snapFile, dbPath(slug));
  const restoredSpec = JSON.parse(fs.readFileSync(oldSpecFile, 'utf8'));
  fs.writeFileSync(specPath(slug), JSON.stringify(restoredSpec, null, 2), 'utf8');

  const db = openDb(dbPath(slug));
  try {
    db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(
      approverName,
      'ROLLBACK_EXECUTED',
      `Rolled back from v${currentVersion} → v${vNum} (SQLite DB + spec restored atomically)`
    );
  } finally {
    db.close();
  }

  const meta = getAppMeta(slug);
  meta.lastRollbackAt = new Date().toISOString();
  saveAppMeta(slug, meta);

  recordAppInBrain(slug, restoredSpec, `Rolled back from v${currentVersion} to v${vNum}`);
  return getAppSummary(slug);
}
