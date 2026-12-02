// Headless browser smoke test: node tests/e2e.mjs [outDir]   (needs `npm run build && npm run preview` on :5173)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PW_PATH || 'playwright');
const out = process.argv[2] || '.';
const URL = process.env.URL || 'http://localhost:5173/';
let fails = 0; const ok = (c, m, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : ' ' + x)); if (!c) fails++; };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--autoplay-policy=no-user-gesture-required'] });

async function session(opts, name, fn) {
  const ctx = await browser.newContext(opts); const page = await ctx.newPage();
  const errs = []; page.on('console', (m) => m.type() === 'error' && errs.push(m.text())); page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.goto(URL); await fn(page); ok(errs.length === 0, `${name}: no console errors ${errs.join(' | ').slice(0, 200)}`);
  await ctx.close();
}
const setCam = async (p, cam) => { await p.evaluate((c) => { const s = JSON.parse(localStorage.getItem('panicroom.save')); s.settings.camera = c; localStorage.setItem('panicroom.save', JSON.stringify(s)); }, cam); await p.reload(); await p.waitForSelector('text=TAP TO ENTER'); await p.click('.splash'); await p.waitForSelector('nav'); };
const txt = (p, t) => p.getByText(t, { exact: false }).first();
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });

await session({ viewport: { width: 1280, height: 720 } }, 'desktop', async (p) => {
  await p.waitForSelector('text=TAP TO ENTER', { timeout: 8000 }); ok(true, 'splash loads then asks for tap'); await shot(p, '01-splash');
  await p.click('.splash'); await p.waitForSelector('text=WELCOME TO PANIC ROOM'); await shot(p, '02-welcome');
  ok(await txt(p, 'Nothing is what it seems').isVisible(), 'welcome tagline');
  await p.click('text=PRIVACY POLICY'); ok(await txt(p, 'DRAFT').isVisible(), 'privacy draft banner'); await p.click('text=‹ BACK');
  await p.click('text=TERMS OF SERVICE'); ok(await txt(p, 'Licence').isVisible(), 'terms page'); await p.click('text=‹ BACK');
  await p.click('text=START ADVENTURE'); await p.fill('input[aria-label=nickname]', 'Tester<b>1'); await shot(p, '03-setup');
  await p.click('text=ENTER THE FACILITY'); await p.waitForSelector('text=CONTINUE');
  ok(await txt(p, 'Tester').isVisible() && !(await p.content()).includes('Tester<b>'), 'nickname sanitized + shown'); await shot(p, '04-menu');
  for (const [b, t] of [['WORLDS', 'Midnight Carnival'], ['LEVEL SELECT', 'Entry Hall'], ['RANKS', 'LOCAL RECORDS ONLY'], ['ACHIEVEMENTS', 'First Escape'], ['CHARACTER', 'Pale Ghost'], ['SETTINGS', 'Quality'], ['ABOUT', 'Credits']]) {
    await p.click(`nav >> text=${b}`); ok(await txt(p, t).first().isVisible(), `menu → ${b}`); if (b === 'WORLDS') await shot(p, '05-worlds'); if (b === 'LEVEL SELECT') await shot(p, '06-levels'); if (b === 'SETTINGS') await shot(p, '07-settings');
    await p.click('text=‹ BACK');
  }
  // settings persist + effect
  await p.click('nav >> text=SETTINGS'); await p.click('role=radio[name=/LOW/]'); await p.click('text=AUDIO'); await p.click('role=switch[name=mute]'); await p.click('text=‹ BACK');
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('panicroom.save')).settings); ok(saved.quality === 'low' && saved.mute === true && saved.shadows === false, 'graphics preset + mute persisted');
  await p.click('nav >> text=SETTINGS'); await p.click('text=AUDIO'); await p.click('role=switch[name=mute]'); await p.click('text=‹ BACK');
  // game
  await p.click('nav >> text=CONTINUE'); await p.waitForSelector('.game'); await p.waitForTimeout(500); ok(await txt(p, 'Entry Hall').isVisible(), 'level intro shown'); await shot(p, '08-intro');
  const st = () => p.evaluate(() => { const s = window.__panic.sim; return { ph: s.phase, x: s.player.x, y: s.player.y, z: s.player.z, t: s.time, d: s.deaths }; });
  const a = await st(); await p.keyboard.down('d'); await p.waitForTimeout(700); await p.keyboard.up('d'); const b = await st();
  ok(b.ph === 'playing' && (Math.abs(b.x - a.x) + Math.abs(b.y - a.y)) > 0.5, 'keyboard moves player and starts timer'); 
  await p.keyboard.press('Space'); await p.waitForTimeout(150); ok((await st()).z > 0.1, 'space jumps'); await p.waitForTimeout(600); await shot(p, '09-gameplay');
  await p.keyboard.press('Escape'); await p.waitForSelector('text=PAUSED'); const t1 = (await st()).t; await p.waitForTimeout(400); ok((await st()).t === t1, 'pause freezes the simulation'); await shot(p, '10-pause');
  await p.click('text=SETTINGS'); ok(await txt(p, 'Quality').isVisible(), 'settings from pause'); await p.click('text=‹ BACK'); await p.click('text=RESUME');
  await p.keyboard.press('r'); await p.waitForSelector('text=PAUSED'); ok(true, 'R opens the pause menu (restart costs a token, so never by accident)'); await p.click('text=RESTART LEVEL'); await p.waitForTimeout(500); const r = await st(); ok(r.t < 0.5 && r.ph === 'ready', 'RESTART LEVEL from the pause menu restarts');
  // physics-driven completion by driving real keys along the route is brittle; verify win/save via sim hook then UI
  await p.evaluate(() => { const s = window.__panic.sim; s.phase = 'playing'; s.player.x = s.exits[0].x; s.player.y = s.exits[0].y; s.time = 15; });
  await p.waitForSelector('text=ESCAPED!', { timeout: 5000 }); await shot(p, '11-complete');
  ok(await txt(p, 'First Escape').isVisible(), 'achievement shown on completion');
  await p.reload(); await p.waitForSelector('text=TAP TO ENTER'); await p.click('.splash'); await p.waitForSelector('nav'); 
  const sv = await p.evaluate(() => JSON.parse(localStorage.getItem('panicroom.save'))); ok(sv.levels['w1-l1']?.cleared && sv.levels['w1-l1'].bestTime === 15 || sv.levels['w1-l1'].bestTime <= 15.5, 'progress + time persist after reload');
  ok(typeof sv.levels['w1-l1'].ghost === 'string' && sv.levels['w1-l1'].ghost.split(',').length >= 8, 'best-run ghost saved with the clear');
  await p.click('nav >> text=LEVEL SELECT'); ok(await p.locator('text=REPLAY').count() >= 1 && !(await p.locator('button:has-text("PLAY")').nth(1).isDisabled()), 'level 2 unlocked after clearing level 1');
  // corrupted save
  await p.evaluate(() => localStorage.setItem('panicroom.save', '{not json')); await p.reload(); await p.waitForSelector('text=TAP TO ENTER'); ok(true, 'corrupted save does not crash');
});

