import { createGBrainClient } from '../gbrain-engine/client.mjs';

async function main() {
  const brain = createGBrainClient();
  try {
    console.log('[MachiBox GBrain] Initializing local PGLite index...');
    await brain.ensureInitialized();
    const receipt = await brain.importDir();
    console.log('[MachiBox GBrain] Indexed brain/ into PGLite:', JSON.stringify(receipt));
    const stats = await brain.getStats();
    console.log('[MachiBox GBrain] PGLite Stats:', JSON.stringify(stats));
    const testHits = await brain.search('避難行動要支援者名簿', { limit: 3 });
    console.log('[MachiBox GBrain] Live Japanese CJK test query hits:', testHits?.results?.length ?? testHits?.length ?? 0);
  } finally {
    await brain.close();
  }
}

main().catch((err) => {
  console.error('[MachiBox GBrain] Error:', err);
  process.exit(1);
});
