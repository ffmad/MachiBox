/**
 * Strict validator for civic-spec.json ("AI writes the spec; MachiBox owns the hardened runtime").
 */

const ALLOWED_TYPES = new Set(['text', 'date', 'tel', 'email', 'number', 'boolean', 'select', 'photo']);
const ALLOWED_PII = new Set(['none', 'name', 'phone', 'address', 'postal', 'birthdate', 'email', 'sensitive_health']);
const ALLOWED_VISIBILITY = new Set(['public', 'masked', 'district_only', 'clerk_only']);
const ALLOWED_THEMES = new Set(['civic-paper', 'field-contrast', 'warm-town']);

export function validateCivicSpec(spec, { allowHashedPin = false } = {}) {
  const errors = [];
  if (!spec || typeof spec !== 'object') {
    return { valid: false, errors: ['Spec must be a JSON object'] };
  }

  if (!spec.slug || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(spec.slug)) {
    errors.push('slug must be lowercase alphanumeric/hyphen (2-41 chars)');
  }
  if (!spec.titleJa || typeof spec.titleJa !== 'string') errors.push('titleJa is required');
  if (!spec.titleEn || typeof spec.titleEn !== 'string') errors.push('titleEn is required');

  const theme = spec.theme || 'civic-paper';
  if (!ALLOWED_THEMES.has(theme)) {
    errors.push(`theme must be one of: ${[...ALLOWED_THEMES].join(', ')}`);
  }

  if (!Array.isArray(spec.fields) || spec.fields.length === 0) {
    errors.push('fields must be a non-empty array');
  } else {
    const seen = new Set();
    for (const f of spec.fields) {
      if (!f.slug || !/^[a-z][a-z0-9_]{0,40}$/.test(f.slug)) {
        errors.push(`Invalid field slug: ${f?.slug}`);
      }
      if (f.slug === 'my_number' || /マイナンバー|個人番号/.test(f.label || '')) {
        errors.push(`Forbidden field: My Number (${f.slug}) is strictly prohibited by MachiBox runtime`);
      }
      if (seen.has(f.slug)) errors.push(`Duplicate field slug: ${f.slug}`);
      seen.add(f.slug);
      if (!ALLOWED_TYPES.has(f.type || 'text')) errors.push(`Invalid type for ${f.slug}: ${f.type}`);
      if (!ALLOWED_PII.has(f.pii || 'none')) errors.push(`Invalid pii class for ${f.slug}: ${f.pii}`);
      if (!ALLOWED_VISIBILITY.has(f.publicVisibility || 'clerk_only')) {
        errors.push(`Invalid publicVisibility for ${f.slug}: ${f.publicVisibility}`);
      }
    }
  }

  if (!spec.security || typeof spec.security !== 'object') {
    errors.push('security policy object is required');
  } else if (!allowHashedPin) {
    if (!spec.security.clerkPin || !/^\d{4,8}$/.test(String(spec.security.clerkPin))) {
      errors.push('security.clerkPin must be a 4-8 digit PIN string');
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateMigrationSql(sql) {
  const s = String(sql || '').trim();
  if (!s) return { valid: false, error: 'Empty migration SQL' };
  // Strict allowlist: only safe additive ALTER TABLE records ADD COLUMN ...
  const forbidden = /\b(DROP|DELETE|TRUNCATE|ATTACH|DETACH|PRAGMA|VACUUM|UPDATE|INSERT)\b/i;
  if (forbidden.test(s)) {
    return { valid: false, error: 'Migration SQL contains forbidden destructive/unsafe keywords' };
  }
  const stmtPattern = /^ALTER\s+TABLE\s+records\s+ADD\s+COLUMN\s+[a-z][a-z0-9_]{0,40}\s+(TEXT|INTEGER|REAL|BOOLEAN)(\s+DEFAULT\s+('[^']*'|\d+|true|false))?;?$/i;
  const statements = s.split(';').map((x) => x.trim()).filter(Boolean);
  if (statements.length === 0) return { valid: false, error: 'No SQL statements found' };
  for (const stmt of statements) {
    if (!stmtPattern.test(stmt)) {
      return { valid: false, error: `Only safe additive ALTER TABLE records ADD COLUMN statements are allowed. Got: ${stmt}` };
    }
  }
  return { valid: true, statements };
}

export function maskValueByPolicy(value, field) {
  const str = String(value ?? '');
  if (!str) return '';
  const vis = field.publicVisibility || 'clerk_only';
  if (vis === 'public') return str;
  if (vis === 'clerk_only') return '🔒 職員専用';
  if (vis === 'district_only') {
    if (field.pii === 'postal') {
      const digits = str.replace(/[^\d]/g, '');
      return digits.length >= 3 ? `${digits.slice(0, 3)}-****` : '***-****';
    }
    // Keep up to town/district level, mask house numbers
    const m = str.match(/^([^0-9０-９\-]+?町[^0-9０-９\-]{0,6}|[^0-9０-９\-]{2,10})/);
    return m ? `${m[1]}***` : '地区のみ表示';
  }
  if (vis === 'masked') {
    if (field.pii === 'phone') {
      const parts = str.split('-');
      return parts.length === 3 ? `${parts[0]}-****-${parts[2]}` : `***-****-${str.slice(-4)}`;
    }
    if (field.pii === 'name') {
      return `${str.slice(0, 1)}** **`;
    }
    if (field.pii === 'email') {
      const [u, d] = str.split('@');
      return d ? `${u.slice(0, 1)}***@${d}` : '***';
    }
    return str.length > 3 ? `${str.slice(0, 2)}***` : '***';
  }
  return '••••';
}
