import XLSX from 'xlsx';

/**
 * 100% LOCAL Kami-Excel (神Excel) parser, normalizer, and PII / My Number detector.
 * Sovereignty guarantee: Raw resident rows NEVER leave City Hall's Mac Mini or touch any cloud LLM.
 * Plaintext My Numbers are redacted even from preview arrays and NEVER written to disk.
 */

export function normalizeFullWidth(str) {
  if (str == null) return '';
  return String(str)
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ')
    .replace(/[－―‐]/g, '-')
    .trim();
}

// Official Japanese Individual Number (マイナンバー) check-digit verification (平成26年総務省令第85号)
export function isValidMyNumber(raw) {
  const digits = normalizeFullWidth(String(raw ?? '')).replace(/[\s\-]/g, '');
  if (!/^\d{12}$/.test(digits)) return false;
  const nums = digits.split('').map(Number);
  let sum = 0;
  for (let n = 1; n <= 11; n++) {
    const p = nums[11 - n];
    const q = n <= 6 ? n + 1 : n - 5;
    sum += p * q;
  }
  const rem = sum % 11;
  const expected = rem <= 1 ? 0 : 11 - rem;
  return nums[11] === expected;
}

/**
 * Finds embedded 12-digit check-digit-valid My Numbers inside ANY free-text cell (e.g. 備考欄).
 */
export function findEmbeddedMyNumbers(raw) {
  const s = normalizeFullWidth(String(raw ?? ''));
  const hits = [];
  // Match 12 digits optionally separated by spaces or hyphens (e.g. 1234-5678-9018 or 123456789018)
  const re = /(?<!\d)(\d(?:[\s\-]?\d){11})(?!\d)/g;
  for (const m of s.matchAll(re)) {
    const candidate = m[1];
    // Exclude standard Japanese phone numbers (090-xxxx-xxxx is 11 digits, 03-xxxx-xxxx is 10 digits)
    if (isValidMyNumber(candidate)) {
      hits.push(candidate);
    }
  }
  return hits;
}

export function redactEmbeddedMyNumbers(raw) {
  const s = normalizeFullWidth(String(raw ?? ''));
  const re = /(?<!\d)(\d(?:[\s\-]?\d){11})(?!\d)/g;
  return s.replace(re, (match) => (isValidMyNumber(match) ? '[BLOCKED: MY_NUMBER]' : match));
}

/**
 * Scrubs accidental resident PII (My Numbers, phone numbers, emails, postal codes)
 * from free-text clerk prompts BEFORE any cloud LLM or embedding query runs!
 */
export function scrubPromptPii(raw, maxLen = 500) {
  let s = redactEmbeddedMyNumbers(String(raw ?? '')).slice(0, maxLen);
  // Phone numbers (mobile & landline, hyphenated or 10-11 raw digits starting with 0)
  s = s.replace(/(?<!\d)0\d{1,4}-\d{1,4}-\d{3,4}(?!\d)/g, '[電話]');
  s = s.replace(/(?<!\d)0[789]0\d{8}(?!\d)/g, '[電話]');
  // Email addresses
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[メール]');
  // Japanese postal codes
  s = s.replace(/〒?\s*\d{3}-\d{4}/g, '[郵便番号]');
  return s.trim();
}

const ERA_OFFSETS = {
  明治: 1867, M: 1867,
  大正: 1911, T: 1911,
  昭和: 1925, S: 1925,
  平成: 1988, H: 1988,
  令和: 2018, R: 2018,
};

