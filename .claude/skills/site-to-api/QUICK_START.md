# Quick start

## 1. Install (once)
```
npm install
cp .env.example .env
```
Open `.env` and paste your Browserless token (free at https://www.browserless.io).

## 2. First run — no login needed
```
npm run -- run example-hn-frontpage
# or: node .claude/skills/site-to-api/scripts/run-recipe.mjs example-hn-frontpage
```
Look in `output/example-hn-frontpage/` for `latest.json` and `latest.csv`. That's the Hacker
News front page as an API. If you see rows, your setup works.

## 3. A logged-in site
```
# log in once — opens a live link, you sign in, it saves the session
node .claude/skills/site-to-api/scripts/setup-profile.mjs instagram https://www.instagram.com/accounts/login/

# then run the authenticated recipe
node .claude/skills/site-to-api/scripts/run-recipe.mjs example-instagram-ad-funnel
```
(Instagram's markup shifts constantly — let Claude tune the selectors via the skill on first run.)

## 4. Make your own
Just tell Claude, in plain English, what you want:
> "Get me every job title, company, and location from \[this careers page] as a CSV."

The `site-to-api` skill takes over: it builds a recipe, runs it, checks the data, and saves it
so you can re-run or schedule it.

## 5. Turn it into a recurring feed
Set a `schedule.cron` in the recipe, then:
```
node .claude/skills/site-to-api/scripts/schedule.mjs add <recipe-name>
```
