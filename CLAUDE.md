# HACK THE DARKHAN — Claude Code instructions

Follow `AGENTS.md` (identity, visual rules, architecture, security, commands) and read `HANDOFF.md` for the current state.

Claude-specific notes:
- Owner decision 2026-11-29 supersedes 2026-11-28: public account creation and enrollment stay **closed**; founders test
  through admin-created invitations. Hackathon registration is direct (no competitive acceptance) once officially opened.
- Email goes through `src/server/email.ts` (SMTP or Resend). Never simulate delivery: with no provider the outbox row has
  transport `none` and the UI says nothing was delivered.
- Values imported into server components must come from plain modules, not `'use client'` files.
- Bilingual: `tests/e2e/language.spec.ts` fails if Cyrillic remains on a demo route in English.
- Use the official `@anthropic-ai/sdk` for Claude calls (only in `src/server/ai.ts`); model ids are configurable env vars.
- Shell heredocs containing backticks/apostrophes have failed here; write scripts with the Write tool instead.
- Never push to a branch other than the one assigned for the session; never deploy without explicit owner approval.
