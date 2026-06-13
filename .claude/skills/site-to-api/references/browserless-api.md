# Browserless API cheat-sheet

Everything `site-to-api` does runs on [Browserless](https://www.browserless.io). This is the
minimum you (and Claude) need to know to build recipes. Full docs: https://docs.browserless.io

## Endpoint + auth

- **Origin:** `https://<region>.browserless.io` — regions: `production-sfo`, `production-lon`, `production-ams`.
- **WebSocket:** `wss://<region>.browserless.io`
- **Token:** always passed as a query param: `?token=YOUR_TOKEN`.

## Authenticated profiles (the headline feature)

Authenticated Profiles (Prototyping plan or above): log into a gated site **once** and reuse the saved session across runs. The saved state is a point-in-time snapshot, and profiles left unused for around 30 days are cleaned up, so refresh long-lived ones.

1. **Create + interactive login** (handled by `setup-profile.mjs`). To *create* a profile you POST to `/profile` and connect to the `connect` URL it returns. Do **not** use `?profile=<name>` here, that loads an existing profile and 404s if it doesn't exist yet:
   ```js
   // create the profile session, get its connect URL
   const session = await fetch(
     `https://production-sfo.browserless.io/profile?token=${TOKEN}&timeout=600000`,
     { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'acme' }) }
   ).then((r) => r.json());

   const browser = await puppeteer.connect({ browserWSEndpoint: session.connect });
   const page = await browser.newPage();
   await page.goto('https://app.example.com/login');
   const cdp = await page.createCDPSession();
   const { liveURL } = await cdp.send('Browserless.liveURL', { timeout: 600000 });
   // open liveURL, log in, close the tab
   await new Promise((r) => cdp.on('Browserless.liveComplete', r));
   await cdp.send('Browserless.saveProfile', { name: 'acme' });
   ```
2. **Reuse** an existing profile on any browser-launching endpoint with `&profile=acme` (this is the *load* path, used by `run-recipe.mjs`):
   ```js
   const browserWSEndpoint = `wss://production-sfo.browserless.io?token=${TOKEN}&profile=acme`;
   // the session is already logged in
   ```

Docs: https://docs.browserless.io/baas/features/authenticated-profiles

## Driving the browser

- **Puppeteer connect (our default engine):**
  ```js
  const browser = await puppeteer.connect({ browserWSEndpoint });
  ```
- **Playwright connect:** `wss://<region>.browserless.io/chromium/playwright?token=...&profile=...`

## Hard targets: stealth + residential proxies (BQL)

For sites with aggressive bot detection (LinkedIn, etc.), use **BrowserQL** on the stealth
endpoint. It hides `navigator.webdriver`, spoofs fingerprints, and can auto-solve CAPTCHAs.

- **Endpoints:** `/stealth/bql`, `/chrome/bql`, `/chromium/bql` (POST, GraphQL).
- **Residential proxy:** add `&proxy=residential&proxySticky=true`. Sticky keeps one IP for the
  whole session — LinkedIn flags mid-session IP hops, so keep it on.
- **Minimal query:**
  ```graphql
  mutation Scrape {
    goto(url: "https://news.ycombinator.com", waitUntil: domcontentloaded) { status }
    text { text }
  }
  ```

In a recipe, set `"engine": "bql-stealth"`, `"proxy": { "residential": true, "sticky": true }`,
and supply a `"bqlQuery"` string. Docs: https://docs.browserless.io/browserql/start and
https://docs.browserless.io/browserql/bot-detection/overview

## REST endpoints (handy from n8n's HTTP Request node)

All accept `?token=...` and a JSON body; all accept `&profile=...`.

| Endpoint      | Body                                   | Returns            |
|---------------|----------------------------------------|--------------------|
| `/scrape`     | `{ url, elements: [{ selector }] }`    | structured matches |
| `/content`    | `{ url }`                              | raw HTML           |
| `/function`   | `{ code, context }`                    | custom JS result   |
| `/screenshot` | `{ url }`                              | PNG (or base64)    |
| `/pdf`        | `{ url }`                              | PDF                |
| `/unblock`    | `{ url }`                              | anti-bot bypass    |

n8n guide: https://docs.browserless.io/ai-integrations/n8n
