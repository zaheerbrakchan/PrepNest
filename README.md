# PrepNest

A private study app for three exams, with one admin and any number of learners:

- **J&K Bank PO:** Prelims and Mains (IBPS PO pattern).
- **RBI Grade A (General) Phase I** (exam on 18 January 2027): Paper I has 170 questions in 135 minutes, each section separately timed (Reasoning 50/45 min, Quant & DI 50/45, English 20/15, General Awareness 50/30), with ⅓ mark off per wrong answer. Paper II is two essays and a précis in 45 minutes. Its mock tests are open from the start.
- **Ladakh SSB Graduate Level (LSSSSB) Paper-I:** the common paper for all posts. It has 100 questions, 90 minutes and four sections: reasoning, general awareness (including Ladakh), maths and English. It uses one timer and 4 options per question.

Every learner can prepare for every exam. The menu at the top right ("Preparing for") picks J&K Bank PO Prelims, Mains, RBI Grade A Phase I or Ladakh SSB Paper-I, and the whole app (home, learn, mocks, revision, results) follows that choice.

- **Learn:** topic lessons (simple explanation, shortcuts, solved examples the learner answers first), timed practice with full solutions, previous-year exam questions for each topic, and diagrams where they help (Venn diagrams, seating, family trees, DI charts, geometry figures, non-verbal figure panels, history timelines).
- **Mock tests:** full papers that follow the official pattern (3 prelims and 2 mains papers plus 2 descriptive papers; 3 Ladakh Paper-I papers on one 90-minute timer; 3 RBI Grade A Phase I papers plus 3 Paper II papers). They open once the syllabus for that exam is done, except RBI Grade A, whose exam is close.
- **Revision (anytime, no schedule):** quick review (10 questions from practised topics, longest-unpractised first), a mistake notebook (wrong answers stay until answered right), and a printable formula & trick book (one card per topic). After 3 mocks, the app also finds the weak topics and builds revision sets.
- **Accounts:** anyone can sign up as a learner. There is one admin, seeded on start.
- **Privacy:** learners see only their own data. Only the admin sees users, progress and the leaderboard.
- **Optional OpenAI features:** the tutor ("explain simpler"), fresh questions, fresh mocks, the coach and writing marks. They switch on with `OPENAI_API_KEY`. Their output is shown to the learner and not stored.

**Stack:** Next.js 16 (App Router), React 19, TypeScript, PostgreSQL (`pg`), bcrypt + signed cookie sessions.

**What's stored:** the study content and default mocks (loaded from `src/content/*.json`), accounts, and learners' progress and scores. Nothing else.

---

## Run it locally (new laptop)

### 1. Install the tools

- **Node.js 22 LTS** (any version 20.9 or newer works): <https://nodejs.org>. Check with `node -v`.
- **PostgreSQL 14+** installed on the machine (no Docker needed). Note its user, password and port (default `postgres` / your password / `5432`).
- **Git**, to push to GitHub later.

### 2. Install the packages

```bash
npm ci
```

### 3. Create an empty database

In psql or pgAdmin, run:

```sql
CREATE DATABASE prepnest;
```

You can use any name. The app creates its own tables inside it, in a separate `prepnest` schema, on first start.

### 4. Create your settings file

Copy the example settings file:

```bash
cp .env.example .env.local        # macOS / Linux / Git Bash
copy .env.example .env.local      # Windows cmd / PowerShell
```

Then open `.env.local` and set these values:

| Name | What to put |
|---|---|
| `DATABASE_URL` | `postgresql://<user>:<password>@localhost:<port>/prepnest?sslmode=disable`, using your local Postgres user, password and port. |
| `SESSION_SECRET` | A long random string. Run `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` and paste the output. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Optional. Leave them out to use the default admin (below). |
| `ALLOW_SIGNUP` | Optional. `false` switches off public sign-up. |
| `OPENAI_API_KEY` | Optional. Add it to switch on the tutor and fresh questions or mocks. |

### 5. Run

```bash
npm run dev
```

Open <http://localhost:3000>.

- **First start:** the app creates its tables, loads all topics, questions and mocks, and creates the admin account. This takes about 10–20 seconds the first time.
- **Sign in as admin** with `admin@prepnest.app` / `PrepNest@2026` (or your `ADMIN_EMAIL` / `ADMIN_PASSWORD` if you set them). The default admin must choose a new password straight away.
- **Learners** click **Create account** on the sign-in page.
- **Admin page:** add learners, and edit, reset or delete their accounts.
- **Change your password:** click your name at the bottom of the sidebar, then open Account.

### 6. Check everything before pushing

```bash
npm run check     # lint + type check + content and mock validators
npm run build     # production build
```

