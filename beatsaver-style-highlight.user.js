// ==UserScript==
// @name         BeatSaver Style Highlight Gradient
// @name:zh-CN   BeatSaver 风格高亮渐变
// @namespace    http://tampermonkey.net/
// @version      2.4
// @description  Highlight BeatSaver search-result cards by a selected STYLE tag: overlay an original-color-to-pink gradient on the left color bar. Persists your choice and switches instantly without reloading.
// @description:zh-CN  在 BeatSaver 搜索结果的筛选栏中单选或取消一个 STYLE 标签，为带该标签的谱面左侧颜色条叠加原色到粉色的渐变；选择持久保存、切换即时生效
// @author       GakkiOvO
// @license      MIT
// @match        https://beatsaver.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=beatsaver.com
// @homepageURL  https://github.com/GakkiOvO/beatsaver-style-highlight
// @supportURL   https://github.com/GakkiOvO/beatsaver-style-highlight/issues
// @updateURL    https://raw.githubusercontent.com/GakkiOvO/beatsaver-style-highlight/main/beatsaver-style-highlight.user.js
// @downloadURL  https://raw.githubusercontent.com/GakkiOvO/beatsaver-style-highlight/main/beatsaver-style-highlight.user.js
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    // ==================== 配置 ====================
    // 站点 STYLE 分组（显示名 → BeatSaver API tag），顺序与筛选栏一致
    // 注意：STYLE 的 Dance 对应 API tag 是 "dance-style"，GENRE 里另有一个 "dance"，不能混用
    const STYLE_TAGS = [
        { name: 'Accuracy',  tag: 'accuracy' },
        { name: 'Balanced',  tag: 'balanced' },
        { name: 'Challenge', tag: 'challenge' },
        { name: 'Dance',     tag: 'dance-style' },
        { name: 'Fitness',   tag: 'fitness' },
        { name: 'Poodle',    tag: 'poodle' },
        { name: 'Speed',     tag: 'speed' },
        { name: 'Tech',      tag: 'tech' }
    ];
    const STYLE_INDEX = new Map(STYLE_TAGS.map((s, i) => [s.tag, i]));
    const STYLE_BIT = new Map(STYLE_TAGS.map((s, i) => [s.tag, 1 << i]));
    const DEFAULT_TAG = 'dance-style';
    const NO_TAG = 'none'; // 再次点击已选中的 tag 时表示取消高亮
    const STORAGE_KEY = 'bs_style_highlight_target_v1';
    const BAR_ID = 'bs-style-highlight-bar';

    // ==================== 持久化存储 ====================
    function loadSavedTag() {
        let saved = null;
        try {
            saved = (typeof GM_getValue === 'function')
                ? GM_getValue(STORAGE_KEY, null)
                : localStorage.getItem(STORAGE_KEY);
        } catch (e) { /* 忽略存储异常 */ }
        return (saved === NO_TAG || STYLE_BIT.has(saved)) ? saved : DEFAULT_TAG;
    }

    function saveTag(tag) {
        try {
            if (typeof GM_setValue === 'function') GM_setValue(STORAGE_KEY, tag);
            else localStorage.setItem(STORAGE_KEY, tag);
        } catch (e) { /* 忽略存储异常 */ }
    }

    // 当前高亮目标（单选）
    let targetTag = loadSavedTag();

    // ==================== 全局状态 ====================
    // mapId -> STYLE 标签位掩码（来自拦截到的搜索接口响应）
    const styleMasks = new Map();
    // 被我们加过渐变的 .color 元素 -> 原始内联样式快照
    const markedElements = new WeakMap();
    // 注入的迷你选择条
    let barEl = null;
    let scanQueued = false;

    // ==================== 添加 CSS ====================
    GM_addStyle(`
        .beatmap .color.dance {
            background: #f47fff;
            /* 内联渐变会覆盖此背景，保留此类仅作为已标记标识 */
        }

        #${BAR_ID} {
            flex: 0 0 100%;
            width: 100%;
            box-sizing: border-box;
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            margin: 0 0 8px 0;
            padding: 0;
            background: transparent;
            border: 0;
            font-family: Lato, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        }
        #${BAR_ID} .bshs-label {
            font-size: 10px;
            font-weight: 700;
            line-height: 11.25px;
            letter-spacing: 0.2px;
            color: rgba(255, 192, 203, 0.72);
            margin: 0 6px 6px 0;
            user-select: none;
        }
        #${BAR_ID} .bshs-chip {
            appearance: none;
            -webkit-appearance: none;
            border: 0;
            border-radius: 4px;
            font-family: inherit;
            font-size: 10.5px;
            font-weight: 700;
            line-height: 11.25px;
            padding: 2.5px 5px;
            margin: 0 4px 6px 0;
            background: rgba(244, 127, 255, 0.13);
            color: #e0b0e8;
            opacity: 0.8;
            cursor: pointer;
            transition: background-color .12s ease, color .12s ease, opacity .12s ease;
        }
        #${BAR_ID} .bshs-chip:hover {
            background: rgba(244, 127, 255, 0.26);
            color: #ffe6ff;
            opacity: 1;
        }
        #${BAR_ID} .bshs-chip.bshs-active {
            background: #b24bc4;
            color: #ffffff;
            opacity: 1;
            box-shadow: 0 0 0 1px rgba(255, 192, 203, 0.45);
        }
        #${BAR_ID} .bshs-chip.bshs-active:hover {
            background: #bd56cf;
            color: #ffffff;
        }
    `);

    // ==================== 语言环境（自动检测） ====================
    // 按浏览器语言列表选择中文 / English：优先匹配 zh*，其次 en*，都没有则默认英文
    function detectLang() {
        try {
            const langs = (navigator.languages && navigator.languages.length)
                ? navigator.languages
                : [navigator.language || navigator.userLanguage || ''];
            for (const l of langs) {
                const s = String(l || '').toLowerCase();
                if (s.startsWith('zh')) return 'zh';
                if (s.startsWith('en')) return 'en';
            }
        } catch (e) { /* 忽略 */ }
        return 'en';
    }

    const LANG = detectLang();
    const I18N = {
        zh: {
            label: '高亮风格',
            groupLabel: '高亮风格（仅影响谱面左侧标记，不影响筛选）',
            highlightTitle: (name) => `高亮 ${name} 谱面（仅本地标记，不影响筛选）`,
            clearTitle: (name) => `取消高亮 ${name}（再次点击）`
        },
        en: {
            label: 'Highlight',
            groupLabel: 'Highlight style (left color bar marker only, does not affect filters)',
            highlightTitle: (name) => `Highlight ${name} maps (local marker only, filters unaffected)`,
            clearTitle: (name) => `Remove ${name} highlight (click again)`
        }
    };
    const T = I18N[LANG];

    // ==================== 辅助函数 ====================
    function isSearchListPage() {
        const p = location.pathname;
        return p === '/' || p === '/search';
    }

    function isApiUrl(url) {
        if (!url) return false;
        return url.includes('/api/search/') || url.includes('/api/maps/') ||
               url.includes('/api/users/') || url.includes('/api/playlists/');
    }

    // 将 rgb/rgba 字符串转换为可直接用于 linear-gradient 的格式（保留原色）
    function getGradientColorFromBgColor(bgColor) {
        if (!bgColor) return 'transparent';
        const match = bgColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*[\d.]+)?\)/);
        if (match) {
            return `rgb(${match[1]}, ${match[2]}, ${match[3]})`;
        }
        return 'transparent';
    }

    // 核心：为单个 color 元素应用渐变（渐变色值与旧版完全一致）
    function applyGradient(colorElem, mapId) {
        if (!colorElem || markedElements.has(colorElem)) return;

        const computedStyle = window.getComputedStyle(colorElem);
        let bgColor = computedStyle.backgroundColor;
        if (!bgColor || bgColor === 'rgba(0, 0, 0, 0)' || bgColor === 'transparent') {
            bgColor = 'rgb(200, 200, 200)';
        }
        const startColor = getGradientColorFromBgColor(bgColor);
        const endColor = 'rgba(255, 192, 203, 0.6)';

        // 先记录原始内联样式，便于切换目标时还原
        markedElements.set(colorElem, {
            mapId: mapId,
            backgroundColor: colorElem.style.backgroundColor,
            backgroundImage: colorElem.style.backgroundImage,
            backgroundRepeat: colorElem.style.backgroundRepeat,
            backgroundSize: colorElem.style.backgroundSize
        });

        colorElem.style.backgroundImage = `linear-gradient(180deg, ${startColor}, ${endColor})`;
        colorElem.style.backgroundRepeat = 'no-repeat';
        colorElem.style.backgroundSize = 'cover';
        colorElem.style.backgroundColor = 'transparent';
        colorElem.classList.add('dance');
    }

    // 撤销我们加上的样式，恢复原始外观
    function restoreColor(colorElem) {
        const saved = markedElements.get(colorElem);
        if (!saved) return;
        colorElem.style.backgroundImage = saved.backgroundImage || '';
        colorElem.style.backgroundRepeat = saved.backgroundRepeat || '';
        colorElem.style.backgroundSize = saved.backgroundSize || '';
        // 仅当背景色仍是我们设置的 transparent 时才还原，避免覆盖站点新写入的值
        if (colorElem.style.backgroundColor === 'transparent') {
            colorElem.style.backgroundColor = saved.backgroundColor || '';
        }
        colorElem.classList.remove('dance');
        markedElements.delete(colorElem);
    }

    function extractMapIdFromCard(cardElem) {
        const link = cardElem.querySelector('a[href^="/maps/"]');
        if (!link) return null;
        const href = link.getAttribute('href');
        const match = href.match(/\/maps\/([a-f0-9]+)/i);
        return match ? match[1] : null;
    }

    // 处理单个卡片：根据缓存标签与当前目标决定加渐变 / 还原 / 不动
    function processCard(cardElem) {
        if (!cardElem || !isSearchListPage()) return;
        const mapId = extractMapIdFromCard(cardElem);
        if (!mapId) return;
        const colorElem = cardElem.querySelector('.color');
        if (!colorElem) return;

        // 卡片节点被复用于另一张谱时，先还原旧标记
        const saved = markedElements.get(colorElem);
        if (saved && saved.mapId !== mapId) restoreColor(colorElem);

        const mask = styleMasks.get(mapId);
        if (mask === undefined) return; // 暂无该谱标签数据，保持原样，等接口回来再处理

        const shouldMark = targetTag !== NO_TAG && (mask & STYLE_BIT.get(targetTag)) !== 0;
        const isMarked = markedElements.has(colorElem);
        if (shouldMark && !isMarked) applyGradient(colorElem, mapId);
        else if (!shouldMark && isMarked) restoreColor(colorElem);
    }

    function scanAndProcessAllCards() {
        if (!isSearchListPage()) return;
        const cards = document.querySelectorAll('.beatmap');
        for (const card of cards) processCard(card);
    }

    // 合并同一轮内的多次扫描请求（微任务级，不延迟渲染）
    function scheduleScan() {
        if (scanQueued) return;
        scanQueued = true;
        queueMicrotask(() => {
            scanQueued = false;
            scanAndProcessAllCards();
        });
    }

    // ==================== 迷你高亮风格选择条 ====================
    function updateBarSelection(bar) {
        const chips = bar.querySelectorAll('.bshs-chip');
        for (const chip of chips) {
            const style = STYLE_TAGS.find(s => s.tag === chip.dataset.tag);
            const name = style ? style.name : chip.dataset.tag;
            const active = chip.dataset.tag === targetTag;
            chip.classList.toggle('bshs-active', active);
            chip.setAttribute('aria-checked', active ? 'true' : 'false');
            chip.title = active
                ? T.clearTitle(name)
                : T.highlightTitle(name);
        }
    }

    function createBar() {
        const bar = document.createElement('div');
        bar.id = BAR_ID;
        bar.setAttribute('role', 'radiogroup');
        bar.setAttribute('aria-label', T.groupLabel);

        const label = document.createElement('span');
        label.className = 'bshs-label';
        label.textContent = T.label;
        bar.appendChild(label);

        for (const style of STYLE_TAGS) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'bshs-chip';
            btn.dataset.tag = style.tag;
            btn.setAttribute('role', 'radio');
            btn.title = T.highlightTitle(style.name);
            btn.textContent = style.name;
            bar.appendChild(btn);
        }
        updateBarSelection(bar);

        bar.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const btn = e.target && e.target.closest ? e.target.closest('.bshs-chip') : null;
            if (!btn || !bar.contains(btn)) return;
            const tag = btn.dataset.tag;
            if (!STYLE_BIT.has(tag)) return;
            if (tag === targetTag) {
                // 再次点击已选中的 tag：取消高亮
                targetTag = NO_TAG;
            } else {
                targetTag = tag;
            }
            saveTag(targetTag);
            updateBarSelection(bar);
            // 立即用内存缓存重算当前列表，不刷新、不重新请求
            scanAndProcessAllCards();
        });
        // 防止点击选择条时事件冒泡到 Bootstrap dropdown 导致筛选面板收起
        bar.addEventListener('mousedown', (e) => e.stopPropagation());
        bar.addEventListener('pointerdown', (e) => e.stopPropagation());

        return bar;
    }

    function findStyleHeading() {
        const tagsWrap = document.querySelector('div.tags');
        if (!tagsWrap) return null;
        const headings = tagsWrap.querySelectorAll('h5');
        for (const h of headings) {
            if ((h.textContent || '').trim().toLowerCase() === 'style') return h;
        }
        return null;
    }

    function ensureBar() {
        if (!isSearchListPage()) return;
        if (barEl && barEl.isConnected) return;
        const styleHeading = findStyleHeading();
        if (!styleHeading) return;
        const stale = document.getElementById(BAR_ID);
        if (stale) stale.remove();
        barEl = createBar();
        styleHeading.insertAdjacentElement('afterend', barEl);
    }

    // ==================== 拦截 API 响应 ====================
    // 记录响应中 docs 的 STYLE 标签（只保留位掩码，开销极小）
    function recordDocs(data) {
        if (!data || !Array.isArray(data.docs)) return false;
        let any = false;
        for (const doc of data.docs) {
            if (!doc || !doc.id || !Array.isArray(doc.tags)) continue;
            let mask = 0;
            for (const tag of doc.tags) {
                const idx = STYLE_INDEX.get(tag);
                if (idx !== undefined) mask |= (1 << idx);
            }
            styleMasks.set(doc.id, mask);
            any = true;
        }
        return any;
    }

    // 拦截 fetch：只对相关 API 做克隆解析，其他请求零额外开销
    const originalFetch = window.fetch;
    window.fetch = function(...args) {
        const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
        const promise = originalFetch.apply(this, args);
        if (!isApiUrl(url)) return promise;
        return promise.then((response) => {
            try {
                response.clone().json()
                    .then((data) => { if (recordDocs(data)) scheduleScan(); })
                    .catch(() => {});
            } catch (e) { /* 忽略 */ }
            return response;
        });
    };

    // 拦截 XMLHttpRequest（兜底）
    const originalXHROpen = XMLHttpRequest.prototype.open;
    const originalXHRSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
        this._bsUrl = typeof url === 'string' ? url : String(url || '');
        return originalXHROpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function(...args) {
        if (isApiUrl(this._bsUrl)) {
            this.addEventListener('load', () => {
                try {
                    let data = null;
                    if (this.responseType === 'json') data = this.response;
                    else if (this.responseType === '' || this.responseType === 'text') data = JSON.parse(this.responseText);
                    if (data && recordDocs(data)) scheduleScan();
                } catch (e) { /* 忽略 */ }
            });
        }
        return originalXHRSend.apply(this, args);
    };

    // ==================== 监听动态添加的节点 ====================
    const observer = new MutationObserver((mutations) => {
        let needBarCheck = isSearchListPage() && (!barEl || !barEl.isConnected);
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                if (node.matches && node.matches('.beatmap')) {
                    processCard(node);
                } else if (node.querySelectorAll) {
                    const cards = node.querySelectorAll('.beatmap');
                    for (const card of cards) processCard(card);
                }
            }
        }
        if (needBarCheck) ensureBar();
    });

    function startObserver() {
        if (document.body) {
            observer.observe(document.body, { childList: true, subtree: true });
        } else {
            window.addEventListener('DOMContentLoaded', startObserver, { once: true });
        }
    }
    startObserver();

    // ==================== 初始处理 ====================
    function initialRun() {
        ensureBar();
        scanAndProcessAllCards();
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialRun, { once: true });
    } else {
        initialRun();
    }

    // SPA 路由变化后重新扫描
    let lastUrl = location.href;
    new MutationObserver(() => {
        const currentUrl = location.href;
        if (currentUrl !== lastUrl) {
            lastUrl = currentUrl;
            setTimeout(() => {
                ensureBar();
                scanAndProcessAllCards();
            }, 300);
        }
    }).observe(document, { subtree: true, childList: true });

    window.addEventListener('popstate', () => {
        setTimeout(() => {
            ensureBar();
            scanAndProcessAllCards();
        }, 300);
    });
})();
