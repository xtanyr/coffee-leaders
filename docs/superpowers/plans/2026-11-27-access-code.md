# Access Code (coffee-leaders) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline, chosen by the user). Steps use checkbox syntax.

**Goal:** Закрыть `/api` кодовым словом, показывать экран входа в React, запоминать устройство на год. БД не трогать.

**Architecture:** Express 5 (CommonJS) получает `createApp(access)` со шлюзом на `/api`; React-обёртка `AccessGate` проверяет `/api/auth/check` и показывает вход.

**Tech Stack:** Express 5, TypeScript (CommonJS, импорты без `.js`), `node:crypto`, `node:test` + `tsx`; React 18 + CRA (Jest + Testing Library), axios.

**Spec:** `docs/superpowers/specs/2026-11-27-access-code-design.md`. Эталонная реализация и тесты для порта: `C:\reserve\coffee-leaders\src\access\*.ts` (token, rateLimiter, gate, config и их `*.test.ts`) и `C:\reserve\coffee-leaders\src\testServer.ts`.

## Global Constraints

- Без новых npm-зависимостей и без изменений `prisma/`, `*.db`, миграций.
- Env: `ACCESS_CODE`, `COOKIE_SECRET` (обязательны), `COOKIE_SECURE=1`, `TRUST_PROXY=1`.
- Cookie `access`: httpOnly, SameSite=Lax, Max-Age 31536000, ключ подписи = секрет + `\u0000` + код.
- 5 неверных вводов / 15 минут / IP → 429. Ответы ошибок: `{ error: '...' }` (стиль проекта): `Unauthorized`, `Wrong code`, `Too many attempts`.
- Открыты без cookie только `GET /api/health` и `POST /api/auth/login`; `GET /api/auth/check` за шлюзом.
- Существующие тесты (`backend` pipRisk, `src/App.test.tsx`) остаются зелёными.
- Не коммитить.

## Review Focus

- Код неверной длины, пустой, не строка, нет тела → 401, не 500.
- Поддельный, просроченный cookie, cookie с чужим секретом или после смены кода, битый заголовок Cookie → как без входа.
- `/API/leaders` (другой регистр), POST/PUT/DELETE на `/api/*` без cookie → 401; `/api/health` открыт.
- Верный код после 5 ошибок → 429; успешный вход сбрасывает счётчик.
- Фронтенд: сетевая ошибка при проверке не показывает данные и даёт «Повторить»; 401 посреди работы возвращает на вход; существующий `App.test.tsx` не затронут.

---

### Task 1: Ядро доступа (backend) — token, rateLimiter, config

**Files:** Create `backend/src/access/{token,rateLimiter,config,types}.ts` и `*.test.ts` для token, rateLimiter, config. Modify `backend/package.json` (скрипт `test`).

**Interfaces — Produces** (как в эталоне): `ACCESS_COOKIE_NAME`, `ACCESS_MAX_AGE_MS`, `signToken(secret, now?)`, `verifyToken(secret, token: unknown, now?)`, `codeMatches(input: unknown, expected)`, `readCookie(header, name)`; `createRateLimiter({maxFailures, windowMs, now?})` с `isBlocked/recordFailure/reset/size` и чисткой при >1000 ключей; `AccessConfig` и `loadAccessConfig(env)` (бросает `ACCESS_CODE is required` / `COOKIE_SECRET is required`; `secureCookie = COOKIE_SECURE==='1'`, `trustProxy = TRUST_PROXY==='1'`).

- [ ] Test script: `"test": "node --import tsx --test \"src/**/*.test.ts\""`.
- [ ] Перенести тесты token/rateLimiter/config из эталона (импорты без `.js`); убедиться, что они падают (модулей нет).
- [ ] Перенести реализацию; `npm test` в `backend` — все зелёные, включая `pipRisk`.

### Task 2: Приложение, шлюз и вход (backend)

**Files:** Create `backend/src/app.ts`, `backend/src/access/gate.ts`, `backend/src/testServer.ts`, `backend/src/access/gate.test.ts`. Modify `backend/src/server.ts`, `backend/.env.example`.

**Interfaces — Consumes:** Task 1. **Produces:** `signingKey(config)`, `createGate(config): RequestHandler`, `createAuthRouter(config): Router` (`POST /login`), `createApp(access: AccessConfig): express.Express`, `startServer(app)`.

