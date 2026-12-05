import fs from 'node:fs';
import path from 'node:path';
import { createGBrainClient } from '../gbrain-engine/client.mjs';

/**
 * Local Municipal Knowledge Brain bridge.
 * Uses REAL garrytan/gbrain (embedded PGLite + CJK FTS + [[wikilinks]] graph) via
 * gbrain-engine/client.mjs when binary is installed, with seamless Markdown-graph fallback.
 */

const BRAIN_DIR = path.resolve(process.cwd(), 'brain');
const GBRAIN_BIN = path.resolve(process.cwd(), 'gbrain-engine/bin/gbrain');

let gbrainClient = null;
let gbrainReady = false;
let gbrainLastStats = null;

function hasGbrainBinary() {
  return fs.existsSync(GBRAIN_BIN);
}

async function getClient() {
  if (!hasGbrainBinary()) return null;
  if (!gbrainClient) {
    gbrainClient = createGBrainClient({
      env: {
        ...(process.env.GEMINI_API_KEY
          ? { GEMINI_API_KEY: process.env.GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY: process.env.GEMINI_API_KEY }
          : {}),
        ...(process.env.OPENAI_API_KEY ? { OPENAI_API_KEY: process.env.OPENAI_API_KEY } : {}),
      },
    });
  }
  if (!gbrainReady) {
    await gbrainClient.ensureInitialized();
    const stats = await gbrainClient.getStats().catch(() => null);
    gbrainLastStats = stats;
    const pageCount = stats?.page_count ?? stats?.pages ?? stats?.total_pages ?? 0;
    if (pageCount === 0 && fs.existsSync(BRAIN_DIR)) {
      await gbrainClient.importDir().catch(() => {});
      gbrainLastStats = await gbrainClient.getStats().catch(() => stats);
    }
    gbrainReady = true;
  }
  return gbrainClient;
}

export async function closeGbrainClient() {
  if (gbrainClient) {
    await gbrainClient.close().catch(() => {});
    gbrainClient = null;
    gbrainReady = false;
  }
}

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

export async function getGbrainStatus() {
  const { totalDocs, useCases, regulations, appLogs } = listBrainDocs();
  const hasBin = hasGbrainBinary();
  let pgliteStats = gbrainLastStats;
  if (hasBin && !pgliteStats) {
    try {
      const client = await getClient();
      pgliteStats = await client.getStats();
      gbrainLastStats = pgliteStats;
    } catch {
      // ignore
    }
  }
  return {
    engine: hasBin ? 'garrytan/gbrain v0.60 (PGLite + CJK FTS + Graph)' : 'MachiBox GBrain Markdown Graph',
    nativeGbrainInstalled: hasBin,
    pgliteStats,
    brainDir: BRAIN_DIR,
    counts: {
      total: totalDocs,
      useCases: useCases.length,
      regulations: regulations.length,
      appLogs: appLogs.length,
    },
  };
}

export async function reindexGbrain() {
  if (!hasGbrainBinary()) return { ok: false, engine: 'fallback' };
  const client = await getClient();
  const receipt = await client.importDir();
  const stats = await client.getStats();
  gbrainLastStats = stats;
  return { ok: true, engine: 'garrytan/gbrain (PGLite)', receipt, stats };
}

export async function getDocWithGraph(slug) {
  const { docs } = listBrainDocs();
  const doc = docs.find((d) => d.slug === slug);
  if (!doc) return null;

  // Compute local incoming backlinks from markdown
  const localBacklinks = docs
    .filter((d) => d.slug !== slug && d.wikilinks.includes(slug))
    .map((d) => ({ slug: d.slug, title: d.title, type: d.type, relation: 'mentions' }));

  let pgliteBacklinks = null;
  let pgliteGraph = null;
  if (hasGbrainBinary()) {
    try {
      const client = await getClient();
      const bl = await client.getBacklinks(slug);
      const gr = await client.traverseGraph(slug, { depth: 1 });
      const rawArr = Array.isArray(bl) ? bl : bl?.backlinks || bl?.results || [];
      const seen = new Set();
      pgliteBacklinks = [];
      for (const item of rawArr) {
        const s = String(item.from_slug || item.slug || item.source_slug || '').replace(/\.md$/, '');
        if (!s || seen.has(s)) continue;
        seen.add(s);
        pgliteBacklinks.push({
          slug: s,
          linkType: item.link_type || 'mentions',
          context: item.context || '',
        });
      }
      pgliteGraph = gr || null;
    } catch {
      // Fallback to local backlinks cleanly
    }
  }

  return {
    ...doc,
    backlinks: pgliteBacklinks?.length ? pgliteBacklinks : localBacklinks,
    graphEdgeCount: Array.isArray(pgliteGraph)
      ? pgliteGraph.length
      : pgliteGraph?.edges?.length ??
        pgliteGraph?.links?.length ??
        (doc.wikilinks.length + localBacklinks.length),
    graphEngine: pgliteBacklinks?.length ? 'garrytan/gbrain PGLite Graph' : 'Markdown [[wikilinks]] Graph',
  };
}

