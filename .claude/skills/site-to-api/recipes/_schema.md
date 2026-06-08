# Recipe schema

A recipe is a JSON file that defines one "API endpoint" over a website. `run-recipe.mjs`
reads it, drives a real browser on Browserless, and writes JSON + CSV.

```json
{
  "name": "kebab-case-id",
  "description": "Plain-English statement of what data this pulls and from where.",

  "target": {
    "startUrl": "https://example.com/page",
    "requiresAuth": false,
    "profile": "profile-name-from-setup-profile.mjs"
  },

  "engine": "puppeteer",

  "proxy": { "residential": false, "sticky": false },

  "steps": [
    { "action": "goto",    "url": "https://...", "waitUntil": "domContentLoaded", "timeout": 45000 },
    { "action": "waitFor", "selector": ".feed", "timeout": 30000 },
    { "action": "scroll",  "times": 6, "delay": 1200 },
    { "action": "click",   "selector": ".load-more", "waitMs": 1500 },
    { "action": "extract", "extract": { "itemSelector": "...", "fields": {} } }
  ],

  "extract": {
    "itemSelector": "CSS selector for each row/card",
    "fields": {
      "title":  ".headline",
      "url":    "a.link::attr(href)",
      "author": "[data-author]"
    }
  },

  "output": { "formats": ["json", "csv"], "dir": "output/kebab-case-id" },

  "schedule": { "cron": "0 9 * * *", "enabled": false }
}
```

## Field notes

- **engine**: `"puppeteer"` (default — connect + DOM scrape) or `"bql-stealth"` (hard targets;
  uses `/stealth/bql` + residential proxy + auto-CAPTCHA. With this engine, supply a
  `"bqlQuery"` string instead of `steps`/`extract`).
- **target.requiresAuth + profile**: set both for logged-in sites. Create the profile once with
  `node setup-profile.mjs <profile> <loginUrl>`.
- **proxy.sticky**: keep the same residential IP across the session. Matters for sites that flag
  mid-session IP hops (LinkedIn). Only used with `bql-stealth`.
- **steps**: run in order. If omitted, the runner does `goto(startUrl)` then `extract`.
- **extract.fields**: each value is a CSS selector relative to the item. Append
  `::attr(name)` to read an attribute instead of text (e.g. `a::attr(href)`). An empty
  selector with `::attr(...)` reads the item element itself.
- **schedule.cron**: standard 5-field cron. On macOS, `schedule.mjs add` auto-installs the
  daily `M H * * *` form via launchd; richer patterns install via crontab on Linux.
