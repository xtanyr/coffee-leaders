# Журнал изменений по городу — план

**Спека:** docs/superpowers/specs/2026-11-27-city-change-log-design.md
**Стек:** Express 5, Prisma 6 (SQLite), node --test, React 18, Jest.

## Task 1: сравнение полей (чистая функция)
- Файлы: `backend/src/services/leaderChanges.ts`, `leaderChanges.test.ts`
- Интерфейс: `TRACKED_FIELDS`, `trackedFieldsChanged(before: TrackedSnapshot | null, after: TrackedSnapshot): boolean`
- Тесты: null=undefined; даты по getTime; изменение каждого из 7 полей; создание без полей = false; создание с полем = true; смена прочих полей = false.

## Task 2: схема и миграция
- `schema.prisma`: модель `LeaderChange`; ручная миграция `20261127100000_add_leader_changes`.
- Проверка: `prisma migrate diff --exit-code`, применение к копии базы, счётчик строк до/после.

## Task 3: запись и API
- `leaders.ts`: POST/PUT создают `LeaderChange` в `$transaction`; `routes/leaderChanges.ts` GET; подключение в `app.ts`.
- Интеграционные тесты на временной SQLite (проверка DATABASE_URL до вызовов).

## Task 4: фронтенд
- `leaderChangesApi.getRecent(city)`, `CityChangeLog.tsx` + тест, вставка в `App.tsx`.

## Task 5: проверка
- Полные тесты, tsc, ревью, команды для Ubuntu.
