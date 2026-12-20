/**
 * Start izolowanego Postgresa e2e.
 * E2E_SKIP_DOCKER=1 — baza jest już dostępna (np. ręcznie podniesiona).
 */
const { execSync } = require('child_process');
const path = require('path');

if (process.env.E2E_SKIP_DOCKER === '1') {
  console.log('e2e DB: pomijam docker compose (baza już dostępna)');
  process.exit(0);
}

const cwd = path.join(__dirname, '..');
try {
  execSync('docker compose -f ../docker-compose.load.yml stop api-load', {
    stdio: 'ignore',
    cwd,
    env: process.env,
  });
} catch {
  // Stos load mógł nie być wcześniej uruchomiony.
}

execSync('docker compose -f ../docker-compose.e2e.yml up -d --wait --force-recreate', {
  stdio: 'inherit',
  cwd,
  env: process.env,
});
