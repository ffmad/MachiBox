/**
 * Zero-dependency Node 24 ESM client for garrytan/gbrain + embedded PGLite.
 *
 * Uses the standalone provenance-verified `gbrain-engine/bin/gbrain` binary
 * (no Bun required on the host) with a project-scoped `GBRAIN_HOME` so MachiBox's
 * PGLite database lives cleanly inside `<repo>/gbrain-data/.gbrain/brain.pglite`
 * and never touches the developer's personal `~/.gbrain`.
 *
 * Concurrency model (PGLite is single-writer):
 * - Interactive queries (`search`, `query`, `getPage`, `getBacklinks`, `getLinks`,
 *   `traverseGraph`, `getTimeline`, `listPages`, `getStats`, etc.) multiplex over
 *   ONE persistent `gbrain serve --surface full` MCP-stdio child process (~10-90ms
 *   warm latency, zero cold-start overhead).
 * - Batch filesystem indexing (`importDir`, `ensureInitialized`, `enableEmbeddings`,
 *   `embedStale`) cleanly stops the resident `serve` process first so PGLite never
 *   hits `pglite_busy`, runs the CLI command with `--json`, and lets `serve`
 *   respawn lazily on the next read.
 */

import { execFile as execFileCb, spawn } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFile = promisify(execFileCb);

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(MODULE_DIR, '..');
export const DEFAULT_BINARY_PATH = join(MODULE_DIR, 'bin', 'gbrain');
export const DEFAULT_BRAIN_HOME = join(DEFAULT_REPO_ROOT, 'gbrain-data');
export const DEFAULT_BRAIN_DIR = join(DEFAULT_REPO_ROOT, 'brain');

function buildCleanEnv(brainHome, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv, GBRAIN_HOME: resolve(brainHome) };
  // Never let a stray Postgres URL hijack local PGLite.
  delete env.DATABASE_URL;
  delete env.GBRAIN_DATABASE_URL;
  delete env.GBRAIN_DIRECT_DATABASE_URL;
  return env;
}

function parseTrailingJson(stdout) {
  const trimmed = stdout.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    // Some commands emit NDJSON phase objects before the final JSON document.
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].startsWith('{') || lines[i].startsWith('[')) {
        try {
          return JSON.parse(lines[i]);
        } catch {
          // keep scanning backwards
        }
      }
    }
    throw new Error(`Expected JSON output from gbrain, got: ${trimmed.slice(0, 300)}`);
  }
}

export class GBrainClient {
  constructor(options = {}) {
    this.binaryPath = resolve(options.binaryPath ?? DEFAULT_BINARY_PATH);
    this.brainHome = resolve(options.brainHome ?? DEFAULT_BRAIN_HOME);
    this.brainDir = resolve(options.brainDir ?? DEFAULT_BRAIN_DIR);
    this.extraEnv = options.env ?? {};
    this.defaultTimeoutMs = options.timeoutMs ?? 60_000;

    this._serveProc = null;
    this._serveReadyPromise = null;
    this._serveBuf = '';
    this._serveStderr = '';
    this._pending = new Map();
    this._nextId = 1;
    this._opLock = Promise.resolve();
  }

  get configPath() {
    return join(this.brainHome, '.gbrain', 'config.json');
  }

  get pglitePath() {
    return join(this.brainHome, '.gbrain', 'brain.pglite');
  }

  _assertBinary() {
    if (!existsSync(this.binaryPath)) {
      throw new Error(
        `gbrain binary not found at ${this.binaryPath}. Install it with: bash gbrain-engine/install.sh`,
      );
    }
  }

  _env() {
    mkdirSync(this.brainHome, { recursive: true });
    return buildCleanEnv(realpathSync(this.brainHome), this.extraEnv);
  }

