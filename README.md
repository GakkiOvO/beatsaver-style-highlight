# BeatSaver Style Highlight Gradient

[中文](#zh) | [English](#en)

---

<a id="zh"></a>

## 中文

在 [BeatSaver](https://beatsaver.com/) 搜索结果页的筛选栏里，为 **STYLE** 标签组加一排「高亮风格」选择条：选中一个 STYLE 后，带有该标签的谱面卡片左侧颜色条会叠加一层**从原本颜色到粉红色的渐变**，方便在浏览结果时一眼分辨。

### 功能

- **单选 / 取消高亮**：默认高亮 `Dance`；点击其它 STYLE 立即切换；**再次点击已选中的标签即可取消高亮**（全部还原，8 个选项都不选中即关闭标记）。
- **只匹配 STYLE 标签**：Accuracy、Balanced、Challenge、Dance、Fitness、Poodle、Speed、Tech。`Dance` 对应的 API 标签是 `dance-style`，与 GENRE 里同名的 `dance` 区分开。
- **切换即时生效、不用刷新**：拦截搜索接口响应并缓存每张谱的 STYLE 标签位掩码；切换目标时只用内存缓存重算当前页面卡片，不重新请求接口、不刷新页面。
- **渐变效果不变**：`linear-gradient(180deg, 原色, rgba(255,192,203,0.6))`；取消或切换后会把颜色条完整还原成站点原本的颜色。
- **持久保存**：通过 `GM_getValue` / `GM_setValue` 记住上次选择（包括取消状态），刷新页面、重开浏览器后仍然生效。
- **生效范围**：仅在搜索结果列表页（`/` 与 `/search`），进入谱面详情等其它页面不处理。
- **自动检测语言环境**：按浏览器语言列表优先匹配 `zh*` → 中文界面，否则显示 English；STYLE 标签名沿用 BeatSaver 官方英文名。
- **低开销、贴合站点风格**：选择条位于 STYLE 标题与标签之间，无边框、无底色，宽度继承筛选栏布局；不干扰站点自己的筛选点击。

### 安装

1. 先给浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)（篡改猴）。Chrome / Edge 装完记得把图标固定到工具栏，不然找不到入口。
2. 点击安装链接：[安装 beatsaver-style-highlight](https://raw.githubusercontent.com/GakkiOvO/beatsaver-style-highlight/main/beatsaver-style-highlight.user.js)
3. Tampermonkey 会弹出安装页，确认脚本名、版本与权限后点「安装」。
4. 打开并刷新 `https://beatsaver.com/`，在搜索框输入关键词后点击 **Filters** 展开筛选面板，`TAGS → STYLE` 下方即可看到「高亮风格」选择条。

> 之前装过旧版 `BeatSaver Dance-Style Gradient Color` 的话，请先在 Tampermonkey 管理面板里停用或删除旧脚本，避免两个脚本同时修改同一套样式。

手动安装（离线兜底）：Tampermonkey 图标 →「管理面板」→ 左上角「+」→ 用仓库里 `beatsaver-style-highlight.user.js` 的全部内容替换模板 → Ctrl+S 保存。

### 用法

1. 进入 BeatSaver 搜索结果页，展开 **Filters** 面板。
2. 在 `TAGS → STYLE` 下方的「高亮风格」（英文环境显示 `Highlight`）中点一个 STYLE 标签。
3. 当前列表中带有该 STYLE 的谱面，左侧颜色条会立即变成原色到粉色的渐变。
4. 想换一种风格直接点另一个标签；想关闭标记就**再次点击当前已选中的标签**。
5. 选择会被记住，下次打开页面自动恢复。

### 自动语言检测

- 浏览器语言列表（`navigator.languages` / `navigator.language`）优先匹配 `zh` 开头（如 `zh-CN`、`zh-TW`、`zh-HK`）→ 显示「高亮风格」及中文提示。
- 否则回退匹配 `en*`，仍不匹配则默认英文 → 显示 `Highlight` 及英文提示。
- 按钮上的风格名（Accuracy、Dance、Tech 等）是 BeatSaver 站点的官方标签名，因此两种语言下保持英文。

### 实现思路

- `@run-at document-start`：在页面脚本发出请求前接管 `XMLHttpRequest`（BeatSaver 实际使用 XHR）与 `fetch`，只对相关 API 响应做异步解析。
- 每张谱只记录一个 **STYLE 位掩码**（整数），内存占用极小；`docs` 之外的响应直接跳过。
- `MutationObserver` 仅处理新增的谱面节点，不轮询、不设定时器；翻页、筛选、重绘出来的新卡片会自动套用当前目标。
- 点击选择条时阻止事件冒泡，不会触发站点筛选，也不会让筛选面板意外收起。
- 加渐变前在 `WeakMap` 中保存原始内联样式，切换或取消时恢复；切换目标全程不产生任何网络请求。

### 已知限制

- 依赖站点当前的 DOM 结构（`div.tags`、STYLE 的 `h5` 标题、`.beatmap .color` 等），BeatSaver 改版后可能需要更新选择器。
- 只在搜索结果列表页生效，谱面详情页不标记。
- 仅支持 STYLE 分组的 8 个标签；如果某些卡片所在的响应在脚本执行前就已经加载完因而没有缓存到标签数据，会保持原样，待后续接口响应到达后自动补上。
- 个人自用脚本，按现状提供，不保证长期可用；站点或接口变化可能需要跟进修改。

### 文件

```
beatsaver-style-highlight.user.js   # 油猴脚本本体
README.md                           # 本文件（中文 / English）
LICENSE                             # MIT 许可证
```

### 许可证

本项目采用 [MIT License](LICENSE) 开源。

---

<a id="en"></a>

## English

Adds a compact **Highlight** selector under the STYLE heading in BeatSaver's search filter panel. Pick one STYLE tag and every matching beatmap card gets an **original-color-to-pink gradient** overlaid on its left color bar, so those maps stand out at a glance while browsing results.

### Features

- **Single-select with toggle-off**: `Dance` is highlighted by default; click another STYLE to switch instantly; **click the active tag again to remove the highlight** (everything is restored; with no tag selected, highlighting is off).
- **STYLE tags only**: Accuracy, Balanced, Challenge, Dance, Fitness, Poodle, Speed, Tech. `Dance` maps to the API tag `dance-style`, kept separate from the GENRE tag `dance`.
- **Instant switching, no reload**: intercepts search API responses and caches a compact STYLE bitmask per map, so changing the target only rescans cards currently on screen — no extra network requests and no page refresh.
- **Same gradient**: `linear-gradient(180deg, original color, rgba(255,192,203,0.6))`; original colors are restored when a card is unmarked or the target changes.
- **Persistent**: stores the current choice (including "off") via `GM_getValue` / `GM_setValue`, surviving reloads and browser restarts.
- **Search results only**: active on `/` and `/search`; other pages such as map details are untouched.
- **Auto language detection**: uses the browser language list — `zh*` shows the Chinese UI, otherwise English. Style names stay as BeatSaver's official English labels.
- **Low overhead & native look**: the row sits between the STYLE heading and the STYLE chips, has no border or background, inherits the sidebar layout width, and never interferes with the site's own filter clicks.

### Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) in your browser (pin the icon to the toolbar on Chrome / Edge).
2. Click to install: [Install beatsaver-style-highlight](https://raw.githubusercontent.com/GakkiOvO/beatsaver-style-highlight/main/beatsaver-style-highlight.user.js)
3. Tampermonkey opens its install page — confirm the script name, version and permissions, then click **Install**.
4. Open or refresh `https://beatsaver.com/`, search for something, click **Filters** to expand the filter panel, and you will find the **Highlight** row under `TAGS → STYLE`.

> If you previously installed the older `BeatSaver Dance-Style Gradient Color` script, disable or remove it in the Tampermonkey dashboard first so both scripts do not fight over the same styles.

Manual install (offline fallback): Tampermonkey icon → **Dashboard** → **+** → replace the template with the full contents of `beatsaver-style-highlight.user.js` → Ctrl+S to save.

### Usage

1. Open the BeatSaver search results page and expand **Filters**.
2. Click a STYLE tag in the **Highlight** row under `TAGS → STYLE`.
3. Matching cards immediately get the original-color-to-pink gradient on their left color bar.
4. Click another tag to switch targets, or **click the active tag again** to turn highlighting off.
5. Your choice is remembered and restored automatically next time.

### Language detection

- Checks `navigator.languages` / `navigator.language`: a `zh`-prefixed entry (`zh-CN`, `zh-TW`, `zh-HK`, …) selects the Chinese UI; otherwise `en*` or the fallback uses English.
- Style names (Accuracy, Dance, Tech, …) are BeatSaver's official tag labels and stay in English in both languages.

### How it works

- `@run-at document-start` hooks `XMLHttpRequest` (BeatSaver actually uses XHR) and `fetch` before the page issues requests, and parses only relevant API responses asynchronously.
- Each map is stored as a single **STYLE bitmask** (an integer), keeping memory usage tiny; responses without `docs` are skipped.
- A `MutationObserver` handles newly added beatmap cards only — no polling and no timers. New cards from paging, filtering or re-renders automatically use the current target.
- Clicks on the selector stop propagation, so they never trigger site filters or collapse the filter dropdown.
- Original inline styles are saved in a `WeakMap` before marking and restored when unmarking; switching targets triggers no network requests at all.

### Known limitations

- Relies on the site's current DOM structure (`div.tags`, the STYLE `h5` heading, `.beatmap .color`, etc.); a BeatSaver redesign may require selector updates.
- Works only on the search results list, not on map detail pages.
- Supports only the 8 tags in the STYLE group. If a card's tag data was never cached (for example, responses completed before the script ran), it stays unmarked until a later API response fills the cache.
- Personal script provided as-is, with no guarantee of long-term availability; site or API changes may require updates.

### Files

```
beatsaver-style-highlight.user.js   # Tampermonkey userscript
README.md                           # This file (Chinese / English)
LICENSE                             # MIT License
```

### License

Released under the [MIT License](LICENSE).
