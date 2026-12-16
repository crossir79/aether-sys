const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* 战绩/连胜/得分/纪录/每日挑战/紧张反馈 自动化验收 */
const { chromium } = require('playwright-core');
const BASE = __GAME_URL + '';
let fails = 0;
function check(name, cond, detail) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  [' + detail + ']' : '')); if (!cond) fails++; }
const waitPlay = p => p.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state() && window.__aetherDebug.state().phase === 'play', null, { timeout: 7000 });
(async () => {
  const browser = await chromium.launch({ executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '?seed=dfasdf&mute=1');
  await waitPlay(page);
  await page.waitForTimeout(350);
  const init = await page.evaluate(() => ({
    rec: window.__aetherDebug.record(),
    streak: document.getElementById('statStreak').textContent, score: document.getElementById('statScore').textContent,
    best: [document.getElementById('bestStreak').textContent, document.getElementById('bestScore').textContent, document.getElementById('bestRound').textContent],
    daily: document.getElementById('dailyBest').textContent, danger: document.getElementById('attLine').classList.contains('danger'),
    unit: (() => { const r = document.getElementById('unit').getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), vw: innerWidth, vh: innerHeight, k: document.getElementById('unit').style.transform }; })(),
    overflowX: document.documentElement.scrollWidth > innerWidth,
    sb: (() => { const r = document.getElementById('scoreBar').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
  }));
  console.log('init', JSON.stringify(init));
  check('初始：连胜/得分/最高纪录均为 0，无告急高亮', init.rec.streak === 0 && init.rec.score === 0 && init.streak === '0' && init.score === '0' && init.best[0] === '0' && init.best[1] === '0' && !init.danger);
  check('1440：无横向溢出，整机在视口内', !init.overflowX && init.unit.l >= 0 && init.unit.t >= 0 && init.unit.r <= init.unit.vw && init.unit.b <= init.unit.vh, JSON.stringify(init.unit));
  await page.screenshot({ path: __shot('shot_meta_1440.png') });

  async function clickSolution(pg) {
    const p = pg || page;
    const s = await p.evaluate(() => { const S = window.__aetherDebug.state(); const w = S.words.find(x => x.isSolution); return w.cells[0]; });
    await p.click(`#grid .cell[data-i="${s}"]`);
    await p.waitForTimeout(220);
    return p.evaluate(() => ({
      rec: window.__aetherDebug.record(),
      sub: document.getElementById('ovSub').textContent,
      recClass: document.getElementById('overlay').classList.contains('record'),
      tag: document.getElementById('streakTag').textContent,
      hot: document.getElementById('streakBox').classList.contains('hot'),
      score: document.getElementById('statScore').textContent, streak: document.getElementById('statStreak').textContent,
      best: [document.getElementById('bestStreak').textContent, document.getElementById('bestScore').textContent, document.getElementById('bestRound').textContent],
    }));
  }
  const w1 = await clickSolution();
  console.log('win1', JSON.stringify(w1));
  check('首胜（未用括号、剩 4 次）：+300 分，连胜 1，最高纪录同步', w1.rec.score === 300 && w1.rec.streak === 1 && w1.rec.best.streak === 1 && w1.rec.best.score === 300 && w1.rec.best.round === 1, `score=${w1.rec.score}`);
  check('结算副行含得分明细/连胜/新纪录', w1.sub.includes('+300 分') && w1.sub.includes('连胜 1') && w1.sub.includes('剩余尝试 200') && w1.sub.includes('新纪录') && w1.recClass, w1.sub);
  await page.screenshot({ path: __shot('shot_meta_win.png') });

  // 2nd round: use a wrong guess once then win -> gain = 100 + 3*50 = 250; no record for score? score=550 new bestScore, bestStreak=2
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await waitPlay(page);
  const wrongIdx = await page.evaluate(() => { const S = window.__aetherDebug.state(); return S.words.find(w => !w.isSolution).cells[0]; });
  await page.click(`#grid .cell[data-i="${wrongIdx}"]`);
  await page.waitForTimeout(120);
  const w2 = await clickSolution();
  console.log('win2', JSON.stringify({ score: w2.rec.score, streak: w2.rec.streak, sub: w2.sub, best: w2.rec.best }));
  check('第二次（剩 3 次）：+250 → 总分 550、连胜 2', w2.rec.score === 550 && w2.rec.streak === 2 && w2.sub.includes('+250 分') && w2.sub.includes('剩余尝试 150'), `score=${w2.rec.score}`);

  // 3rd round: win -> streak 3, tag 手热, hot class
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await waitPlay(page);
  const w3 = await clickSolution();
  console.log('win3', JSON.stringify({ score: w3.rec.score, streak: w3.rec.streak, tag: w3.tag, hot: w3.hot, best: w3.rec.best }));
  check('三连胜：tag=手热 + 高亮，最高连胜 3，总分 850（新纪录）', w3.rec.streak === 3 && w3.tag === '手热' && w3.hot && w3.rec.best.streak === 3 && w3.rec.score === 850 && w3.rec.best.score === 850, `streak=${w3.rec.streak} tag=${w3.tag} score=${w3.rec.score}`);
  await page.screenshot({ path: __shot('shot_meta_streak3.png') });

  // 4th round: tense feedback after 3 wrong guesses
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await waitPlay(page);
  const wrongs = await page.evaluate(() => window.__aetherDebug.state().words.filter(w => !w.isSolution).slice(0, 3).map(w => w.cells[0]));
  for (const idx of wrongs) { await page.click(`#grid .cell[data-i="${idx}"]`); await page.waitForTimeout(100); }
  const tense = await page.evaluate(() => ({
    att: document.getElementById('attLine').textContent, danger: document.getElementById('attLine').classList.contains('danger'),
    attempts: window.__aetherDebug.state().attempts, phase: window.__aetherDebug.state().phase,
  }));
  console.log('tense', JSON.stringify(tense));
  check('剩 1 次尝试：ATTEMPT 行亮起 danger 脉冲', tense.danger && tense.attempts === 1 && tense.phase === 'play' && tense.att.startsWith('1 ATTEMPT(S) LEFT'), tense.att);
  await page.screenshot({ path: __shot('shot_meta_tense.png') });
  const w4 = await clickSolution();
  check('告急下猜中：danger 清除，连胜 4，+150 分', !(await page.evaluate(() => document.getElementById('attLine').classList.contains('danger'))) && w4.rec.streak === 4 && w4.rec.score === 1000 && w4.sub.includes('+150 分'), `score=${w4.rec.score}`);

  // 4th wrong in next round -> lock: streak resets, score kept, lost+1
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await waitPlay(page);
  const ws = await page.evaluate(() => window.__aetherDebug.state().words.filter(w => !w.isSolution).slice(0, 4).map(w => w.cells[0]));
  for (const idx of ws) { await page.click(`#grid .cell[data-i="${idx}"]`); await page.waitForTimeout(90); }
  const lk = await page.evaluate(() => ({
    rec: window.__aetherDebug.record(), phase: window.__aetherDebug.state().phase,
    danger: document.getElementById('attLine').classList.contains('danger'),
    streak: document.getElementById('statStreak').textContent, score: document.getElementById('statScore').textContent,
    hot: document.getElementById('streakBox').classList.contains('hot'), tag: document.getElementById('streakTag').textContent,
    best: [document.getElementById('bestStreak').textContent, document.getElementById('bestScore').textContent, document.getElementById('bestRound').textContent],
  }));
  console.log('locked', JSON.stringify({ streak: lk.rec.streak, score: lk.rec.score, best: lk.rec.best, danger: lk.danger, phase: lk.phase }));
  check('锁定：连胜清零并去掉高亮，得分保留 1000，最高纪录保留，lost=1', lk.phase === 'locked' && lk.rec.streak === 0 && lk.rec.score === 1000 && lk.hot === false && lk.tag === '' && lk.rec.best.streak === 4 && lk.rec.best.score === 1000 && lk.rec.stats.lost === 1 && !lk.danger, `streak=${lk.rec.streak} score=${lk.rec.score}`);

  // persistence: reload in same context -> bests persist, streak/score reset
  const p2 = await ctx.newPage();
  const errs2 = []; p2.on('pageerror', e => errs2.push(e.message));
  await p2.goto(BASE + '?seed=dfasdf&mute=1');
  await waitPlay(p2);
  const persisted = await p2.evaluate(() => ({
    rec: window.__aetherDebug.record(),
    best: [document.getElementById('bestStreak').textContent, document.getElementById('bestScore').textContent, document.getElementById('bestRound').textContent],
    streak: document.getElementById('statStreak').textContent, score: document.getElementById('statScore').textContent,
    won: document.getElementById('statWon').textContent, lost: document.getElementById('statLost').textContent,
    storage: window.__aetherDebug.record().storage,
  }));
  console.log('persisted', JSON.stringify(persisted));
  check('刷新后：最高连胜 4 / 最高分 1000 / 最远 4 台 从本机读取；当前连胜/得分归零', persisted.rec.best.streak === 4 && persisted.rec.best.score === 1000 && persisted.rec.best.round === 4 && persisted.best.join(',') === '4,1000,4' && persisted.streak === '0' && persisted.score === '0' && persisted.won === '0' && persisted.lost === '0', persisted.best.join(','));

  // daily challenge
  await p2.click('#btnDaily');
  await waitPlay(p2);
  const daily = await p2.evaluate(() => {
    const r = window.__aetherDebug.record();
    return { rec: r, input: document.getElementById('seedInput').value, search: location.search, on: document.getElementById('btnDaily').classList.contains('on'),
             best: document.getElementById('dailyBest').textContent, round: document.getElementById('statRound').textContent };
  });
  console.log('daily', JSON.stringify(daily));
  check('每日挑战按钮：填入 daily-YYYY-MM-DD、写入 ?seed=、按钮点亮、今日最佳 0', /^daily-\d{4}-\d{2}-\d{2}$/.test(daily.input) && daily.input === daily.rec.dailySeed && decodeURIComponent(daily.search).includes('seed=' + daily.rec.dailySeed) && daily.on && daily.best === '0' && daily.round === '1', daily.input);
  const dw = await clickSolution(p2);
  check('每日挑战通关：今日最佳 1 台并立即显示', dw.rec.dailyBest === 1 && (await p2.evaluate(() => document.getElementById('dailyBest').textContent)) === '1', `dailyBest=${dw.rec.dailyBest}`);

  // mobile viewport check
  const mob = await ctx.newPage();
  await mob.setViewportSize({ width: 390, height: 844 });
  await mob.goto(BASE + '?seed=dfasdf&mute=1');
  await waitPlay(mob);
  await mob.waitForTimeout(300);
  const mr = await mob.evaluate(() => {
    const MQ = '(max-width: 760px), (max-height: 520px) and (max-width: 1000px)';
    const u = document.getElementById('unit').getBoundingClientRect(); const b = document.getElementById('btnDaily').getBoundingClientRect();
    return { l: Math.round(u.left), r: Math.round(u.right), vw: innerWidth, vh: innerHeight,
             overflowX: document.documentElement.scrollWidth > innerWidth, tf: document.getElementById('unit').style.transform,
             font: parseFloat(getComputedStyle(document.getElementById('screen')).fontSize),
             dailyH: Math.round(b.height), mq: matchMedia(MQ).matches, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth };
  });
  console.log('mobile', JSON.stringify(mr));
  check('390×844 手机视口：自动切换手机排版（不缩放、无横向溢出、每日挑战≥40px、字号自适应、可纵向滚动）',
        mr.mq && mr.tf === '' && !mr.overflowX && mr.scrollW === mr.vw && mr.l >= 0 && mr.r <= mr.vw && mr.dailyH >= 40 && mr.font >= 13 && mr.font <= 16.5 && mr.scrollH >= mr.vh, JSON.stringify(mr));
  await mob.screenshot({ path: __shot('shot_meta_390.png') });

  // tablet / small desktop screenshots
  for (const [w, h] of [[1024, 768], [768, 1024]]) {
    const q = await ctx.newPage();
    await q.setViewportSize({ width: w, height: h });
    await q.goto(BASE + '?seed=dfasdf&mute=1');
    await waitPlay(q);
    await q.waitForTimeout(280);
    const info = await q.evaluate(() => { const u = document.getElementById('unit').getBoundingClientRect(); return { overflowX: document.documentElement.scrollWidth > innerWidth, k: document.getElementById('unit').style.transform, u: [Math.round(u.left), Math.round(u.top), Math.round(u.right), Math.round(u.bottom)], vw: innerWidth, vh: innerHeight }; });
    check(`${w}×${h}：无横向溢出且在视口内`, !info.overflowX && info.u[0] >= 0 && info.u[1] >= 0 && info.u[2] <= info.vw && info.u[3] <= info.vh, JSON.stringify(info));
    await q.screenshot({ path: __shot(`shot_meta_${w}.png`) });
    await q.close();
  }

  // clean records for repeatability & check clearRecords
  check('全程无 JS 报错', errs.length === 0 && errs2.length === 0, errs.join(';') + errs2.join(';'));
  console.log(fails === 0 ? '\nMETA CHECK PASS' : '\nMETA CHECK FAIL: ' + fails);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