- [ ] Тесты `gate.test.ts` (по образцу эталона, адаптировать: пути `/api/...`, ответы `{ error }`, запросы к защищённому ресурсу без БД — `GET /api/leaders` для 401-кейсов, `GET /api/auth/check` для успешных): без cookie `/api/leaders`, `/API/leaders`, POST `/api/leaders` → 401 `{error:'Unauthorized'}`; `/api/health` открыт; верный код → 200 + cookie (HttpOnly, SameSite=Lax, Max-Age=31536000, Secure только при `secureCookie`); с cookie `/api/auth/check` → 200 `{ok:true}`; неверные/пустые/нечисловые коды и пустое тело → 401; битый JSON и тело >1кб → 4xx JSON без `node_modules` в тексте; поддельные, просроченные cookie и cookie после смены кода → 401; 5 ошибок → 429 даже для верного кода; успех сбрасывает счётчик.
- [ ] Запустить — FAIL (нет `app.ts`).
- [ ] `app.ts`: перенести из `server.ts` CORS, `express.json()`, роутеры, health и error middleware (error middleware: `err.type` → `err.status ?? 400` JSON `{error:'Bad request'}`, иначе прежнее поведение); порядок: `trust proxy` (если включён), `/api/health`, auth router (`/api/auth` → `POST /login` со своим `express.json({limit:'1kb'})`), шлюз на `/api`, `express.json()`, `GET /api/auth/check`, остальные роутеры. `server.ts`: `dotenv.config()`, `createApp(loadAccessConfig(process.env))`, `listen`, сохранить `export { prisma }`.
- [ ] `.env.example`: добавить `ACCESS_CODE`, `COOKIE_SECRET`, `COOKIE_SECURE`, `TRUST_PROXY` с комментариями.
- [ ] `npm test` и `npx tsc --noEmit` в `backend` — зелёные.

### Task 3: Фронтенд — экран входа и обёртка

**Files:** Create `src/AccessGate.tsx`, `src/AccessGate.css`, `src/AccessGate.test.tsx`. Modify `src/api.ts`, `src/index.tsx`.

**Interfaces — Produces:** `authApi = { check(): Promise, login(code: string): Promise }` (`GET /auth/check`, `POST /auth/login` с `{code}`), `setUnauthorizedHandler(fn: (() => void) | null)` (вызывается response-интерцептором при 401 для URL, не начинающихся с `/auth`); `AccessGate({children})`.

- [ ] Тесты `AccessGate.test.tsx` (`jest.mock('./api')` с управляемыми `authApi` и `setUnauthorizedHandler`): check успешен → дети видны, формы нет; check 401 → форма «Кодовое слово», дети скрыты; неверный код (401) → «Неверное кодовое слово»; 429 → «Слишком много попыток, попробуйте позже»; верный код → дети; вызов зарегистрированного обработчика 401 → снова форма; сетевая ошибка при check → «Нет связи с сервером» и кнопка «Повторить», дети скрыты, повтор после успеха показывает детей; кнопка «Войти» блокируется во время запроса.
- [ ] Запустить (`CI=true npm test -- --watchAll=false` в корне) — FAIL.
- [ ] Реализовать `api.ts` (axios, сообщения интерцептора сохранить), `AccessGate` (состояния checking/locked/open/error), стили в духе существующего CSS, обернуть `<App/>` в `index.tsx`.
- [ ] Все фронтенд-тесты (включая `App.test.tsx`) и `npx tsc --noEmit` — зелёные.

### Task 4: Документация и живая проверка

**Files:** Modify `README.md`.

- [ ] README: раздел «Access code» (переменные, где задать на сервере, `TRUST_PROXY`/`COOKIE_SECURE`, как разлогинить всех — сменить код или секрет, что без переменных бэкенд не стартует).
- [ ] Живая проверка (без чтения данных БД): запустить бэкенд на свободном порту с тестовыми `ACCESS_CODE`/`COOKIE_SECRET`; `/api/health` 200; `/api/leaders` без cookie 401; вход неверный 401, верный 200 + cookie; `/api/auth/check` с cookie 200; запуск без переменных завершается с понятной ошибкой; остановить процесс.
- [ ] Убедиться, что `git status` не показывает изменений в `*.db`, `prisma/`.