  /** Serialize exclusive CLI operations (init, import, embed) against serve lifecycle. */
  async _withExclusiveLock(fn) {
    const prev = this._opLock;
    let release;
    this._opLock = new Promise((res) => {
      release = res;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  /**
   * Run a one-shot gbrain CLI command and return `{ stdout, stderr }`.
   * Caller must ensure `close()` was called first for exclusive-lock commands.
   */
  async runCli(args, { timeoutMs = this.defaultTimeoutMs } = {}) {
    this._assertBinary();
    mkdirSync(this.brainHome, { recursive: true });
    return execFile(this.binaryPath, args, {
      env: this._env(),
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: 32 * 1024 * 1024,
    });
  }

  /** Run a one-shot CLI command expecting JSON on stdout. */
  async runCliJson(args, opts = {}) {
    const finalArgs = args.includes('--json') ? args : [...args, '--json'];
    const { stdout } = await this.runCli(finalArgs, opts);
    return parseTrailingJson(stdout);
  }

  /**
   * Idempotently initialize a project-local PGLite brain under `this.brainHome`.
   * Defaults to keyless offline mode (`--pglite --no-embedding --search-mode conservative`)
   * with personal session-transcript scraping and background auto-maintenance disabled.
   */
  async ensureInitialized({
    force = false,
    embeddingModel = null,
    embeddingDimensions = null,
    searchMode = 'conservative',
    globalBasename = true,
  } = {}) {
    return this._withExclusiveLock(async () => {
      await this._stopServeInternal();

      const alreadyInit = existsSync(this.configPath) && existsSync(this.pglitePath);
      if (alreadyInit && !force) {
        return { status: 'already_initialized', path: this.pglitePath };
      }

      const args = ['init', '--pglite', '--git', '--non-interactive', '--search-mode', searchMode, '--json'];
      if (force) args.push('--force');
      if (embeddingModel) {
        args.push('--embedding-model', embeddingModel);
        if (embeddingDimensions) args.push('--embedding-dimensions', String(embeddingDimensions));
      } else {
        args.push('--no-embedding');
      }

      const initResult = await this.runCliJson(args);

      // Keep project-local brain isolated: never scrape developer Claude/Codex transcripts.
      await this.runCli(['transcripts', 'archive', 'off']);
      await this.runCli(['config', 'set', 'maintenance.auto', 'false']);
      if (globalBasename) {
        await this.runCli(['config', 'set', 'link_resolution.global_basename', 'true']);
      }

      return initResult;
    });
  }

  /**
   * Index (or incrementally re-index) a Markdown directory into local PGLite.
   * Stops any resident `gbrain serve` child first to avoid `pglite_busy`.
   *
   * Returns gbrain's JSON import receipt:
   * `{ status, duration_s, imported, skipped, errors, chunks, total_files, unchanged, links_created, ... }`
   */
  async importDir(dirPath = this.brainDir, { embed = false, fresh = false, sourceId = null } = {}) {
    const resolvedDir = resolve(dirPath);
    if (!existsSync(resolvedDir)) {
      throw new Error(`Brain markdown directory does not exist: ${resolvedDir}`);
    }
    // macOS /tmp and /var are symlinks to /private/*; GBrain's managed import refuses symlinked roots.
    const targetDir = realpathSync(resolvedDir);
    return this._withExclusiveLock(async () => {
      await this._stopServeInternal();
      if (!existsSync(this.configPath)) {
        throw new Error(`GBrain is not initialized at ${this.brainHome}. Call ensureInitialized() first.`);
      }
      const args = ['import', targetDir, '--allow-noncanonical-root', '--json'];
      if (!embed) args.push('--no-embed');
      if (fresh) args.push('--fresh');
      if (sourceId) args.push('--source', sourceId);
      return this.runCliJson(args);
    });
  }

  /** Re-run link + timeline extraction over all DB pages (idempotent). */
  async extractAll({ includeFrontmatter = true } = {}) {
    return this._withExclusiveLock(async () => {
      await this._stopServeInternal();
      const linkArgs = ['extract', 'links', '--source', 'db'];
      if (includeFrontmatter) linkArgs.push('--include-frontmatter');
      const linksRes = await this.runCli(linkArgs);
      const timelineRes = await this.runCli(['extract', 'timeline', '--source', 'db']);
      return { links: linksRes.stdout.trim(), timeline: timelineRes.stdout.trim() };
    });
  }

  /**
   * Upgrade an existing keyless PGLite brain to full hybrid vector + keyword + RRF search
   * using an embedding provider (e.g. `google:gemini-embedding-001` with `GEMINI_API_KEY`,
   * `openai:text-embedding-3-small` with `OPENAI_API_KEY`, `voyage:voyage-4` with
   * `VOYAGE_API_KEY`, or `ollama:nomic-embed-text` locally).
   */
  async enableEmbeddings({ model = 'google:gemini-embedding-001', dimensions = 768 } = {}) {
    await this.ensureInitialized({ force: true, embeddingModel: model, embeddingDimensions: dimensions });
    return this._withExclusiveLock(async () => {
      await this._stopServeInternal();
      const { stdout } = await this.runCli(['embed', '--stale']);
      return stdout.trim();
    });
  }

  // ─── Persistent MCP-stdio transport (`gbrain serve --surface full`) ───

  async _ensureServe() {
    if (this._serveProc && this._serveReadyPromise) {
      return this._serveReadyPromise;
    }
    this._assertBinary();
    if (!existsSync(this.configPath)) {
      throw new Error(`GBrain is not initialized at ${this.brainHome}. Call ensureInitialized() first.`);
    }

    const ready = (async () => {
      const child = spawn(this.binaryPath, ['serve', '--surface', 'full'], {
        env: this._env(),
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      this._serveProc = child;
      this._serveBuf = '';
      this._serveStderr = '';

      child.stderr.on('data', (chunk) => {
        this._serveStderr += chunk.toString('utf8');
        if (this._serveStderr.length > 16_384) {
          this._serveStderr = this._serveStderr.slice(-16_384);
        }
      });

      child.stdout.on('data', (chunk) => {
        this._serveBuf += chunk.toString('utf8');
        let nl;
        while ((nl = this._serveBuf.indexOf('\n')) !== -1) {
          const line = this._serveBuf.slice(0, nl).trim();
          this._serveBuf = this._serveBuf.slice(nl + 1);
          if (!line) continue;
          let msg;
          try {
            msg = JSON.parse(line);
          } catch {
            continue;
          }
          if (msg.id != null && this._pending.has(msg.id)) {
            const { resolve: res, reject: rej, timer } = this._pending.get(msg.id);
            this._pending.delete(msg.id);
            clearTimeout(timer);
            if (msg.error) rej(new Error(`GBrain MCP error: ${JSON.stringify(msg.error)}`));
            else res(msg.result);
          }
        }
      });

      child.on('exit', (code, signal) => {
        const err = new Error(
          `gbrain serve exited (code=${code}, signal=${signal}). stderr: ${this._serveStderr.slice(-600)}`,
        );
        for (const { reject: rej, timer } of this._pending.values()) {
          clearTimeout(timer);
          rej(err);
        }
        this._pending.clear();
        if (this._serveProc === child) {
          this._serveProc = null;
          this._serveReadyPromise = null;
        }
      });

      await this._rpc('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'machibox-gbrain-client', version: '0.1.0' },
      });
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
    })();

    this._serveReadyPromise = ready;
    try {
      await ready;
    } catch (err) {
      await this._stopServeInternal();
      throw err;
    }
  }

  _rpc(method, params, timeoutMs = this.defaultTimeoutMs) {
    return new Promise((res, rej) => {
      if (!this._serveProc || !this._serveProc.stdin.writable) {
        rej(new Error('gbrain serve process is not running'));
        return;
      }
      const id = this._nextId++;
      const timer = setTimeout(() => {
        if (this._pending.has(id)) {
          this._pending.delete(id);
          rej(new Error(`GBrain MCP call "${method}" timed out after ${timeoutMs}ms`));
        }
      }, timeoutMs);
      this._pending.set(id, { resolve: res, reject: rej, timer });
      this._serveProc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  }

  async callToolWithNotices(name, args = {}, { timeoutMs = this.defaultTimeoutMs } = {}) {
    // Wait for any exclusive CLI op (like importDir) to finish before querying serve.
    await this._opLock;
    await this._ensureServe();
    const res = await this._rpc('tools/call', { name, arguments: args }, timeoutMs);
    const textBlocks = (res?.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '');
    if (res?.isError) {
      throw new Error(`GBrain tool "${name}" failed: ${textBlocks.join('\n')}`);
    }
    const primary = textBlocks[0] ?? '';
    const notices = textBlocks.slice(1);
    let data = primary;
    try {
      data = JSON.parse(primary);
    } catch {
      // plain-text tool result
    }
    return { data, notices };
  }

  async callTool(name, args = {}, opts = {}) {
    const { data } = await this.callToolWithNotices(name, args, opts);
    return data;
  }

  async _stopServeInternal() {
    const child = this._serveProc;
    if (!child) return;
    this._serveProc = null;
    this._serveReadyPromise = null;
    await new Promise((res) => {
      const killTimer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        res();
      }, 3000);
      child.once('exit', () => {
        clearTimeout(killTimer);
        res();
      });
      try {
        child.kill('SIGTERM');
      } catch {
        clearTimeout(killTimer);
        res();
      }
    });
  }

  async close() {
    await this._withExclusiveLock(async () => {
      await this._stopServeInternal();
    });
  }

  // ─── High-level retrieval & graph methods (warm MCP-stdio) ───

  /** Fast hybrid (or keyless BM25 + CJK + alias + title + graph boost) search. */
  async search(query, opts = {}) {
    return this.callTool('search', { query, ...opts });
  }

  /** Full hybrid + relational search pipeline with optional explanation and filters. */
  async query(query, opts = {}) {
    return this.callTool('query', { query, ...opts });
  }

  /** Read a page by slug (`include_content: true` returns full compiled_truth + timeline). */
  async getPage(slug, opts = {}) {
    return this.callTool('get_page', { slug, include_content: true, ...opts });
  }

  /** List indexed pages (supports `type`, `slug_prefix`, `tag`, `limit`, `offset`, `sort`). */
  async listPages(opts = {}) {
    return this.callTool('list_pages', opts);
  }

  /** Find pages by name/glob pattern. */
  async findPages(pattern, opts = {}) {
    return this.callTool('find_pages', { pattern, ...opts });
  }

  /** Typed incoming links pointing to `slug`. */
  async getBacklinks(slug, opts = {}) {
    return this.callTool('get_backlinks', { slug, ...opts });
  }

  /** Typed outgoing links originating from `slug`. */
  async getLinks(slug, opts = {}) {
    return this.callTool('get_links', { slug, ...opts });
  }

  /** Multi-hop BFS graph walk from `slug` (defaults to depth 2). */
  async traverseGraph(slug, opts = {}) {
    return this.callTool('traverse_graph', { slug, depth: 2, ...opts });
  }

  /** Dated timeline entries extracted from `slug`. */
  async getTimeline(slug, opts = {}) {
    return this.callTool('get_timeline', { slug, ...opts });
  }

  /** Brain statistics (page count, chunk count, link count, pages by type). */
  async getStats(opts = {}) {
    return this.callTool('get_stats', opts);
  }

  /** Save a sourced fact linked to an entity slug. */
  async remember(fact, { entity, provenance = 'machibox', content_origin = 'user_said', ...rest } = {}) {
    return this.callTool('remember', { fact, entity, provenance, content_origin, ...rest });
  }

  /** Recall saved facts matching a topic or entity. */
  async recall(query, opts = {}) {
    return this.callTool('recall', { query, ...opts });
  }
}

export function createGBrainClient(options = {}) {
  return new GBrainClient(options);
}
