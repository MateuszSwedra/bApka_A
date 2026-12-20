/**
 * Czytelne podsumowanie coverage po test:cov.
 * Progi są w Jest; ten skrypt tylko wypisuje wynik z json-summary.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const reports = [
  { label: 'Backend', file: path.join(root, 'backend', 'coverage', 'coverage-summary.json') },
  { label: 'Frontend', file: path.join(root, 'frontend', 'coverage', 'coverage-summary.json') },
];

function pct(value) {
  return `${Number(value).toFixed(2)}%`;
}

let missing = false;
console.log('────────────────────────────────────────');
console.log('Podsumowanie pokrycia kodu');
console.log('────────────────────────────────────────');

for (const report of reports) {
  if (!fs.existsSync(report.file)) {
    console.log(`${report.label}: brak ${path.relative(root, report.file).replace(/\\/g, '/')}`);
    missing = true;
    continue;
  }
  const total = JSON.parse(fs.readFileSync(report.file, 'utf8')).total;
  console.log(
    `${report.label.padEnd(10)}  lines ${pct(total.lines.pct).padStart(7)}  ` +
      `statements ${pct(total.statements.pct).padStart(7)}  ` +
      `functions ${pct(total.functions.pct).padStart(7)}  ` +
      `branches ${pct(total.branches.pct).padStart(7)}`,
  );
}

console.log('────────────────────────────────────────');
process.exit(missing ? 1 : 0);
