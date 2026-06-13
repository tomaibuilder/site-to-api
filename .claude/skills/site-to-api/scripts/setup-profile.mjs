#!/usr/bin/env node
/**
 * setup-profile.mjs — one-time interactive login for a gated site.
 *
 * Browserless opens a real Chrome session in the cloud and hands you a live link.
 * You log in once (handle 2FA / CAPTCHA yourself), close the tab, and Browserless
 * saves the session as a named "profile". Every future run reuses it — no re-auth.
 *
 * Usage:
 *   node setup-profile.mjs <profileName> [loginUrl]
 *
 * Example:
 *   node setup-profile.mjs instagram https://www.instagram.com/accounts/login/
 */
import 'dotenv/config';
import puppeteer from 'puppeteer-core';

const TOKEN = process.env.BROWSERLESS_TOKEN;
const REGION = process.env.BROWSERLESS_REGION || 'production-sfo';
const HTTP = `https://${REGION}.browserless.io`;

const [, , profileName, loginUrl] = process.argv;

if (!TOKEN || TOKEN === 'paste-your-token-here') {
  console.error('❌ Missing BROWSERLESS_TOKEN. Copy .env.example to .env and paste your token.');
  process.exit(1);
}
if (!profileName) {
  console.error('Usage: node setup-profile.mjs <profileName> [loginUrl]');
  process.exit(1);
}

const startUrl = loginUrl || 'https://example.com';

console.log(`\n🌐 Spinning up a cloud browser for profile "${profileName}"…`);

// Create a dedicated profile session and get its connect URL
const session = await fetch(`${HTTP}/profile?token=${TOKEN}&timeout=600000`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: profileName }),
}).then((r) => r.json());

if (!session.connect) {
  console.error('❌ Failed to create profile session:', JSON.stringify(session));
  process.exit(1);
}

const browser = await puppeteer.connect({ browserWSEndpoint: session.connect });
const page = await browser.newPage();
await page.setViewport({ width: 1366, height: 900 });
await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

const cdp = await page.createCDPSession();
const { liveURL } = await cdp.send('Browserless.liveURL', { timeout: 600000 });

console.log('\n────────────────────────────────────────────────────────────');
console.log('🔓 Open this link in your browser, log in (do any 2FA/CAPTCHA),');
console.log('   then simply CLOSE that tab when you are done:\n');
console.log('   ' + liveURL);
console.log('────────────────────────────────────────────────────────────\n');
console.log('⏳ Waiting for you to finish logging in…');

await new Promise((resolve) => cdp.on('Browserless.liveComplete', resolve));

const result = await cdp.send('Browserless.saveProfile', { name: profileName });

console.log(`\n✅ Saved profile "${profileName}".`);
if (result?.cookieCount != null) console.log(`   Stored ${result.cookieCount} cookies.`);
console.log(`   Reference it in a recipe as: "profile": "${profileName}"\n`);

await browser.close();
process.exit(0);
