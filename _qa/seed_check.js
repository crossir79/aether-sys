const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* Seed reproducibility check: ?seed=<any text> AND the in-page seed box */
const { chromium } = require('playwright-core');
const BASE = __GAME_URL + '';
let fails = 0;
function check(name, cond, detail) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  [' + detail + ']' : '')); if (!cond) fails++; }
(async () => {
  const browser = await chromium.launch({ executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true });
  const waitPlay = p => p.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state() && window.__aetherDebug.state().phase === 'play', null, { timeout: 6000 });
  async function grab(url, rounds = 1) {
    const p = await browser.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url);
    await waitPlay(p);
    const snap = () => p.evaluate(() => {
      const S = window.__aetherDebug.state();
      return { seed: S.seed, tier: S.tier.id, len: S.len, count: S.wordCount, solution: S.solution,
               words: S.words.map(w => w.w).join(','), cells: S.cells.map(c => c.ch).join(''),
               seedInput: document.getElementById('seedInput').value, statRound: document.getElementById('statRound').textContent };
    });
    const out = [await snap()];
    for (let i = 1; i < rounds; i++) {
      await p.evaluate(() => window.__aetherDebug.nextRound());
      await waitPlay(p);
      out.push(await snap());
    }
    await p.close();
    return { out, errs };
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const core = o => ({ seed: o.seed, tier: o.tier, len: o.len, count: o.count, solution: o.solution, words: o.words, cells: o.cells });

  // 1) ?seed=dfasdf
  const d1 = await grab(BASE + '?seed=dfasdf&mute=1', 2);
  const d2 = await grab(BASE + '?seed=dfasdf&mute=1', 2);
  check('?seed=dfasdf：两次加载第 1 台完全一致（种子/难度/词长/答案/全部词/408 格乱码）', same(d1.out[0], d2.out[0]), `seed=0x${d1.out[0].seed.toString(16).toUpperCase()}`);
  check('?seed=dfasdf：两次加载第 2 台完全一致', same(d1.out[1], d2.out[1]), `seed=0x${d1.out[1].seed.toString(16).toUpperCase()}`);
  check('?seed=dfasdf：第 1 台与第 2 台不是同一题', d1.out[0].seed !== d1.out[1].seed && d1.out[0].words !== d1.out[1].words);
  check('?seed=dfasdf：种子输入框显示 dfasdf', d1.out[0].seedInput === 'dfasdf', d1.out[0].seedInput);
  check('无 JS 报错', d1.errs.length === 0 && d2.errs.length === 0);
  console.log('  dfasdf round1:', JSON.stringify({ seed: '0x' + d1.out[0].seed.toString(16).toUpperCase(), tier: d1.out[0].tier, len: d1.out[0].len, count: d1.out[0].count }), 'round2:', JSON.stringify({ seed: '0x' + d1.out[1].seed.toString(16).toUpperCase(), tier: d1.out[1].tier, len: d1.out[1].len, count: d1.out[1].count }));

  // 2) 中文种子
  const z1 = await grab(BASE + '?seed=' + encodeURIComponent('中文种子') + '&mute=1');
  const z2 = await grab(BASE + '?seed=' + encodeURIComponent('中文种子') + '&mute=1');
  check('?seed=中文种子：可复现且输入框显示', same(z1.out[0], z2.out[0]) && z1.out[0].seedInput === '中文种子', `seed=0x${z1.out[0].seed.toString(16).toUpperCase()}`);
  check('不同种子 dfasdf ≠ 中文种子', z1.out[0].seed !== d1.out[0].seed);

  // 3) 数字种子兼容
  const n1 = await grab(BASE + '?seed=123&mute=1', 2);
  const n2 = await grab(BASE + '?seed=123&mute=1', 2);
  check('?seed=123 仍可复现、逐台不同', same(n1.out, n2.out) && n1.out[0].seed !== n1.out[1].seed, `0x${n1.out[0].seed.toString(16).toUpperCase()} -> 0x${n1.out[1].seed.toString(16).toUpperCase()}`);

  // 4) 无种子 / 空种子 = 随机
  const r1 = await grab(BASE + '?mute=1');
  const r2 = await grab(BASE + '?mute=1');
  check('不带 seed：两次加载不同题，输入框为空', r1.out[0].seed !== r2.out[0].seed && r1.out[0].seedInput === '', JSON.stringify(r1.out[0].seedInput));
  const e1 = await grab(BASE + '?seed=&mute=1');
  const e2 = await grab(BASE + '?seed=&mute=1');
  check('?seed=（空）按随机处理', e1.out[0].seed !== e2.out[0].seed && e1.out[0].seedInput === '');

  // 5) 长种子原样保留（≤64）
  const l1 = await grab(BASE + '?seed=abcdefghijklmnopqrstuvwxyz0123456789&mute=1');
  check('长种子在输入框中完整保留', l1.out[0].seedInput === 'abcdefghijklmnopqrstuvwxyz0123456789', l1.out[0].seedInput);

  // 6) 页内种子输入框：输入 dfasdf + Enter -> 与 ?seed=dfasdf 第 1 台完全一致，且地址栏同步
  {
    const p = await browser.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '?mute=1');
    await waitPlay(p);
    const before = await p.evaluate(() => { const S = window.__aetherDebug.state(); return S.seed; });
    // 先点几次让状态变化（光标移动不应影响种子逻辑，同时验证输入框不触发游戏按键）
    await p.click('#seedInput');
    await p.keyboard.type('dfasdf');
    await p.keyboard.press('Enter');
    await waitPlay(p);
    const after = await p.evaluate(() => {
      const S = window.__aetherDebug.state();
      return { seed: S.seed, tier: S.tier.id, len: S.len, count: S.wordCount, solution: S.solution,
               words: S.words.map(w => w.w).join(','), cells: S.cells.map(c => c.ch).join(''),
               round: document.getElementById('statRound').textContent, input: document.getElementById('seedInput').value,
               search: location.search, active: document.activeElement && document.activeElement.id };
    });
    check('页面内输入 dfasdf + Enter：得到与 ?seed=dfasdf 完全相同的第 1 台', same(core(after), core(d1.out[0])) && after.round === '1', `seed=0x${after.seed.toString(16).toUpperCase()}`);
    check('输入框内打字/回车不触发游戏按键（未误猜、台号重置为 1）', after.input === 'dfasdf' && after.round === '1' && after.search.includes('seed=dfasdf'), after.search);
    check('载入后焦点离开输入框', after.active !== 'seedInput', after.active);

    // 输入框里按方向键/空格不应移动光标或猜词
    const st0 = await p.evaluate(() => { const S = window.__aetherDebug.state(); return { cur: { ...S.cursor }, attempts: S.attempts, log: S.log.length }; });
    await p.click('#seedInput');
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); await p.keyboard.type(' ');
    const st1 = await p.evaluate(() => { const S = window.__aetherDebug.state(); return { cur: { ...S.cursor }, attempts: S.attempts, log: S.log.length }; });
    check('焦点在输入框时方向键/空格不影响游戏光标与尝试', same(st0, st1), JSON.stringify(st1));
    await p.evaluate(() => document.getElementById('seedInput').blur());

    // 按钮方式：清空输入框 + 点「载入」-> 回到随机
    await p.fill('#seedInput', '');
    await p.click('#seedApply');
    await waitPlay(p);
    const blank = await p.evaluate(() => ({ input: document.getElementById('seedInput').value, search: location.search, seed: window.__aetherDebug.state().seed, round: document.getElementById('statRound').textContent }));
    check('清空种子后点「载入」：回到随机模式（地址栏去掉 seed）', blank.input === '' && !blank.search.includes('seed=') && blank.round === '1', JSON.stringify({ search: blank.search, round: blank.round }));
    check('无 JS 报错', errs.length === 0, errs.join(';'));
    await p.close();
  }

  console.log(fails === 0 ? '\nSEED CHECK PASS' : '\nSEED CHECK FAIL: ' + fails);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
