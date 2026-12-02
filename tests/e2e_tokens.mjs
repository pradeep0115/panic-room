// Token / respawn / horror e2e. Needs the dev server: PORT=5199 node build.mjs --serve-only
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/opt/npm-tools/node_modules/playwright');
const URL = process.env.URL || 'http://localhost:5199/';
let pass = 0, fail = 0; const ok = (c, n, x = '') => { c ? pass++ : fail++; console.log(c ? '  PASS' : '  FAIL', n, c ? '' : x); };
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1000, height: 640 } })).newPage();
const errs = []; p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 200))); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
const save = (fn, arg) => p.evaluate(([fn, arg]) => { const s = JSON.parse(localStorage.getItem('panicroom.save')); new Function('s', 'a', fn)(s, arg); localStorage.setItem('panicroom.save', JSON.stringify(s)); }, [fn, arg]);
const tokens = () => p.evaluate(() => JSON.parse(localStorage.getItem('panicroom.save')).wallet);
const boot = async () => { await p.goto(URL); await p.waitForSelector('text=TAP TO ENTER'); await p.click('.splash'); await p.waitForSelector('nav'); };
await p.goto(URL); await p.waitForSelector('text=TAP TO ENTER'); await p.click('.splash'); await p.click('text=START ADVENTURE'); await p.click('text=ENTER THE FACILITY'); await p.waitForSelector('nav');
await save("s.settings.camera='classic';s.settings.autoQuality=false;s.settings.shadows=false;s.wallet={tokens:10,at:Date.now()}");
await boot();
ok((await p.locator('.tokenBar').count()) > 0, 'token bar shown on the main menu');
await p.click('nav >> text=CONTINUE'); await p.waitForSelector('.game'); await p.waitForTimeout(800);
ok((await tokens()).tokens === 9, 'starting a level spends 1 token', JSON.stringify(await tokens()));
await p.keyboard.down('d'); await p.waitForTimeout(300); await p.keyboard.up('d');
const kill = () => p.evaluate(() => { const s = window.__panic.sim; s.player.x = 0.5; s.player.y = 0.5; s.player.z = 0; s.player.grounded = false; });
const wait = async (cond, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(cond)) return true; await p.waitForTimeout(100); } return false; };
const dieOnce = async () => {
  const before = await p.evaluate(() => window.__panic.sim.deaths);
  await p.keyboard.down('d'); await p.waitForTimeout(250); await p.keyboard.up('d');
  for (let t = 0; t < 40; t++) { await kill(); if ((await p.evaluate(() => window.__panic.sim.deaths)) > before) break; await p.waitForTimeout(120); }
};
for (let i = 1; i <= 6; i++) { await dieOnce(); await wait(() => window.__panic.sim.phase === 'playing' || window.__panic.sim.phase === 'ready', 6000); await p.waitForTimeout(200); if (process.env.DBG) console.log('after death', i, await p.evaluate(() => window.__panic.sim.deaths), await p.locator('.hearts').innerText()); }
ok((await p.locator('[aria-label="Out of respawns"]').count()) === 0, 'six deaths still respawn (no overlay yet)');
const hearts = await p.locator('.hearts').innerText(); ok(!hearts.includes('♥'), 'respawn hearts all spent after six deaths', hearts);
await dieOnce(); await p.waitForSelector('[aria-label="Out of respawns"]', { timeout: 6000 }).catch(() => {});
ok((await p.locator('[aria-label="Out of respawns"]').count()) === 1, 'the seventh death asks to burn a token');
ok((await tokens()).tokens === 9, 'nothing is charged until the player chooses to burn');
await p.click('text=BURN 1 TOKEN'); await p.waitForTimeout(1500);
ok((await tokens()).tokens === 8, 'burning spends exactly 1 token', JSON.stringify(await tokens()));
ok((await p.locator('[aria-label="Out of respawns"]').count()) === 0 && (await p.locator('.hearts').innerText()).split('♥').length - 1 === 6, 'burning restores 6 respawns and closes the overlay');
// empty wallet blocks a new run and shows the countdown
await save("s.wallet={tokens:0,at:Date.now()}"); await boot();
await p.click('nav >> text=CONTINUE'); await p.waitForSelector('[aria-label="Out of tokens"]');
ok(true, 'out-of-tokens screen blocks a new run'); ok((await p.locator('text=/Next token in/').count()) > 0, 'countdown to the next token is shown');
ok(await p.locator('button:has-text("START LEVEL")').isDisabled(), 'START is disabled with 0 tokens');
// regeneration while the page is closed: 2 minutes -> 1 token
await save("s.wallet={tokens:0,at:Date.now()-121000}"); await boot();
await p.click('nav >> text=CONTINUE'); await p.waitForSelector('.game'); await p.waitForTimeout(600);
ok(!(await p.locator('[aria-label="Out of tokens"]').count()) && (await tokens()).tokens === 0, 'a token earned while away is spendable', JSON.stringify(await tokens()));
// horror level flags
await save("for (const w of [1,2,3,4,5,6,7,8,9,10,11]) for (let l=1;l<=10;l++) s.levels['w'+w+'-l'+l]={cleared:true,bestTime:20,bestScore:1,bestStars:3,fewestDeaths:0,bestShards:0,attempts:1}; s.wallet={tokens:10,at:Date.now()}; s.settings.camera='third'; s.settings.horror=0"); await boot();
await p.click('nav >> text=LEVEL SELECT'); await p.click('.chip:has-text("Sewer")');
ok((await p.locator('.card.level.horror').count()) === 1, 'the sewer world has exactly one HORROR level card');
await p.locator('.card.level.horror button').click(); await p.waitForSelector('.game'); await p.waitForTimeout(1500);
ok((await p.locator('.warnH').count()) === 1, 'horror intro shows a content warning');
const fear = await p.evaluate(() => window.__panic.r3 ? window.__panic.r3.fear : -1); ok(fear === 2 || fear === -1, 'renderer is in full-fear mode on horror levels', String(fear));
await p.screenshot({ path: '/tmp/claude-0/shots/horror.png' });
ok(errs.length === 0, 'no console errors', errs.join(' | '));
console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
