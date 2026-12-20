/**
 * Jedno polecenie na zestaw z notatek (funkcjonalne + NFR).
 * Fail-fast: po pierwszym nieudanym etapie kolejne nie startują.
 * Jest --bail: w etapie zatrzymuje się na pierwszym nieudanym teście.
 *
 * Wyjście Jest zostaje na żywo; na końcu lista ID z notatek (PASS/FAIL/SKIP) + ścieżki.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { functionalCatalog, nfrCatalog, catalogFiles, fileForId } = require('./test-catalog.cjs');

const root = path.join(__dirname, '..');
const backend = path.join(root, 'backend');
const frontend = path.join(root, 'frontend');
const jsonDir = path.join(root, '.tmp', 'jest-results');

const stages = [
  {
    id: 'prisma',
    label: 'Prisma generate',
    cwd: backend,
    command: 'npm run prisma:generate',
    tests: false,
  },
  {
    id: 'backend',
    label: 'Backend unit',
    cwd: backend,
    command: jestCommand('', 'backend-unit.json'),
    tests: true,
    jsonFile: path.join(jsonDir, 'backend-unit.json'),
  },
  {
    id: 'mock',
    label: 'Mock HTTP',
    cwd: backend,
    command: jestCommand('--config ./test/jest-e2e.json', 'backend-mock.json'),
    tests: true,
    jsonFile: path.join(jsonDir, 'backend-mock.json'),
  },
  {
    id: 'frontend',
    label: 'Frontend',
    cwd: frontend,
    command: jestCommand('', 'frontend-unit.json'),
    tests: true,
    jsonFile: path.join(jsonDir, 'frontend-unit.json'),
  },
  {
    id: 'live-up',
    label: 'Live DB up',
    cwd: backend,
    command: 'npm run test:e2e:live:up',
    tests: false,
  },
  {
    id: 'live-migrate',
    label: 'Live DB migrate',
    cwd: backend,
    command: 'npm run test:e2e:live:migrate',
    tests: false,
  },
  {
    id: 'live',
    label: 'Live PG + E2E',
    cwd: backend,
    command: jestCommand(
      '--config ./test/e2e/jest-e2e-live.json --runInBand',
      'backend-live.json',
    ),
    tests: true,
    jsonFile: path.join(jsonDir, 'backend-live.json'),
  },
  {
    id: 'nfr-cron',
    label: 'NFR Cron volume',
    cwd: backend,
    command: jestCommand(
      '--config ./test/e2e/jest-load.json --runInBand --testPathPatterns=cron-missed.load-spec',
      'backend-nfr-cron.json',
    ),
    tests: true,
    jsonFile: path.join(jsonDir, 'backend-nfr-cron.json'),
  },
  {
    id: 'nfr-up',
    label: 'NFR stack up',
    cwd: backend,
    command: 'npm run test:load:api:up',
    tests: false,
  },
  {
    id: 'nfr-migrate',
    label: 'NFR DB migrate',
    cwd: backend,
    command: 'npm run test:e2e:live:migrate',
    tests: false,
  },
  {
    id: 'nfr-api',
    label: 'NFR load API/DB',
    cwd: backend,
    command: jestCommand(
      '--config ./test/e2e/jest-load.json --runInBand --testPathPatterns=api-db.load-spec',
      'backend-nfr-api.json',
    ),
    tests: true,
    jsonFile: path.join(jsonDir, 'backend-nfr-api.json'),
  },
  {
    id: 'nfr-sos',
    label: 'NFR SOS latency',
    cwd: backend,
    command: jestCommand(
      '--config ./test/e2e/jest-load.json --runInBand --testPathPatterns=sos-latency.load-spec',
      'backend-nfr-sos.json',
    ),
    tests: true,
    jsonFile: path.join(jsonDir, 'backend-nfr-sos.json'),
  },
];

const useColor = Boolean(process.stdout.isTTY || process.env.CI || process.env.FORCE_COLOR);
const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
const green = (t) => paint('32', t);
const red = (t) => paint('31', t);
const yellow = (t) => paint('33', t);
const dim = (t) => paint('2', t);
const bold = (t) => paint('1', t);

function jestCommand(extra, jsonName) {
  const jsonFile = path.join(jsonDir, jsonName);
  return `npx jest ${extra} --bail --json --outputFile="${jsonFile}"`.replace(/\s+/g, ' ').trim();
}

function formatMs(ms) {
  if (ms < 1000) return `${ms} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return `${minutes}m ${rest}s`;
}

function stripAnsi(text) {
  return String(text).replace(/\x1b\[[0-9;]*m/g, '');
}

function pad(text, width) {
  const visible = stripAnsi(text);
  return visible.length >= width ? String(text) : String(text) + ' '.repeat(width - visible.length);
}

function shouldHideLine(line) {
  const trimmed = stripAnsi(line).trim();
  return (
    /npm warn Unknown env config "devdir"/.test(line) ||
    /This will stop working in the next major version of npm/.test(line) ||
    /^npm notice/.test(line) ||
    /Update available \d/.test(line) ||
    /This is a major update/.test(line) ||
    /please follow the guide/.test(line) ||
    /pris\.ly\/d\/major-version-upgrade/.test(line) ||
    /Run the following to update/.test(line) ||
    /npm i -g prisma@latest/.test(line) ||
    /npm i @prisma\/client@latest/.test(line) ||
    /^[┌│└].*│?\s*$/.test(trimmed) ||
    /Start by importing your Prisma Client/.test(line) ||
    /Test results written to:/.test(line) ||
    trimmed.startsWith('{') && trimmed.includes('"numTotalTests"')
  );
}

function toRepoPath(filePath) {
  const relative = path.relative(root, filePath).replace(/\\/g, '/');
  return relative.startsWith('..') ? filePath.replace(/\\/g, '/') : relative;
}

function extractCaseId(assertion, repoFile) {
  const titles = [...(assertion.ancestorTitles || [])].reverse();
  titles.push(assertion.title || '');
  for (const text of titles) {
    if (/[A-Z]{1,3}-\d{2}\s*[.…]+/.test(text)) continue;
    const match = text.match(/\b((?:CI|PG|CR)|[A-H]|R|K|L|S)-\d{2}\b/);
    if (!match) continue;
    const raw = match[0];
    if (repoFile.endsWith('care.e2e-spec.ts') && /^E-\d{2}$/.test(raw)) return `E2E:${raw}`;
    if (repoFile.endsWith('category-e-pairing-profile.spec.ts') && /^E-\d{2}$/.test(raw)) {
      return `E:${raw}`;
    }
    return raw;
  }
  return null;
}

function catalogKey(groupId, caseId) {
  if (groupId === 'E') return `E:${caseId}`;
  if (groupId === 'E2E') return `E2E:${caseId}`;
  return caseId;
}

function readJsonReport(jsonFile) {
  if (!jsonFile || !fs.existsSync(jsonFile)) return null;
  try {
    return JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  } catch {
    return null;
  }
}

function collectAssertions(reports) {
  const byKey = new Map();
  const extraByFile = new Map();
  const knownFiles = catalogFiles();

  for (const report of reports) {
    if (!report || !Array.isArray(report.testResults)) continue;
    for (const suite of report.testResults) {
      const repoFile = toRepoPath(suite.name);
      for (const assertion of suite.assertionResults || []) {
        const key = extractCaseId(assertion, repoFile);
        const status = assertion.status;
        if (key) {
          const current = byKey.get(key) || { statuses: [], file: repoFile };
          current.statuses.push(status);
          current.file = repoFile;
          byKey.set(key, current);
        }
        if (!knownFiles.has(repoFile)) {
          const extra = extraByFile.get(repoFile) || { passed: 0, failed: 0, skipped: 0, total: 0 };
          extra.total += 1;
          if (status === 'passed') extra.passed += 1;
          else if (status === 'failed') extra.failed += 1;
          else extra.skipped += 1;
          extraByFile.set(repoFile, extra);
        }
      }
    }
  }

  return { byKey, extraByFile };
}

function aggregateStatus(entry, stageFailed) {
  if (!entry) return stageFailed ? 'SKIP' : 'MISS';
  if (entry.statuses.includes('failed')) return 'FAIL';
  if (entry.statuses.length > 0 && entry.statuses.every((s) => s === 'passed')) return 'PASS';
  if (entry.statuses.includes('pending') || entry.statuses.includes('skipped')) return 'SKIP';
  return stageFailed ? 'FAIL' : 'SKIP';
}

function statusPaint(status) {
  if (status === 'PASS') return green('PASS');
  if (status === 'FAIL') return red('FAIL');
  if (status === 'MISS') return red('MISS');
  return yellow(status);
}

function runStage(stage) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(stage.command, {
      cwd: stage.cwd,
      env: {
        ...process.env,
        FORCE_COLOR: process.env.FORCE_COLOR || '1',
      },
      stdio: ['inherit', 'pipe', 'pipe'],
      shell: true,
    });

    let stdoutBuf = '';
    let stderrBuf = '';

    const flush = (chunk, stream, bufferName) => {
      const incoming = chunk.toString();
      let buffer = bufferName === 'stdout' ? stdoutBuf : stderrBuf;
      buffer += incoming;
      const lines = buffer.split(/\r?\n/);
      const rest = lines.pop() ?? '';
      if (bufferName === 'stdout') stdoutBuf = rest;
      else stderrBuf = rest;
      for (const line of lines) {
        if (!shouldHideLine(line)) stream.write(`${line}\n`);
      }
    };

    child.stdout.on('data', (chunk) => flush(chunk, process.stdout, 'stdout'));
    child.stderr.on('data', (chunk) => flush(chunk, process.stderr, 'stderr'));

    child.on('close', (code) => {
      if (stdoutBuf && !shouldHideLine(stdoutBuf)) process.stdout.write(stdoutBuf);
      if (stderrBuf && !shouldHideLine(stderrBuf)) process.stderr.write(stderrBuf);
      resolve({
        code: code ?? 1,
        ms: Date.now() - started,
        report: stage.tests ? readJsonReport(stage.jsonFile) : null,
      });
    });
  });
}

function printCaseLine(caseId, status, file) {
  console.log(`  ${pad(caseId, 6)} ${pad(statusPaint(status), 12)} ${file}`);
}

function printSummary(results, totalMs, failedStage) {
  const reports = stages
    .filter((stage) => stage.tests && results[stage.id])
    .map((stage) => results[stage.id].report)
    .filter(Boolean);
  const { byKey, extraByFile } = collectAssertions(reports);
  const line = '────────────────────────────────────────';

  console.log('');
  console.log(line);
  if (failedStage) {
    console.log(bold(red(`BŁĄD  —  ${failedStage.label}`)));
    console.log('Fail-fast: dalsze etapy pominięte.');
    console.log(line);
  }

  console.log(bold('Podsumowanie — katalog z notatek'));
  console.log(line);

  let catalogPass = 0;
  let catalogFail = 0;
  let catalogSkip = 0;
  let catalogMiss = 0;
  let catalogTotal = 0;

  const summaryCatalog = process.env.SKIP_NFR === '1'
    ? functionalCatalog
    : [...functionalCatalog, ...nfrCatalog];
  for (const group of summaryCatalog) {
    console.log(bold(group.title));
    for (const caseId of group.ids) {
      catalogTotal += 1;
      const key = catalogKey(group.id, caseId);
      const status = aggregateStatus(byKey.get(key), Boolean(failedStage));
      const file = (byKey.get(key) && byKey.get(key).file) || fileForId(group, caseId);
      printCaseLine(caseId, status, file);
      if (status === 'PASS') catalogPass += 1;
      else if (status === 'FAIL') catalogFail += 1;
      else if (status === 'MISS') catalogMiss += 1;
      else catalogSkip += 1;
    }
    console.log('');
  }

  if (extraByFile.size > 0) {
    console.log(bold('Pozostałe testy w repo (poza katalogiem ID)'));
    const files = [...extraByFile.keys()].sort();
    for (const file of files) {
      const extra = extraByFile.get(file);
      const status = extra.failed > 0 ? 'FAIL' : extra.passed === extra.total ? 'PASS' : 'SKIP';
      console.log(
        `  ${pad(statusPaint(status), 12)} ${extra.passed}/${extra.total}  ${file}`,
      );
    }
    console.log('');
  }

  console.log(line);
  const extraPassed = [...extraByFile.values()].reduce((sum, item) => sum + item.passed, 0);
  const extraTotal = [...extraByFile.values()].reduce((sum, item) => sum + item.total, 0);
  const verdict = failedStage || catalogFail > 0 || catalogMiss > 0 ? 'FAIL' : 'PASS';
  const verdictPaint = verdict === 'PASS' ? green('PASS') : red('FAIL');
  console.log(
    `${bold('Katalog:')} ${catalogPass}/${catalogTotal} PASS` +
      (catalogFail ? `  ${catalogFail} FAIL` : '') +
      (catalogSkip ? `  ${catalogSkip} SKIP` : '') +
      (catalogMiss ? `  ${catalogMiss} MISS` : ''),
  );
  if (extraTotal > 0) {
    console.log(`${bold('Pozostałe:')} ${extraPassed}/${extraTotal}`);
  }
  console.log(`${bold('Wynik:')} ${verdictPaint}    ${formatMs(totalMs)}`);
  console.log(line);
}

async function main() {
  fs.mkdirSync(jsonDir, { recursive: true });
  const started = Date.now();
  const results = {};
  let failedStage = null;

  const skipNfr = process.env.SKIP_NFR === '1';

  for (const stage of stages) {
    if (failedStage) break;
    if (skipNfr && String(stage.id).startsWith('nfr-')) continue;
    if (stage.jsonFile && fs.existsSync(stage.jsonFile)) fs.unlinkSync(stage.jsonFile);
    const result = await runStage(stage);
    results[stage.id] = result;
    if (result.code !== 0) failedStage = stage;
  }

  printSummary(results, Date.now() - started, failedStage);
  const catalogsToCheck = skipNfr ? functionalCatalog : [...functionalCatalog, ...nfrCatalog];
  const reportsOk = catalogsToCheck.every((group) =>
    group.ids.every((caseId) => {
      if (failedStage) return true;
      const key = catalogKey(group.id, caseId);
      const reports = stages
        .filter((stage) => stage.tests && results[stage.id])
        .map((stage) => results[stage.id].report)
        .filter(Boolean);
      const { byKey } = collectAssertions(reports);
      return aggregateStatus(byKey.get(key), false) === 'PASS';
    }),
  );

  process.exit(failedStage || !reportsOk ? 1 : 0);
}

main().catch((error) => {
  console.error(red('BŁĄD uruchomienia zestawu testów'));
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
