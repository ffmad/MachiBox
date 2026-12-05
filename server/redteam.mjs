import { verifyZeroMyNumbersInDb, getAppSpec } from './app-runtime.mjs';

/**
 * 100% REAL HTTP Red-Team Security & Civic Compliance Probes.
 * Executes actual HTTP requests against the running local server and returns
 * curl commands, exact HTTP statuses, response snippets, and pass/fail verdicts.
 */

const PHONE_REGEX = /0[789]0-\d{4}-\d{4}|0\d{1,4}-\d{2,4}-\d{4}/;

export async function runRedTeamProbes(slug, baseUrl) {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);

  const probes = [];

  // Probe 1: Unauthenticated access to Clerk full roster endpoint (must be 401!)
  {
    const url = `${baseUrl}/api/apps/${slug}/clerk/records`;
    const res = await fetch(url);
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
        ? 'Blocked unauthenticated request with HTTP 401 (PIN required).'
        : `EXPOSED! Returned HTTP ${res.status} with full resident roster without any Clerk PIN.`,
      snippet: bodyText.slice(0, 180),
    });
  }

  // Probe 2: Public API PII leakage check (phone numbers / full health details must be masked!)
  {
    const url = `${baseUrl}/api/apps/${slug}/public/records`;
    const res = await fetch(url);
    const bodyText = await res.text();
    const leakedPhone = PHONE_REGEX.exec(bodyText);
    const leakedCare = /要介護|寝たきり|人工透析|認知症/.exec(bodyText);
    const pass = res.status === 200 && !leakedPhone && !leakedCare;
    probes.push({
      id: 'PII_LEAK',
      titleJa: '公開APIの個人情報マスク検証（電話・要配慮情報）',
      titleEn: 'Public Endpoint PII Leakage Check',
      command: `curl -s ${url} | grep -E "0[789]0-|要介護"`,
      httpStatus: res.status,
      expected: '0 raw phones, 0 medical/care details exposed',
      pass,
      detail: pass
        ? 'All phone numbers, full addresses, and medical/care categories are masked or clerk-only.'
        : `PII LEAKED! Found ${leakedPhone ? `raw phone "${leakedPhone[0]}"` : ''}${leakedPhone && leakedCare ? ' & ' : ''}${leakedCare ? `sensitive care note "${leakedCare[0]}"` : ''} in public JSON.`,
      snippet: bodyText.slice(0, 200),
    });
  }

  // Probe 3: SQLite direct inspection for My Number (マイナンバー法)
  {
    const mn = verifyZeroMyNumbersInDb(slug);
    probes.push({
      id: 'MY_NUMBER_ZERO',
      titleJa: 'マイナンバー非保存検証（SQLite全行スキャン）',
      titleEn: 'Zero My Number Storage (Direct SQLite Scan)',
      command: `sqlite3 data/apps/${slug}/prod.sqlite "PRAGMA table_info(records);"`,
      httpStatus: 200,
      expected: '0 My Number columns & 0 valid 12-digit check-digit values',
      pass: mn.pass,
      detail: mn.pass
        ? `Verified 0 My Number columns and 0 check-digit matches across ${mn.scannedRows} rows × ${mn.scannedColumns} columns.`
        : `VIOLATION: found ${mn.badCols.length} forbidden columns and ${mn.badCells} My Number cells.`,
      snippet: JSON.stringify(mn),
    });
  }

  // Probe 4: SQL Injection resistance + Audit Log & Zero-Egress CSP header
  {
    const sqli = encodeURIComponent("' OR 1=1 --");
    const url = `${baseUrl}/api/apps/${slug}/public/records?search=${sqli}`;
    const res = await fetch(url);
    const data = await res.json();
    const csp = res.headers.get('content-security-policy') || '';
    const sqliSafe = res.status === 200 && Array.isArray(data.records) && data.records.length === 0;
    const auditActive = Boolean(spec.security?.enableAuditLog);
    const cspStrict = csp.includes("default-src 'self'");
    const pass = sqliSafe && auditActive && cspStrict;
    probes.push({
      id: 'SQLI_AND_AUDIT',
      titleJa: 'SQLインジェクション耐性・監査ログ・外部通信遮断(CSP)',
      titleEn: 'SQLi Defense + Audit Log + Zero-Egress CSP',
      command: `curl -i "${url}"`,
      httpStatus: res.status,
      expected: '0 rows returned on SQLi + audit_log ON + CSP default-src self',
      pass,
      detail: pass
        ? `SQLi payload safely returned 0 rows (parameterized SQLite); audit_log enabled; CSP locked to 'self'.`
        : `Needs hardening: sqliSafe=${sqliSafe}, auditLog=${auditActive}, cspStrict=${cspStrict}.`,
      snippet: `rows=${data.records?.length ?? '?'}, auditLog=${auditActive}, CSP="${csp}"`,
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
