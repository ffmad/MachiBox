import process from 'node:process';

const [major] = process.versions.node.split('.').map(Number);
if (!Number.isFinite(major) || major < 24) {
  console.error(
    `\n[MachiBox preflight] Node.js >= 24 is required (uses built-in node:sqlite).\n` +
      `Detected: Node ${process.versions.node}\n` +
      `Fix: install Node 24+ (e.g. "nvm install 24 && nvm use 24" or "brew install node@24").\n`
  );
  process.exit(1);
}
console.log(`[MachiBox preflight] OK — Node ${process.versions.node} with native node:sqlite`);
