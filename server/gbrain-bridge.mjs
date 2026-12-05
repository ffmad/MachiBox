import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Local Municipal Knowledge Brain bridge.
 * Reads GBrain-formatted Markdown (YAML frontmatter + [[wikilinks]]) from ./brain/
 * and integrates with installed garrytan/gbrain (PGLite hybrid search) when available.
 */

const BRAIN_DIR = path.resolve(process.cwd(), 'brain');

function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let val = kv[2].trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      val = val
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    } else if (val === 'true') val = true;
    else if (val === 'false') val = false;
    else val = val.replace(/^["']|["']$/g, '');
    meta[key] = val;
  }
  return { meta, body: m[2] };
}

function extractWikilinks(text) {
  const links = new Set();
  for (const m of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
    links.add(m[1].split('|')[0].trim());
  }
  return [...links];
}

function walkMarkdown(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMarkdown(full, base));
    } else if (entry.name.endsWith('.md')) {
      const rel = path.relative(base, full).replace(/\\/g, '/');
      const slug = rel.replace(/\.md$/, '');
      const raw = fs.readFileSync(full, 'utf8');
      const { meta, body } = parseFrontmatter(raw);
      const wikilinks = extractWikilinks(raw);
      results.push({
        slug,
        path: rel,
        title: meta.title || slug,
        type: meta.type || (rel.startsWith('regulations/') ? 'regulation' : 'note'),
        category: meta.category || 'general',
        piiLevel: meta.pii_level || 'medium',
        myNumberRisk: Boolean(meta.my_number_risk),
        offlineRequired: Boolean(meta.offline_required),
        tags: Array.isArray(meta.tags) ? meta.tags : [],
        wikilinks,
        excerpt: body.replace(/^#+\s*/gm, '').trim().slice(0, 320),
        body,
      });
    }
  }
  return results;
}

export function listBrainDocs() {
  const docs = walkMarkdown(BRAIN_DIR);
  const useCases = docs.filter((d) => d.path.startsWith('use-cases/'));
  const regulations = docs.filter((d) => d.path.startsWith('regulations/'));
  const appLogs = docs.filter((d) => d.path.startsWith('apps/'));
  return {
    totalDocs: docs.length,
    useCases,
    regulations,
    appLogs,
    docs,
  };
}

let cachedGbrainCmd = undefined;

async function detectGbrainBinary() {
  if (cachedGbrainCmd !== undefined) return cachedGbrainCmd;
  const candidates = [
    path.resolve(process.cwd(), 'gbrain-engine/bin/gbrain.mjs'),
    path.resolve(process.cwd(), 'gbrain-engine/node_modules/.bin/gbrain'),
    path.resolve(process.cwd(), 'node_modules/.bin/gbrain'),
    'gbrain',
  ];
  for (const bin of candidates) {
    try {
      if (bin !== 'gbrain' && !fs.existsSync(bin)) continue;
      await execFileAsync(bin, ['--version'], { timeout: 3000 });
      cachedGbrainCmd = bin;
      return bin;
    } catch {
      // try next
    }
  }
  cachedGbrainCmd = null;
  return null;
}

export async function getGbrainStatus() {
  const bin = await detectGbrainBinary();
  const { totalDocs, useCases, regulations, appLogs } = listBrainDocs();
  const pgliteDir = path.resolve(process.cwd(), 'gbrain-data');
  const pgliteInitialized = fs.existsSync(pgliteDir) && fs.readdirSync(pgliteDir).length > 0;
  return {
    engine: bin ? 'garrytan/gbrain (PGLite)' : 'MachiBox GBrain Markdown Graph',
    binaryPath: bin,
    pgliteInitialized,
    brainDir: BRAIN_DIR,
    counts: {
      total: totalDocs,
      useCases: useCases.length,
      regulations: regulations.length,
      appLogs: appLogs.length,
    },
  };
}

