const __path = require('path');
const __ROOT_DIR = __path.join(__dirname, '..');
const __GAME_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'index.html')).href;
const __MOBILE_URL = require('url').pathToFileURL(__path.join(__ROOT_DIR, 'mobile.html')).href;
const __shot = p => __path.join(__dirname, p);
/* QA: end-to-end checks for the AETHER-SYS hacking game (playwright-core + local Chrome) */
const { chromium } = require('playwright-core');

const CHROME = (process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const URL = __GAME_URL + '';

const results = [];
function check(name, cond, detail) {
  results.push({ name, ok: !!cond, detail: detail === undefined ? '' : String(detail) });
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  [' + detail + ']' : ''));
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

  const waitPlay = async (round, timeout = 5000) => {
    await page.waitForFunction((r) => {
      const S = window.__aetherDebug && window.__aetherDebug.state();
      if (!S || S.phase !== 'play') return false;
      if (r != null && parseInt(document.getElementById('statRound').textContent, 10) !== r) return false;
      return true;
    }, round == null ? null : round, { timeout });
  };

  await page.goto(URL + '?seed=123&mute=1');
  // 开机自检动画：先 boot 再 play
  await page.waitForFunction(() => window.__aetherDebug && window.__aetherDebug.state(), null, { timeout: 3000 });
  const bootPhase = await page.evaluate(() => window.__aetherDebug.state().phase);
  check('进入终端先经过开机自检阶段 (phase=boot)', bootPhase === 'boot', bootPhase);
  await waitPlay(1);

  /* ---------- helpers injected in page ---------- */
  await page.evaluate(() => {
    const OPEN = '([{<', CLOSE = ')]}>', ROWS = 17, COLS = 2, W = 12;
    const ci = (c, r, x) => (c * ROWS + r) * W + x;
    window.__qa = {
      state: () => window.__aetherDebug.state(),
      validPairs() {
        const S = window.__aetherDebug.state(), out = [];
        for (let col = 0; col < COLS; col++) for (let row = 0; row < ROWS; row++) for (let x = 0; x < W; x++) {
          const l = ci(col, row, x), oi = OPEN.indexOf(S.cells[l].ch);
          if (oi < 0) continue;
          for (let j = x + 1; j < W; j++) {
            const r = ci(col, row, j);
            if (S.cells[r].ch === CLOSE[oi]) {
              let letters = false;
              for (let k = l + 1; k < r; k++) if (S.cellWord[k] >= 0) letters = true;
              if (!letters) out.push({ l, r, seg: S.cells.slice(l, r + 1).map(c => c.ch).join('') });
              break;
            }
          }
        }
        return out;
      },
      invalidPairs() {
        const S = window.__aetherDebug.state(), out = [];
        for (let col = 0; col < COLS; col++) for (let row = 0; row < ROWS; row++) for (let x = 0; x < W; x++) {
          const l = ci(col, row, x), oi = OPEN.indexOf(S.cells[l].ch);
          if (oi < 0) continue;
          for (let j = x + 1; j < W; j++) {
            const r = ci(col, row, j);
            if (S.cells[r].ch === CLOSE[oi]) {
              let letters = false;
              for (let k = l + 1; k < r; k++) if (S.cellWord[k] >= 0) letters = true;
              if (letters) out.push({ l, r });
              break;
            }
          }
        }
        return out;
      },
      junkCell() {
        const S = window.__aetherDebug.state();
        for (let i = 0; i < S.cells.length; i++) {
          const ch = S.cells[i].ch;
          if (S.cellWord[i] < 0 && '!@#$%^&*-_+=?|;:,.\\/\'"'.indexOf(ch) >= 0) return i;
        }
        return -1;
      },
      logBottomDelta() {
        const lines = [...document.querySelectorAll('#log .logline')];
        const prompt = lines[lines.length - 1];
        const glines = [...document.querySelectorAll('#grid .gline')];
        return Math.abs(prompt.getBoundingClientRect().bottom - glines[glines.length - 1].getBoundingClientRect().bottom);
      }
    };
  });

  /* ---------- 1. board structure ---------- */
  const s1 = await page.evaluate(() => {
    const S = window.__qa.state();
    const cells = document.querySelectorAll('#grid .cell').length;
    const lines = document.querySelectorAll('#grid .gline').length;
    const cellsPerLine = document.querySelectorAll('#grid .gline')[0].querySelectorAll('.cell').length;
    const addrs = [...document.querySelectorAll('#grid .addr')].map(e => e.textContent);
    const addrLeft = addrs.filter((_, i) => i % 2 === 0), addrRight = addrs.filter((_, i) => i % 2 === 1);
    const cellByI = []; document.querySelectorAll('#grid .cell').forEach(e => { cellByI[+e.dataset.i] = e.textContent; });
    const curIdx = (() => { const g = S.cursor.g; return (((g < 12 ? 0 : 1) * 17) + S.cursor.row) * 12 + (g % 12); })();
    return {
      seed: S.seed, tier: S.tier.id, len: S.len, wordCount: S.wordCount, words: S.words.length,
      attempts: S.attempts, phase: S.phase, cells, lines, cellsPerLine, addrCount: addrs.length,
      addr0: addrLeft[0], addr17: addrRight[0], addr33: addrRight[16],
      stepOk: addrLeft.every((a, i) => i === 0 || parseInt(a, 16) - parseInt(addrLeft[i - 1], 16) === 12) && addrRight.every((a, i) => i === 0 || parseInt(a, 16) - parseInt(addrRight[i - 1], 16) === 12),
      pairs: window.__qa.validPairs().length,
      solutionInWords: S.words.some(w => w.isSolution && w.w === S.solution),
      allSameLen: S.words.every(w => w.w.length === S.len),
      uniqueWords: new Set(S.words.map(w => w.w)).size === S.words.length,
      distinctRows: new Set(S.words.map(w => w.col * 17 + w.row)).size === S.words.length,
      domWordsMatch: S.words.every(w => w.cells.every((idx, i) => cellByI[idx] === w.w[i])),
      hlCount: document.querySelectorAll('#grid .cell.hl').length,
      cursorOnJunk: S.cellWord[curIdx] < 0,
      attText: document.getElementById('attLine').textContent,
      sq: document.querySelectorAll('#attLine .sq').length,
      hdrTitle: document.getElementById('hdrTitle').textContent,
      hdrSub: document.getElementById('hdrSub').textContent,
      logBottom: window.__qa.logBottomDelta(),
    };
  });
  console.log('round1:', JSON.stringify(s1));
  check('17 行 × 24 列 = 408 格', s1.cells === 408 && s1.lines === 17 && s1.cellsPerLine === 24, `${s1.cells}/${s1.lines}/${s1.cellsPerLine}`);
  check('地址 34 个，步进 0xC 连续', s1.addrCount === 34 && s1.stepOk && parseInt(s1.addr17, 16) - parseInt(s1.addr0, 16) === 17 * 12 && parseInt(s1.addr33, 16) - parseInt(s1.addr0, 16) === 33 * 12, `${s1.addr0} ${s1.addr17} ${s1.addr33}`);
  check('首局 novice，词长 4-5，词数 11（默认 INT 4）', s1.tier === 'novice' && s1.len >= 4 && s1.len <= 5 && s1.wordCount === 11, `${s1.tier} len=${s1.len} n=${s1.wordCount}`);
  check('所有候选词等长/不重复/各占一行', s1.allSameLen && s1.uniqueWords && s1.distinctRows && s1.words === s1.wordCount);
  check('正确答案在候选词中，DOM 与状态一致', s1.solutionInWords && s1.domWordsMatch);
  check('有效括号对 >= 3', s1.pairs >= 3, s1.pairs);
  check('开机后标题/提示完整（打字机结束）', s1.hdrTitle === 'AETHER INDUSTRIES (TM) TERMINAL PROTOCOL' && s1.hdrSub === 'ENTER PASSWORD NOW');
  check('初始答案 4 次尝试 + 4 方块', s1.attempts === 4 && s1.sq === 4 && /^4 ATTEMPT\(S\) LEFT:/.test(s1.attText), s1.attText);
  check('初始光标停在乱码格（只高亮 1 格，不预选单词）', s1.hlCount === 1 && s1.cursorOnJunk, `hl=${s1.hlCount}`);
  check('日志区贴底（> 提示符在最后一行）', s1.logBottom < 1.5, `Δ=${s1.logBottom.toFixed(2)}px`);

  /* ---------- 1b. 点击普通乱码：静默无惩罚 ---------- */
  const junkIdx = await page.evaluate(() => window.__qa.junkCell());
  await page.click(`#grid .cell[data-i="${junkIdx}"]`);
  await page.waitForTimeout(80);
  const afterJunk = await page.evaluate(() => { const S = window.__qa.state(); return { log: S.log.length, attempts: S.attempts, phase: S.phase }; });
  check('点击普通乱码不扣次数、不写日志', afterJunk.log === 0 && afterJunk.attempts === 4 && afterJunk.phase === 'play', JSON.stringify(afterJunk));

  /* ---------- 2. wrong word click ---------- */
  const wrong = await page.evaluate(() => {
    const S = window.__qa.state();
    const w = S.words.find(w => !w.isSolution);
    return { idx: w.cells[0], word: w.w, expected: [...w.w].filter((c, i) => c === S.solution[i]).length, len: S.len };
  });
  await page.click(`#grid .cell[data-i="${wrong.idx}"]`);
  await page.waitForTimeout(120);
  const afterWrong = await page.evaluate(() => {
    const S = window.__qa.state();
    return { attempts: S.attempts, log: S.log.slice(), sq: document.querySelectorAll('#attLine .sq').length,
             att: document.getElementById('attLine').textContent,
             logDom: [...document.querySelectorAll('#log .logline')].map(e => e.textContent),
             logBottom: window.__qa.logBottomDelta() };
  });
  console.log('afterWrong:', JSON.stringify(afterWrong));
  check('猜错：尝试次数 4→3', afterWrong.attempts === 3 && afterWrong.sq === 3);
  check('猜错日志 >WORD / >Entry denied. / >x/y correct.', afterWrong.log[0] === '>' + wrong.word && afterWrong.log[1] === '>Entry denied.' && afterWrong.log[2] === `>${wrong.expected}/${wrong.len} correct.`, afterWrong.log.join(' | '));
  check('日志渲染到 DOM（含 > 提示符）且保持贴底', afterWrong.logDom.length === 4 && afterWrong.logDom[3].startsWith('>') && afterWrong.logBottom < 1.5, `${afterWrong.logDom.join(' / ')}  Δ=${afterWrong.logBottom.toFixed(2)}px`);
  await page.screenshot({ path: __shot('shot_after_wrong.png') });

  /* ---------- 3. bracket: valid / invalid ---------- */
  const pairs = await page.evaluate(() => window.__qa.validPairs());
  const beforeB = await page.evaluate(() => { const S = window.__qa.state(); return { duds: S.words.filter(w => !w.isSolution && !w.removed).length, attempts: S.attempts, logLen: S.log.length }; });
  await page.click(`#grid .cell[data-i="${pairs[0].l}"]`);
  await page.waitForTimeout(120);
  const afterB = await page.evaluate((p) => {
    const S = window.__qa.state();
    let segDomDots = true;
    for (let i = p.l; i <= p.r; i++) if (document.querySelector(`#grid .cell[data-i="${i}"]`).textContent !== '.') segDomDots = false;
    return {
      attempts: S.attempts, duds: S.words.filter(w => !w.isSolution && !w.removed).length,
      segDots: S.cells.slice(p.l, p.r + 1).every(c => c.ch === '.'),
      segDomDots,
      log: S.log.slice(-4),
      removedDots: S.words.filter(w => w.removed).every(w => w.cells.every(i => S.cells[i].ch === '.' && document.querySelector(`#grid .cell[data-i="${i}"]`).textContent === '.')),
      removedCount: S.words.filter(w => w.removed).length,
    };
  }, pairs[0]);
  console.log('afterBracket:', JSON.stringify(afterB));
  const bLog = afterB.log;
  const gotDud = bLog.some(l => l === '>Dud removed.');
  const gotRep = bLog.some(l => l === '>Allowance replenished.');
  check('括号技能生效：区间变点 + 提示语', afterB.segDots && afterB.segDomDots && (gotDud || gotRep), bLog.join(' | '));
  check('括号技能结果一致：Dud 移除 or 恢复尝试', (gotDud && afterB.duds === beforeB.duds - 1 && afterB.attempts === beforeB.attempts && afterB.removedCount === 1 && afterB.removedDots) || (gotRep && afterB.attempts === 4 && afterB.duds === beforeB.duds));
  check('括号回显 >...', bLog.some(l => l === '>' + pairs[0].seg), pairs[0].seg);

  const invalids = await page.evaluate(() => window.__qa.invalidPairs());
  if (invalids.length) {
    const b4 = await page.evaluate(() => { const S = window.__qa.state(); return { logLen: S.log.length, attempts: S.attempts }; });
    await page.click(`#grid .cell[data-i="${invalids[0].l}"]`);
    await page.waitForTimeout(100);
    const a4 = await page.evaluate(() => { const S = window.__qa.state(); return { logLen: S.log.length, attempts: S.attempts }; });
    check('含完整单词的括号对无效（不扣次数、不产生日志）', a4.logLen === b4.logLen && a4.attempts === b4.attempts, `${invalids.length} invalid pairs on board`);
  } else { console.log('SKIP invalid bracket (none on this seed)'); }

  /* ---------- 4. keyboard cursor ---------- */
  const cur0 = await page.evaluate(() => ({ ...window.__qa.state().cursor }));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const cur1 = await page.evaluate(() => ({ ...window.__qa.state().cursor }));
  check('方向键移动光标', cur1.g === Math.min(23, cur0.g + 1) && cur1.row === Math.min(16, cur0.row + 1), JSON.stringify([cur0, cur1]));
  await page.keyboard.press('a'); await page.keyboard.press('w');
  const cur2 = await page.evaluate(() => ({ ...window.__qa.state().cursor }));
  check('WASD 移动光标', cur2.g === cur0.g && cur2.row === cur0.row, JSON.stringify(cur2));

  /* ---------- 5. win flow + Enter skip ---------- */
  const sol = await page.evaluate(() => { const S = window.__qa.state(); const w = S.words.find(w => w.isSolution); return { idx: w.cells[0], w: w.w }; });
  await page.click(`#grid .cell[data-i="${sol.idx}"]`);
  await page.waitForTimeout(250);
  const won = await page.evaluate(() => {
    const S = window.__qa.state();
    return { phase: S.phase, stats: window.__aetherDebug.stats(), log: S.log.slice(-5),
             overlay: document.getElementById('overlay').classList.contains('show'),
             big: document.getElementById('ovBig').textContent,
             sub: document.getElementById('ovSub').textContent };
  });
  console.log('won:', JSON.stringify(won));
  check('猜中：phase=won，日志四行', won.phase === 'won' && won.log.join('|') === [`>${sol.w}`, '>Exact match!', '>Please wait', '>while system', '>is accessed.'].join('|'), won.log.join(' | '));
  check('ACCESS GRANTED 提示层显示', won.overlay && won.big === 'ACCESS GRANTED' && won.sub.includes('Enter'), won.big);
  check('统计 已破解=1 已锁定=0', won.stats.won === 1 && won.stats.lost === 0);
  await page.screenshot({ path: __shot('shot_win.png') });

  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await waitPlay(2, 4000);
  const r2 = await page.evaluate(() => {
    const S = window.__qa.state();
    return { round: document.getElementById('statRound').textContent, seed: S.seed, solution: S.solution, tier: S.tier.id,
             words: S.words.map(w => w.w), attempts: S.attempts, phase: S.phase,
             overlay: document.getElementById('overlay').classList.contains('show'),
             logLen: S.log.length, pairs: window.__qa.validPairs().length,
             hdrTitle: document.getElementById('hdrTitle').textContent };
  });
  check('Enter 跳过：进入第 2 台终端，全新题目', r2.round === '2' && r2.seed !== s1.seed && r2.phase === 'play' && !r2.overlay && r2.attempts === 4 && r2.logLen === 0 && r2.pairs >= 3 && r2.hdrTitle === 'AETHER INDUSTRIES (TM) TERMINAL PROTOCOL', `seed ${s1.seed} -> ${r2.seed}, sol ${r2.solution}`);
  check('第 2 台仍为 novice（递进规则）', r2.tier === 'novice');

  /* ---------- 6. lockout flow (4 wrong guesses) ---------- */
  const wrongs2 = await page.evaluate(() => window.__qa.state().words.filter(w => !w.isSolution).slice(0, 4).map(w => ({ idx: w.cells[0], w: w.w })));
  for (let i = 0; i < 4; i++) {
    await page.click(`#grid .cell[data-i="${wrongs2[i].idx}"]`);
    await page.waitForTimeout(90);
    const st = await page.evaluate(() => ({ phase: window.__qa.state().phase, attempts: window.__qa.state().attempts }));
    if (i < 3) check(`猜错第 ${i + 1} 次：attempts=${3 - i}`, st.phase === 'play' && st.attempts === 3 - i, JSON.stringify(st));
    else check('第 4 次猜错：进入锁定', st.phase === 'locked' && st.attempts === 0, JSON.stringify(st));
  }
  const locked = await page.evaluate(() => {
    const S = window.__qa.state();
    return { phase: S.phase, big: document.getElementById('ovBig').textContent, sub: document.getElementById('ovSub').textContent,
             overlay: document.getElementById('overlay').classList.contains('show'), bad: document.getElementById('ovBig').classList.contains('bad'),
             solution: S.solution,
             lastLog: S.log.slice(-4), stats: window.__aetherDebug.stats(),
             sq: document.querySelectorAll('#attLine .sq').length, att: document.getElementById('attLine').textContent };
  });
  console.log('locked:', JSON.stringify(locked));
  check('锁定层 TERMINAL LOCKED + 公布密码 + 倒计时', locked.phase === 'locked' && locked.overlay && locked.big === 'TERMINAL LOCKED' && locked.bad
        && locked.sub.includes('PLEASE STAND BY') && locked.sub.includes('密码是 ' + locked.solution + ' ·') && /10 秒后重新接入/.test(locked.sub), locked.sub);
  check('锁定日志 >Terminal locked. 且尝试方块清空', locked.lastLog[locked.lastLog.length - 1] === '>Terminal locked.' && locked.sq === 0, locked.lastLog.join(' | '));
  check('锁定统计 lost=1', locked.stats.lost === 1 && locked.stats.won === 1);
  await page.screenshot({ path: __shot('shot_locked.png') });

  // 锁定期间点电源键不得跳过倒计时
  await page.click('#powerBtn', { force: true });
  await page.waitForTimeout(150);
  const lockAfterPower = await page.evaluate(() => ({ phase: window.__aetherDebug.state().phase, poweredOff: document.body.classList.contains('power-off') }));
  check('锁定倒计时期间电源键无效（不能断电跳过）', lockAfterPower.phase === 'locked' && !lockAfterPower.poweredOff, JSON.stringify(lockAfterPower));

  const tLockDone = Date.now();
  await waitPlay(3, 13000);
  const waited = Date.now() - tLockDone;
  const r3 = await page.evaluate(() => { const S = window.__qa.state(); return { round: document.getElementById('statRound').textContent, tier: S.tier.id, attempts: S.attempts, seed: S.seed }; });
  check('锁定 10 秒后自动接入第 3 台（advanced）', waited >= 7000 && waited <= 11500 && r3.round === '3' && r3.tier === 'advanced' && r3.attempts === 4, `waited ${waited}ms (after tests) tier=${r3.tier}`);

  /* ---------- 7. infinite rounds + difficulty schedule ---------- */
  const schedule = { 1: s1.tier, 2: r2.tier, 3: r3.tier };
  const sigs = new Set();
  sigs.add('r1|' + s1.seed);
  sigs.add('r2|' + r2.seed + '|' + r2.solution + '|' + r2.words.join(','));
  let seqOk = true, rangesOk = true, pairsOk = true, sameLenOk = true;
  const RANGE = { novice: [4, 5], advanced: [6, 8], expert: [9, 10], master: [11, 12] }; // 词长区间；词数由默认 INT 4 → 11 决定
  let guardLoop = 0;
  while (guardLoop++ < 60) {
    const cur = await page.evaluate(() => {
      const S = window.__aetherDebug.state();
      const w = S.words.find(w => w.isSolution);
      return { round: parseInt(document.getElementById('statRound').textContent, 10), tier: S.tier.id, len: S.len, count: S.wordCount,
               words: S.words.map(w => w.w), seed: S.seed, solution: S.solution, idx: w.cells[0], pairs: window.__qa.validPairs().length, phase: S.phase };
    });
    if (cur.round > 30) break;
    schedule[cur.round] = cur.tier;
    if (cur.round <= 8) {
      const expectedTier = ['novice', 'advanced', 'expert', 'master'][Math.floor((cur.round - 1) / 2)];
      if (cur.tier !== expectedTier) seqOk = false;
    }
    const rg = RANGE[cur.tier];
    if (!(cur.len >= rg[0] && cur.len <= rg[1] && cur.count === 11)) rangesOk = false;
    if (cur.pairs < 3) pairsOk = false;
    if (!cur.words.every(w => w.length === cur.len) || new Set(cur.words).size !== cur.words.length) sameLenOk = false;
    sigs.add(cur.seed + '|' + cur.solution + '|' + cur.words.join(','));
    await page.click(`#grid .cell[data-i="${cur.idx}"]`);
    await page.waitForTimeout(470);
    const phaseNow = await page.evaluate(() => window.__aetherDebug.state().phase);
    if (phaseNow !== 'won') { console.log('  !! round', cur.round, 'did not win, phase=', phaseNow); seqOk = false; break; }
    await page.keyboard.press('Enter');
    try { await waitPlay(cur.round + 1, 4000); }
    catch (e) { console.log('  !! round', cur.round, 'did not boot next'); seqOk = false; break; }
  }
  const finalRound = await page.evaluate(() => document.getElementById('statRound').textContent);
  console.log('schedule 1..8:', [1, 2, 3, 4, 5, 6, 7, 8].map(n => schedule[n]).join(', '));
  check('前 8 台难度递进 novice×2 → advanced×2 → expert×2 → master×2', seqOk && [1, 2, 3, 4, 5, 6, 7, 8].map(n => schedule[n]).join(',') === 'novice,novice,advanced,advanced,expert,expert,master,master', [1, 2, 3, 4, 5, 6, 7, 8].map(n => schedule[n]).join(','));
  check('每局词长在对应档区间内、词数=11（默认 INT 4）', rangesOk);
  check('每局都有 >=3 个有效括号对', pairsOk);
  check('每局候选词等长且不重复', sameLenOk);
  check('30 局题目全部不同（随机种子+答案+词表）', sigs.size === 30, sigs.size);
  check('已完成 30 次通关并进入第 31 台', finalRound === '31', finalRound);
  const finalStats = await page.evaluate(() => window.__aetherDebug.stats());
  check('统计：30 台终端 = 已破解 29 + 已锁定 1', finalStats.won === 29 && finalStats.lost === 1, JSON.stringify(finalStats));

  /* ---------- 7b. 电源键：关机 / 再开机 = 新终端 ---------- */
  await page.click('#powerBtn');
  await page.waitForTimeout(150);
  const off = await page.evaluate(() => ({
    phase: window.__aetherDebug.state().phase, body: document.body.classList.contains('power-off'),
    screen: document.getElementById('screen').classList.contains('off'),
    crtOpacity: getComputedStyle(document.getElementById('crt')).opacity,
    round: document.getElementById('statRound').textContent
  }));
  console.log('power off:', JSON.stringify(off));
  check('按 POWER：关机（屏幕熄灭，phase=off）', off.phase === 'off' && off.body && off.screen && off.crtOpacity === '0' && off.round === '31', JSON.stringify(off));
  await page.screenshot({ path: __shot('shot_off.png') });
  await page.keyboard.press('x');
  await waitPlay(32, 4000);
  const on31 = await page.evaluate(() => ({ round: document.getElementById('statRound').textContent, phase: window.__aetherDebug.state().phase,
    screenOff: document.getElementById('screen').classList.contains('off'), body: document.body.classList.contains('power-off'),
    attempts: window.__aetherDebug.state().attempts, sq: document.querySelectorAll('#attLine .sq').length,
    hdr: document.getElementById('hdrTitle').textContent }));
  check('关机后按任意键开机：进入第 32 台新终端', on31.round === '32' && on31.phase === 'play' && !on31.screenOff && !on31.body && on31.attempts === 4 && on31.sq === 4 && on31.hdr === 'AETHER INDUSTRIES (TM) TERMINAL PROTOCOL', JSON.stringify(on31));
  await page.click('#powerBtn');
  await page.waitForTimeout(120);
  await page.click('#screen');
  await waitPlay(33, 4000);
  const on32 = await page.evaluate(() => ({ round: document.getElementById('statRound').textContent, phase: window.__aetherDebug.state().phase }));
  check('关机后点屏幕开机：进入第 33 台', on32.round === '33' && on32.phase === 'play', JSON.stringify(on32));

  /* ---------- 8. 响应式截图 ---------- */
  for (const [w, h, name] of [[1280, 720, 'shot_1280.png'], [1920, 1080, 'shot_1920.png'], [1024, 768, 'shot_1024.png']]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    const box = await page.evaluate(() => {
      const u = document.getElementById('unit').getBoundingClientRect();
      return { l: Math.round(u.left), t: Math.round(u.top), r: Math.round(u.right), b: Math.round(u.bottom), vw: innerWidth, vh: innerHeight };
    });
    const inside = box.l >= -2 && box.t >= -2 && box.r <= box.vw + 2 && box.b <= box.vh + 2;
    check(`视口 ${w}x${h} 内容完整可见`, inside, JSON.stringify(box));
    await page.screenshot({ path: __shot(name) });
  }

  check('无 JS 报错', errors.length === 0, errors.join(' ; '));
  const fails = results.filter(r => !r.ok);
  console.log('\n===== SUMMARY: ' + (results.length - fails.length) + '/' + results.length + ' passed =====');
  fails.forEach(f => console.log('FAILED: ' + f.name + ' ' + f.detail));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
