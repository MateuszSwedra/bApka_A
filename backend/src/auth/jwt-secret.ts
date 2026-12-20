/** Resolves JWT signing secret; fails fast when missing (no hardcoded fallback). */
export function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error(
      'JWT_SECRET is required. Set it in backend/.env (see .env.example).',
    );
  }
  return secret;
}

/**
 * Czas życia JWT. Brak / `never` / `none` / `0` → token bez `exp` (nie wygasa).
 * Senior nie jest wylogowywany po czasie bezczynności.
 * Opcjonalnie np. `7d`, `30d` gdy potrzebny TTL.
 */
export function resolveJwtExpiresIn(): string | undefined {
  const raw = process.env.JWT_EXPIRES_IN?.trim();
  if (!raw || /^(never|none|0)$/i.test(raw)) {
    return undefined;
  }
  return raw;
}
