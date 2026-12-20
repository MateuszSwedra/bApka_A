/** Metryki obciążenia API (p50/p95, error rate) — wspólne dla L-01/L-02. */

export type LoadSample = {
  ok: boolean;
  status: number;
  ms: number;
};

export type LoadEnvironment = {
  baseUrl: string;
  apiLimits: { cpus: string; memory: string };
  dbLimits: { cpus: string; memory: string };
  note: string;
};

export type LoadReport = {
  id: string;
  label: string;
  concurrency: number;
  totalRequests: number;
  successCount: number;
  errorCount: number;
  errorRate: number;
  latencyMs: { min: number; p50: number; p95: number; max: number; avg: number };
  dbVolume: Record<string, number>;
  wallClockMs: number;
  environment?: LoadEnvironment;
  timestamp: string;
};

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

export const RENDER_FREE_LIKE_LIMITS: LoadEnvironment = {
  baseUrl: process.env.LOAD_BASE_URL || 'http://127.0.0.1:3001',
  apiLimits: { cpus: '0.5', memory: '512m' },
  dbLimits: { cpus: '0.5', memory: '512m' },
  note: 'Limity Docker ≈ Render Free (web); pomiar lokalny, bez kosztów chmury.',
};

/**
 * Bramki czasu NFR przy stosie 0.5 CPU / 512 MB.
 * Zapas względem pomiarów: L-01 p95 ~3.3 s, L-02 p95 ~14 s / wall ~72 s,
 * CR-01 job ~7 s, S-01 p95 ~2.4 s. Przekroczenie = FAIL.
 */
export const NFR_TIME_LIMITS = {
  l01: {
    p95Ms: Number(process.env.LOAD_L01_MAX_P95_MS || 8000),
    wallMs: Number(process.env.LOAD_L01_MAX_WALL_MS || 30000),
    jestMs: 60000,
  },
  l02: {
    p95Ms: Number(process.env.LOAD_L02_MAX_P95_MS || 20000),
    wallMs: Number(process.env.LOAD_L02_MAX_WALL_MS || 120000),
    jestMs: 150000,
  },
  cr01: {
    jobMs: Number(process.env.LOAD_CRON_MAX_MS || 20000),
    jestMs: 90000,
  },
  s01: {
    p95Ms: Number(process.env.LOAD_SOS_MAX_P95_MS || 8000),
    wallMs: Number(process.env.LOAD_SOS_MAX_WALL_MS || 30000),
    jestMs: 60000,
  },
} as const;

export function buildLoadReport(opts: {
  id: string;
  label: string;
  concurrency: number;
  samples: LoadSample[];
  dbVolume: Record<string, number>;
  wallClockMs: number;
  environment?: LoadEnvironment;
}): LoadReport {
  const { samples } = opts;
  const ok = samples.filter((s) => s.ok);
  const times = ok.map((s) => s.ms).sort((a, b) => a - b);
  const sum = times.reduce((a, b) => a + b, 0);
  const errorCount = samples.length - ok.length;

  return {
    id: opts.id,
    label: opts.label,
    concurrency: opts.concurrency,
    totalRequests: samples.length,
    successCount: ok.length,
    errorCount,
    errorRate: samples.length === 0 ? 1 : errorCount / samples.length,
    latencyMs: {
      min: times[0] ?? 0,
      p50: percentile(times, 50),
      p95: percentile(times, 95),
      max: times[times.length - 1] ?? 0,
      avg: times.length ? Math.round(sum / times.length) : 0,
    },
    dbVolume: opts.dbVolume,
    wallClockMs: opts.wallClockMs,
    environment: opts.environment,
    timestamp: new Date().toISOString(),
  };
}

/** Równoległe fale requestów (concurrency = rozmiar fali). */
export async function runConcurrent<T>(
  total: number,
  concurrency: number,
  fn: (i: number) => Promise<T>,
): Promise<T[]> {
  const out: T[] = [];
  for (let start = 0; start < total; start += concurrency) {
    const batch = Array.from({ length: Math.min(concurrency, total - start) }, (_, j) =>
      fn(start + j),
    );
    out.push(...(await Promise.all(batch)));
  }
  return out;
}
