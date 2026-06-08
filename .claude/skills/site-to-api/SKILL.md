---
name: site-to-api
description: Turn any website into an API. Use when someone wants structured data (JSON/CSV) from a site — including login-gated, JavaScript-heavy, or bot-protected ones — described in plain English. Compiles the request into a re-runnable, schedulable "recipe" that runs on a real cloud browser via Browserless. Triggers on "scrape X from Y", "get me the data from this site", "turn this page into an API/feed", "pull every [item] from [site]", "monitor this page for changes", or when a user pastes a URL and asks for its data.
---

# Site-to-API

Turn a plain-English data request into a real, repeatable browser scrape that runs on
Browserless and returns clean JSON + CSV. Logged-in sites work (authenticated profiles),
hard targets work (stealth + residential proxy), and every scrape is saved as a **recipe**
you can re-run or schedule — that's what makes a website behave like an API.

**Read these as you go:**
- `references/browserless-api.md` — the only API knowledge you need.
- `recipes/_schema.md` — the recipe JSON shape.
- `references/ethics-and-limits.md` — guardrails (own accounts, no purchases, respect ToS).

## The workflow

Work through these phases in order. Confirm with the user at each gate.

### Phase 1 — Intake
Establish, in plain language:
1. **Target** — what site / URL.
2. **Data** — what fields they want per item (and what counts as an "item").
3. **Auth** — is it behind a login? (If they have to log in to see it, yes.)
4. **Cadence** — one-off, or a recurring feed? If recurring, what schedule.

If anything is ambiguous, ask. Don't guess the fields — get them explicitly.

### Phase 2 — Auth setup (only if the site needs a login)
Tell the user to run, from the repo root:
```
node .claude/skills/site-to-api/scripts/setup-profile.mjs <profile-name> <login-url>
```
They open the printed `liveURL`, log in once (2FA/CAPTCHA included), close the tab. Browserless
saves the session. You'll reference it in the recipe as `"profile": "<profile-name>"`.
**Never ask for their password.** The login happens entirely in their browser via the live link.

### Phase 3 — Compile the recipe
Write a recipe JSON into `recipes/<name>.json` following `recipes/_schema.md`:
- Pick the **engine**: `puppeteer` by default; `bql-stealth` (with `proxy.residential` + `sticky`)
  only for known bot-protected targets like LinkedIn.
- Order the **steps** (`goto` → `waitFor` → `scroll`/`click` → `extract`).
- Define **extract.itemSelector** + **fields** (use `::attr(name)` to read attributes).
- If you don't know the real selectors yet, **open the page first** (use the no-auth
  engine, `/content`, or ask the user to paste the relevant HTML) and read the actual markup.
  Do not invent selectors for sites you haven't inspected.

Show the user the recipe and confirm before running.

### Phase 4 — Run + self-verify  (non-negotiable)
Run it:
```
node .claude/skills/site-to-api/scripts/run-recipe.mjs <name>
```
Then **inspect the output** (`output/<name>/latest.json`):
- Zero rows, or fields that are all `null`/garbage → the selectors are wrong. Re-open the page,
  read the live DOM, fix `extract`, and run again. Loop until the data is clean.
- Confirm the row count and a sample row look like what the user asked for.
Never tell the user it works without looking at the actual output.

### Phase 5 — Save + hand off
The recipe is already saved. Tell the user how to re-run it (`run-recipe.mjs <name>`) and where
the data lands (`output/<name>/`). Each run timestamps a fresh file plus `latest.json`/`latest.csv`.

### Phase 6 — Schedule (only if they wanted a recurring feed)
Set `schedule.cron` + `"enabled": true` in the recipe, then:
```
node .claude/skills/site-to-api/scripts/schedule.mjs add <name>
```
macOS installs a launchd agent; Linux installs a crontab line. `schedule.mjs list` /
`schedule.mjs remove <name>` manage it. Confirm it registered.

## Rules
- **Inspect before claiming success.** Read real output every time (Phase 4).
- **Own accounts only, no purchases/payments, respect ToS** (`references/ethics-and-limits.md`).
- **Selectors drift.** When a previously-working recipe returns nothing, re-inspect and rewrite —
  don't assume the site is "blocked."
- **Keep recipes deterministic.** The whole point is a feed that re-runs identically; avoid
  one-off hacks that won't survive a scheduled run.
