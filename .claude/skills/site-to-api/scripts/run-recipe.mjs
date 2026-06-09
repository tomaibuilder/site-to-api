#!/usr/bin/env node
/**
 * run-recipe.mjs — execute a saved recipe and write JSON + CSV.
 *
 * A "recipe" is a JSON file describing a site, the steps to reach the data,
 * and the fields to extract. Run it on demand or on a schedule — each run
 * pulls fresh data, which is what turns a website into an API.
 *
 * Usage:
 *   node run-recipe.mjs <recipeName | path/to/recipe.json>
 *
 * Examples:
 *   node run-recipe.mjs example-hn-frontpage
 *   node run-recipe.mjs recipes/example-instagram-ad-funnel.json
 */
import 'dotenv/config';
import puppeteer from 'puppeteer-core';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOKEN = process.env.BROWSERLESS_TOKEN;
const REGION = process.env.BROWSERLESS_REGION || 'production-sfo';
const WS = `wss://${REGION}.browserless.io`;
const HTTP = `https://${REGION}.browserless.io`;

const __dirname = dirname(fileURLToPath(import.meta.url));
const skillRoot = resolve(__dirname, '..');                 // .claude/skills/site-to-api
const repoRoot = resolve(skillRoot, '..', '..', '..');      // repo root

if (!TOKEN || TOKEN === 'paste-your-token-here') {
  console.error('❌ Missing BROWSERLESS_TOKEN. Copy .env.example to .env and paste your token.');
  process.exit(1);
}

const recipeArg = process.argv[2];
if (!recipeArg) {
  console.error('Usage: node run-recipe.mjs <recipeName | path/to/recipe.json>');
  process.exit(1);
}

const recipePath = recipeArg.endsWith('.json')
  ? (isAbsolute(recipeArg) ? recipeArg : resolve(process.cwd(), recipeArg))
  : join(skillRoot, 'recipes', `${recipeArg}.json`);

const recipe = JSON.parse(await readFile(recipePath, 'utf8'));
const engine = recipe.engine || 'puppeteer';

console.log(`\n▶️  Running recipe "${recipe.name}" (engine: ${engine})…`);

const result = engine === 'bql-stealth'
  ? await runBql(recipe)
  : await runPuppeteer(recipe);

await writeOutputs(recipe, result);
process.exit(0);

// ── Engines ────────────────────────────────────────────────────────────────

async function runPuppeteer(recipe) {
  const profilePart = recipe.target?.requiresAuth && recipe.target?.profile
    ? `&profile=${encodeURIComponent(recipe.target.profile)}`
    : '';
  const browserWSEndpoint = `${WS}?token=${TOKEN}${profilePart}`;

  const browser = await puppeteer.connect({ browserWSEndpoint });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });

  let items = [];
  try {
    const steps = recipe.steps?.length ? recipe.steps : [{ action: 'goto' }, { action: 'extract' }];
    for (const step of steps) {
      switch (step.action) {
        case 'goto':
          await page.goto(step.url || recipe.target.startUrl, {
            // puppeteer-core only accepts lowercase values (domcontentloaded, load,
            // networkidle0/2). Lowercase so recipes can use any casing safely.
            waitUntil: (step.waitUntil || 'domcontentloaded').toLowerCase(),
            timeout: step.timeout || 45000,
          });
          break;
        case 'waitFor':
          if (step.selector) await page.waitForSelector(step.selector, { timeout: step.timeout || 30000 });
          else await sleep(step.ms || 1000);
          break;
        case 'scroll':
          await autoScroll(page, step.times || 5, step.delay || 1200);
          break;
        case 'click':
          await page.click(step.selector);
          if (step.waitMs) await sleep(step.waitMs);
          break;
        case 'extract':
          items = await extract(page, step.extract || recipe.extract);
          break;
        default:
          console.warn(`   ⚠️  Unknown step action "${step.action}" — skipping.`);
      }
    }
  } finally {
    await browser.close();
  }
  return items;
}

/**
 * Stealth + residential-proxy path for hard targets (e.g. LinkedIn).
 * Posts a BrowserQL query to /stealth/bql with auto-CAPTCHA solving.
 * The recipe supplies a `bqlQuery` string; the raw JSON result is returned.
 */
async function runBql(recipe) {
  const params = new URLSearchParams({ token: TOKEN });
  if (recipe.proxy?.residential) params.set('proxy', 'residential');
  if (recipe.proxy?.sticky) params.set('proxySticky', 'true');

  const res = await fetch(`${HTTP}/stealth/bql?${params.toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: recipe.bqlQuery, variables: recipe.bqlVariables || {} }),
  });
  if (!res.ok) {
    throw new Error(`BQL request failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

// ── Extraction (runs inside the page) ───────────────────────────────────────

async function extract(page, ex) {
  if (!ex?.itemSelector) {
    console.warn('   ⚠️  No extract.itemSelector defined — returning empty set.');
    return [];
  }
  return page.evaluate((ex) => {
    const readField = (root, spec) => {
      // spec forms: "selector" | "selector::attr(href)" | "::attr(href)" (self)
      const m = String(spec).match(/^(.*?)::attr\((.+)\)$/);
      const sel = (m ? m[1] : spec).trim();
      const attr = m ? m[2] : null;
      const node = sel ? root.querySelector(sel) : root;
      if (!node) return null;
      const val = attr ? node.getAttribute(attr) : node.textContent;
      return val == null ? null : val.trim();
    };
    return Array.from(document.querySelectorAll(ex.itemSelector)).map((el) => {
      const row = {};
      for (const [key, spec] of Object.entries(ex.fields || {})) row[key] = readField(el, spec);
      return row;
    });
  }, ex);
}

// ── Output ───────────────────────────────────────────────────────────────────

async function writeOutputs(recipe, result) {
  const rows = Array.isArray(result) ? result : null;
  const outDir = isAbsolute(recipe.output?.dir || '')
    ? recipe.output.dir
    : join(repoRoot, recipe.output?.dir || `output/${recipe.name}`);
  await mkdir(outDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const formats = recipe.output?.formats || ['json', 'csv'];

  if (formats.includes('json')) {
    const payload = rows ?? result;
    await writeFile(join(outDir, `${stamp}.json`), JSON.stringify(payload, null, 2));
    await writeFile(join(outDir, 'latest.json'), JSON.stringify(payload, null, 2));
  }
  if (formats.includes('csv') && rows) {
    const csv = toCsv(rows);
    await writeFile(join(outDir, `${stamp}.csv`), csv);
    await writeFile(join(outDir, 'latest.csv'), csv);
  }

  if (rows) {
    console.log(`\n✅ ${rows.length} rows → ${outDir}`);
    if (rows.length) console.log('   Sample:', JSON.stringify(rows[0]));
    if (!rows.length) {
      console.log('   ⚠️  Zero rows. Selectors may be off, or the page needs a scroll/waitFor step.');
      console.log('      Ask Claude to inspect the page and adjust the recipe, then re-run.');
    }
  } else {
    console.log(`\n✅ BQL result → ${outDir}/latest.json`);
  }
}

function toCsv(rows) {
  if (!rows.length) return '';
  const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const esc = (v) => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function autoScroll(page, times, delay) {
  for (let i = 0; i < times; i++) {
    await page.evaluate(() => window.scrollBy(0, window.innerHeight));
    await sleep(delay);
  }
}
