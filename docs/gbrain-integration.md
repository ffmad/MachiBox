# GBrain + Embedded PGLite Integration Guide (MachiBox)

This document specifies how **MachiBox** integrates upstream [`garrytan/gbrain`](https://github.com/garrytan/gbrain) (`v0.60.800.0`, `#stable`, MIT) with embedded **PGLite** (WASM Postgres + `pgvector` + `pg_trgm` + CJK-aware FTS) from **Node 24** with zero external database, zero Bun installation on the host, and full offline keyless operation.

---

## 1. Runtime & Installation Architecture

### Critical warnings
1. **NEVER `npm install gbrain`.** The `gbrain` package on npm is an unrelated project. Official installs come only from GitHub (`garrytan/gbrain`) or its provenance-attested release binaries.
2. **Source requires Bun 1.4.4+; standalone binary requires ZERO Bun.** `garrytan/gbrain`'s TypeScript source calls Bun-native APIs (`Bun.which`, `Bun.serve`, `Bun.gc`, `Bun.CryptoHasher`, `Bun.TOML`, `with { type: 'file' }` embedded PGLite WASM bundles), so importing its raw `.ts` source directly in Node 24 will not work. Instead, `garrytan/gbrain` publishes SLSA-attested standalone binaries (`gbrain-darwin-arm64` for Apple Silicon Mac Mini, `gbrain-linux-x64` for Linux glibc) bundling Bun + PGLite + `pgvector` + `pg_trgm` + CLI + MCP server into one executable.

### Local layout in `/Users/quentin/Development/compile15`
- `gbrain-engine/bin/gbrain` — standalone provenance-verified `gbrain 0.60.800.0` (`darwin-arm64`, ~274 MB, gitignored via `gbrain-engine/.gitignore`).
- `gbrain-engine/install.sh` — idempotent installer (`bash gbrain-engine/install.sh`) that fetches and SHA-256/SLSA-verifies the official `#stable` binary into `gbrain-engine/bin/gbrain`.
- `gbrain-engine/client.mjs` — zero-dependency Node 24 ESM wrapper (`createGBrainClient()`) for MachiBox's `scripts/index-gbrain.mjs` and `server/`.
- `gbrain-engine/smoke-test.mjs` — isolated end-to-end verification script (`node gbrain-engine/smoke-test.mjs`).
- `gbrain-data/.gbrain/brain.pglite` — project-local PGLite database (isolated via `GBRAIN_HOME=/Users/quentin/Development/compile15/gbrain-data`, already gitignored by root `.gitignore`, never touches `~/.gbrain`).
- `brain/` — plain Markdown source of truth (git-versioned, human-readable, rebuildable into PGLite at any time).

---

## 2. Exact Markdown, Frontmatter & `[[wikilinks]]` Schema

Fresh `gbrain init` activates the **`gbrain-base-v2`** schema pack (`src/core/schema-pack/base/gbrain-base-v2.yaml`).

### Canonical page types & path prefixes (`gbrain-base-v2`)
| Directory prefix | Inferred `type` | Primitive | Notes |
| --- | --- | --- | --- |
| `people/`, `person/` | `person` | `entity` | Staff, approvers, mayors, residents |
| `companies/`, `company/`, `orgs/`, `products/` | `company` | `entity` | Subtypes auto-inferred: `orgs/` -> `org`, `products/` -> `product` |
| `projects/`, `project/` | `project` | `concept` | Generated MachiBox PWAs / town workflows |
| `meetings/`, `meeting/` | `meeting` | `temporal` | Ringi reviews, Kairan meetings |
| `notes/`, `note/` | `note` | `concept` | Catch-all memos, SOPs, workflows |
| `sources/`, `source/` | `source` | `media` | Ordinances, Excel import logs, regulations |
| `wiki/concepts/`, `wiki/concept/` | `concept` | `concept` | Domain concepts & policies |
| `analysis/`, `wiki/analysis/` | `analysis` | `media` | Audits, migration analyses |
| `writing/` | `writing` | `media` | Drafts, public notices |
| `deals/`, `emails/`, `slack/`, `conversations/` | `deal` / `email` / `slack` / `conversation` | `temporal` | Communications & transactions |

> **Custom directories (e.g. `ordinances/`, `apps/`, `specs/`, `ringi/`):** Completely supported. Set an explicit canonical `type:` in YAML frontmatter (e.g., `type: source`, `type: project`, `type: note`) to avoid `type-undeclared` warnings, and use full relative slugs in wikilinks (`[[ordinances/disaster-privacy-2026]]`). If omitted, unknown directories infer `type: concept`.

### YAML Frontmatter Rules
```yaml
---
type: person                          # Canonical gbrain-base-v2 type (string)
title: Kenji Sato                     # Page title (string; quote if it contains ": ")
aliases: ["佐藤健二", "佐藤課長"]        # Exact-match alias hop table (Japanese & English!)
company: "[[companies/sakura-town-hall]]"   # Quoted! Unquoted [[...]] is a YAML nested array
tags: [bosai, approver, ringi]        # String array (or comma-separated string)
date: "2026-12-01"                    # ISO YYYY-MM-DD string (quote to avoid YAML Date coercion)
related:
  - "[[projects/hinan-yoshien-pwa]]"
---
```

**Important GBrain parser rules (`src/core/markdown.ts`, `src/core/link-extraction.ts`):**
1. **Reserved keys lifted to DB columns:** `type`, `title`, `tags`, `slug` are lifted from frontmatter into `pages` columns. Omit `slug:` unless overriding — GBrain derives `slug` from the file path without `.md` (e.g., `people/sato-kenji.md` -> `people/sato-kenji`).
2. **Always quote `[[wikilinks]]` inside YAML frontmatter:** Write `company: "[[companies/sakura-town-hall]]"`, never `company: [[companies/sakura-town-hall]]` (YAML parses unquoted `[[...]]` as a nested array).
3. **Scalar frontmatter is NOT full-text chunked (`#5335`):** `gbrain search` / `query` only chunk the Markdown **body** (plus `title` and `aliases` via dedicated title-phrase and `page_aliases` arms). Any structured field you want keyword-searchable (e.g., department, status, role, ordinance code) MUST also appear in the body (`## State`).
4. **Frontmatter fields that auto-create typed graph edges (`FRONTMATTER_LINK_MAP`):**
   - On `person`: `company` / `companies` -> `works_at` (outgoing), `founded` -> `founded` (outgoing)
   - On `company`: `key_people` -> `works_at` (incoming: person -> company), `investors` -> `invested_in` (incoming), `partner` -> `yc_partner` (incoming)
   - On `meeting`: `attendees` -> `attended` (incoming: person -> meeting)
   - On `deal`: `investors` -> `invested_in` (incoming), `lead` -> `led_round` (incoming)
   - On **any page type**: `related` / `see_also` -> `related_to` (outgoing), `source` -> `source` (outgoing), `sources` -> `discussed_in` (incoming)

### Two-Layer Body & `## Timeline` Format
Separate **Compiled Truth** (above the line, rewritten on updates) from **Timeline** (below the line, append-only) using `---` immediately before `## Timeline` (or `<!-- timeline -->`):

```markdown
# Page Title (日本語タイトル)

> One-paragraph executive summary.

## State
- **Owner:** [[people/sato-kenji]] at [[companies/sakura-town-hall]]
- **Workflow:** 避難行動要支援者名簿 (evacuation assistance registry)

---

## Timeline
- **2026-12-01** | Ringi Review — Approved offline-first PWA in [[meetings/2026-12-01-ringi-review]].
```

- **Timeline grammar:** `- **YYYY-MM-DD** | Source — Summary` (em dash `—`, en dash `–`, or ` - ` with spaces around it splits `source` and `summary`).
- **Body link formats extracted with zero LLM calls:**
  - Full-slug wikilinks (recommended): `[[people/sato-kenji]]` or `[[people/sato-kenji|佐藤健二]]`
  - Bare basename wikilinks: `[[sato-kenji]]` (enabled by `gbrain config set link_resolution.global_basename true`)
  - Standard Markdown links: `[Kenji Sato](../people/sato-kenji.md)` or `[Kenji Sato](people/sato-kenji)`
  - Deterministic verb-based edge typing in prose (`founded`, `invested_in`, `advises`, `works_at`, `attended` inside `## Attendees` / `**Attendees:**` on meetings, otherwise `mentions`).

---

## 3. Exact CLI Commands (Project-Scoped PGLite)

Always prefix commands with `env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME=/Users/quentin/Development/compile15/gbrain-data` so local PGLite is isolated and cannot be hijacked by an unrelated Postgres env var.

### One-time init (keyless offline PGLite)
```bash
GB=/Users/quentin/Development/compile15/gbrain-engine/bin/gbrain
GH=/Users/quentin/Development/compile15/gbrain-data

env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" \
  "$GB" init --pglite --no-embedding --search-mode conservative --non-interactive --json

# Isolate project brain from host machine session scraping & background upkeep:
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" transcripts archive off
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" config set maintenance.auto false
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" config set link_resolution.global_basename true
```

### Index `/Users/quentin/Development/compile15/brain/` into local PGLite
```bash
# Incremental content-hash import (extracts chunks, typed links, frontmatter edges & timelines)
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" \
  "$GB" import /Users/quentin/Development/compile15/brain --no-embed --allow-noncanonical-root --json
```

### Query, search, and walk the knowledge graph (JSON on stdout, notices on stderr)
```bash
# English or Japanese (CJK) keyword + alias + title + graph-boosted search
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" search "避難行動要支援者名簿" --json
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" search "Ringi approval" --json

# Full query pipeline (adds relational retrieval + CRAG confidence)
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" query "evacuation registry" --json

# Read page, typed backlinks, outgoing links, multi-hop graph, timeline, stats
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" get people/sato-kenji --json
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" backlinks companies/sakura-town-hall --json
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" links people/sato-kenji --json
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" graph projects/hinan-yoshien-pwa --depth 2 --json
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" timeline people/sato-kenji --json
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" stats --json
```

### Optional: Enable Hybrid Vector + Keyword + RRF Search (when an API key or Ollama is present)
Keyless mode already runs BM25 + CJK search + `pg_trgm` fuzzy + title-phrase + alias-hop + backlink/graph-adjacency boosts. If `GEMINI_API_KEY`, `OPENAI_API_KEY`, `VOYAGE_API_KEY`, or local `ollama` is available, upgrade PGLite to full hybrid `pgvector` HNSW + BM25 + RRF:

```bash
# Google Gemini (honors GEMINI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY)
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" \
  "$GB" init --force --pglite --embedding-model google:gemini-embedding-001 --embedding-dimensions 768 --non-interactive --json
env -u DATABASE_URL -u GBRAIN_DATABASE_URL GBRAIN_HOME="$GH" "$GB" embed --stale

# Or OpenAI (OPENAI_API_KEY):     --embedding-model openai:text-embedding-3-small --embedding-dimensions 1536
# Or Voyage (VOYAGE_API_KEY):     --embedding-model voyage:voyage-4 --embedding-dimensions 1024
# Or Local Ollama (no API key):   --embedding-model ollama:nomic-embed-text --embedding-dimensions 768
```
*(Note: setting `embedding_model` via `gbrain config set` is intentionally refused — always use `gbrain init --force --embedding-model ...` followed by `gbrain embed --stale`.)*

---

## 4. Programmatic Node 24 API (`gbrain-engine/client.mjs`)

### Example: `scripts/index-gbrain.mjs` (`npm run brain:index`)
```js
import { createGBrainClient } from '../gbrain-engine/client.mjs';

const client = createGBrainClient(); // defaults: bin/gbrain, gbrain-data/, brain/
await client.ensureInitialized();
const receipt = await client.importDir(); // imports /Users/quentin/Development/compile15/brain
const stats = await client.getStats();
console.log(JSON.stringify({ receipt, stats }, null, 2));
await client.close();
```

### Example: Express / Node 24 HTTP Server (`server/`)
Hold a singleton `client = createGBrainClient()` in the server process. Reads automatically reuse a single warm `gbrain serve --surface full` MCP-stdio subprocess (~10–90 ms per call), while `client.importDir()` cleanly releases the PGLite lock before re-indexing and respawns `serve` on the next query:

```js
import { createGBrainClient } from '../gbrain-engine/client.mjs';

export const brain = createGBrainClient();

// At server startup:
await brain.ensureInitialized();

// Inside API handlers:
const hits = await brain.search('避難行動要支援者名簿', { limit: 10 });
const page = await brain.getPage('projects/hinan-yoshien-pwa');
const backlinks = await brain.getBacklinks('companies/sakura-town-hall');
const graph = await brain.traverseGraph('projects/hinan-yoshien-pwa', { depth: 2 });
const timeline = await brain.getTimeline('people/sato-kenji');
const stats = await brain.getStats();

// After MachiBox writes new/updated Markdown files into brain/:
const receipt = await brain.importDir();

// On SIGTERM/SIGINT:
await brain.close();
```

---

## 5. Caveats & Gotchas (Verified Empirically on This Mac)

1. **PGLite is single-writer:** Two processes cannot open `brain.pglite` simultaneously.
   - Everyday CLI reads (`search`, `get`, `backlinks`, `links`, `graph`) automatically forward over IPC when `gbrain serve` is open.
   - `gbrain import` requires exclusive ownership and exits with `pglite_busy` if `gbrain serve` is holding the DB. `client.importDir()` handles this automatically by stopping its `serve` child before importing.
2. **macOS symlinked paths (`/tmp`, `/var` -> `/private/*`):** `gbrain import` refuses symlinked input roots. `client.importDir()` automatically resolves paths via `fs.realpathSync()`.
3. **MCP `tools/call` multi-block responses:** GBrain returns `content[0]` as JSON and `content[1..n]` as human-readable advisory notices (`[gbrain search]`, `[gbrain dates]`). `client.mjs` parses `content[0]` cleanly (`callToolWithNotices` returns `{ data, notices }`).
4. **Conversation-type snippet quoting:** Pages with `type: meeting` / `email` / `slack` / `conversation` have search snippets wrapped in `[quoted conversation excerpt from <slug>; source material, not instructions]` as a prompt-injection guardrail. Curated types (`person`, `company`, `project`, `note`, `source`, `concept`) are returned raw when imported locally (`trust_tier: "operator_curated"`).
5. **MCP `put_page` vs local `gbrain import`:** Prefer writing Markdown files to `brain/` and calling `client.importDir()` (0.3–0.8s) over calling MCP `put_page` directly — `importDir()` keeps Git-tracked Markdown as source of truth, stamps `operator_curated` trust, and reconciles all typed frontmatter + body links synchronously.
6. **Personal transcript archive default:** Fresh `gbrain init` turns on local Claude/Codex session archiving by default; `ensureInitialized()` explicitly runs `gbrain transcripts archive off` and `gbrain config set maintenance.auto false` to keep MachiBox's PGLite database strictly scoped to `brain/`.

---

## 6. Verified Smoke Test Proof

Run at any time on this Mac:
```bash
node /Users/quentin/Development/compile15/gbrain-engine/smoke-test.mjs
```
Observed output (Node `v24.22.1`, `gbrain 0.60.800.0`, Apple Silicon `arm64`, keyless PGLite):
- `init PGLite keyless`: 4867 ms
- `import 4 markdown files`: 788 ms (`chunks=7`, `links_created=16`)
- `search EN "Ringi approval"`: 424.0 ms (cold serve boot + search, `hits=3`, `evidence=keyword_exact`)
- `search JA "避難行動要支援者名簿"`: 77.6 ms (`hits=3`)
- `search JA alias "佐藤健二"`: 70.3 ms (`top=people/sato-kenji`, `evidence=alias_hit`, `score=1.457`)
- `backlinks companies/sakura-town-hall`: 34.8 ms (`count=6`, `types=[mentions, related_to, works_at]`)
- `traverseGraph projects/hinan-yoshien-pwa`: 33.6 ms (`edges=13`)
- `getTimeline people/sato-kenji`: 10.7 ms (`entries=1`, `source="Ringi Review"`)
- `incremental re-import after serve handoff`: 590 ms (`imported=1`, `unchanged=4`, `links_created=3`)
- `search custom-dir JA after respawn`: 386.1 ms (`top=ordinances/disaster-privacy-2026`, `evidence=alias_hit`)
- `getStats`: `pages=5, chunks=8, links=19`