### 7. Push to GitHub

Create an empty **private** repository on GitHub, then run:

```bash
git init
git add .
git status        # .env.local must NOT be in the list. It is ignored by .gitignore.
git commit -m "PrepNest"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

Deployment (one small server with the app, database and HTTPS, set up by one script) is covered in [DEPLOY.md](DEPLOY.md).

---

## Prompt for Codex (or any coding assistant) on the new laptop

> This folder is a Next.js 16 + PostgreSQL app called PrepNest. Please set it up to run locally:
> 1. Check that Node.js 20.9+ (22 LTS preferred) is installed, and that PostgreSQL is running locally. Tell me if either is missing.
> 2. Run `npm ci`.
> 3. Create an empty database called `prepnest` in the local PostgreSQL (`CREATE DATABASE prepnest;`). Ask me for the Postgres user, password and port if you can't find them.
> 4. Create `.env.local` from `.env.example`. Set `DATABASE_URL` to `postgresql://<user>:<password>@localhost:<port>/prepnest?sslmode=disable`. Generate a random `SESSION_SECRET` with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. Leave the `ADMIN_*` lines commented out (the default admin is admin@prepnest.app / PrepNest@2026). Ask me for `OPENAI_API_KEY` (optional). Never commit `.env.local`.
> 5. Run `npm run check`, then `npm run dev`, and open http://localhost:3000. The first load creates the tables, the content and the admin account.
> 6. Read `AGENTS.md` before changing any code. This Next.js version has breaking changes.

---

## Useful facts

- **Accounts:** there is exactly one admin: the default one, or the one from `ADMIN_EMAIL`. Everyone else is a learner, who signs up on the sign-in page or is added on the Admin page. Sign-up can never create an admin. A learner who forgets their password asks the admin, who sets a new one on the Admin page.
- **Sign-in limits:** 10 wrong passwords per email (30 per network address) in 15 minutes, and 5 sign-ups per address per hour.
- **Admin password:**
  - Changing `ADMIN_PASSWORD` later does nothing, because the account already exists.
  - To recover a forgotten admin password, set `ADMIN_PASSWORD_RESET=true` with a new `ADMIN_PASSWORD`, restart once, then remove `ADMIN_PASSWORD_RESET`.
- **Content:**
  - Study content lives in `src/content/*.json`: prelims and mains topics, and `ladakh-*.json` for the Ladakh Paper-I topics. All Ladakh topic slugs start with `lsb-`.
  - Default mock papers live in `src/content/mocks/`, `src/content/mains-mocks/` and `src/content/ladakh-mocks/`.
  - The exam patterns and mock blueprints are in `src/lib/mock-plan.ts`.
  - It is re-loaded automatically only when a file changes. Learners' progress is never touched.
  - Check edits with `npm run check`.
- **Topic progress:** each topic has five steps (Understand, Shortcuts, Solved examples, Practice, Previous years). Learners can open any step in any order, but a step is ticked only when it is really done: lesson slides read to the end, every example solution seen, a practice set submitted, and every previous-year question answered (or taken as a timed test). The topic completes by itself when all its steps are done (`src/lib/topic-progress.ts`).
- **Previous-year questions:** `src/content/pyq/*.json`, shown in each topic's "Previous years" step and kept out of normal practice and mocks. IBPS and SBI don't publish their papers, so these are memory-based (recalled by candidates after the exam), labelled with exam, year and stage, reworded, with every answer checked. `node scripts/validate-pyq.mjs` checks them.
- **Extra practice questions:** `src/content/extra/*.json`, more questions for the topics a paper uses most (puzzles, RC, cloze …). They feed practice sets, the "More practice papers" mocks and section tests, so learners meet new questions for longer. `node scripts/validate-extra.mjs` checks them.
- **Database:** everything is kept in its own `prepnest` schema, created and updated automatically on start. There are no manual migrations.
- **OpenAI limits:**
  - `PREPNEST_AI_DAILY_LIMIT` (default 50) sets AI requests per learner in any 24 hours. Each tutor answer, fresh question set, fresh mock, coach reply or writing mark counts as one.
  - `PREPNEST_AI_APP_DAILY_LIMIT` (default 1000) caps AI requests for the whole app in any 24 hours, however many accounts exist.
  - Each request is counted before the AI is called, so many requests sent at once cannot get past the limit.
  - Also set a monthly budget limit on your OpenAI account (Settings → Limits) as a final safety net.
  - `PREPNEST_AI_MOCKS_PER_DAY` (default 2) sets fresh mocks per learner per day.
  - The model is `OPENAI_MODEL` (default `gpt-5.4-mini`).
