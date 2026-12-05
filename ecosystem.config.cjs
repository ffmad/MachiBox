/**
 * PM2 configuration for MachiBox on 46.4.119.153 (/var/www/MachiBox).
 * Run with: PATH=/opt/node24/bin:$PATH pm2 startOrReload ecosystem.config.cjs --update-env
 */
module.exports = {
  apps: [
    {
      name: 'machibox',
      cwd: '/var/www/MachiBox',
      script: 'server/index.mjs',
      interpreter: '/opt/node24/bin/node',
      exec_mode: 'fork',
      autorestart: true,
      kill_timeout: 15000,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 3150,
        PUBLIC_URL: 'https://machibox.jp',
      },
    },
  ],
};