export async function queryBrain(queryText, limit = 5) {
  const docs = walkMarkdown(BRAIN_DIR);
  const bin = await detectGbrainBinary();

  // Attempt native garrytan/gbrain hybrid query first if binary & PGLite index exist
  if (bin && fs.existsSync(path.resolve(process.cwd(), 'gbrain-data'))) {
    try {
      const { stdout } = await execFileAsync(bin, ['query', queryText, '--json', '--limit', String(limit)], {
        cwd: process.cwd(),
        env: { ...process.env, GBRAIN_DIR: BRAIN_DIR, GBRAIN_DATA_DIR: path.resolve(process.cwd(), 'gbrain-data') },
        timeout: 6000,
      });
      const parsed = JSON.parse(stdout);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { engine: 'garrytan/gbrain (PGLite)', query: queryText, results: parsed };
      }
    } catch {
      // Graceful fallback to local Markdown graph traversal below
    }
  }

  // Deterministic local Markdown + [[wikilink]] graph scoring
  const tokens = String(queryText || '')
    .toLowerCase()
    .split(/[\s,、。・\/_-]+/)
    .filter((t) => t.length >= 2);

  const scored = docs.map((doc) => {
    const hay = `${doc.title} ${doc.tags.join(' ')} ${doc.category} ${doc.body}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (doc.title.toLowerCase().includes(tok)) score += 6;
      if (doc.tags.some((t) => t.toLowerCase().includes(tok))) score += 4;
      if (hay.includes(tok)) score += 2;
    }
    // Always boost key evacuation / regulation docs slightly if query matches municipal PII
    if (/避難|要支援|evac|roster|名簿/i.test(queryText) && /evac|避難/i.test(doc.title + doc.slug)) score += 10;
    if (/マイナンバー|pii|個人|安全|security/i.test(queryText) && doc.type === 'regulation') score += 5;
    return { ...doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((d) => d.score > 0).slice(0, limit);
  const finalHits = top.length > 0 ? top : docs.slice(0, limit);

  // Follow 1-hop [[wikilinks]] to pull linked regulations automatically
  const linkedSlugs = new Set();
  for (const hit of finalHits) {
    for (const wl of hit.wikilinks) linkedSlugs.add(wl);
  }
  const linkedRegulations = docs.filter(
    (d) => linkedSlugs.has(d.slug) && !finalHits.some((h) => h.slug === d.slug)
  );

  return {
    engine: bin ? 'garrytan/gbrain + Markdown Graph' : 'GBrain Markdown + [[wikilinks]] Graph',
    query: queryText,
    results: finalHits.map(({ body, ...rest }) => rest),
    linkedRegulations: linkedRegulations.map(({ body, ...rest }) => rest),
  };
}

export function recordAppInBrain(appSlug, spec, summaryNote) {
  const appsDir = path.join(BRAIN_DIR, 'apps');
  fs.mkdirSync(appsDir, { recursive: true });
  const mdPath = path.join(appsDir, `${appSlug}.md`);
  const now = new Date().toISOString();
  const piiFields = (spec.fields || []).filter((f) => f.pii !== 'none').map((f) => f.slug);
  const content = `---
id: app-${appSlug}
type: municipal-app
title: "${spec.titleJa} (${spec.titleEn})"
slug: ${appSlug}
version: ${spec.version || 1}
theme: ${spec.theme || 'civic-paper'}
updated_at: ${now}
tags: [machibox, deployed-app, local-sqlite, pwa]
related: ["[[regulations/my-number-act]]", "[[regulations/appi-local-gov]]", "[[regulations/three-layer-separation]]"]
---

# ${spec.titleJa} (${spec.titleEn})

- **App Slug:** \`${appSlug}\`
- **Version:** v${spec.version || 1}
- **PII-Protected Columns:** ${piiFields.length ? piiFields.join(', ') : 'None'}
- **My Number Blocked:** Enforced locally at import
- **Last Ringi / Kairan Note:** ${summaryNote}

## Active Fields
${(spec.fields || []).map((f) => `- \`${f.slug}\` (${f.label}) — type: \`${f.type}\`, pii: \`${f.pii}\`, public: \`${f.publicVisibility}\``).join('\n')}
`;
  fs.writeFileSync(mdPath, content, 'utf8');
  return mdPath;
}