export async function queryBrain(queryText, limit = 6) {
  const docs = walkMarkdown(BRAIN_DIR);
  const docsBySlug = new Map(docs.map((d) => [d.slug, d]));

  // 1. Try REAL garrytan/gbrain PGLite search first!
  if (hasGbrainBinary()) {
    try {
      const client = await getClient();
      const rawRes = await client.search(queryText, { limit });
      const hitsArr = Array.isArray(rawRes) ? rawRes : rawRes?.results || rawRes?.hits || [];
      if (hitsArr.length > 0) {
        const mapped = hitsArr.map((h) => {
          const slug = (h.slug || h.page_slug || '').replace(/\.md$/, '');
          const local = docsBySlug.get(slug);
          return {
            slug,
            title: local?.title || h.title || slug,
            type: local?.type || h.type || 'note',
            category: local?.category || 'municipal',
            piiLevel: local?.piiLevel || 'medium',
            myNumberRisk: local?.myNumberRisk || false,
            offlineRequired: local?.offlineRequired || false,
            tags: local?.tags || [],
            wikilinks: local?.wikilinks || [],
            score: h.score ?? h.rank ?? 1,
            evidence: h.evidence || 'pglite_fts',
            excerpt: h.snippet || h.excerpt || local?.excerpt || '',
          };
        });
        const linkedSlugs = new Set();
        for (const hit of mapped) {
          for (const wl of hit.wikilinks || []) linkedSlugs.add(wl);
        }
        const linkedRegulations = docs
          .filter((d) => linkedSlugs.has(d.slug) && !mapped.some((m) => m.slug === d.slug))
          .map(({ body, ...rest }) => rest);

        return {
          engine: 'garrytan/gbrain v0.60 (PGLite + CJK FTS)',
          query: queryText,
          results: mapped,
          linkedRegulations,
        };
      }
    } catch (err) {
      console.warn('[MachiBox GBrain] PGLite search fallback:', err.message);
    }
  }

  // 2. Deterministic local Markdown + [[wikilinks]] graph fallback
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
    if (/避難|要支援|evac|roster|名簿/i.test(queryText) && /evac|避難/i.test(doc.title + doc.slug)) score += 10;
    if (/マイナンバー|pii|個人|安全|security/i.test(queryText) && doc.type === 'regulation') score += 5;
    return { ...doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((d) => d.score > 0).slice(0, limit);
  const finalHits = top.length > 0 ? top : docs.slice(0, limit);

  const linkedSlugs = new Set();
  for (const hit of finalHits) {
    for (const wl of hit.wikilinks) linkedSlugs.add(wl);
  }
  const linkedRegulations = docs
    .filter((d) => linkedSlugs.has(d.slug) && !finalHits.some((h) => h.slug === d.slug))
    .map(({ body, ...rest }) => rest);

  return {
    engine: 'GBrain Markdown + [[wikilinks]] Graph',
    query: queryText,
    results: finalHits.map(({ body, ...rest }) => rest),
    linkedRegulations,
  };
}

export function recordAppInBrain(appSlug, spec, summaryNote) {
  const appsDir = path.join(BRAIN_DIR, 'apps');
  fs.mkdirSync(appsDir, { recursive: true });
  const mdPath = path.join(appsDir, `${appSlug}.md`);
  const now = new Date().toISOString();
  const piiFields = (spec.fields || []).filter((f) => f.pii !== 'none').map((f) => f.slug);

  // Preserve previous ## Timeline entries instead of overwriting!
  let existingTimeline = '';
  if (fs.existsSync(mdPath)) {
    const prev = fs.readFileSync(mdPath, 'utf8');
    const idx = prev.indexOf('## Timeline');
    if (idx !== -1) {
      existingTimeline = prev.slice(idx + '## Timeline'.length).trim();
    }
  }
  const newEntry = `- **${now.slice(0, 10)}** | MachiBox Ringi Gate — ${summaryNote}`;
  const timelineBlock = existingTimeline ? `${existingTimeline}\n${newEntry}` : newEntry;

  const content = `---
id: app-${appSlug}
type: project
title: "${spec.titleJa} (${spec.titleEn})"
aliases: ["${spec.titleJa}", "${appSlug}"]
tags: [machibox, deployed-app, local-sqlite, pwa]
related: ["[[regulations/my-number-act]]", "[[regulations/appi-local-gov]]", "[[regulations/three-layer-separation]]"]
---

# ${spec.titleJa} (${spec.titleEn})

## State
- **App Slug:** \`${appSlug}\`
- **Version:** v${spec.version || 1}
- **PII-Protected Columns:** ${piiFields.length ? piiFields.join(', ') : 'None'}
- **My Number Blocked:** Enforced locally at import
- **Last Ringi / Kairan Note:** ${summaryNote}

## Active Fields
${(spec.fields || []).map((f) => `- \`${f.slug}\` (${f.label}) — type: \`${f.type}\`, pii: \`${f.pii}\`, public: \`${f.publicVisibility}\``).join('\n')}

---

## Timeline
${timelineBlock}
`;
  fs.writeFileSync(mdPath, content, 'utf8');
  return mdPath;
}