export function parseJapaneseEraDate(raw) {
  const s = normalizeFullWidth(String(raw ?? ''));
  let m = s.match(/^(明治|大正|昭和|平成|令和)\s*(元|\d{1,2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?$/);
  if (!m) {
    m = s.match(/^([MTSHR])\s*(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{1,2})$/i);
  }
  if (!m) return null;
  const eraKey = m[1].length === 1 ? m[1].toUpperCase() : m[1];
  const offset = ERA_OFFSETS[eraKey];
  if (!offset) return null;
  const eraYear = m[2] === '元' ? 1 : Number(m[2]);
  const year = offset + eraYear;
  const month = String(Number(m[3])).padStart(2, '0');
  const day = String(Number(m[4])).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const DITTO_MARKS = new Set(['〃', '″', '＂', '"', '同上', '同左', '々']);

function slugifyColumn(header, idx) {
  const map = [
    [/氏名|お名前|名前|通報者|name/i, 'full_name'],
    [/フリガナ|ふりがな|カナ|kana/i, 'name_kana'],
    [/生年月日|誕生日|birth/i, 'birth_date'],
    [/郵便番号|postal|zip/i, 'postal_code'],
    [/住所|場所|所在地|address/i, 'address'],
    [/電話|連絡先|携帯|tel|phone/i, 'phone_number'],
    [/メール|email|mail/i, 'email'],
    [/支援区分|要介護|配慮|支援|support|care/i, 'support_category'],
    [/担当地区|地区|地域|区域|district|ward/i, 'district'],
    [/マイナンバー|個人番号|my_?number/i, 'my_number'],
    [/受付番号|番号|id/i, 'case_number'],
    [/受付日|日付|date/i, 'reported_date'],
    [/不具合|内容|備考|memo|note|description/i, 'details'],
    [/状態|ステータス|status/i, 'status'],
  ];
  for (const [re, slug] of map) {
    if (re.test(header)) return slug;
  }
  let ascii = normalizeFullWidth(header)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  // Guarantee valid SQL/spec identifier: starts with [a-z], max 36 chars
  if (!ascii || !/^[a-z]/.test(ascii)) {
    ascii = `col_${idx + 1}${ascii ? '_' + ascii : ''}`;
  }
  return ascii.slice(0, 36);
}

export function classifyColumnPII(header, values) {
  const nonEmpty = values.filter((v) => v !== '' && v != null).map(String);

  // 1. ZERO-TOLERANCE My Number detection: header match OR ANY valid embedded 12-digit check-digit!
  let myNumHits = 0;
  for (const v of nonEmpty) {
    if (findEmbeddedMyNumbers(v).length > 0) myNumHits++;
  }
  if (/マイナンバー|個人番号|my.?number/i.test(header) || myNumHits > 0) {
    return { pii: 'my_number', blocked: true, validCheckDigitCount: myNumHits };
  }

  // 2. Phone
  const phoneHits = nonEmpty.filter((v) => /^0\d{1,4}-\d{1,4}-\d{3,4}$/.test(v) || /^0[789]0\d{8}$/.test(v)).length;
  if (/電話|連絡先|携帯|tel|phone/i.test(header) || (nonEmpty.length > 0 && phoneHits / nonEmpty.length >= 0.4)) {
    return { pii: 'phone', blocked: false };
  }

  // 3. Postal code
  const zipHits = nonEmpty.filter((v) => /^〒?\d{3}-\d{4}$/.test(v)).length;
  if (/郵便番号|postal|zip/i.test(header) || (nonEmpty.length > 0 && zipHits / nonEmpty.length >= 0.4)) {
    return { pii: 'postal', blocked: false };
  }

  // 4. Email
  const emailHits = nonEmpty.filter((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)).length;
  if (/メール|email/i.test(header) || (nonEmpty.length > 0 && emailHits / nonEmpty.length >= 0.4)) {
    return { pii: 'email', blocked: false };
  }

  // 5. Birthdate
  if (/生年月日|誕生|birth/i.test(header)) return { pii: 'birthdate', blocked: false };
  // 6. Address
  if (/住所|所在地|address/i.test(header)) return { pii: 'address', blocked: false };
  // 7. Name
  if (/氏名|名前|フリガナ|ふりがな|通報者|full_?name|kana/i.test(header)) return { pii: 'name', blocked: false };
  // 8. Sensitive medical / welfare
  if (/支援区分|要介護|障害|医療|病歴|アレルギー|support|care|medical/i.test(header)) {
    return { pii: 'sensitive_health', blocked: false };
  }

  return { pii: 'none', blocked: false };
}

function inferFieldType(values, pii) {
  if (pii === 'birthdate') return 'date';
  if (pii === 'phone') return 'tel';
  if (pii === 'email') return 'email';
  const nonEmpty = values.filter((v) => v !== '' && v != null).map(String);
  if (nonEmpty.length && nonEmpty.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v))) return 'date';
  if (nonEmpty.length && nonEmpty.every((v) => /^-?\d+(\.\d+)?$/.test(v))) return 'number';
  return 'text';
}

function makeMaskedSample(pii, type) {
  switch (pii) {
    case 'name': return '佐** **';
    case 'phone': return '090-****-0000';
    case 'address': return '東京都さくら町***';
    case 'postal': return '150-****';
    case 'birthdate': return '194*-**-**';
    case 'email': return 'r***@example.jp';
    case 'sensitive_health': return '[保護対象・要支援情報]';
    case 'my_number': return '[BLOCKED_MY_NUMBER]';
    default: return type === 'date' ? '2026-12-05' : 'Sample text';
  }
}

export function parseKamiExcel(buffer, filename = 'uploaded.xlsx') {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const merges = ws['!merges'] || [];
  const rawGrid = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  // Detect header row: first row with >= 3 distinct non-empty cells that isn't a full-width merged title banner
  let headerRowIdx = 0;
  let skippedBannerRows = 0;
  for (let r = 0; r < Math.min(rawGrid.length, 15); r++) {
    const row = rawGrid[r] || [];
    const nonEmptyCount = row.filter((c) => String(c ?? '').trim() !== '').length;
    const isMergedBanner = merges.some((m) => m.s.r === r && m.e.c - m.s.c >= 3);
    if (nonEmptyCount >= 3 && !isMergedBanner) {
      headerRowIdx = r;
      break;
    }
    skippedBannerRows++;
  }

  const rawHeaders = (rawGrid[headerRowIdx] || []).map((h, i) => normalizeFullWidth(String(h ?? '') || `列${i + 1}`));
  const rawDataRows = rawGrid
    .slice(headerRowIdx + 1)
    .filter((row) => row && row.some((c) => String(c ?? '').trim() !== ''));

  // Redact any valid 12-digit My Number even inside rawPreviewRows so plaintext My Numbers NEVER persist!
  const safeRawPreviewRows = rawGrid.slice(0, Math.min(rawGrid.length, 8)).map((r) =>
    r.map((c) => redactEmbeddedMyNumbers(String(c ?? '')))
  );

  const stats = {
    filename,
    sheetName,
    mergedRangesDetected: merges.length,
    skippedBannerRows,
    warekiConvertedCount: 0,
    fullWidthNormalizedCount: 0,
    dittoFilledCount: 0,
    totalRows: rawDataRows.length,
    rawPreviewRows: safeRawPreviewRows,
  };

  const usedSlugs = new Set();
  const colMeta = rawHeaders.map((header, i) => {
    let slug = slugifyColumn(header, i);
    if (usedSlugs.has(slug)) slug = `${slug.slice(0, 32)}_${i + 1}`;
    usedSlugs.add(slug);
    return { index: i, header, slug };
  });

  const lastNonDitto = new Array(colMeta.length).fill('');
  const normalizedMatrix = rawDataRows.map((row) => {
    return colMeta.map((col, cIdx) => {
      const original = String(row[cIdx] ?? '').trim();
      if (DITTO_MARKS.has(original)) {
        stats.dittoFilledCount++;
        return lastNonDitto[cIdx];
      }

      let val = original;
      const iso = parseJapaneseEraDate(val);
      if (iso) {
        stats.warekiConvertedCount++;
        val = iso;
      } else {
        const half = normalizeFullWidth(val);
        if (half !== val) {
          stats.fullWidthNormalizedCount++;
          val = half;
        }
        if (/^〒\d{3}-\d{4}$/.test(val)) {
          val = val.replace(/^〒/, '');
        }
      }

      if (val !== '') lastNonDitto[cIdx] = val;
      return val;
    });
  });

  const blockedColumns = [];
  const keptColumns = [];

  colMeta.forEach((col, cIdx) => {
    const colValues = normalizedMatrix.map((row) => row[cIdx]);
    const classification = classifyColumnPII(col.header, colValues);
    const type = inferFieldType(colValues, classification.pii);

    if (classification.blocked) {
      blockedColumns.push({
        slug: col.slug,
        label: col.header,
        pii: classification.pii,
        validCheckDigitCount: classification.validCheckDigitCount || 0,
        reasonEn: 'Refused locally under Japan My Number Act (番号法): My Number use is strictly restricted by law and prohibited in general municipal apps.',
        reasonJa: 'マイナンバー法（番号法）により一般業務用アプリでの利用・保存が制限されているため、ローカルで自動除外しました。',
      });
    } else {
      keptColumns.push({
        slug: col.slug,
        label: col.header,
        type,
        pii: classification.pii,
        maskedSample: makeMaskedSample(classification.pii, type),
      });
    }
  });

  const keptIndices = new Set(keptColumns.map((c) => colMeta.find((m) => m.slug === c.slug).index));
  const cleanRows = normalizedMatrix.map((row) => {
    const obj = {};
    colMeta.forEach((col, cIdx) => {
      if (keptIndices.has(cIdx)) {
        // Extra defense-in-depth: scrub any embedded My Number from remaining free-text cells
        obj[col.slug] = redactEmbeddedMyNumbers(row[cIdx]);
      }
    });
    return obj;
  });

  const schemaSummaryForLLM = {
    filename,
    sheetName,
    rowCount: cleanRows.length,
    columns: keptColumns.map((c) => ({
      slug: c.slug,
      label: c.label,
      type: c.type,
      pii: c.pii,
      maskedSample: c.maskedSample,
    })),
    blockedColumns: blockedColumns.map((b) => ({
      label: b.label,
      pii: b.pii,
      blocked: true,
    })),
    kamiExcelFixes: {
      skippedBannerRows: stats.skippedBannerRows,
      mergedRangesDetected: stats.mergedRangesDetected,
      warekiConvertedCount: stats.warekiConvertedCount,
      fullWidthNormalizedCount: stats.fullWidthNormalizedCount,
      dittoFilledCount: stats.dittoFilledCount,
    },
  };

  return {
    stats,
    columns: keptColumns,
    blockedColumns,
    rows: cleanRows,
    schemaSummaryForLLM,
  };
}
