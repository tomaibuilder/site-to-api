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

## Execution model (two engines, one backend)

Both paths run on the same Browserless account. Use the right one for the moment:

- **Authoring (interactive):** if the **`browserless` MCP** is connected (tools like
  `browserless_smartscraper`, `browserless_function`, `browserless_agent`), use it to explore
  the live page, discover selectors, and validate extraction *before* you commit a recipe. It's
  faster and more reliable than guessing markup. If the MCP isn't available, fall back to opening
  the page via the script / `/content` and reading the DOM.
- **Production (unattended):** the saved recipe always runs through
  `scripts/run-recipe.mjs`. Scheduled runs (cron/launchd) have **no MCP client**, so the recipe
  must be self-contained and runnable by the script alone. The MCP helps you *write* the recipe;
  it never replaces it.

## The workflow

Work through these phases in order. Confirm with the user at each gate.

**You run the commands, not the user.** This skill is prompt-driven: the user describes
what they want and you execute it. Always `cd` into the repo root first, then run the scripts
yourself via the Bash tool. The only things the user does by hand are (a) paste their
Browserless token and (b) click the live login link in Phase 2. Never hand the user a list of
`node` commands to run themselves.

### Phase 0 — Setup (first invocation only)
If `node_modules/` or `.env` is missing, set the project up yourself from the repo root:
```
npm install
cp -n .env.example .env
```
Then ask the user for their Browserless token (from https://www.browserless.io) and write it
into `.env` as `BROWSERLESS_TOKEN`. The free tier works for public sites. Authenticated Profiles (used by any login-gated recipe, including the Instagram example) requires the Prototyping plan or above. Code CRAWSHAW gives a [free month of Prototyping](https://www.browserless.io/signup/email?plan=prototyping&utm_source=git&utm_medium=creator&utm_campaign=tom-crawshaw-site). Confirm a clean install (`npm install` should report 0
vulnerabilities) before moving on. If setup already exists, skip straight to Phase 1.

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
- If you don't know the real selectors yet, **inspect the page first** — never invent selectors
  for a site you haven't looked at:
  - **Preferred (MCP connected):** call `browserless_smartscraper` on the URL to pull the
    structure and candidate fields, then `browserless_function` to dry-run your `itemSelector` +
    `fields` and confirm they return clean rows. Bake the proven selectors into the recipe.
  - **Fallback (no MCP):** open the page via the no-auth engine / `/content`, or ask the user to
    paste the relevant HTML, and read the actual markup.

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
