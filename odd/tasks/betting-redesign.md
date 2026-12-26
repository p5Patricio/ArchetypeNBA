# Feature: betting-redesign

Objective: rebuild the bet-tracking half of the frontend around the reader's questions, with its own shell and look, and leave the NBA laboratory visually untouched.
Branch: `feat/betting-redesign` (base `main` at a29f4b5, worktree `../ArchetypeNBA-worktrees/betting-redesign`). Delivery: `ask-on-risk`; merge, push and deploy wait for the owner. Runner (from `frontend/`): `npm run typecheck`, `npm run lint`, `npm run check:icons`, `npm test`, `npm run build`.

## Specs

- **S1 Two products.** "quiero hacer una distinción muy importante en lo que es el laboratorio de experimentación NBA y el seguimiento de las apuestas." Betting routes get their own shell (top bar on desktop, bottom bar on phones). The laboratory keeps its sidebar, navbar and background and is one quiet link away.
- **S2 Main dashboard.** "quiero un dashboard principal que tenga la información más importante, resumida y de fácil acceso." `/` answers, in order: what is at stake today, how the last game day went, how the season is going, whether the model beats the market, whether anything needs attention.
- **S3 Look.** "Quiero colores sólidos, nada llamativo, quiero la información relevante." Solid planes that touch each other: no cards, shadows, gradients, glow or background animation on betting routes.
- **S4 Detail pages.** "el resto de páginas sí puede tener un poquito más de detalle técnico, pero el diseño y la experiencia de usuario es lo más importante". Games, Bets, Models, Props, News and System.
- **S5 Laboratory unchanged.** "a ese no quiero que le hagas ninguna modificación estética". Checked with before/after screenshots.
- **S6 Not generic, iterated.** "dale varias vueltas a propuestas de diseño, no te quedes con el primer resultado. Y después haz la implementación."
- **S7 Honesty (project rules).** Always marked as simulated; no wording or colour implies an edge; missing data is shown as missing; late bets are reported apart from CLV; the props model is experimental. No page spends API credits without an explicit confirmation.
- **S8 Quality floor.** Desktop and phone, light and dark, Spanish and English, loading/empty/error states, keyboard, AA contrast, reduced motion.

## Design

Structure: three time scales. Today (what changes), last game day, season (what lasts). One dark plane holds the season; everything else is light and quiet.

| Decision | Choice | Why |
|---|---|---|
| Directions explored | "Parte" (plain sentences), "Planos" (solid blocks), "Agenda" (time axis), then a synthesis | Parte must be re-read daily; Planos shouted; Agenda breaks with 12 simultaneous games |
| Signature | Season steps: every game day is a step from the previous balance to the new one | Shows level and nightly swing in one mark; it is the only decorative-sized element |
| Colour | Pine-grey neutrals; sand only for "in play"; green and brick only for results | Each hue has one meaning; signs and words repeat it |
| Type | Sofia Sans Semi Condensed, one family | Strong figures, fits team names and prices without a monospace face |
| Repeated bets | The same pick placed by several strategies is one item | The old page listed it up to four times |
| Speed | Bets, balance and league load first (< 0.1 s); the 6-9 s summary fills its own planes later; responses are kept while navigating | The old page waited for the slowest call |

Routes: `/` Summary, `/week` Games, `/paper` Bets, `/league` Models, `/props` Props, `/news` News (new), `/system` System (new). `/betting` redirects to `/`: the dashboard is the hub. `MODE_ROUTES` labels stay because the laboratory sidebar prints them; the betting shell uses `navLabel`.

## Tasks

- [x] T1 S1 S3 S5 shell, scoped tokens, copy module, data helpers with tests - inline - 427e076
- [x] T2 S2 S7 dashboard - inline - 41e9bfd
- [x] T3 S4 Games and Bets - inline - ad18cb4
- [x] T4 S4 S7 Models, Props, News, System; remove dead components - inline - 32a95ab, f61798d
- [x] T5 S5 S8 visual comparison of the laboratory, responsive, themes, states, accessibility - inline - 69b0164
- [x] T6 docs (`AGENTS.md`, `docs/ARCHITECTURE.md`) - inline - the docs commit that closes this file

## Log

- L1 (2026-12-25) User request, verbatim: "Ahora me gustaría trabajar en un rediseño de la página completamente. Quiero algo simple, no genérico quiero hacer una distinción muy importante en lo que es el laboratorio de experimentación NBA y el seguimiento de las apuestas. Para el tema de las apuestas quiero un dashboard principal que tenga la información más importante, resumida y de fácil acceso. Para esto es muy importante la experiencia de usuario. Quiero colores sólidos, nada llamativo, quiero la información relevante. Y el resto de páginas sí puede tener un poquito más de detalle técnico, pero el diseño y la experiencia de usuario es lo más importante que estoy buscando ahora mismo. Entonces, arma un plan de desarrollo para esta nueva estructura. Recuerda que la función principal de la página es el tema del seguimiento de las apuestas. Y el laboratorio de la navea puede quedar un poquito en segundo plano. De hecho, a ese no quiero que le hagas ninguna modificación estética, por ahora vamos a sentarnos en hacer... un gran diseño y experiencia de usuario para el seguimiento de apuestas. No quiero Que sigas para los nes genéricos, dale varias vueltas a propuestas de diseño, no te quedes con el primer resultado. Y después haz la implementación."
- L2 (2026-12-25) Baseline: `/` 4,168 px tall at 1440 with scheduled jobs taking more room than performance; `/paper` 27,646 px tall and 88 px of sideways scroll on a phone; the same pick repeated once per strategy; a challenger with 423 of 150 games labelled "insufficient data".
- L3 (2026-12-25) Previews use a read-only proxy in front of the production API (GET only, props refresh and every betting POST blocked). No credits spent, no database access.
- L4 (2026-12-25) `profit_units` grouped by `settled_at` hides game days (results are settled in batches), so the season steps group by the game's own date.
- L5 (2026-12-25) Decisions while building: copy lives in `lib/betting/copy.ts`, because `translations.ts` belongs to the laboratory; the result colours changed after a colour-blindness check; the dashboard lists only the reference strategy as chips and counts the others in words; the two columns of the dashboard flow independently, so a day without games leaves no hole.
- L6 (2026-12-25) Removed: the 25 components only the old betting pages used. Kept although nothing imports them now: `components/ui/{Badge,Card,EmptyState,ErrorState,Skeleton,StatTile}` and `components/charts` (generic kits), and `HistoricalComps`, already unused before this branch.
- L7 (2026-12-25) Evidence on the production build: typecheck, 37 vitest tests, icon check and build pass, lint has 0 errors (6 warnings in laboratory files). axe finds no WCAG A/AA violation on the 7 routes at 1440 and 390 px in both themes. No sideways scroll from 320 to 1440 px. 17 scripted interactions pass (keyboard, deep links, dialogs, quota refusal, phone sheet). Failing, hanging and empty responses were simulated in the browser. Laboratory: 25 of 26 before/after screenshots are pixel-identical; `/teams` in light differs by two logos that had not loaded in the "before" shot.
- L8 (2026-12-25) Not verified: a screen reader, a physical phone, and `/props` with a real stored analysis (there was none; sample data was used in the preview only). Next step: the owner approves merge, push and deploy (`docs/WINDOWS.md`).
