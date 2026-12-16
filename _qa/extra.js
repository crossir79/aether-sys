const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await p.goto(__GAME_URL + '?seed=77');
  await p.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state().phase === 'play', null, { timeout: 4000 });
  // 1) unmuted: click wrong word -> audio path exercised
  const w = await p.evaluate(() => { const S = window.__aetherDebug.state(); const w = S.words.find(x => !x.isSolution); return w.cells[0]; });
  await p.click(`#grid .cell[data-i="${w}"]`);
  await p.waitForTimeout(200);
  const audio = await p.evaluate(() => ({ sound: document.getElementById('btnSound').textContent, attempts: window.__aetherDebug.state().attempts }));
  // 2) longest log line fits
  const fitLog = await p.evaluate(() => {
    const S = window.__aetherDebug.state();
    S.log.push('>Allowance replenished.', '>Entry denied.', '>Dud removed.');
    const el = document.getElementById('log');
    const line = document.createElement('div'); line.className = 'logline'; line.textContent = '>Allowance replenished.';
    el.replaceChildren(line);
    const r = { w: line.scrollWidth, cw: line.clientWidth, elw: el.clientWidth };
    // restore by forcing repaint via next click later? just reload after
    return r;
  });
  await p.screenshot({ path: __shot('shot_longlog.png') });
  console.log(JSON.stringify({ audio, fitLog, errs }, null, 1));
  await b.close();
})();
