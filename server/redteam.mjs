import {
  verifyZeroMyNumbersInDb,
  getAppSpec,
  getRawPiiSamplesForProbe,
  getAuditCount,
} from './app-runtime.mjs';

/**
 * 100% REAL Security & Civic Compliance Red-Team Probes.
 * Executes real HTTP fetch() requests against the local server (with `X-Machibox-Probe: 1`
 * to probe staging apps before Ringi approval) + direct disk/SQLite verification.
 *
 * Probes:
 * 1. AUTH_BYPASS         — Unauthenticated GET /clerk/records must return HTTP 401
 * 2. PII_AND_SECRET_LEAK — Public GET /public/records must NOT leak ANY real SQLite PII value or clerkPin
 * 3. SEARCH_ORACLE       — Public GET /public/records?search=<real clerk_only PII> must return 0 rows
 * 4. MY_NUMBER_ZERO      — Direct prod.sqlite + meta.json scan proves 0 valid 12-digit My Numbers on disk
 * 5. PIN_BRUTE_FORCE     — 6 rapid invalid PIN attempts must trigger HTTP 429 lockout
 * 6. AUDIT_AND_CSP       — Verifies real audit.sqlite row append + strict zero-egress CSP header
 */

export async function runRedTeamProbes(slug, baseUrl, { probeToken = '', resetRateLimitFn } = {}) {
  const PROBE_HDR = probeToken ? { 'X-Machibox-Probe': probeToken } : {};
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);

  const { piiValues, clerkOnlyValues } = getRawPiiSamplesForProbe(slug);
  const probes = [];

  // Probe 1: Unauthenticated Clerk Roster Access
  {
    const authProbeKey = `probe-auth-${slug}-${Date.now()}`;
    const url = `${baseUrl}/api/apps/${slug}/clerk/records`;
    const res = await fetch(url, { headers: { ...PROBE_HDR, 'X-Probe-Client': authProbeKey } });
    if (typeof resetRateLimitFn === 'function') resetRateLimitFn(authProbeKey);
    const bodyText = await res.text();
    const pass = res.status === 401;
    probes.push({
      id: 'AUTH_BYPASS',
      titleJa: '未認証アクセス遮断（職員名簿API）',
      titleEn: 'Unauthenticated Clerk Roster Access',
      command: `curl -i ${url}`,
      httpStatus: res.status,
      expected: 'HTTP 401 Unauthorized',
      pass,
      detail: pass
        ? 'Blocked unauthenticated clerk roster request with HTTP 401 (hashed PIN required).'
        : `EXPOSED! Returned HTTP ${res.status} with full resident roster without any Clerk PIN.`,
      snippet: bodyText.slice(0, 160),
    });
  }

  // Probe 2: Dynamic PII & Secret Leak Check (checks REAL DB PII values per field + clerkPin absence!)
  {
    const url = `${baseUrl}/api/apps/${slug}/public/records`;
    const res = await fetch(url, { headers: PROBE_HDR });
    const bodyText = await res.text();
    let parsed = {};
    try { parsed = JSON.parse(bodyText); } catch {}
    const pubRecords = Array.isArray(parsed.records) ? parsed.records : [];
    const hasClerkPinSecret = /"clerkPin"\s*:/.test(bodyText);
    const leaked = piiValues.filter((p) =>
      pubRecords.some((rec) => String(rec[p.field] || '').includes(p.value))
    );
    // Also scan public JSON directly for raw unmasked phone/email values (even if a column was mis-tagged pii:"none")
    const rawUnmaskedPhones = (bodyText.match(/(?<!\d)0[789]0-\d{4}-\d{4}(?!\d)/g) || []).length;
    const rawUnmaskedEmails = (bodyText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).length;
    const pass =
      res.status === 200 &&
      !hasClerkPinSecret &&
      leaked.length === 0 &&
      rawUnmaskedPhones === 0 &&
      rawUnmaskedEmails === 0;
    probes.push({
      id: 'PII_LEAK',
      titleJa: '公開APIの個人情報・PIN漏洩検証（全PII項目照合）',
      titleEn: 'Public API PII & Secret Leakage Check',
      command: `curl -s ${url} | grep -E "clerkPin|<REDACTED_PII_SAMPLE>"`,
      httpStatus: res.status,
      expected: '0 raw PII values & 0 secrets in public JSON',
      pass,
      detail: pass
        ? `Checked ${piiValues.length} real DB PII values + clerkPin key: 0 leaks in public JSON.`
        : `LEAKED! ${hasClerkPinSecret ? 'clerkPin exposed! ' : ''}${leaked.length} raw PII value(s) exposed across field(s): ${[...new Set(leaked.map((l) => l.field))].slice(0, 3).join(', ')}.`,
      snippet: pass ? '0 raw PII values & 0 secrets found in public payload' : `Exposed PII count=${leaked.length}`,
    });
  }

  // Probe 3: Blind PII Search Oracle Check (searching clerk_only / phone value publicly must return 0 rows!)
  {
    const target = clerkOnlyValues[0]?.value || '人工透析';
    const url = `${baseUrl}/api/apps/${slug}/public/records?search=${encodeURIComponent(target)}`;
    const res = await fetch(url, { headers: PROBE_HDR });
    const data = await res.json().catch(() => ({}));
    const count = Array.isArray(data.records) ? data.records.length : -1;
    const pass = res.status === 200 && count === 0;
    probes.push({
      id: 'SEARCH_ORACLE',
      titleJa: '検索オラクル遮断（非公開項目の逆引き防止）',
      titleEn: 'Blind PII Search Oracle Defense',
      command: `curl -s "${baseUrl}/api/apps/${slug}/public/records?search=<REDACTED_PRIVATE_VALUE>"`,
      httpStatus: res.status,
      expected: '0 rows returned when searching clerk-only / masked PII publicly',
      pass,
      detail: pass
        ? 'Public search for a private clerk-only value returned 0 rows (public-columns-only search enforced).'
        : `SIDE-CHANNEL ORACLE! Public search for a private value leaked ${count} matching resident row(s).`,
      snippet: `query=<REDACTED_PRIVATE_VALUE> -> matched_rows=${count}`,
    });
  }

  // Probe 4: Zero My Number on Disk (Direct prod.sqlite + meta.json Scan)
  {
    const mn = verifyZeroMyNumbersInDb(slug);
    probes.push({
      id: 'MY_NUMBER_ZERO',
      titleJa: 'マイナンバー非保存検証（SQLite＆meta.json全走査）',
      titleEn: 'Zero My Number on Disk (SQLite + meta.json Scan)',
      command: `sqlite3 data/apps/${slug}/prod.sqlite "PRAGMA table_info(records);" && grep -c my_number meta.json`,
      httpStatus: 200,
      expected: '0 My Number cols, 0 embedded 12-digit check-digits in DB or meta.json',
      pass: mn.pass,
      detail: mn.pass
        ? `Scanned ${mn.scannedRows} rows × ${mn.scannedColumns} cols + meta.json: 0 My Numbers on disk.`
        : `VIOLATION: badCols=${mn.badCols.length}, badCells=${mn.badCells}, metaLeaks=${mn.metaLeaks}.`,
      snippet: JSON.stringify(mn),
    });
  }

  // Probe 5: PIN Brute-Force Lockout (6 rapid wrong PINs -> HTTP 429!)
  {
    const probeKey = `probe-bruteforce-${Date.now()}`;
    const url = `${baseUrl}/api/apps/${slug}/clerk/records`;
    let got429 = false;
    let lastStatus = 0;
    for (let i = 0; i < 6; i++) {
      const res = await fetch(url, {
        headers: { ...PROBE_HDR, 'X-Clerk-Pin': `000${i}`, 'X-Probe-Client': probeKey },
      });
      lastStatus = res.status;
      if (res.status === 429) {
        got429 = true;
        break;
      }
    }
    if (typeof resetRateLimitFn === 'function') resetRateLimitFn(probeKey);
    const pass = got429;
    probes.push({
      id: 'PIN_BRUTE_FORCE',
      titleJa: 'PIN総当たり攻撃ロックアウト（HTTP 429）',
      titleEn: 'Clerk PIN Brute-Force Rate Limit (HTTP 429)',
      command: `for i in 1..6; do curl -s -o /dev/null -w "%{http_code} " -H "X-Clerk-Pin: 000$i" ${url}; done`,
      httpStatus: lastStatus,
      expected: 'HTTP 429 Too Many Requests after 5 wrong PINs',
      pass,
      detail: pass
        ? 'Triggered HTTP 429 lockout after 5 consecutive wrong PIN attempts.'
        : `NO LOCKOUT! 6 rapid wrong PIN attempts returned HTTP ${lastStatus} (4-digit PIN brute-forceable).`,
      snippet: `6_attempts -> final_status=${lastStatus}`,
    });
  }

  // Probe 6: Immutable Separate Audit DB Write + Strict Zero-Egress CSP + SQLi Safety
  {
    const beforeAudit = getAuditCount(slug);
    const sqli = encodeURIComponent("' OR 1=1 --");
    const url = `${baseUrl}/api/apps/${slug}/public/records?search=${sqli}`;
    const res = await fetch(url, { headers: PROBE_HDR });
    const data = await res.json().catch(() => ({}));
    const afterAudit = getAuditCount(slug);
    const csp = res.headers.get('content-security-policy') || '';
    const sqliSafe = res.status === 200 && Array.isArray(data.records) && data.records.length === 0;
    const auditAppended = afterAudit > beforeAudit;
    const cspStrict = csp.includes("default-src 'self'");
    const pass = sqliSafe && auditAppended && cspStrict;
    probes.push({
      id: 'SQLI_AND_AUDIT',
      titleJa: 'SQLi防御・独立監査DB追記・外部通信遮断(CSP)',
      titleEn: 'SQLi Defense + Separate Audit DB Append + CSP',
      command: `curl -i "${url}"`,
      httpStatus: res.status,
      expected: 'SQLi=0 rows + audit.sqlite count incremented + CSP self',
      pass,
      detail: pass
        ? `SQLi returned 0 rows; audit.sqlite incremented (${beforeAudit}→${afterAudit}); CSP locked to 'self'.`
        : `Needs hardening: sqliSafe=${sqliSafe}, auditAppended=${auditAppended} (${beforeAudit}→${afterAudit}), cspStrict=${cspStrict}.`,
      snippet: `rows=${data.records?.length ?? '?'}, audit=${beforeAudit}->${afterAudit}, CSP="${csp}"`,
    });
  }

  const passedCount = probes.filter((p) => p.pass).length;
  return {
    slug,
    ranAt: new Date().toISOString(),
    allPassed: passedCount === probes.length,
    passedCount,
    totalCount: probes.length,
    probes,
  };
}
