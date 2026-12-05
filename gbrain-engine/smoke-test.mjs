#!/usr/bin/env node
/**
 * End-to-end smoke test for MachiBox's garrytan/gbrain + embedded PGLite setup.
 *
 * Uses an isolated temp directory (never mutates gbrain-data/ or brain/) to prove:
 *   1. PGLite keyless initialization (no Bun, no API keys, no external DB)
 *   2. Markdown import with YAML frontmatter, [[wikilinks]], and ## Timeline
 *   3. English & Japanese (CJK) keyword search + Japanese alias hop
 *   4. Typed knowledge graph edges (frontmatter + body) + BFS traversal
 *   5. Incremental re-import without duplicates
 *   6. Warm persistent MCP-stdio query latency from Node 24
 */

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { createGBrainClient } from './client.mjs';

const workDir = mkdtempSync(join(tmpdir(), 'machibox-gbrain-smoke-'));
const brainHome = join(workDir, 'home');
const sampleBrainDir = join(workDir, 'brain');

function writeNote(relPath, content) {
  const full = join(sampleBrainDir, relPath);
  mkdirSync(join(full, '..'), { recursive: true });
  writeFileSync(full, content, 'utf8');
}

const client = createGBrainClient({ brainHome, brainDir: sampleBrainDir });

