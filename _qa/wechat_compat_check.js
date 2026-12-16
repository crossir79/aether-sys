const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* 微信/旧内核兼容验收：index.html（旧 WebView 模拟 / 存储受限 / 禁止 JS / 微信 UA / gap 兜底） */
const { chromium } = require('playwright-core');
const BASE = __GAME_URL + '';
const WX_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 XWEB/1160065 MMWEBSDK/20231202 MicroMessenger/8.0.47.2560(0x28002F35) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64';
const WX_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.47(0x18002f2c) NetType/WIFI Language/zh_CN';
let fails = 0;
function check(name, cond, detail) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  [' + detail + ']' : '')); if (!cond) fails++; }
const waitPlay = (p) => p.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state() && window.__aetherDebug.state().phase === 'play', null, { timeout: 8000 });

(async () => {
  const browser = await chromium.launch({ executablePath: (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'), headless: true });

  /* ---------- 1) 旧内核模拟：无 replaceChildren / PointerEvent / URLSearchParams + 微信 Android UA ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: WX_UA });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => {
      try { delete Element.prototype.replaceChildren; delete Document.prototype.replaceChildren; delete DocumentFragment.prototype.replaceChildren; } catch (e) {}
      try { delete window.PointerEvent; } catch (e) {}
      try { delete window.URLSearchParams; } catch (e) {}
    });
    await p.goto(BASE + '?seed=dfasdf&int=5&mute=1');
    await waitPlay(p);
    await p.waitForTimeout(200);
    const boot = await p.evaluate(() => ({
      hasReplace: typeof Element.prototype.replaceChildren,
      hasPointer: typeof window.PointerEvent,
      hasUSP: typeof window.URLSearchParams,
      rows: document.querySelectorAll('#grid .gline').length, cells: document.querySelectorAll('#grid .cell').length,
      addr: [...document.querySelectorAll('#grid .addr')].filter(e => getComputedStyle(e).display !== 'none').length,
      int: window.__aetherDebug.int(), count: window.__aetherDebug.state().wordCount,
      fontInline: document.getElementById('screen').style.fontSize, font: parseFloat(getComputedStyle(document.getElementById('screen')).fontSize),
      overflowX: document.documentElement.scrollWidth > innerWidth,
      fatalHidden: document.getElementById('fatalTip').hidden,
      scoreBar: document.getElementById('scoreBar').getBoundingClientRect().width,
    }));
    console.log('old-kernel boot:', JSON.stringify(boot));
    check('旧内核模拟（无 replaceChildren/PointerEvent/URLSearchParams）：正常开机、17 行 408 格 17 地址', errs.length === 0 && boot.rows === 17 && boot.cells === 408 && boot.addr === 17 && boot.fatalHidden, errs.join(';'));
    check('旧内核：URL 参数兜底解析生效（?int=5 → 12 词）+ JS 计算字号 + 无溢出', boot.hasUSP === 'undefined' && boot.int === 5 && boot.count === 12 && boot.fontInline !== '' && Math.abs(boot.font - 16.48) < 0.2 && !boot.overflowX, `int=${boot.int} count=${boot.count} font=${boot.font} inline=${boot.fontInline}`);

    // 触摸猜错 + 猜中 + 跳过
    const tappable = async (expr) => {
      const r = await p.evaluate((expr) => {
        const S = window.__aetherDebug.state(); const w = S.words.find(new Function('w', 'S', 'return ' + expr));
        const el = document.querySelector(`#grid .cell[data-i="${w.cells[0]}"]`); el.scrollIntoView({ block: 'center' });
        const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, word: w.w };
      }, expr);
      await p.touchscreen.tap(r.x, r.y); return r;
    };
    const w1 = await tappable('!w.isSolution');
    const a1 = await p.evaluate(() => ({ attempts: window.__aetherDebug.state().attempts, log: window.__aetherDebug.state().log.slice(-2), erred: !document.getElementById('fatalTip').hidden }));
    check('旧内核：触屏点错词仍正常扣次数并给出 correct 反馈', a1.attempts === 3 && a1.log.some(l => /Entry denied/.test(l)) && !a1.erred, `${w1.word} ${JSON.stringify(a1)}`);
    // tap + button
    const pb = await p.locator('#intPlus').boundingBox();
    await p.touchscreen.tap(pb.x + pb.width / 2, pb.y + pb.height / 2);
    await waitPlay(p); await p.waitForTimeout(150);
    const intAfter = await p.evaluate(() => window.__aetherDebug.int());
    check('旧内核：触屏点 + 仍可调智力（5→6）并重开', intAfter === 6, 'int=' + intAfter);
    // set back int 4 via clicking block 4
    const b4 = await p.locator('.intblk').nth(3).boundingBox();
    await p.touchscreen.tap(b4.x + b4.width / 2, b4.y + b4.height / 2);
    await waitPlay(p); await p.waitForTimeout(120);
    await tappable('w.isSolution');
    await p.waitForTimeout(250);
    const won = await p.evaluate(() => ({ phase: window.__aetherDebug.state().phase, big: document.getElementById('ovBig').textContent, sub: document.getElementById('ovSub').textContent, show: document.getElementById('overlay').classList.contains('show') }));
    check('旧内核：点中答案 → ACCESS GRANTED 结算层正常', won.phase === 'won' && won.big === 'ACCESS GRANTED' && won.show && won.sub.includes('得分') === false && won.sub.includes('+') && won.sub.includes('Enter'), won.sub);
    await p.waitForTimeout(500);
    const ov = await p.locator('#ovBig').boundingBox();
    await p.touchscreen.tap(ov.x + ov.width / 2, ov.y + ov.height / 2);
    await waitPlay(p); await p.waitForTimeout(120);
    const r2 = await p.evaluate(() => document.getElementById('statRound').textContent);
    check('旧内核：触屏点结算层跳到第 2 台', r2 === '2', r2);
    check('旧内核：全程无 JS 报错', errs.length === 0, errs.join(';'));
    await ctx.close();
  }

  /* ---------- 2) 微信文件上下文：localStorage / history.replaceState 抛错也能玩 ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: WX_UA });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => {
      const boom = function () { throw new Error('blocked in file:// webview'); };
      try { Storage.prototype.getItem = boom; Storage.prototype.setItem = boom; Storage.prototype.removeItem = boom; } catch (e) {}
      try { History.prototype.replaceState = boom; } catch (e) {}
    });
    await p.goto(BASE + '?seed=dfasdf&mute=1');
    await waitPlay(p);
    await p.waitForTimeout(150);
    const tapSol = async () => {
      const r = await p.evaluate(() => { const S = window.__aetherDebug.state(); const w = S.words.find(x => x.isSolution); const el = document.querySelector(`#grid .cell[data-i="${w.cells[0]}"]`); el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
      await p.touchscreen.tap(r.x, r.y);
    };
    await tapSol(); await p.waitForTimeout(240);
    const rec = await p.evaluate(() => ({ phase: window.__aetherDebug.state().phase, rec: window.__aetherDebug.record(), scoreTxt: document.getElementById('statScore').textContent }));
    // 每日挑战按钮（内部调 history.replaceState 抛错）不应中断
    await p.waitForTimeout(450);
    const ov = await p.locator('#ovBig').boundingBox();
    await p.touchscreen.tap(ov.x + ov.width / 2, ov.y + ov.height / 2);
    await waitPlay(p);
    await p.locator('#btnDaily').scrollIntoViewIfNeeded();
    const db = await p.locator('#btnDaily').boundingBox();
    await p.touchscreen.tap(db.x + db.width / 2, db.y + db.height / 2);
    await waitPlay(p); await p.waitForTimeout(150);
    const daily = await p.evaluate(() => ({ seed: window.__aetherDebug.state().seed, on: document.getElementById('btnDaily').classList.contains('on'), input: document.getElementById('seedInput').value, fatal: !document.getElementById('fatalTip').hidden }));
    check('存储/历史 API 被禁：通关计分照常、记录仅在本次会话生效', rec.phase === 'won' && rec.rec.score === 300 && rec.scoreTxt === '300' && rec.rec.storage === null && Math.abs(rec.rec.best.score - 300) < 1e-9, JSON.stringify({ score: rec.rec.score, best: rec.rec.best, storage: rec.rec.storage }));
    check('存储/历史 API 被禁：每日挑战按钮仍能切到 daily 种子并开始', daily.on && /^daily-\d{4}-\d{2}-\d{2}$/.test(daily.input) && !daily.fatal && errs.length === 0, JSON.stringify(daily) + ' errs=' + errs.join(';'));
    await ctx.close();
  }

  /* ---------- 3) JavaScript 被完全禁用（微信文件预览）时给出提示，而不是只留空壳 ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false, userAgent: WX_IOS });
    const p = await ctx.newPage();
    await p.goto(BASE + '?seed=dfasdf');
    await p.waitForTimeout(300);
    const nr = await p.evaluate(() => null).catch(() => null);
    const tip = await p.locator('noscript').textContent().catch(() => '');
    const txt = await p.locator('body').innerText();
    await p.screenshot({ path: __shot('shot_mobile_nojs.png') });
    check('禁止 JS 时显示 noscript 提示（含“在浏览器打开”建议）', /没有运行 JavaScript/.test(txt) && /在浏览器打开/.test(txt), txt.slice(0, 80).replace(/\n/g, ' '));
    await ctx.close();
  }

  /* ---------- 4) 微信 UA（Android XWeb / iOS WKWebView）正常打开 ---------- */
  for (const [label, ua] of [['微信 Android XWeb UA', WX_UA], ['微信 iOS WKWebView UA', WX_IOS]]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: ua });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '?seed=dfasdf&mute=1');
    await waitPlay(p); await p.waitForTimeout(200);
    const info = await p.evaluate(() => ({
      cells: document.querySelectorAll('#grid .cell').length, font: parseFloat(getComputedStyle(document.getElementById('screen')).fontSize),
      inlineFont: document.getElementById('screen').style.fontSize, overflowX: document.documentElement.scrollWidth > innerWidth,
      fatal: !document.getElementById('fatalTip').hidden, scrollH: document.documentElement.scrollHeight, innerH: innerHeight,
      actMemo: typeof navigator.vibrate,
    }));
    check(`${label}：正常开机、408 格、字号自适应、无溢出、无报错`, errs.length === 0 && info.cells === 408 && info.inlineFont !== '' && info.font >= 13 && !info.overflowX && !info.fatal, JSON.stringify(info) + ' ' + errs.join(';'));
    await ctx.close();
  }

  /* ---------- 5) flex gap 兜底：强制 .nogap 时 margin 间距生效且不横向溢出 ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: WX_UA });
    const p = await ctx.newPage();
    await p.goto(BASE + '?seed=dfasdf&mute=1'); await waitPlay(p); await p.waitForTimeout(150);
    const g = await p.evaluate(() => {
      document.body.classList.add('nogap');
      const blks = [...document.querySelectorAll('.intblk')].map(e => e.getBoundingClientRect());
      const seps = Math.min(...blks.slice(1).map((b, i) => b.left - blks[i].right));
      const sb = document.getElementById('scoreBar'), row = document.querySelector('.hud-row');
      return { gapCss: getComputedStyle(document.getElementById('intBlocks')).gap, blkGap: +seps.toFixed(2), overflowX: document.documentElement.scrollWidth > innerWidth,
               sbOK: sb.scrollWidth <= sb.clientWidth + 1, rowOK: row.scrollWidth <= row.clientWidth + 1 };
    });
    console.log('nogap fallback:', JSON.stringify(g));
    check('flex gap 兜底：.nogap 下智力块有 3px 间距、记分条/工具行/页面不横向溢出', g.blkGap >= 2 && g.blkGap <= 5 && !g.overflowX && g.sbOK && g.rowOK, JSON.stringify(g));
    await p.screenshot({ path: __shot('shot_mobile_nogap.png'), fullPage: true });
    await ctx.close();
  }

  /* ---------- 6) 致命错误横幅 ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    await p.goto(BASE + '?seed=dfasdf&mute=1'); await waitPlay(p);
    const tip = await p.evaluate(() => {
      window.dispatchEvent(new ErrorEvent('error', { message: 'boom-test' }));
      const t = document.getElementById('fatalTip');
      return { hidden: t.hidden, text: t.textContent, top: Math.round(t.getBoundingClientRect().top) };
    });
    check('脚本报错时顶部显示致命错误说明（含打开建议）', !tip.hidden && /boom-test/.test(tip.text) && /浏览器打开/.test(tip.text) && tip.top >= 0, JSON.stringify(tip));
    await ctx.close();
  }

  console.log(fails === 0 ? '\nWECHAT COMPAT PASS' : '\nWECHAT COMPAT FAIL: ' + fails);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
