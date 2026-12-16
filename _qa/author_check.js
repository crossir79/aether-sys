const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* 作者署名固定不可改：响应式 index.html 在电脑视口 + 手机视口实测 */
const { chromium } = require('playwright-core');
const AUTHOR = 'WangZhenlin';
let fails = 0;
function check(name, cond, detail) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  [' + detail + ']' : '')); if (!cond) fails++; }
const waitPlay = (p) => p.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state() && window.__aetherDebug.state().phase === 'play', null, { timeout: 8000 });
const FILES = [
  ['电脑视口 index.html', 'index.html', 'AETHER-SYS · 复古终端密码破解', 1440, 900, false, 'shot_author_desktop.png'],
  ['手机视口 index.html', 'index.html', 'AETHER-SYS · 复古终端密码破解', 390, 844, true, 'shot_author_mobile.png'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true });
  for (const [label, file, baseTitle, w, h, mobile, shotName] of FILES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(__GAME_URL + '?seed=123563&mute=1');
    await waitPlay(p); await p.waitForTimeout(300);

    const st = await p.evaluate((AUTHOR) => {
      const el = document.getElementById('authorCredit');
      el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const desc = Object.getOwnPropertyDescriptor(window.__aetherDebug, 'author') || {};
      const descG = Object.getOwnPropertyDescriptor(window, '__AETHER_AUTHOR__') || {};
      // 尝试用脚本改写只读属性
      let assignErr = false;
      try { window.__aetherDebug.author = 'Hacker'; } catch (e) { assignErr = true; }
      try { window.__AETHER_AUTHOR__ = 'Hacker'; } catch (e) { assignErr = true; }
      const debugAuthorAfter = (() => { try { return window.__aetherDebug.author; } catch (e) { return 'THROW'; } })();
      const globalAuthorAfter = (() => { try { return window.__AETHER_AUTHOR__; } catch (e) { return 'THROW'; } })();
      const st = {
        metaAuthor: (document.querySelector('meta[name="author"]') || {}).content,
        metaCopyright: (document.querySelector('meta[name="copyright"]') || {}).content,
        title: document.title,
        text: el.textContent, html: el.innerHTML,
        bCount: el.querySelectorAll('b').length,
        visible: r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden',
        rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
        inViewW: r.left >= 0 && r.right <= innerWidth + 0.5,
        isEditable: el.isContentEditable, ce: el.getAttribute('contenteditable'), tag: el.tagName,
        userSelect: cs.userSelect || cs.webkitUserSelect,
        debugAuthor: desc.value, dbgW: desc.writable, dbgC: desc.configurable,
        globalAuthor: descG.value, glW: descG.writable, glC: descG.configurable,
        assignErr, debugAuthorAfter, globalAuthorAfter,
      };
      // 原值采集完毕后，再尝试直接改 DOM / 属性 / title
      el.textContent = 'Hacker'; el.setAttribute('contenteditable', 'true'); el.setAttribute('data-author', 'Hacker');
      document.title = 'Hacked Title';
      return st;
    }, AUTHOR);
    await p.waitForTimeout(120); // 等 MutationObserver 还原
    const restored = await p.evaluate(() => ({ text: document.getElementById('authorCredit').textContent, b: document.getElementById('authorCredit').querySelectorAll('b').length, title: document.title, ce: document.getElementById('authorCredit').getAttribute('contenteditable'), ceProp: document.getElementById('authorCredit').isContentEditable, da: document.getElementById('authorCredit').getAttribute('data-author') }));

    check(`${label}：页脚可见固定署名“作者：${AUTHOR}”`, st.visible && st.text === '作者：' + AUTHOR && st.bCount === 1 && st.tag === 'DIV' && st.inViewW && st.userSelect === 'none', JSON.stringify({ text: st.text, rect: st.rect, tag: st.tag }));
    check(`${label}：meta author/copyright + title 均带作者`, st.metaAuthor === AUTHOR && st.metaCopyright === AUTHOR && st.title === baseTitle + ' · 作者 ' + AUTHOR, st.title);
    check(`${label}：非输入控件且不可编辑（contenteditable=false）`, st.isEditable === false && !/INPUT|TEXTAREA/.test(st.tag), `ce=${st.ce} editable=${st.isEditable}`);
    check(`${label}：调试钩子/全局作者常量只读不可改`, st.debugAuthor === AUTHOR && st.globalAuthor === AUTHOR && st.dbgW === false && st.dbgC === false && st.glW === false && st.glC === false && st.debugAuthorAfter === AUTHOR && st.globalAuthorAfter === AUTHOR, JSON.stringify({ a: st.debugAuthor, dbgW: st.dbgW, g: st.globalAuthor, after: [st.debugAuthorAfter, st.globalAuthorAfter] }));
    check(`${label}：运行时篡改 DOM 署名 / contenteditable 后被还原`, restored.text === '作者：' + AUTHOR && restored.b === 1 && restored.ce === 'false' && restored.ceProp === false && restored.da === AUTHOR, JSON.stringify(restored));
    check(`${label}：篡改 document.title 后被还原`, restored.title === baseTitle + ' · 作者 ' + AUTHOR, restored.title);

    // 改种子/INT/开关音效后署名不变
    await p.fill('#seedInput', '123563');
    await p.press('#seedInput', 'Enter');
    await waitPlay(p); await p.waitForTimeout(200);
    const after = await p.evaluate(() => ({ text: document.getElementById('authorCredit').textContent, title: document.title, meta: document.querySelector('meta[name="author"]').content, author: window.__aetherDebug.author }));
    check(`${label}：换种子重开后署名与标题保持一致`, after.text === '作者：' + AUTHOR && after.title === baseTitle + ' · 作者 ' + AUTHOR && after.meta === AUTHOR && after.author === AUTHOR, JSON.stringify(after));
    check(`${label}：全程无 JS 报错`, errs.length === 0, errs.join(';'));

    await p.screenshot({ path: __shot(shotName), fullPage: mobile });
    await ctx.close();
  }
  console.log(fails === 0 ? '\nAUTHOR CHECK PASS' : '\nAUTHOR CHECK FAIL: ' + fails);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
