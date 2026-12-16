const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* 真实“关闭浏览器再打开”：用持久化 user-data-dir 验证最高纪录是否保留 */
const { chromium } = require('playwright-core');
const fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-prof-'));
  const URL = __GAME_URL + '?seed=dfasdf&mute=1';
  const waitPlay = p => p.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state() && window.__aetherDebug.state().phase === 'play', null, { timeout: 7000 });
  async function snap(p) {
    return p.evaluate(() => ({
      best: ['bestStreak', 'bestScore', 'bestRound'].map(id => document.getElementById(id).textContent).join('/'),
      streak: document.getElementById('statStreak').textContent, score: document.getElementById('statScore').textContent,
      won: document.getElementById('statWon').textContent, lost: document.getElementById('statLost').textContent,
      raw: window.__aetherDebug.record().storage,
    }));
  }
  // 第一次打开：赢两局（第一局 4 次剩 → +300；第二局直接赢 → +300）
  let ctx = await chromium.launchPersistentContext(dir, { executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true, viewport: { width: 1440, height: 900 } });
  let p = ctx.pages()[0] || await ctx.newPage();
  await p.goto(URL); await waitPlay(p);
  for (let i = 0; i < 2; i++) {
    if (i) { await p.waitForTimeout(500); await p.keyboard.press('Enter'); await waitPlay(p); }
    const idx = await p.evaluate(() => window.__aetherDebug.state().words.find(w => w.isSolution).cells[0]);
    await p.click(`#grid .cell[data-i="${idx}"]`); await p.waitForTimeout(200);
  }
  const before = await snap(p);
  console.log('第一次会话结束前:', JSON.stringify(before));
  await ctx.close();   // 相当于关闭浏览器

  // 第二次打开同一 profile（模拟重新打开浏览器/页面）
  ctx = await chromium.launchPersistentContext(dir, { executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true, viewport: { width: 1440, height: 900 } });
  p = ctx.pages()[0] || await ctx.newPage();
  await p.goto(URL); await waitPlay(p);
  const after = await snap(p);
  console.log('关闭浏览器后重新打开:', JSON.stringify(after));
  console.log(JSON.stringify({
    bestKept: before.best === after.best && after.best === '2/600/2',
    sessionReset: after.streak === '0' && after.score === '0' && after.won === '0' && after.lost === '0',
    localStorageKept: !!after.raw && JSON.parse(after.raw).bestStreak === 2 && JSON.parse(after.raw).bestScore === 600,
  }));
  // 额外：同一天每日最佳是否保留（如果 before 不是每日挑战则跳过）
  await ctx.close();
  fs.rmSync(dir, { recursive: true, force: true });
})();
