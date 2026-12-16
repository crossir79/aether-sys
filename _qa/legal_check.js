const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* 公开发布合规检查：无第三方商标/专有名词、字体授权、词表纯净、响应式与旧链接 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const ROOT = __ROOT_DIR;
// 用片段拼接，避免检查脚本自身包含需要屏蔽的字面量
const BANNED = new RegExp(['ROB'+'CO', '辐射\\s*4', 'FALL'+'OUT', 'Fall'+'out', 'TERM'+'LINK', 'Term'+'link', 'PIP'+'BOY', 'DEATH'+'CLAW', 'JUNK'+'TOWN', 'BOBBLE'+'HEAD', 'RAD'+'SUITS', '\\b'+'VAU'+'LT'+'S?\\b', '\\b'+'GHO'+'UL'+'S?\\b'].join('|'), 'i');
let fails = 0;
function check(name, cond, detail) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  [' + detail + ']' : '')); if (!cond) fails++; }
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
(async () => {
  // 1) 文本文件无敏感词
  const textFiles = ['index.html', 'mobile.html', 'README.md', 'LICENSE', 'OFL-ShareTechMono.txt', '_src/template.html', '_src/build.py', '_src/words_src.txt'];
  fs.readdirSync(path.join(ROOT, '_qa')).filter(f => f.endsWith('.js')).sort().forEach(f => textFiles.push('_qa/' + f));
  const bad = [];
  for (const f of textFiles) { const m = read(f).match(BANNED); if (m) bad.push(f + ':' + m[0]); }
  check('所有公开文本文件（页面/模板/构建/测试/README/许可）不含旧商标与专有名词', bad.length === 0, bad.join(', '));

  // 2) 页面元信息与标题
  const html = read('index.html');
  check('页面标题为原创品牌 AETHER-SYS + 固定作者', /<title>AETHER-SYS · 复古终端密码破解 · 作者 WangZhenlin<\/title>/.test(html));
  check('meta author / copyright / description 齐备', /<meta name="author" content="WangZhenlin">/.test(html) && /<meta name="copyright" content="WangZhenlin">/.test(html) && /<meta name="description" content="AETHER-SYS：/.test(html));
  check('开机标题为 AETHER INDUSTRIES (TM) TERMINAL PROTOCOL、品牌为 AETHER-SYS', html.includes("'AETHER INDUSTRIES (TM) TERMINAL PROTOCOL'") && html.includes('<div class="brand">AETHER-SYS<span>终端破解</span></div>') && html.includes('<div class="brandplate">AETHER INDUSTRIES</div>'));

  // 3) 字体：Share Tech Mono + OFL 许可随仓库分发
  const ofl = read('OFL-ShareTechMono.txt');
  check('字体改名为 Share Tech Mono，内嵌 @font-face 保留且完整', /@font-face\{[\s\S]*?font-family:'Share Tech Mono';[\s\S]*?src:url\(data:font\/woff2;base64,/.test(html) && !html.includes("'Rob" + "Co Mono'"));
  check('SIL OFL 1.1 许可全文随仓库提供（含 Carrois 版权行）', /SIL Open Font License, Version 1\.1/.test(ofl) && /Copyright \(c\) 2012, Carrois Type Design, Ralph du Carrois/.test(ofl) && /Reserved Font Name 'Share'/.test(ofl));
  check('README / 项目文件清单齐备', ['README.md', 'LICENSE', 'OFL-ShareTechMono.txt', '.gitignore', 'docs/screenshot-desktop.jpg', 'docs/screenshot-mobile.jpg'].every(f => fs.existsSync(path.join(ROOT, f))));
  check('MIT 代码许可署名为 WangZhenlin', /MIT License[\s\S]*Copyright \(c\) 2026 WangZhenlin/.test(read('LICENSE')));

  // 4) 词表纯净
  const m = html.match(/const WORD_BANK = (\{[\s\S]*?\});/);
  const bank = JSON.parse(m[1]);
  const bankWords = Object.values(bank).join(' ').split(' ');
  const srcWords = read('_src/words_src.txt').trim().split(/\s+/);
  const bannedWords = bankWords.filter(w => BANNED.test(w));
  check('词库共 4,406 个 4–12 字母纯英文词，无专有造词、无重复', bankWords.length === 4406 && srcWords.length === 4406 && new Set(bankWords).size === 4406 && bankWords.every(w => /^[A-Z]{4,12}$/.test(w)) && bannedWords.length === 0 && bankWords.every(w => /^[A-Z]{4,12}$/.test(w)), `bank=${bankWords.length} src=${srcWords.length} banned=${bannedWords.join('/')}`);
  check('构建词库与 words_src.txt 完全一致', JSON.stringify([...bankWords].sort()) === JSON.stringify([...srcWords].sort()));
  check('各长度词数分布合理（4–12 每档非空）', Object.keys(bank).sort((a, b) => a - b).join(',') === '4,5,6,7,8,9,10,11,12' && Object.values(bank).every(v => v.length > 100), JSON.stringify(Object.fromEntries(Object.entries(bank).map(([k, v]) => [k, v.split(' ').length]))));

  // 5) 浏览器实测：单一 index.html 响应式 + 旧链接跳转
  const browser = await chromium.launch({ executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true });
  const waitPlay = p => p.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state() && window.__aetherDebug.state().phase === 'play', null, { timeout: 8000 });
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(__GAME_URL + '?seed=123563&mute=1'); await waitPlay(p); await p.waitForTimeout(250);
    const d = await p.evaluate(() => ({ title: document.title, hdr: document.getElementById('hdrTitle').textContent, brand: document.querySelector('.brand').textContent, ph: document.getElementById('seedInput').placeholder, author: document.getElementById('authorCredit').textContent, tf: document.getElementById('unit').style.transform, font: parseFloat(getComputedStyle(document.getElementById('screen')).fontSize), ff: getComputedStyle(document.getElementById('screen')).fontFamily, overflowX: document.documentElement.scrollWidth > innerWidth }));
    console.log('desktop:', JSON.stringify(d));
    check('电脑视口：AETHER 品牌/标题/123563 占位/作者，走电脑等比缩放、22px、无溢出',
      d.title === 'AETHER-SYS · 复古终端密码破解 · 作者 WangZhenlin' && d.hdr === 'AETHER INDUSTRIES (TM) TERMINAL PROTOCOL' && d.brand === 'AETHER-SYS终端破解' && d.ph === '种子（如 123563）' && d.author === '作者：WangZhenlin' && d.tf.startsWith('scale(') && d.font === 22 && d.ff.startsWith('"Share Tech Mono"') && !d.overflowX && errs.length === 0, JSON.stringify({ tf: d.tf, font: d.font, err: errs }));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(__MOBILE_URL + '?seed=123563&mute=1');
    await p.waitForURL(/\/index\.html\?seed=123563&mute=1$/, { timeout: 5000 }).catch(() => {});
    await waitPlay(p); await p.waitForTimeout(200);
    const d = await p.evaluate(() => ({ url: location.pathname.split('/').pop() + location.search, same: document.documentElement.outerHTML.length === 0 ? false : true, title: document.title, tf: document.getElementById('unit').style.transform, font: parseFloat(getComputedStyle(document.getElementById('screen')).fontSize), overflowX: document.documentElement.scrollWidth > innerWidth, author: document.getElementById('authorCredit').textContent }));
    d.same = fs.readFileSync(path.join(ROOT, 'mobile.html'), 'utf8') === fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    console.log('mobile.html standalone:', JSON.stringify({ ...d, same: d.same }));
    check('旧链接 mobile.html 为自包含副本（与 index.html 逐字节相同），手机视口直接可玩', d.url === 'mobile.html?seed=123563&mute=1' && d.same && d.title.includes('AETHER-SYS') && d.tf === '' && d.font >= 13 && d.font <= 16.5 && !d.overflowX && d.author === '作者：WangZhenlin' && errs.length === 0, JSON.stringify(d) + ' errs=' + errs.join(';'));
    await ctx.close();
  }
  await browser.close();
  console.log(fails === 0 ? '\nLEGAL CHECK PASS' : '\nLEGAL CHECK FAIL: ' + fails);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
