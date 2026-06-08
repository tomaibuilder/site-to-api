#!/usr/bin/env node
/**
 * schedule.mjs — turn a recipe into a recurring data feed.
 *
 * macOS  → installs a launchd agent (~/Library/LaunchAgents)
 * Linux  → installs a crontab line
 *
 * Usage:
 *   node schedule.mjs add <recipeName>      # uses the recipe's schedule.cron
 *   node schedule.mjs remove <recipeName>
 *   node schedule.mjs list
 *
 * The recipe must contain: "schedule": { "cron": "M H * * *", "enabled": true }
 * (Only the daily "minute hour * * *" pattern is auto-installed on macOS.)
 */
import { readFile, writeFile, mkdir, unlink, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir, platform } from 'node:os';
import { execSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const skillRoot = resolve(__dirname, '..');
const repoRoot = resolve(skillRoot, '..', '..', '..');
const runner = join(skillRoot, 'scripts', 'run-recipe.mjs');
const LABEL = (name) => `com.site-to-api.${name}`;
const LAUNCH_DIR = join(homedir(), 'Library', 'LaunchAgents');

const [, , cmd, recipeName] = process.argv;
const isMac = platform() === 'darwin';

if (cmd === 'list') {
  await list();
  process.exit(0);
}
if (!cmd || !['add', 'remove'].includes(cmd) || !recipeName) {
  console.error('Usage: node schedule.mjs <add|remove|list> [recipeName]');
  process.exit(1);
}

if (cmd === 'add') await add(recipeName);
if (cmd === 'remove') await remove(recipeName);

// ── Commands ─────────────────────────────────────────────────────────────────

async function add(name) {
  const recipe = JSON.parse(await readFile(join(skillRoot, 'recipes', `${name}.json`), 'utf8'));
  const cron = recipe.schedule?.cron;
  if (!cron) {
    console.error(`❌ Recipe "${name}" has no schedule.cron. Add e.g. "cron": "0 9 * * *".`);
    process.exit(1);
  }
  const node = process.execPath;

  if (isMac) {
    const { minute, hour } = parseDailyCron(cron);
    await mkdir(LAUNCH_DIR, { recursive: true });
    const plistPath = join(LAUNCH_DIR, `${LABEL(name)}.plist`);
    const logPath = join(repoRoot, 'output', `${name}.schedule.log`);
    await writeFile(plistPath, plist({ label: LABEL(name), node, runner, name, repoRoot, hour, minute, logPath }));
    try { execSync(`launchctl unload "${plistPath}" 2>/dev/null`); } catch {}
    execSync(`launchctl load "${plistPath}"`);
    console.log(`✅ Scheduled "${name}" daily at ${pad(hour)}:${pad(minute)} via launchd.`);
    console.log(`   Plist: ${plistPath}`);
    console.log(`   Logs:  ${logPath}`);
  } else {
    const line = `${cron} cd ${repoRoot} && ${node} ${runner} ${name} >> ${join(repoRoot, 'output', `${name}.schedule.log`)} 2>&1 # ${LABEL(name)}`;
    const current = safeCrontab();
    const next = current.split('\n').filter((l) => !l.includes(LABEL(name))).concat(line).filter(Boolean).join('\n') + '\n';
    execSync(`printf '%s' ${shellEscape(next)} | crontab -`);
    console.log(`✅ Scheduled "${name}" via crontab: ${cron}`);
  }
}

async function remove(name) {
  if (isMac) {
    const plistPath = join(LAUNCH_DIR, `${LABEL(name)}.plist`);
    if (existsSync(plistPath)) {
      try { execSync(`launchctl unload "${plistPath}"`); } catch {}
      await unlink(plistPath);
      console.log(`🗑️  Removed schedule for "${name}".`);
    } else {
      console.log(`No schedule found for "${name}".`);
    }
  } else {
    const next = safeCrontab().split('\n').filter((l) => l && !l.includes(LABEL(name))).join('\n') + '\n';
    execSync(`printf '%s' ${shellEscape(next)} | crontab -`);
    console.log(`🗑️  Removed schedule for "${name}".`);
  }
}

async function list() {
  if (isMac) {
    if (!existsSync(LAUNCH_DIR)) return console.log('No schedules.');
    const found = (await readdir(LAUNCH_DIR)).filter((f) => f.startsWith('com.site-to-api.'));
    console.log(found.length ? found.map((f) => '  • ' + f).join('\n') : 'No schedules.');
  } else {
    const lines = safeCrontab().split('\n').filter((l) => l.includes('com.site-to-api.'));
    console.log(lines.length ? lines.join('\n') : 'No schedules.');
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function parseDailyCron(cron) {
  const [m, h, dom, mon, dow] = cron.trim().split(/\s+/);
  if (dom !== '*' || mon !== '*' || dow !== '*' || /[*/,-]/.test(m) || /[*/,-]/.test(h)) {
    console.error(`❌ macOS auto-install supports only daily "M H * * *" crons. Got "${cron}".`);
    console.error('   Edit the generated plist by hand for more complex schedules.');
    process.exit(1);
  }
  return { minute: Number(m), hour: Number(h) };
}

const pad = (n) => String(n).padStart(2, '0');

function plist({ label, node, runner, name, repoRoot, hour, minute, logPath }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${node}</string>
    <string>${runner}</string>
    <string>${name}</string>
  </array>
  <key>WorkingDirectory</key><string>${repoRoot}</string>
  <key>StandardOutPath</key><string>${logPath}</string>
  <key>StandardErrorPath</key><string>${logPath}</string>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key><integer>${hour}</integer>
    <key>Minute</key><integer>${minute}</integer>
  </dict>
</dict>
</plist>
`;
}

function safeCrontab() {
  try { return execSync('crontab -l 2>/dev/null').toString(); } catch { return ''; }
}

function shellEscape(s) {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}
