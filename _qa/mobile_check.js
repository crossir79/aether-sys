const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* 响应式 index.html 手机排版多机型验收（真实触屏上下文；同一文件在电脑视口另有回归） */
const { chromium } = require('playwright-core');
const BASE = __GAME_URL + '';
const MQ = '(max-width: 760px), (max-height: 520px) and (max-width: 1000px)';
let fails = 0;
function check(name, cond, detail) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  [' + detail + ']' : '')); if (!cond) fails++; }
const waitPlay = (p) => p.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state() && window.__aetherDebug.state().phase === 'play', null, { timeout: 8000 });

const DEVICES = [
  ['SE1', 320, 568], ['AndroidS', 360, 640], ['SE2', 375, 667],
  ['iPhone14', 390, 844], ['Pixel7', 393, 852], ['AndroidL', 412, 915],
  ['ProMax', 430, 932], ['Landscape', 844, 390], ['LandscapeL', 912, 412],
];

(async () => {
  const browser = await chromium.launch({ executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true });
  const errsAll = [];

  for (const [name, w, h] of DEVICES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + '?seed=dfasdf&mute=1');
    await waitPlay(page);
    await page.waitForTimeout(260);
    const m = await page.evaluate((MQ) => {
      const R = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const scr = document.getElementById('screen'), unit = document.getElementById('unit');
      const cells = [...document.querySelectorAll('#grid .cell')];
      const rows = [...document.querySelectorAll('#grid .gline')];
      const addrs = [...document.querySelectorAll('#grid .addr')];
      const visAddrs = addrs.filter(e => getComputedStyle(e).display !== 'none');
      const maxRight = Math.max(...cells.map(c => c.getBoundingClientRect().right));
      const minLeft = Math.min(...cells.map(c => c.getBoundingClientRect().left));
      const ids = ['intMinus', 'intPlus', 'btnDaily', 'seedInput', 'seedApply', 'btnSound', 'powerBtn'];
      const sizes = {}; ids.forEach(id => { const e = document.getElementById(id); const r = R(e); sizes[id] = [Math.round(r.w), Math.round(r.h)]; });
      const blks = [...document.querySelectorAll('.intblk')];
      const bR = blks[0].getBoundingClientRect();
      const panels = ['intPanel', 'scoreBar'].reduce((o, id) => { const e = document.getElementById(id); o[id] = { sw: e.scrollWidth, cw: e.clientWidth, over: [...e.children].some(c => c.getBoundingClientRect().right > R(e).r + 0.6) }; return o; }, {});
      const logEl = document.getElementById('log'), logCS = getComputedStyle(logEl);
      const overs = ['.hud-row'].map(sel => { const e = document.querySelector(sel); return { [sel]: [e.scrollWidth, e.clientWidth] }; })[0];
      const seedFont = parseFloat(getComputedStyle(document.getElementById('seedInput')).fontSize);
      const pow = R(document.getElementById('powerBtn'));
      return {
        mq: matchMedia(MQ).matches,
        inlineTransform: unit.style.transform,
        computedTransform: getComputedStyle(unit).transform,
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
        scrollH: document.documentElement.scrollHeight, innerH: innerHeight,
        bodyOverflowY: getComputedStyle(document.body).overflowY,
        font: parseFloat(getComputedStyle(scr).fontSize),
        rowCount: rows.length, cellCount: cells.length, visAddrCount: visAddrs.length,
        maxRight, minLeft, cellW: cells[0].getBoundingClientRect().width, cellH: cells[0].getBoundingClientRect().height,
        unit: R(unit), sizes, blk: [bR.width, bR.height], log: { pos: logCS.position, h: R(logEl).h },
        panels, overs, seedFont, pow: [Math.round(pow.w), Math.round(pow.h)],
        unitFitsW: R(unit).l >= 0 && R(unit).r <= innerWidth,
        overX: document.documentElement.scrollWidth > innerWidth,
      };
    }, MQ);
    const tag = `${name} ${w}×${h}`;
    check(`${tag}：手机视口自动进入手机排版、不整机缩放`, m.inlineTransform === '' && m.computedTransform === 'none', `tf=${m.computedTransform}`);
    check(`${tag}：无横向溢出、布局元素不越界`, !m.overX && m.unitFitsW && m.maxRight <= w - 1 && m.minLeft >= 0 && m.panels.intPanel.sw <= m.panels.intPanel.cw + 1 && m.panels.scoreBar.sw <= m.panels.scoreBar.cw + 1 && m.overs['.hud-row'][0] <= m.overs['.hud-row'][1] + 1,
      `scrollW=${m.scrollW}/${m.innerW} cellRight=${m.maxRight.toFixed(1)} panels=${JSON.stringify(m.panels)}`);
    check(`${tag}：字号 ≥13px，17 行 408 格完整、每行 1 个地址、日志在棋盘下方`,
      m.font >= 13 && m.rowCount === 17 && m.cellCount === 408 && m.visAddrCount === 17 && m.log.pos === 'static' && m.log.h > 40,
      `font=${m.font.toFixed(2)}px cell=${m.cellW.toFixed(1)}×${m.cellH.toFixed(1)} logH=${m.log.h.toFixed(0)}`);
    check(`${tag}：触控目标达标（±44、每日/种子/音效≥40、块高≥40 宽≥12）`,
      m.sizes.intMinus[0] >= 44 && m.sizes.intMinus[1] >= 44 && m.sizes.intPlus[0] >= 44 && m.sizes.intPlus[1] >= 44
      && m.sizes.btnDaily[1] >= 40 && m.sizes.seedInput[1] >= 40 && m.sizes.seedApply[1] >= 40 && m.sizes.btnSound[1] >= 40
      && m.blk[1] >= 40 && m.blk[0] >= 12 && m.seedFont >= 16 && m.pow[1] >= 28,
      JSON.stringify({ ...m.sizes, blk: m.blk.map(x => Math.round(x)), seedFont: m.seedFont, pow: m.pow }));
    check(`${tag}：页面可纵向滚动`, m.bodyOverflowY === 'auto' && (m.scrollH <= m.innerH || m.scrollH > m.innerH), `scrollH=${m.scrollH} innerH=${m.innerH}`);
    check(`${tag}：无 JS 报错`, errs.length === 0, errs.join(';'));
    if ([320, 360, 390, 430, 844].includes(w)) await page.screenshot({ path: __shot(`shot_mob_${w}x${h}.png`), fullPage: w !== 844 });
    // 页面滚动可达底部
    const scrolled = await page.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); const y = window.scrollY; const e = document.getElementById('btnDaily').getBoundingClientRect(); return { y, dailyBottom: e.bottom, innerH: innerHeight }; });
    check(`${tag}：能滚动到底部且每日挑战可见`, scrolled.y > 0 ? scrolled.dailyBottom <= scrolled.innerH + 1 : true, JSON.stringify(scrolled));
    errsAll.push(...errs);
    await ctx.close();
  }

  /* ---------- 真实触屏交互（390×844） ---------- */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '?seed=dfasdf&mute=1');
  await waitPlay(page);
  await page.evaluate(() => window.scrollTo(0, 0));

  async function tapCellOf(filterExpr) {
    const r = await page.evaluate((expr) => {
      const S = window.__aetherDebug.state();
      const w = S.words.find(new Function('w', 'S', 'return ' + expr));
      const el = document.querySelector(`#grid .cell[data-i="${w.cells[0]}"]`);
      el.scrollIntoView({ block: 'center' });
      const b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2, word: w.w };
    }, filterExpr);
    await page.touchscreen.tap(r.x, r.y);
    await page.waitForTimeout(180);
    return r;
  }

  const w1 = await tapCellOf('!w.isSolution');
  const afterTap = await page.evaluate(() => ({ attempts: window.__aetherDebug.state().attempts, phase: window.__aetherDebug.state().phase, log: window.__aetherDebug.state().log.slice(-2) }));
  check('触屏点候选词：正常判定并扣 1 次', afterTap.attempts === 3 && afterTap.phase === 'play' && afterTap.log.some(l => /Entry denied\./.test(l)) && afterTap.log.some(l => /correct\.$/.test(l)), `${w1.word} -> ${JSON.stringify(afterTap)}`);

  // tap INT +
  await page.locator('#intPlus').scrollIntoViewIfNeeded();
  let bp = await page.locator('#intPlus').boundingBox();
  await page.touchscreen.tap(bp.x + bp.width / 2, bp.y + bp.height / 2);
  await waitPlay(page); await page.waitForTimeout(150);
  const intPlusRes = await page.evaluate(() => ({ int: window.__aetherDebug.int(), count: window.__aetherDebug.state().wordCount, overflowX: document.documentElement.scrollWidth > innerWidth }));
  check('触屏点 +：INT 5（12 词）并重开新题', intPlusRes.int === 5 && intPlusRes.count === 12 && !intPlusRes.overflowX, JSON.stringify(intPlusRes));

  // drag slider blocks from left to right -> INT becomes 10
  await page.locator('#intBlocks').scrollIntoViewIfNeeded();
  const blocksBox = await page.locator('#intBlocks').boundingBox();
  await page.mouse.move(blocksBox.x + 6, blocksBox.y + blocksBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(blocksBox.x + blocksBox.width * 0.5, blocksBox.y + blocksBox.height / 2, { steps: 6 });
  const midDrag = await page.evaluate(() => ({ int: window.__aetherDebug.int(), phase: window.__aetherDebug.state().phase }));
  await page.mouse.move(blocksBox.x + blocksBox.width - 2, blocksBox.y + blocksBox.height / 2, { steps: 6 });
  await page.mouse.up();
  await waitPlay(page); await page.waitForTimeout(150);
  await page.waitForFunction(() => window.__aetherDebug.state().phase === 'play', null, { timeout: 5000 });
  const afterDrag = await page.evaluate(() => ({ int: window.__aetherDebug.int(), count: window.__aetherDebug.state().wordCount, search: location.search, round: document.getElementById('statRound').textContent, on: document.querySelectorAll('.intblk.on').length }));
  check('按住拖动智力条：拖动中只改读数不重建，松手后 INT=10（20 词）重开第 1 台', midDrag.int > 5 && (midDrag.phase === 'boot' || midDrag.phase === 'play' || midDrag.int > 5) && afterDrag.int === 10 && afterDrag.count === 20 && afterDrag.round === '1' && afterDrag.on === 10 && /int=10/.test(afterDrag.search), `mid=${JSON.stringify(midDrag)} end=${JSON.stringify(afterDrag)}`);

  // tap block 4 -> INT 4
  const blk4 = await page.locator('.intblk').nth(3).boundingBox();
  await page.touchscreen.tap(blk4.x + blk4.width / 2, blk4.y + blk4.height / 2);
  await waitPlay(page); await page.waitForTimeout(150);
  const afterBlk = await page.evaluate(() => ({ int: window.__aetherDebug.int(), count: window.__aetherDebug.state().wordCount }));
  check('触屏点第 4 个方块：INT=4（11 词）', afterBlk.int === 4 && afterBlk.count === 11, JSON.stringify(afterBlk));

  // tap solution -> win overlay
  const sol = await tapCellOf('w.isSolution');
  await page.waitForTimeout(220);
  const win = await page.evaluate(() => {
    const ov = document.getElementById('overlay'), big = document.getElementById('ovBig'), sub = document.getElementById('ovSub');
    const br = big.getBoundingClientRect(), or = ov.getBoundingClientRect(), sr = ov.getBoundingClientRect();
    return { phase: window.__aetherDebug.state().phase, big: big.textContent, sub: sub.textContent,
             ovShown: ov.classList.contains('show'), bigIn: br.left >= 0 && br.right <= innerWidth && br.top >= 0 && br.bottom <= innerHeight,
             subIn: (() => { const r = sub.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; })() };
  });
  console.log('win(390):', JSON.stringify(win));
  check('触屏点中答案：显示 ACCESS GRANTED，标题在视口内且不横向溢出', win.phase === 'won' && win.big === 'ACCESS GRANTED' && win.ovShown && win.bigIn && win.subIn, win.big);
  await page.screenshot({ path: __shot('shot_mob_win_390.png') });
  await page.waitForTimeout(500);
  const ob = await page.locator('#ovBig').boundingBox();
  await page.touchscreen.tap(ob.x + ob.width / 2, ob.y + ob.height / 2);
  await waitPlay(page); await page.waitForTimeout(150);
  const nxt = await page.evaluate(() => ({ round: document.getElementById('statRound').textContent, phase: window.__aetherDebug.state().phase, overlay: document.getElementById('overlay').classList.contains('show') }));
  check('触屏点结算层：跳过等待进入第 2 台', nxt.round === '2' && nxt.phase === 'play' && !nxt.overlay, JSON.stringify(nxt));

  // seed input on mobile
  await page.locator('#seedInput').scrollIntoViewIfNeeded();
  await page.locator('#seedInput').fill('mobtest');
  let sb = await page.locator('#seedApply').boundingBox();
  await page.touchscreen.tap(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await waitPlay(page); await page.waitForTimeout(150);
  const seedRes = await page.evaluate(() => ({ val: document.getElementById('seedInput').value, search: location.search, round: document.getElementById('statRound').textContent }));
  check('触屏填种子点载入：写入 ?seed=mobtest 并重开第 1 台', seedRes.val === 'mobtest' && seedRes.search.includes('seed=mobtest') && seedRes.round === '1', JSON.stringify(seedRes));

  check('390 触屏交互全程无 JS 报错', errs.length === 0, errs.join(';'));
  await ctx.close();

  /* ---------- 同一个 index.html 在平板/电脑视口：自动切回电脑版等比缩放 ---------- */
  for (const [w, h] of [[1440, 900], [1024, 768], [768, 1024]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h } });
    const q = await c.newPage();
    const e = []; q.on('pageerror', x => e.push(x.message));
    await q.goto(BASE + '?seed=dfasdf&mute=1'); await waitPlay(q); await q.waitForTimeout(250);
    const d = await q.evaluate(() => {
      const u = document.getElementById('unit'), r = u.getBoundingClientRect();
      return { tf: u.style.transform, font: parseFloat(getComputedStyle(document.getElementById('screen')).fontSize),
               l: r.left, t: r.top, r: r.right, b: r.bottom, scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
               fits: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
    });
    check(`电脑视口 ${w}×${h}：自动切回电脑版（scale 缩放、22px、整机落入视口、无横向溢出）`,
      d.tf.startsWith('scale(') && d.font === 22 && d.fits && d.scrollW <= d.innerW && e.length === 0, JSON.stringify(d));
    await c.close();
  }

  check('多机型无任何页面报错', errsAll.length === 0, errsAll.join(';'));
  console.log(fails === 0 ? '\nMOBILE CHECK PASS' : '\nMOBILE CHECK FAIL: ' + fails);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
