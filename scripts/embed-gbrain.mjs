import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { createGBrainClient } from '../gbrain-engine/client.mjs';

/**
 * Optional upgrade: enables real hybrid vector (pgvector HNSW) + BM25 + RRF search
 * inside garrytan/gbrain PGLite when GEMINI_API_KEY or OPENAI_API_KEY is available.
 */
async function main() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);
  if (!hasGemini && !hasOpenAI) {
    console.log('[MachiBox GBrain Embed] No GEMINI_API_KEY or OPENAI_API_KEY found — staying in keyless CJK FTS mode.');
    return;
  }

  // Since brain/ Markdown is the sole source of truth, clean gbrain-data so PGLite creates exact vector(768) column
  fs.rmSync(path.resolve(process.cwd(), 'gbrain-data'), { recursive: true, force: true });

  const brain = createGBrainClient({
    extraEnv: {
      ...(process.env.GEMINI_API_KEY ? { GEMINI_API_KEY: process.env.GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY: process.env.GEMINI_API_KEY } : {}),
      ...(process.env.OPENAI_API_KEY ? { OPENAI_API_KEY: process.env.OPENAI_API_KEY } : {}),
    },
  });
  try {
    const model = hasGemini ? 'google:gemini-embedding-001' : 'openai:text-embedding-3-small';
    const dimensions = hasGemini ? 768 : 1536;
    console.log(`[MachiBox GBrain Embed] Initializing PGLite pgvector with ${model} (${dimensions}d)...`);
    await brain.ensureInitialized({ embeddingModel: model, embeddingDimensions: dimensions });
    const receipt = await brain.importDir(undefined, { embed: true });
    console.log('[MachiBox GBrain Embed] Imported brain/:', JSON.stringify(receipt));
    const embedOut = await brain.runCliJson(['embed', '--stale', '--yes', '--json'], { timeoutMs: 90000 });
    console.log('[MachiBox GBrain Embed] Embedded:', JSON.stringify(embedOut));
    const stats = await brain.getStats();
    console.log('[MachiBox GBrain Embed] PGLite Stats:', JSON.stringify(stats));
    const q = await brain.query('earthquake evacuation wheelchair elderly privacy', { limit: 3 });
    console.log('[MachiBox GBrain Embed] Cross-lingual hybrid query top hit:', q?.results?.[0]?.slug || q?.[0]?.slug || JSON.stringify(q).slice(0, 160));
  } finally {
    await brain.close();
  }
}

main().catch((err) => {
  console.error('[MachiBox GBrain Embed] Error:', err.message);
  process.exit(1);
});