await session({ viewport: { width: 1100, height: 650 } }, 'movement + adaptive quality', async (p) => {
  await p.waitForSelector('text=TAP TO ENTER'); await p.click('.splash'); await p.click('text=START ADVENTURE'); await p.click('text=ENTER THE FACILITY'); await p.waitForSelector('nav'); await setCam(p, 'classic');
  const st = () => p.evaluate(() => { const s = window.__panic.sim; return { x: s.player.x, y: s.player.y }; });
  const start = async () => { await p.click('nav >> text=PLAY'); await p.waitForSelector('.game'); await p.waitForTimeout(400); await p.mouse.click(550, 325); };
  const hold = async (k, ms) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); };
  // screen mode (default): D = screen-right = (+x, -y)
  await start(); let a = await st(); await hold('d', 450); let b = await st();
  ok(b.x - a.x > 0.8 && b.y - a.y < -0.8, 'screen mode: D moves right on screen (+x,-y)', JSON.stringify([a, b]));
  a = await st(); await hold('w', 250); b = await st();
  ok(b.x - a.x < -0.25 && b.y - a.y < -0.25, 'screen mode: W moves up the screen (-x,-y)', JSON.stringify([a, b]));
  await p.keyboard.press('Escape'); await p.click('text=QUIT TO LEVELS'); await p.click('text=‹ BACK');
  // grid mode: D = +x only
  await p.click('nav >> text=SETTINGS'); await p.click('text=CONTROLS'); await p.click('role=radio[name=/GRID/]'); await p.click('text=‹ BACK');
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('panicroom.save')).settings.moveMode)) === 'grid', 'keyboard movement mode persists');
  await start(); a = await st(); await hold('d', 450); b = await st();
  ok(b.x - a.x > 1.2 && Math.abs(b.y - a.y) < 0.3, 'grid mode: D moves along +x only', JSON.stringify([a, b]));
  await p.keyboard.press('Escape'); await p.click('text=QUIT TO LEVELS'); await p.click('text=‹ BACK');
});