try {
  // 1. Seed bilingual Japanese + English sample Markdown pages
  writeNote(
    'people/sato-kenji.md',
    `---
type: person
title: Kenji Sato
aliases: ["佐藤健二", "佐藤課長"]
company: "[[companies/sakura-town-hall]]"
tags: [bosai, ringi]
---
# Kenji Sato (佐藤健二)

> Director of Disaster Prevention (防災対策課長) at [[companies/sakura-town-hall]]. Final Ringi approver (稟議決裁権者) for evacuation registries.

## State
- **Role:** Director of Disaster Prevention (防災対策課長)
- **Organization:** [[companies/sakura-town-hall]]
- **Projects:** [[projects/hinan-yoshien-pwa]]

---

## Timeline
- **2026-12-01** | Ringi Review — Approved offline-first PWA architecture for 避難行動要支援者名簿 in [[meetings/2026-12-01-ringi-review]].
`,
  );

  writeNote(
    'companies/sakura-town-hall.md',
    `---
type: company
subtype: org
title: Sakura Town Hall
aliases: ["桜町役場"]
key_people:
  - "[[people/sato-kenji]]"
tags: [municipality]
---
# Sakura Town Hall (桜町役場)

> Rural Japanese town hall running MachiBox on a local Mac Mini to replace Kami-Excel (神Excel) workflows with offline Vue 3 PWAs.

## State
- **Workflows:** 避難行動要支援者名簿 (evacuation assistance registry), 道路補修 (road repair intake), 稟議・回覧 (Ringi/Kairan).

---

## Timeline
- **2026-11-28** | Intake — Uploaded hinan-yoshien-meibo-kami-excel.xlsx for [[projects/hinan-yoshien-pwa]].
`,
  );

  writeNote(
    'projects/hinan-yoshien-pwa.md',
    `---
type: project
title: Evacuation Assistance Registry PWA
aliases: ["避難行動要支援者名簿PWA"]
related:
  - "[[companies/sakura-town-hall]]"
  - "[[people/sato-kenji]]"
tags: [pwa, disaster-response, sqlite]
---
# Evacuation Assistance Registry PWA (避難行動要支援者名簿)

> Spec-driven Vue 3 PWA replacing the legacy merged-cell Excel sheet for residents needing evacuation support.

## State
- **Sponsor:** [[people/sato-kenji]] at [[companies/sakura-town-hall]]
- **Storage:** Local SQLite on town hall Mac Mini; zero cloud PII egress.

---

## Timeline
- **2026-12-01** | Approval — Passed Ringi gate at [[meetings/2026-12-01-ringi-review]].
`,
  );

  writeNote(
    'meetings/2026-12-01-ringi-review.md',
    `---
type: meeting
title: Ringi Review for Evacuation Registry PWA
date: "2026-12-01"
attendees:
  - "[[people/sato-kenji]]"
related:
  - "[[projects/hinan-yoshien-pwa]]"
tags: [ringi, governance]
---
# Ringi Review for Evacuation Registry PWA

> Formal Ringi (稟議) review verifying on-premises privacy and offline roster access.

## Attendees
- [[people/sato-kenji]]

## Key Decisions
- Approved [[projects/hinan-yoshien-pwa]] for pilot rollout at [[companies/sakura-town-hall]].
`,
  );

  // 2. Initialize keyless PGLite brain
  let t0 = performance.now();
  const initRes = await client.ensureInitialized();
  assert.equal(initRes.status, 'success');
  assert.equal(initRes.engine, 'pglite');
  console.log(`[PASS] init PGLite keyless (${(performance.now() - t0).toFixed(0)}ms): ${initRes.path}`);

  // 3. Initial import
  t0 = performance.now();
  const imp1 = await client.importDir(sampleBrainDir);
  assert.equal(imp1.status, 'success');
  assert.equal(imp1.imported, 4);
  assert.equal(imp1.errors, 0);
  assert.ok(imp1.links_created >= 10, `Expected >=10 links, got ${imp1.links_created}`);
  console.log(
    `[PASS] import 4 markdown files (${(performance.now() - t0).toFixed(0)}ms): chunks=${imp1.chunks}, links_created=${imp1.links_created}`,
  );

  // 4. Warm MCP-stdio queries (EN + JA + alias + backlinks + graph + timeline + stats)
  t0 = performance.now();
  const enHits = await client.search('Ringi approval', { limit: 5 });
  assert.ok(Array.isArray(enHits) && enHits.length >= 2);
  console.log(
    `[PASS] search EN "Ringi approval" (${(performance.now() - t0).toFixed(1)}ms): hits=${enHits.length}, top=${enHits[0].slug} (evidence=${enHits[0].evidence})`,
  );

  t0 = performance.now();
  const jaHits = await client.search('避難行動要支援者名簿', { limit: 5 });
  assert.ok(Array.isArray(jaHits) && jaHits.length >= 3);
  console.log(
    `[PASS] search JA "避難行動要支援者名簿" (${(performance.now() - t0).toFixed(1)}ms): hits=${jaHits.length}, top=${jaHits[0].slug}`,
  );

  t0 = performance.now();
  const aliasHits = await client.search('佐藤健二', { limit: 3 });
  assert.equal(aliasHits[0]?.slug, 'people/sato-kenji');
  assert.equal(aliasHits[0]?.evidence, 'alias_hit');
  console.log(
    `[PASS] search JA alias "佐藤健二" (${(performance.now() - t0).toFixed(1)}ms): top=${aliasHits[0].slug} (evidence=${aliasHits[0].evidence}, score=${aliasHits[0].score.toFixed(3)})`,
  );

  t0 = performance.now();
  const backlinks = await client.getBacklinks('companies/sakura-town-hall');
  const linkTypes = new Set(backlinks.map((b) => b.link_type));
  assert.ok(linkTypes.has('works_at'), `Expected works_at edge, got ${[...linkTypes]}`);
  assert.ok(linkTypes.has('related_to'), `Expected related_to edge, got ${[...linkTypes]}`);
  console.log(
    `[PASS] backlinks companies/sakura-town-hall (${(performance.now() - t0).toFixed(1)}ms): count=${backlinks.length}, types=[${[...linkTypes].join(', ')}]`,
  );

  t0 = performance.now();
  const graph = await client.traverseGraph('projects/hinan-yoshien-pwa', { depth: 2 });
  assert.ok(Array.isArray(graph) && graph.length >= 3);
  console.log(
    `[PASS] traverseGraph projects/hinan-yoshien-pwa (${(performance.now() - t0).toFixed(1)}ms): edges=${graph.length}`,
  );

  t0 = performance.now();
  const timeline = await client.getTimeline('people/sato-kenji');
  assert.ok(Array.isArray(timeline) && timeline.length >= 1);
  assert.equal(timeline[0].source, 'Ringi Review');
  console.log(
    `[PASS] getTimeline people/sato-kenji (${(performance.now() - t0).toFixed(1)}ms): entries=${timeline.length}, source="${timeline[0].source}"`,
  );

  // 5. Incremental re-import while serve was open (verifies clean lock handoff!)
  writeNote(
    'ordinances/disaster-privacy-2026.md',
    `---
type: source
title: Disaster Data Privacy Ordinance
aliases: ["災害時個人情報保護条例"]
related:
  - "[[projects/hinan-yoshien-pwa]]"
tags: [ordinance, privacy]
---
# Disaster Data Privacy Ordinance (災害時個人情報保護条例)

> Requires [[projects/hinan-yoshien-pwa]] to keep all evacuation records strictly on-premises at [[companies/sakura-town-hall]].
`,
  );

  t0 = performance.now();
  const imp2 = await client.importDir(sampleBrainDir);
  assert.equal(imp2.imported, 1);
  assert.equal(imp2.unchanged, 4);
  console.log(
    `[PASS] incremental re-import after serve handoff (${(performance.now() - t0).toFixed(0)}ms): imported=${imp2.imported}, unchanged=${imp2.unchanged}, links_created=${imp2.links_created}`,
  );

  // 6. Verify serve transparently respawns and sees the new custom-dir page
  t0 = performance.now();
  const customHit = await client.search('災害時個人情報保護条例', { limit: 3 });
  assert.equal(customHit[0]?.slug, 'ordinances/disaster-privacy-2026');
  assert.equal(customHit[0]?.evidence, 'alias_hit');
  console.log(
    `[PASS] search custom-dir JA after respawn (${(performance.now() - t0).toFixed(1)}ms): top=${customHit[0].slug} (evidence=${customHit[0].evidence})`,
  );

  const stats = await client.getStats();
  assert.equal(stats.page_count, 5);
  console.log(`[PASS] getStats: pages=${stats.page_count}, chunks=${stats.chunk_count}, links=${stats.link_count}`);

  console.log('\nALL GBRAIN + PGLITE SMOKE CHECKS PASSED.');
} finally {
  await client.close();
  rmSync(workDir, { recursive: true, force: true });
}
