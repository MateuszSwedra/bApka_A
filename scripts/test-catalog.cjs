/**
 * Katalog przypadków z docs/notatki-obrona-testy.md
 * Używane przez run-functional-tests.cjs do podsumowania PASS/FAIL.
 */
const functionalCatalog = [
  {
    id: 'A',
    title: 'A — reguły dostępu / IDOR',
    file: 'backend/src/common/category-a-access-rules.spec.ts',
    ids: ['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'A-07', 'A-08', 'A-09', 'A-10', 'A-11', 'A-12'],
  },
  {
    id: 'B',
    title: 'B — auth / credentials',
    file: 'backend/src/auth/category-b-auth-identity.spec.ts',
    ids: ['B-01', 'B-02', 'B-03', 'B-04', 'B-05', 'B-06', 'B-07', 'B-08', 'B-09', 'B-10'],
  },
  {
    id: 'C',
    title: 'C — harmonogramy / dawki',
    file: 'backend/src/schedules/category-c-schedules-doses.spec.ts',
    ids: [
      'C-01', 'C-02', 'C-03', 'C-04', 'C-05', 'C-06', 'C-07', 'C-08',
      'C-09', 'C-10', 'C-11', 'C-12', 'C-13', 'C-14', 'C-15', 'C-16',
    ],
  },
  {
    id: 'D',
    title: 'D — magazyn lekowy',
    file: 'backend/src/inventory/category-d-inventory.spec.ts',
    ids: ['D-01', 'D-02', 'D-03', 'D-04', 'D-05'],
  },
  {
    id: 'E',
    title: 'E — pairing (PIN)',
    file: 'backend/src/users/category-e-pairing-profile.spec.ts',
    ids: ['E-01', 'E-02', 'E-03'],
  },
  {
    id: 'F',
    title: 'F — powiadomienia / cron',
    file: 'backend/src/notifications/category-f-notifications-cron.spec.ts',
    ids: ['F-01', 'F-02', 'F-03', 'F-04', 'F-05'],
  },
  {
    id: 'G',
    title: 'G — bramki frontendu',
    file: 'frontend/__tests__/category-g-frontend-gates.test.ts',
    ids: ['G-01', 'G-02', 'G-03', 'G-04', 'G-05'],
  },
  {
    id: 'H',
    title: 'H — interakcje seniora',
    file: 'frontend/__tests__/category-h-senior-interactions.test.ts',
    ids: ['H-01', 'H-02', 'H-03', 'H-04', 'H-05'],
  },
  {
    id: 'R',
    title: 'R — kontrakt REST',
    files: [
      'backend/src/auth/auth.contract.spec.ts',
      'backend/src/schedules/schedules.contract.spec.ts',
      'backend/src/inventory/inventory-users.contract.spec.ts',
    ],
    ids: [
      'R-01', 'R-02', 'R-03', 'R-04', 'R-05',
      'R-06', 'R-07', 'R-08', 'R-09', 'R-10',
      'R-11', 'R-12', 'R-13', 'R-14', 'R-15',
    ],
    idFiles: {
      'R-01': 'backend/src/auth/auth.contract.spec.ts',
      'R-02': 'backend/src/auth/auth.contract.spec.ts',
      'R-03': 'backend/src/auth/auth.contract.spec.ts',
      'R-04': 'backend/src/auth/auth.contract.spec.ts',
      'R-05': 'backend/src/auth/auth.contract.spec.ts',
      'R-06': 'backend/src/schedules/schedules.contract.spec.ts',
      'R-07': 'backend/src/schedules/schedules.contract.spec.ts',
      'R-08': 'backend/src/schedules/schedules.contract.spec.ts',
      'R-09': 'backend/src/schedules/schedules.contract.spec.ts',
      'R-10': 'backend/src/schedules/schedules.contract.spec.ts',
      'R-11': 'backend/src/inventory/inventory-users.contract.spec.ts',
      'R-12': 'backend/src/inventory/inventory-users.contract.spec.ts',
      'R-13': 'backend/src/inventory/inventory-users.contract.spec.ts',
      'R-14': 'backend/src/inventory/inventory-users.contract.spec.ts',
      'R-15': 'backend/src/inventory/inventory-users.contract.spec.ts',
    },
  },
  {
    id: 'K',
    title: 'K — testy komponentowe',
    files: [
      'backend/src/auth/auth.component.spec.ts',
      'backend/src/users/users.component.spec.ts',
      'backend/src/schedules/schedules.component.spec.ts',
      'backend/src/inventory/inventory-notifications.component.spec.ts',
    ],
    ids: ['K-01', 'K-02', 'K-03', 'K-04', 'K-05', 'K-06', 'K-07', 'K-08'],
    idFiles: {
      'K-01': 'backend/src/auth/auth.component.spec.ts',
      'K-02': 'backend/src/auth/auth.component.spec.ts',
      'K-03': 'backend/src/users/users.component.spec.ts',
      'K-04': 'backend/src/users/users.component.spec.ts',
      'K-05': 'backend/src/schedules/schedules.component.spec.ts',
      'K-06': 'backend/src/schedules/schedules.component.spec.ts',
      'K-07': 'backend/src/inventory/inventory-notifications.component.spec.ts',
      'K-08': 'backend/src/inventory/inventory-notifications.component.spec.ts',
    },
  },
  {
    id: 'CI',
    title: 'CI — component integration',
    files: [
      'backend/src/users/pairing-access.component-integration.spec.ts',
      'backend/src/schedules/dose-inventory.component-integration.spec.ts',
    ],
    ids: ['CI-01', 'CI-02', 'CI-03', 'CI-04', 'CI-05', 'CI-06'],
    idFiles: {
      'CI-01': 'backend/src/users/pairing-access.component-integration.spec.ts',
      'CI-02': 'backend/src/users/pairing-access.component-integration.spec.ts',
      'CI-03': 'backend/src/users/pairing-access.component-integration.spec.ts',
      'CI-04': 'backend/src/schedules/dose-inventory.component-integration.spec.ts',
      'CI-05': 'backend/src/schedules/dose-inventory.component-integration.spec.ts',
      'CI-06': 'backend/src/schedules/dose-inventory.component-integration.spec.ts',
    },
  },
  {
    id: 'PG',
    title: 'PG — integracja PostgreSQL',
    file: 'backend/test/e2e/postgres.integration-spec.ts',
    ids: ['PG-01', 'PG-02', 'PG-03'],
  },
  {
    id: 'E2E',
    title: 'E2E — ścieżka opieki',
    file: 'backend/test/e2e/care.e2e-spec.ts',
    ids: ['E-01', 'E-02'],
  },
];

const nfrCatalog = [
  {
    id: 'L',
    title: 'L — load API/DB',
    file: 'backend/test/e2e/api-db.load-spec.ts',
    ids: ['L-01', 'L-02'],
  },
  {
    id: 'CR',
    title: 'CR — Cron volume',
    file: 'backend/test/e2e/cron-missed.load-spec.ts',
    ids: ['CR-01'],
  },
  {
    id: 'S',
    title: 'S — SOS latency',
    file: 'backend/test/e2e/sos-latency.load-spec.ts',
    ids: ['S-01'],
  },
];

function catalogFiles() {
  const files = new Set();
  for (const group of [...functionalCatalog, ...nfrCatalog]) {
    if (group.file) files.add(group.file);
    for (const file of group.files || []) files.add(file);
  }
  return files;
}

function fileForId(group, caseId) {
  if (group.idFiles && group.idFiles[caseId]) return group.idFiles[caseId];
  return group.file;
}

module.exports = {
  functionalCatalog,
  nfrCatalog,
  catalogFiles,
  fileForId,
};
