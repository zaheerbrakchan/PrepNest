# PrepNest

Private learning and practice app built with Next.js, TypeScript, Tailwind and local PostgreSQL.

## Local run

The current local configuration connects to database `zaheer` on `localhost:5432` as PostgreSQL user `postgres`. `.env.local` contains the supplied connection and a generated session signing secret; it is ignored by Git.

Run `npm run dev` and open <http://127.0.0.1:3000>. On first use, open `/setup` to create the owner/admin account. The app initializes an isolated `prepnest` schema with the three subjects, eight chapters, and ten practice questions for Simplification and Approximation. It does not drop or rewrite objects outside that schema.

The database driver is server-side only. Passwords are hashed with bcrypt, and sessions use a signed, HTTP-only cookie. The owner can manage learning content and existing profile roles in Admin studio. Additional learner account creation still needs a small UI.

## Available locally

- First-owner setup, sign-in and sign-out.
- Dashboard, subjects, lessons, solved examples and provenance-labeled previous-year questions.
- Personal lesson completion and history.
- Practice configuration, timed quiz, saved answers, review flags and server-side scoring.
- Admin controls for subjects, chapters, questions, publication and profile roles.

Email password recovery and production deployment are not configured in this local mode. Keep the dev server bound to localhost while the initial owner setup is available.

## Checks

Run `npm run lint`, `npx tsc --noEmit` and `npm run build`.
