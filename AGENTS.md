# PrepNest: notes for coding agents

- Stack: Next.js 16 App Router (see the Next.js rules below: `params`/`searchParams` are Promises, middleware lives in `src/proxy.ts`, `cacheComponents` is on, dynamic pages export `instant = false`), React 19, TypeScript, PostgreSQL via `pg` (schema `prepnest`, created/updated idempotently in `src/lib/db.ts` `ensureSchema()`).
- Settings: `.env.local` (copy from `.env.example`). Never commit it. Exactly one admin is seeded on start (`src/lib/admin-seed.ts`): from `ADMIN_EMAIL`/`ADMIN_PASSWORD`, or the default admin@prepnest.app (forced password change). Public sign-up (`/signup`, `ALLOW_SIGNUP`) always creates learners.
- Exams: `EXAMS` / `EXAM_FAMILIES` in `src/lib/mock-plan.ts`. The tracks are prelims and mains (J&K Bank PO) and ladakh (LSSSSB Paper-I).
  - Subjects carry `track`. Ladakh topics use slugs `lsb-*` and 4 options.
  - Ladakh mocks are one combined 90-minute paper: `combinedMinutes` gives `settings.sections=[{key:"all"}]`, with the real sections kept in `settings.parts`.
  - Every learner sees every exam. The top-right menu sets the `pn_exam` cookie; `currentExam()` reads it. (The old `profiles.exams` column may still exist in older databases; nothing uses it.)
- Previous-year questions: `src/content/pyq/*.json` → `questions.source_type='pyq'`, seeded by `seedPyq`. Keep them out of mixed practice and mock top-ups. Memory-based only; label exam/year/stage honestly; validate with `scripts/validate-pyq.mjs`.
- Roles: one admin; everyone else is a learner. Learners must only ever see their own data; admin-only pages check `user.role === "admin"` on the server.
- Content: `src/content/*.json` (+ `mocks/`, `mains-mocks/`) is seeded into the DB when its hash changes. Validate with `npm run check`.
- OpenAI output is never stored (only usage rows and scores). Learner-facing text must not say "AI".
- Before finishing a change: `npm run check` and `npm run build`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
