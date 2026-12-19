# MIX Browser — Раунд 76: Качество фронтенда, «северная ночь» Yakutии, библиотека запросов, релиз

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Поднять фронтенд MIX Browser к публично-релизному качеству: качественный проход исполнения функций и кнопок и дизайна интерфейса, единая атмосфера национального стиля Саха Якутии («северная ночь», солнце Сахи, горы, орнамент), расширение подсказок и библиотеки запросов, а затем публичный релиз для Linux и Windows.

**Architecture:** Работа идёт по трём фронтенд-слоям: новая вкладка (`start.html`, Yakutia-стиль уже применён в раунде 75), веб-интерфейс поискового сервера (`search-engine/public/`), панель браузера Electron (`index.html`). Единый проход качества → стилизация → библиотека → релиз.

**Tech Stack:** Vanilla HTML/CSS/vanilla JS, Electron 28, Express. Без новых зависимостей.

**Spec:** Дизайн-решение раунда 76 согласовано с владельцем (подход «единый проход»): качество → стилизация под «северную ночь» → библиотека → релиз.

## Global Constraints

- CSP `start.html`: `default-src 'self'; img-src 'self' https://www.google.com data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src http://127.0.0.1:3456 https:; base-uri 'none'; form-action 'none';`
- Копирайтинг интерфейса: русский язык, sentence case, без `!` и точек в коротких строках, без AI-hype слов, без emoji-иллюстраций.
- Числа — в одном формате, `font-variant-numeric: tabular-nums`.
- Сетка 4px, вложенные радиусы (outer = inner + padding), hit-area ≥40px, `:focus-visible` кольца.
- Ни одного `transition: all`.
- Один акцент на экране; спокойный chrome, богатство в одной «моментной» детали.

## Review Focus

- CSP-регрессии при правках стилей/скриптов (в т.ч. сохранение `connect-src`).
- Регрессии поисковой логики (suggest, related, instant answer) при правках `search.js`.
- Отсутствие `transition: all` после прохода.
- Релизные артефакты для Linux и Windows в `release/`.

---

## Tasks

### Task 1: Quality pass — unslop / feel-better на всех фронтенд-слоях

**Files:**
- Modify: `search-engine/public/styles.css`
- Modify: `start.html`
- Modify: `index.html`

**Interfaces:**
- Consumes: дизайн-токены из спора; make-interfaces-feel-better checklist.
- Produces: чистый CSS без `transition: all`, готовый к стилизации.

- [ ] **Step 1: Audit**
  - Run grep over `*.html`, `*.css`, `*.js` excluding `node_modules` for `transition: all`.
  - Expected: only `search-engine/public/styles.css` hits (round 67 почистил `index.html`, start.html чист).

- [ ] **Step 2: Fix transitions**
  - Replace each `transition: all …` with explicit property list (`border-color, background-color, color, box-shadow, transform, opacity`), duration 150–300ms, easing `ease-out`.

- [ ] **Step 3: Interaction polish**
  - Add `:focus-visible` rings for buttons/links/inputs/tabs.
  - Ensure icon-only buttons hit-area ≥40px (expand via pseudo-element if needed).
  - Tactile `:active` (`scale(0.97)`) on buttons; hover via transform/opacity only.
  - Motion: transitions only on transform/opacity; `@media (prefers-reduced-motion)` respected (start.html уже имеет).

- [ ] **Step 4: Typography/numbers/copy audit**
  - `text-wrap: balance` on headings, `pretty` on short text (start.html/search.css уже частично).
  - `font-variant-numeric: tabular-nums` for meta/counters.
  - Copy: no `!`, no trailing period on labels/buttons, sentence case, no hype words.

- [ ] **Step 5: Regression check**
  - Run `npm test` (scripts/test-search.js) — backend не должен пострадать.

- [ ] **Step 6: Commit**

### Task 2: Единая «северная ночь» Yakutии для веб-интерфейса поиска

**Files:**
- Modify: `search-engine/public/styles.css`
- Modify: `search-engine/public/search.html`
- Modify: `search-engine/public/search.js`

**Interfaces:**
- Consumes: токены из `start.html` (`--bg`, aurora, sun, ridge, ornament).
- Produces: единый визуальный язык веб-поиска.

- [ ] **Step 1: Port Yakutia tokens** into `search-engine/public/styles.css` `:root` (глубокий полярный синий фон, aurora-градиенты, золотое солнце, гора/орнамент).
- [ ] **Step 2: Re-skin** header, search input wrap, buttons, results cards, instant/AI answer, related questions, footer, settings panel на новые токены.
- [ ] **Step 3: Motion/orbit**: солнце/aurora subtle; ornament diamond; ridge — декоративная SVG-линия гор (как в start.html).
- [ ] **Step 4: Verify** CSP не нарушён (`connect-src`, `img-src` для favicons google остаётся).

### Task 3: Подсветка «северной ночи» в панели браузера Electron (index.html)

**Files:**
- Modify: `index.html`

**Interfaces:**
- Consumes: токены Yakutia.
- Produces: северная ночь в toolbar/address bar без потери читаемости.

- [ ] **Step 1: Subtle re-skin** — фон тулбара/адресной строки: глубокий полярный тон + aurora-градиент; акцент — золото/изумруд; солнце — декоративный glow.
- [ ] **Step 2: Проверить** `.btn-primary`, `.btn-ghost` уже имеют явные transition (не `all`) — не ломать.

### Task 4: Расширение подсказок и библиотеки запросов

**Files:**
- Modify: `start.html`
- Modify: `search-engine/public/search.js`
- Modify: `search-engine/indexer.js` / `config.js` (popular queries)

**Interfaces:**
- Consumes: `/api/suggest` контракт.
- Produces: расширенная библиотека.

- [ ] **Step 1: Расширить CHIPS** в `start.html` (12 → ~20 тем/запросов, включая якутские/природные: «Таймы», «олонь», «КС», «северный полюс» и т.п.).
- [ ] **Step 2: Расширить подсказки** в `search.js`: категории/популярные запросы в `renderSuggestions` (не только серверные), подсказки с операторами.
- [ ] **Step 3: Добавить popular queries** в сервер (`/api/suggest` fallback) — минимальная правка.

### Task 5: Публичный релиз Linux & Windows

**Files:**
- Modify: `package.json` (version → 1.2.3), `README.md` (если менялся UI).

**Interfaces:**
- Consumes: готовый фронтенд.
- Produces: артефакты релиза.

- [ ] **Step 1: Версия** — bump до `1.2.3` (package.json + extraMetadata).
- [ ] **Step 2: Сборка** — `npm run dist:win` и `npm run dist:linux`.
- [ ] **Step 3: Проверки** — `npm test`, наличие артефактов в `release/`.
- [ ] **Step 4: Деплой** — `npm run deploy:public:linux` / `scripts/deploy-public.bat` (публичный релиз).

---

## Self-Review (writing-plans)

1. **Spec coverage:** все четыре просьбы пользователя (качество, подсказки/библиотека, yakutia, релиз) закрыты Tasks 1–5. ✓
2. **Step scan:** шаги однозначны, проверки — grep/`npm test`. ✓
3. **Type consistency:** контракты (`/api/suggest`, CHIPS) не меняются формально. ✓
4. **Review Focus:** учтены CSP и регрессии поиска. ✓
5. **Proportion:** план короче кода, который он описывает. ✓
