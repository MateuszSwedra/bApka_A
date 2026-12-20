# bApka — backend

NestJS 11 API dla aplikacji opieki nad seniorem. Persystencja: **Prisma 7 + PostgreSQL**. Przegląd całego projektu: [../README.md](../README.md).

## Moduły

| Moduł | Odpowiedzialność |
|-------|------------------|
| `auth` | Rejestracja, login, Google ID token → JWT |
| `users` | Profil, role, PIN pairing, settings, mood, SOS, metrics |
| `schedules` | Harmonogramy dawek, DoseLog, stats, mark TAKEN/MISSED |
| `inventory` | Magazyn leków, depletion, alerty (przez cron/notifications) |
| `notifications` | Expo Push + Firebase SOS |
| `cron` | Przypomnienia, miss detection, alerty magazynu |
| `common` | Strefa czasowa, okna dawek, **access-control** |
| `iot` | Stub — integracja urządzeń w przygotowaniu |

## Setup

```bash
cp .env.example .env
# Wymagane: JWT_SECRET, DATABASE_URL

npm install
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

- API: http://localhost:3000  
- Swagger: http://localhost:3000/api → **Authorize** → Bearer token  

Z Docker Compose (zalecane): zobacz root README — `docker compose up --build`.

## Zmienne środowiskowe

| Zmienna | Wymagana | Opis |
|---------|----------|------|
| `JWT_SECRET` | **tak** | Sekret JWT (aplikacja nie startuje bez niego) |
| `DATABASE_URL` | tak | np. `postgresql://bapka_user:bapka_password@localhost:5433/bapka_db?schema=public` |
| `JWT_EXPIRES_IN` | nie | Domyslnie brak wygasania (`never`); opcjonalnie np. `7d` |
| `CORS_ORIGINS` | w produkcji | Origins oddzielone przecinkami |
| `APP_TIMEZONE` | nie | Domyślnie `Europe/Warsaw` |
| `GOOGLE_CLIENT_ID` | nie | Audience dla Google Sign-In |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | SOS | np. `firebase-service-account.json` (**nie commitować**) |

Pełny szablon: `.env.example`.

## Migracje

```bash
npx prisma migrate deploy    # środowisko / CI / Docker
npx prisma migrate dev       # lokalne tworzenie nowych migracji
npx prisma generate
```

Historia: `prisma/migrations/`.

Jeśli baza powstała wcześniej przez `db push`:

```bash
# A) reset volume Dockera
docker compose down -v && docker compose up --build

# B) oznacz istniejącą migrację init jako zastosowaną
npx prisma migrate resolve --applied 20260420120000_init
```

## Autoryzacja i dostęp

```http
Authorization: Bearer <access_token>
```

- `schedules` i `inventory` — zawsze z JWT  
- Odczyt/zapis po `userId` / id zasobu — **właściciel** albo **sparowany caretaker**  
- Brak tokena → 401/403; cudzy zasób → **403**

## Testy

Z katalogu głównego repozytorium **jedno polecenie** odpala cały zestaw z notatek, łącznie z NFR:

```bash
npm test
```

| Skrypt | Co robi | Wymaga Dockera? |
|--------|---------|-----------------|
| `npm test` (backend) | Unit (`src/**/*.spec.ts`) | nie |
| `npm run test:e2e` | Integration HTTP, Prisma **mock** (`test/integration/`, `test/app.e2e-spec.ts`) | nie |
| `npm run test:e2e:live` | PG + E2E na **prawdziwym** Postgresie | **tak** (lokalnie) |
| `npm run test:all` | Unit + mock e2e | nie |
| `npm run test:load:nfr` | Load API/DB, Cron, SOS (wchodzi też w główne `npm test`) | **tak** |
| `npm run lint` | ESLint | nie |

CI (`.github/workflows/ci.yml`) po pushu i PR:
- job **Isolated DB tests** stawia **izolowany** Postgres 15 (`bapka_e2e` / port 5434), nie bazę dev z `docker-compose.yml` (5433),
- robi `prisma migrate deploy` na tej bazie,
- odpala testy funkcjonalne (`SKIP_NFR=1`),
- osobny job **NFR** na stosie load,
- osobny job **Coverage** z progami (backend linie ≥ 70%, instrukcje ≥ 68%, funkcje ≥ 65%, gałęzie ≥ 55%).

Ochrona `main` (wymagane checki `Isolated DB tests`, `NFR`, `Coverage`) włącza się ręcznie w GitHub: Settings → Branches.

Zestaw jest **fail-fast** i na końcu wypisuje podsumowanie ID. NFR ma limity czasu: L-01 p95 8 s / wall 30 s, L-02 p95 20 s / wall 120 s, CR-01 job 20 s, S-01 p95 8 s / wall 30 s.

### Live e2e (API + Postgres)

Suite w `test/e2e/` startuje pełny Nest `AppModule` (prawdziwy JWT, bez nadpisywania `JwtAuthGuard`), łączy się z izolowaną bazą i czyści tabele przed każdym testem (`TRUNCATE … CASCADE`).

```bash
npm run test:e2e:live
# kroki: test:e2e:live:up → test:e2e:live:migrate → Jest (runInBand)
```

| Element | Wartość |
|---------|---------|
| Compose | `../docker-compose.e2e.yml` → `bapka_db_e2e` |
| Port / DB | `localhost:5434` / `bapka_e2e` |
| Config Jest | `test/e2e/jest-e2e-live.json` (PG + E2E); load: `test/e2e/jest-load.json` |
| Specs | `postgres.integration-spec.ts`, `care.e2e-spec.ts` |

**`care.e2e-spec.ts`** — przepływ opieki: register (opiekun + podopieczny) → PIN pairing → lek i harmonogram → dawka `TAKEN` → SOS; bez pairingu odmowa dostępu.

**`postgres.integration-spec.ts`** — zapis Connection, 403 dla obcego opiekuna, SOS w bazie przy stubie powiadomień.

Powiadomienia (`NotificationsService` / Firebase) i `CronService` są **nadpisane stubami**, żeby test nie zależał od FCM ani od crona co minutę.

Pozostałe skrypty: `start:dev`, `build`, `start:prod` — jak wcześniej.

## Statusy dawek

`PENDING` → `TAKEN` / `LATE` / `MISSED`  
Źródła logów: `APP_SENIOR`, `APP_CARETAKER`, `SYSTEM_AUTO` (cron).
