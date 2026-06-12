# Quick start

You don't run commands. You talk to Claude. The `site-to-api` skill does the rest — installs itself, builds the scrape, runs it on a real cloud browser, checks the data, and saves it so you can re-run or schedule it.

## The only thing you do yourself

Get a Browserless token at https://www.browserless.io (sign up, copy your API key). The free tier runs the public examples. The Instagram and other login-gated flows use Authenticated Profiles, which requires the Prototyping plan or above. Code CRAWSHAW gets you a [free month of Prototyping](https://www.browserless.io/signup/email?plan=prototyping&utm_source=git&utm_medium=creator&utm_campaign=tom-crawshaw-site). That's the one credential Claude can't fetch for you. Keep it handy for the setup step below.

## 1. Set it up

Tell Claude:

> Set up site-to-api.

Claude installs the dependencies, creates your `.env`, and asks you to paste your Browserless token. One message, no terminal.

## 2. First run

Tell Claude:

> Show me the Hacker News front page as an API.

Claude runs the built-in example and shows you the rows. If you see them, your setup works. The data lands in `output/example-hn-frontpage/` as `latest.json` and `latest.csv`.

## 3. Make your own

Just describe what you want, in plain English:

> Get me every job title, company, and location from [this careers page] as a CSV.

Claude builds a recipe, inspects the page, runs it, checks the data is clean, and saves it. If the first pass looks off, it tunes the selectors and re-runs — you don't debug anything.

## 4. A logged-in site

Tell Claude:

> I want to scrape my Instagram. Log me in first.

Claude opens a live browser link. You sign in once (2FA and CAPTCHA included), close the tab, and Browserless saves the session. You never give Claude your password. After that, authenticated scrapes just work.

## 5. Turn it into a recurring feed

Tell Claude:

> Run that every morning at 7am.

Claude adds the schedule and registers it (launchd on macOS, cron on Linux). Now the website behaves like a live API.

---

### Power users

Prefer the terminal? Every step above maps to a script you can run yourself, **from the project root** (`cd` into this folder first):

```
npm install && cp .env.example .env          # setup (then paste your token into .env)
npm run -- run example-hn-frontpage           # first run
node .claude/skills/site-to-api/scripts/setup-profile.mjs <name> <login-url>   # log in to a site
node .claude/skills/site-to-api/scripts/run-recipe.mjs <recipe-name>           # run any recipe
node .claude/skills/site-to-api/scripts/schedule.mjs add <recipe-name>         # schedule it
```