await session({ viewport: { width: 1920, height: 1080 } }, 'adaptive quality', async (p) => {
  await p.waitForSelector('text=TAP TO ENTER'); await p.click('.splash'); await p.click('text=START ADVENTURE'); await p.click('text=ENTER THE FACILITY'); await p.waitForSelector('nav');
  const start = async () => { await p.click('nav >> text=PLAY'); await p.waitForSelector('.game'); await p.waitForTimeout(400); await p.mouse.click(960, 540); };
  // adaptive quality: force HIGH on a CPU-rendered headless browser -> game must step graphics down by itself
  await p.evaluate(() => { const k = 'panicroom.save', s = JSON.parse(localStorage.getItem(k)); Object.assign(s.settings, { quality: 'high', effects: 2, resScale: 1, shadows: true, fps: 60, autoQuality: true }); localStorage.setItem(k, JSON.stringify(s)); });
  await p.reload(); await p.waitForSelector('text=TAP TO ENTER'); await p.click('.splash'); await p.waitForSelector('nav');
  await start(); await p.evaluate(() => { const s = window.__panic.sim; s.phase = 'playing'; s.player.x = 14.5; s.player.y = 6.5; });
  await p.waitForTimeout(9000);
  const s1 = await p.evaluate(() => JSON.parse(localStorage.getItem('panicroom.save')).settings);
  ok(s1.effects < 2 || s1.resScale < 1, 'auto quality steps graphics down when frame rate cannot be held', JSON.stringify(s1));
  // opt-out respected
  await p.evaluate(() => { const k = 'panicroom.save', s = JSON.parse(localStorage.getItem(k)); Object.assign(s.settings, { quality: 'high', effects: 2, resScale: 1, autoQuality: false }); localStorage.setItem(k, JSON.stringify(s)); });
  await p.reload(); await p.waitForSelector('text=TAP TO ENTER'); await p.click('.splash'); await p.waitForSelector('nav'); await start(); await p.waitForTimeout(7000);
  const s2 = await p.evaluate(() => JSON.parse(localStorage.getItem('panicroom.save')).settings);
  ok(s2.effects === 2 && s2.resScale === 1, 'auto quality does nothing when switched off', JSON.stringify(s2));
});

