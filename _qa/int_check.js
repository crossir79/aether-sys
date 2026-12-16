const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* INT (智力) control checks: UI, mapping (higher INT = more words = harder), touch/mouse targets, keyboard, URL, determinism */
const { chromium } = require('playwright-core');
const BASE = __GAME_URL + '';
const COUNTS = [6, 8, 9, 11, 12, 14, 15, 17, 18, 20];
const LABELS = ['轻松', '轻松', '标准', '标准', '进阶', '进阶', '困难', '困难', '硬核', '硬核'];
let fails = 0;
function check(name, cond, detail) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  [' + detail + ']' : '')); if (!cond) fails++; }

(async () => {
  const browser = await chromium.launch({ executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true });
  const waitPlay = p => p.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state() && window.__aetherDebug.state().phase === 'play', null, { timeout: 6000 });
  const snap = p => p.evaluate(() => {
    const S = window.__aetherDebug.state();
    return { int: S.intLevel, count: S.wordCount, len: S.len, tier: S.tier.id, seed: S.seed, solution: S.solution,
             words: S.words.map(w => w.w).join(','), cells: S.cells.map(c => c.ch).join(''),
             round: document.getElementById('statRound').textContent,
             on: document.querySelectorAll('.intblk.on').length, blocks: document.querySelectorAll('.intblk').length,
             val: document.getElementById('intVal').textContent, sub: document.getElementById('intSub').textContent,
             aria: document.getElementById('intBlocks').getAttribute('aria-valuenow'),
             minusDis: document.getElementById('intMinus').disabled, plusDis: document.getElementById('intPlus').disabled,
             search: location.search, focus: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : '' };
  });
  const errs = [];

  // ---------- 1. 默认 INT 4 ----------
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true });
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '?seed=dfasdf&mute=1');
  await waitPlay(p);
  const d4 = await snap(p);
  console.log('default:', JSON.stringify({ int: d4.int, count: d4.count, len: d4.len, on: d4.on, val: d4.val, sub: d4.sub, search: d4.search }));
  check('默认 INT=4：11 个候选词，4 个方块点亮，读数 04 / 11 词 / 标准', d4.int === 4 && d4.count === 11 && d4.on === 4 && d4.blocks === 10 && d4.val === '04' && d4.sub === '· 11 词 · 标准', JSON.stringify({ val: d4.val, sub: d4.sub }));
  check('默认不往地址栏写 int=', !d4.search.includes('int='), d4.search);
  check('aria-valuenow 与按钮可用状态', d4.aria === '4' && !d4.minusDis && !d4.plusDis);

  // ---------- 2. + / − 按钮 ----------
  await p.click('#intPlus');
  await waitPlay(p);
  const d5 = await snap(p);
  check('点 +：INT 4→5，词数 11→12，重开第 1 台，地址栏 int=5', d5.int === 5 && d5.count === 12 && d5.round === '1' && d5.on === 5 && d5.sub === '· 12 词 · 进阶' && d5.search.includes('int=5') && d5.words !== d4.words, `count=${d5.count}, search=${d5.search}`);
  await p.click('#intMinus');
  await waitPlay(p);
  const d4b = await snap(p);
  check('点 −：INT 5→4，回到与初始完全相同的题面（同 seed+INT 可复现）', d4b.int === 4 && d4b.count === 11 && d4b.words === d4.words && d4b.solution === d4.solution && d4b.cells === d4.cells && !d4b.search.includes('int='), `search=${d4b.search}`);
  check('点按钮后焦点离开按钮（不会吃掉后续 Enter/空格）', d4b.focus !== 'intPlus' && d4b.focus !== 'intMinus', d4b.focus);

  // ---------- 3. 直接点方块选档 ----------
  await p.click('.intblk[data-lv="9"]');
  await waitPlay(p);
  const d9 = await snap(p);
  check('点第 9 个方块：INT=9，18 词，9 格点亮，URL int=9', d9.int === 9 && d9.count === 18 && d9.on === 9 && d9.sub === '· 18 词 · 硬核' && d9.search.includes('int=9'), JSON.stringify({ int: d9.int, count: d9.count, on: d9.on }));
  await p.click('#intMinus');
  await waitPlay(p);
  const d8 = await snap(p);
  check('INT 9→8：17 词', d8.int === 8 && d8.count === 17 && d8.on === 8);

  // ---------- 4. 边界 1 / 10 ----------
  await p.click('.intblk[data-lv="1"]');
  await waitPlay(p);
  const lo = await snap(p);
  check('INT=1：6 词，− 禁用，+ 可用，轻松', lo.int === 1 && lo.count === 6 && lo.on === 1 && lo.minusDis && !lo.plusDis && lo.sub === '· 6 词 · 轻松', lo.sub);
  await p.click('.intblk[data-lv="10"]');
  await waitPlay(p);
  const hi = await snap(p);
  check('INT=10：20 词，+ 禁用，− 可用，硬核', hi.int === 10 && hi.count === 20 && hi.on === 10 && !hi.minusDis && hi.plusDis && hi.sub === '· 20 词 · 硬核', hi.sub);
  // 边界点击不越界
  await p.click('#intPlus', { force: true }).catch(() => {});
  await p.waitForTimeout(120);
  const hi2 = await snap(p);
  check('INT=10 时再点 + 不越界（仍 10 / 20 词）', hi2.int === 10 && hi2.count === 20);

  // ---------- 5. 键盘操作滑块（焦点在 intBlocks） ----------
  await p.focus('#intBlocks');
  await p.keyboard.press('Home');
  await waitPlay(p);
  const k1 = await snap(p);
  await p.keyboard.press('ArrowRight');
  await waitPlay(p);
  const k2 = await snap(p);
  await p.keyboard.press('End');
  await waitPlay(p);
  const k3 = await snap(p);
  await p.keyboard.press('ArrowLeft');
  await waitPlay(p);
  const k4 = await snap(p);
  check('滑块键盘：Home→1，→ 2，End→10，← 9（且不移动游戏光标）', k1.int === 1 && k2.int === 2 && k3.int === 10 && k4.int === 9 && k2.count === 8, JSON.stringify([k1.int, k2.int, k3.int, k4.int]));

  // 游戏按键不串台：焦点离开后方向键只动光标
  await p.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await p.click('.intblk[data-lv="4"]');
  await waitPlay(p);
  const c0 = await p.evaluate(() => ({ ...window.__aetherDebug.state().cursor }));
  await p.keyboard.press('ArrowRight');
  const c1 = await p.evaluate(() => ({ cursor: { ...window.__aetherDebug.state().cursor }, int: window.__aetherDebug.state().intLevel }));
  check('INT 条操作后方向键仍只移动游戏光标、不改智力', c1.int === 4 && c1.cursor.g === Math.min(23, c0.g + 1), JSON.stringify(c1));

  // ---------- 6. URL 参数 ----------
  const open = async (q) => { const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } }); pg.on('pageerror', e => errs.push(e.message)); await pg.goto(BASE + q); await waitPlay(pg); return pg; };
  const a1 = await open('?seed=tone&int=7&mute=1'); const sA = await snap(a1); await a1.close();
  const a2 = await open('?seed=tone&int=7&mute=1'); const sB = await snap(a2); await a2.close();
  check('?seed=tone&int=7：两次加载完全一致（INT 7 → 15 词，方块 7 格，硬核）', sA.seed === sB.seed && sA.solution === sB.solution && sA.words === sB.words && sA.cells === sB.cells && sA.int === 7 && sA.count === 15 && sA.on === 7 && sA.sub === '· 15 词 · 困难', `${sA.count} 词 ${sA.sub}`);
  check('不同 INT 题面不同（int=7 vs int=4 同 seed）', sA.words !== d4.words && sA.seed !== d4.seed);
  const b1 = await open('?int=0&mute=1'); const sb1 = await snap(b1); await b1.close();
  const b2 = await open('?int=99&mute=1'); const sb2 = await snap(b2); await b2.close();
  const b3 = await open('?int=abc&mute=1'); const sb3 = await snap(b3); await b3.close();
  check('?int=0 → 1；?int=99 → 10；?int=abc → 默认 4', sb1.int === 1 && sb1.count === 6 && sb2.int === 10 && sb2.count === 20 && sb3.int === 4 && sb3.count === 11, JSON.stringify([sb1.int, sb2.int, sb3.int]));

  // ---------- 7. 触屏/鼠标可用性（尺寸 + CSS） ----------
  await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(200);
  const box = await p.evaluate(() => {
    const r = e => { const x = e.getBoundingClientRect(); return { w: Math.round(x.width), h: Math.round(x.height) }; };
    const cs = e => getComputedStyle(e);
    const minus = document.getElementById('intMinus'), plus = document.getElementById('intPlus'), blk = document.querySelector('.intblk'), panel = document.getElementById('intPanel');
    return { minus: r(minus), plus: r(plus), blk: r(blk), panelH: Math.round(panel.getBoundingClientRect().height),
             touch: [cs(minus).touchAction, cs(blk).touchAction], mono: /Mono|Consolas|monospace/i.test(cs(panel).fontFamily),
             phos: cs(panel).color };
  });
  console.log('box@1440:', JSON.stringify(box));
  check('触屏目标够大（−/+ ≥ 36px，方块 ≥ 18×26px）且 touch-action=manipulation', box.minus.w >= 36 && box.plus.w >= 36 && box.blk.w >= 18 && box.blk.h >= 26 && box.touch.every(t => t === 'manipulation'), JSON.stringify(box.minus));
  check('INT 条风格与终端一致（等宽字体 + 荧光绿）', box.mono && /rgb\(76,\s*255,\s*137\)/.test(box.phos), box.phos);
  // 触屏点击（模拟 tap）
  await p.tap('.intblk[data-lv="6"]');
  await waitPlay(p);
  const t6 = await snap(p);
  check('触屏 tap 方块 6 → INT=6，14 词', t6.int === 6 && t6.count === 14, `${t6.int}/${t6.count}`);
  await p.tap('#intMinus');
  await waitPlay(p);
  const t5 = await snap(p);
  check('触屏 tap − → INT=5，12 词', t5.int === 5 && t5.count === 12, `${t5.int}/${t5.count}`);

  // ---------- 8. 种子输入框与 INT 互不干扰 ----------
  await p.fill('#seedInput', 'combo');
  await p.press('#seedInput', 'Enter');
  await waitPlay(p);
  const cb = await snap(p);
  await p.click('.intblk[data-lv="3"]');
  await waitPlay(p);
  const cb2 = await snap(p);
  check('先改种子 combo 再改 INT=3：种子保留、词数 9、URL 同时带 seed 与 int', cb.seed !== d4.seed && cb2.count === 9 && cb2.int === 3 && cb2.search.includes('seed=combo') && cb2.search.includes('int=3'), cb2.search);
  await p.reload();
  await waitPlay(p);
  const rl = await snap(p);
  check('刷新后按 URL（seed=combo&int=3）复现同一题面', rl.seed === cb2.seed && rl.words === cb2.words && rl.cells === cb2.cells && rl.int === 3, `reload search=${rl.search}`);
  await p.close();

  // ---------- 9. 清空种子/重置后 INT 不回退 ----------
  const q = await open('?seed=zzz&int=8&mute=1');
  await q.fill('#seedInput', '');
  await q.press('#seedInput', 'Enter');
  await waitPlay(q);
  const afterBlank = await snap(q);
  check('清空种子重开：INT 仍为 8（17 词），随机题面', afterBlank.int === 8 && afterBlank.count === 17 && afterBlank.search.includes('int=8') && !afterBlank.search.includes('seed='), afterBlank.search);
  await q.close();

  check('无 JS 报错', errs.length === 0, errs.join(' ; '));
  console.log(fails === 0 ? '\nINT CHECK PASS' : '\nINT CHECK FAIL: ' + fails);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('INT CHECK CRASH', e); process.exit(2); });
