# AETHER-SYS（以太终端）· 复古终端密码破解

一个单文件、离线可玩的复古 CRT 终端密码破解小游戏：纯原创品牌与界面实现，**无限随机题目**，带智力难度、括号技巧、连胜计分、每日挑战与最高纪录；电脑和手机共用同一个入口自动切换排版。

![桌面版截图](docs/screenshot-desktop.jpg)

<img src="docs/screenshot-mobile.jpg" width="300" alt="手机版截图">

## 立即游玩

- 直接双击打开 `index.html`（或手机浏览器打开同一个文件）。
- 发布到 GitHub Pages 后，访问 `https://<你的用户名>.github.io/<仓库名>/` 即可。
- `index.html` 是唯一推荐入口（电脑/手机自动切换排版）；`mobile.html` 保留为**内容相同的自包含副本**，兼容旧链接以及在微信里直接打开本地文件（不依赖相对跳转，离线也能用）。

## 玩法规则

- 棋盘为 17 行 × 24 字符（左右两栏各 12 字符，共 408 格），每行带十六进制地址；从候选词中选出唯一正确的密码。
- 每局 **4 次**尝试机会。猜错时反馈 `x/y correct`：只统计“字母与位置都相同”的位数，字母在答案里但位置不对不计分。
- **括号技巧**：同一行内成对且同类型的括号（`( )`、`[ ]`、`{ }`、`< >`），且两者之间没有单词字母时有效；点击后整段变为 `.`，并随机：
  - 移除一个错误干扰词（`>Dud removed.`）；
  - 或把尝试次数补满回 4 次（`>Allowance replenished.`）。
- 4 次机会用尽 → `TERMINAL LOCKED` 锁定 10 秒，随后自动接入下一台终端。锁定会清零当前连胜，但累计得分保留。
- 猜中 → `ACCESS GRANTED`；按 `Enter`（或点击提示层）可跳过等待直接进入下一台。

## 难度：智力（INT 1–10）

终端档次决定密码词长：新手 4–5、高级 6–8、专家 9–10、大师 11–12 字母；前 8 台按新手→高级→专家→大师 每档 2 台递进，之后每台随机。

智力调节候选词数量，且**智力越高词越多、越难**（与“智力越高越简单”的传统设定相反，是本作的自定义难度旋钮）：

| INT | 1 | 2 | 3 | 4（默认） | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| 候选词数 | 6 | 8 | 9 | 11 | 12 | 14 | 15 | 17 | 18 | 20 |

出题带“可推理性”检查：每盘保证最优打法 4 次内一定能锁定答案，并按智力档控制“安全首猜”比例，因此题题有解，但高智力依然硬核。

## 计分、连胜与每日挑战

- 单局得分 = `100 + 剩余尝试次数 × 50 + 括号奖励（每次 25）`。
- 连续破解累积连胜，3 / 5 / 8 / 12 连胜分别解锁 `手热 / 火热 / 无敌 / 传说` 标签与升调音效。
- 最高连胜、最高分、最远台数保存在浏览器本机（`localStorage`，键 `aether_sys_hack_v1`）；刷新只清空本局状态与当前连胜/得分，历史最高保留。
- **每日挑战**：以当地日期 `daily-YYYY-MM-DD` 为种子，当天题序固定，记录“今日最佳”台数。
- **种子复现**：输入框填任意文本（如 `123563`），或打开 `index.html?seed=123563`，可完整复现同一系列题目；配合 `&int=8` 固定智力、`&tier=master` 固定档次、`&mute=1` 静音。

## 操作

- 鼠标：移到单词上高亮整词，点击即猜；移到有效括号上高亮整段，点击触发技巧。
- 键盘：方向键或 `W A S D` 移动光标，`Enter` / 空格确认；INT 滑块聚焦后支持 `← → Home End`。
- 触屏：直接点按单词 / 括号；智力方块条可左右拖动（松手才重建题目）；`−` / `+` 按钮为 44px 大按钮。
- 右下角 `POWER`：关机 / 按任意键重新接入新终端（锁定倒计时期间不可断电跳过）。

## 响应式排版

- 电脑视口：经典宽屏终端布局，整机等比缩放适配窗口。
- 手机视口（宽度 ≤ 760px，或高度 ≤ 520px 且宽度 ≤ 1000px 的横屏）：专用纵向流式排版，棋盘去掉右栏地址、两栏 12 字符并排，字号随宽度在 13–16.5px 间自适应，日志移到棋盘下方，页面可纵向滚动，适配刘海/底部安全区。
- 旧版浏览器/旧 WebView 做了兼容兜底（无 `replaceChildren` / `URLSearchParams` / CSS `clamp` / `inset` / flex `gap` / `PointerEvent` 均可正常运行）。

## 项目结构

```
index.html                 唯一入口（电脑 + 手机响应式，构建产物，可直接部署）
mobile.html                旧链接兼容副本（与 index.html 内容相同，自包含）
docs/                      README 截图
_src/template.html         页面模板（样式 + 逻辑）
_src/words_src.txt         纯英文词表（4–12 字母，4,406 个，每行一个）
_src/stm.woff2             Share Tech Mono 字体（SIL OFL 1.1）
_src/build.py              构建脚本（注入词库与内嵌字体，生成 index.html 与 mobile.html）
_qa/                       自动化测试（Playwright + 本机 Chrome）
LICENSE                    代码许可（MIT）
OFL-ShareTechMono.txt      字体许可（SIL Open Font License 1.1）
```

## 本地构建

```bash
python _src/build.py
```

修改 `_src/template.html`、`_src/words_src.txt` 或字体后重新执行即可。构建脚本只依赖 Python 标准库。

## 自动化测试

需要 Node.js 与本机 Chrome。脚本默认查找 Windows 的 `C:/Program Files/Google/Chrome/Application/chrome.exe`；其他系统/路径用环境变量 `CHROME_PATH` 指定即可（如 `CHROME_PATH=/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome node test.js`）。测试路径均相对 `_qa/`，无需修改源码：

```bash
cd _qa
npm install            # 安装 playwright-core
node test.js           # 主流程回归 48 项
node int_check.js      # 智力条 / 滑块 / URL 参数
node seed_check.js     # 种子复现 / 页内输入框
node meta_check.js     # 连胜 / 得分 / 纪录持久化 / 每日挑战
node mobile_check.js   # 9 种手机视口 + 触屏交互 + 电脑视口切换
node wechat_compat_check.js  # 旧内核 / 存储受限 / 微信 UA 兼容
node author_check.js   # 固定作者署名只读保护
node audit_answer.js   # 10,000 盘出题审计（答案唯一且可解）
node legal_check.js    # 公开版合规检查（无第三方商标/字体信息规范等）
```

## 许可与致谢

- 游戏代码：MIT License，见 [LICENSE](LICENSE)。
- 字体：[Share Tech Mono](https://fonts.google.com/specimen/Share+Tech+Mono)（Copyright (c) 2012 Carrois Type Design, Ralph du Carrois），SIL Open Font License 1.1，全文见 [OFL-ShareTechMono.txt](OFL-ShareTechMono.txt)，已内嵌进单文件页面。
- 词表：4,406 个 4–12 字母通用英文单词，已剔除与商业游戏 IP 相关的专有造词。
- 作者：**WangZhenlin**（页面署名固定不可编辑）

## 声明

本项目为原创的复古终端猜词小游戏：玩法机制受早期经典电脑终端破解小游戏启发，但界面、品牌名、文案、代码、词表与内置字体均为独立实现或开源授权素材，不包含任何第三方商业游戏的商标、素材或专有名词，仅供学习与娱乐。