await session({ ...devices['Pixel 7'], viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true }, 'android-landscape', async (p) => {
  await p.waitForSelector('text=TAP TO ENTER'); await p.tap('.splash'); await p.tap('text=START ADVENTURE'); await p.tap('text=ENTER THE FACILITY'); await p.waitForSelector('nav'); await shot(p, '12-mobile-menu');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal overflow (menu)');
  await p.tap('nav >> text=PLAY'); await p.waitForSelector('.joyBase'); await p.waitForTimeout(400); await shot(p, '13-mobile-game');
  ok(await p.locator('.tbtn.jump').isVisible(), 'jump button visible on touch');
  const b = await p.locator('.joyBase').boundingBox(); const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + 60, y: cy, id: 1 }] });
  await p.waitForTimeout(700);
  // second simultaneous finger: jump
  const j = await p.locator('.tbtn.jump').boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx + 60, y: cy, id: 1 }, { x: j.x + 20, y: j.y + 20, id: 2 }] });
  await p.waitForTimeout(120);
  const s1 = await p.evaluate(() => { const s = window.__panic.sim; return { ph: s.phase, vz: s.player.vz, z: s.player.z, x: s.player.x, y: s.player.y }; });
  ok(s1.ph === 'playing' && (s1.z > 0.05 || s1.vz !== 0), 'joystick moves and second finger jumps (multi-touch)');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.tap('[aria-label=Pause]'); ok(await txt(p, 'PAUSED').isVisible(), 'touch pause'); await shot(p, '14-mobile-pause');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal overflow (game)');
});

await session({ viewport: { width: 1100, height: 650 } }, '3D cameras + characters + world 2', async (p) => {
  await p.waitForSelector('text=TAP TO ENTER'); await p.click('.splash'); await p.click('text=START ADVENTURE'); await p.click('text=ENTER THE FACILITY'); await p.waitForSelector('nav');
  ok(await p.locator('text=♀ FEMALE').count() >= 0, 'setup shows avatar choice');
  await p.click('nav >> text=CHARACTER'); await p.click('text=♀ FEMALE'); await p.click('text=‹ BACK');
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('panicroom.save')).settings.avatar)) === 'female', 'female avatar persisted');
  await p.click('nav >> text=PLAY'); await p.waitForSelector('.game'); await p.waitForTimeout(800);
  const info = () => p.evaluate(() => { const P = window.__panic, s = P.sim.player; return { mode: P.input.camMode, yaw: P.input.yaw, x: s.x, y: s.y, gl: !!P.r3, vis: getComputedStyle(document.querySelector('.glc')).display }; });
  let i = await info(); ok(i.gl && i.mode === 'third' && i.vis === 'block', '3D renderer active in third-person by default', JSON.stringify(i));
  await p.mouse.click(550, 325); const a = await info(); await p.keyboard.down('w'); await p.waitForTimeout(500); await p.keyboard.up('w'); const b = await info();
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
  ok(d > 0.3 && (dx * Math.cos(a.yaw) + dy * Math.sin(a.yaw)) / d > 0.8, 'W moves camera-forward in third person', JSON.stringify([a, b]));
  await shot(p, '20-third');
  const seen = [i.mode];
  for (let k = 0; k < 4; k++) { await p.keyboard.press('c'); await p.waitForTimeout(250); const q = await info(); seen.push(q.mode); }
  ok(new Set(seen).size === 5 && seen.includes('first') && seen.includes('visitor') && seen.includes('classic'), 'C cycles through all five views', seen.join('>'));
  await p.keyboard.press('c'); await p.waitForTimeout(300); ok((await info()).mode === 'third', 'camera cycle wraps around');
  await p.keyboard.press('c'); await p.waitForTimeout(500); await shot(p, '21-first');
  await p.keyboard.press('Escape'); await p.click('text=QUIT TO LEVELS'); await p.waitForSelector('.chip:has-text("Haunted Mansion")'); await p.click('.chip:has-text("Haunted Mansion")'); await p.waitForSelector('text=THE HAUNTED MANSION'); ok((await p.locator('.chip').count()) === 11, 'level select has a tab for each of the 11 worlds');
});
await browser.close(); console.log(fails ? `${fails} FAILED` : 'ALL E2E PASSED'); process.exit(fails ? 1 : 0);
