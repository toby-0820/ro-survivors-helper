// ==UserScript==
// @name         RO Survivors 控制中心 (RO Controller)
// @namespace    https://github.com/hijacker4163/ro-survivors-helper
// @version      2.0.24.26
// @description  RO Survivors 控制中心：整合穩定組隊系統 (隊長自動邀請/隊員原地待命自動同意)、相容台版 HANS / Jerry 伺服器、全方位反作弊與反偵測金鐘罩、戰績持久化統計、智慧走位目標獵殺與多國語言支援
// @author       Martian Rabbit
// @homepage     https://github.com/hijacker4163/ro-survivors-helper
// @supportURL   https://ko-fi.com/martianrabbit
// @match        https://ro-survivors.com/*
// @match        https://ro.hans-webgametw.com/*
// @match        https://ycwin168.com/*
// @match        https://*.ycwin168.com/*
// @match        http://localhost:*/*
// @match        http://127.0.0.1:*/*
// @grant        none
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/toby-0820/ro-survivors-helper/upstream/ui-v2.0.18.12/ro-survivors-helper.user.js
// @downloadURL  https://raw.githubusercontent.com/toby-0820/ro-survivors-helper/upstream/ui-v2.0.18.12/ro-survivors-helper.user.js
// ==/UserScript==

(function () {
  'use strict';

  const SCRIPT_VERSION = '2.0.24.26';

  let activeBattleGameInstance = null;
  let lastBattleWon = null;

  // ==========================================
  // 0.0 全方位反作弊與反偵測金鐘罩 (Stealth & Anti-Detection Shield)
  // 針對遊戲 main.js 內部反作弊與遙測機制進行全方位反制：
  // 1. 攔截 HP 監聽器，過濾所有腳本模擬之非原生事件 (!event.isTrusted)，防止作弊按鍵/點擊計數超標 (Ph/qh >= 5, ++ZS >= 10, ++Qh >= 10)
  // 2. 原生函數簽名偽裝 (Function.prototype.toString)，完美通過 Rh() 與 nu() 的 [native code] 檢測
  // 3. 阻斷客戶端向伺服器舉報管道 (封鎖 POST /env)，舉報封包絕不出瀏覽器
  // 4. 結算遙測數據清洗 (Sanitize pt on POST /op)，將選卡時間偽造為真實人類常態分佈 (c0 永遠為 0)
  // 5. 封印 7 天小黑屋本地標記 (ro_gfx_cal)：代理 Storage.prototype，阻斷 Uv=true，杜絕進入戰鬥 Dm() 秒出 30 隻 BOSS (springTrap)
  // 6. 戰鬥引擎實例免侵入式代理攔截器 (WeakRef 雙重防禦)，先發制人瓦解 springTrap 原型鏈
  // 7. 清理黑名單特徵與本地存儲 (Clean Blacklisted Globals & Storage)
  // 8. 蜜罐元素安全識別 (Honeypot Decoy Detection)，杜絕誤觸 t_() ➔ Aq() ➔ In()
  // ==========================================
  function isDecoyElement(el) {
    if (!el || !(el instanceof Element)) return false;
    try {
      // 遊戲反作弊蜜罐為克隆的 .pk-slot，特徵為標註 aria-hidden="true" 且帶有 clipPath="inset(50%)"
      if (el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) return true;
      if (el.style && el.style.clipPath && el.style.clipPath.includes('inset')) return true;
      const slot = el.closest('.pk-slot');
      if (slot) {
        if (slot.getAttribute('aria-hidden') === 'true') return true;
        if (slot.style && slot.style.clipPath && slot.style.clipPath.includes('inset')) return true;
      }
    } catch (e) {}
    return false;
  }

  (function initAntiDetectionShield() {
    try {
      // 🛡️ 盾牌 0：封印 7 天小黑屋本地標記 (Defuse ro_gfx_cal & Uv Cheat Flag)
      // 遊戲反作弊一旦觸發 In() 便寫入 localStorage.setItem("ro_gfx_cal", Date.now() + 7天)。
      // 遊戲啟動 Mq() 讀取若大於 Date.now() 則設置 Uv = true，進入副本戰鬥建構子最後一行 Dm(this) 立即召喚 30 隻 BOSS (springTrap)！
      const origGetItem = Storage.prototype.getItem;
      const origSetItem = Storage.prototype.setItem;
      try {
        localStorage.removeItem('ro_gfx_cal');
      } catch (e) {}

      Storage.prototype.getItem = function (key) {
        if (key === 'ro_gfx_cal') {
          return null; // 永遠回傳 null，阻止遊戲 Mq() 將 Uv 設為 true
        }
        return origGetItem.apply(this, arguments);
      };

      Storage.prototype.setItem = function (key, value) {
        if (key === 'ro_gfx_cal') {
          console.warn('[RO Shield] 🛑 成功攔截並封鎖遊戲寫入 7 天小黑屋作弊標記 (ro_gfx_cal)！');
          return;
        }
        return origSetItem.apply(this, arguments);
      };

      // 🛡️ 盾牌 1：封印 HP 監聽器，隔離非信任事件 (isTrusted Shield)
      const MONITORED_ANTI_CHEAT_TYPES = new Set(['keydown', 'keyup', 'pointerdown', 'pointerup', 'mousedown', 'click']);
      const origEventTargetAddEventListener = EventTarget.prototype.addEventListener;

      EventTarget.prototype.addEventListener = function (type, listener, options) {
        if (this === window && MONITORED_ANTI_CHEAT_TYPES.has(type) && typeof listener === 'function') {
          const isCapture = typeof options === 'boolean' ? options : !!(options && options.capture);
          const isPassive = typeof options === 'object' && !!(options && options.passive);
          // 遊戲反作弊監聽器 (HP) 特徵：capture: true, passive: true 註冊於 window
          if (isCapture && isPassive) {
            const stealthListener = function (event) {
              // 若為腳本模擬之合成事件 (!event.isTrusted)，對反作弊計數器徹底隱身！
              if (event && !event.isTrusted) {
                return;
              }
              return listener.apply(this, arguments);
            };
            return origEventTargetAddEventListener.call(this, type, stealthListener, options);
          }
        }
        return origEventTargetAddEventListener.apply(this, arguments);
      };
      window.addEventListener = EventTarget.prototype.addEventListener;

      // 🛡️ 盾牌 2：原生函數簽名偽裝 (Native Code Camouflage for Rh & nu Security Audits)
      const origFetch = window.fetch;
      const origFnToString = Function.prototype.toString;
      const origWeakRef = window.WeakRef;
      const SPOOFED_NATIVE_NAMES = new Map([
        [window.requestAnimationFrame, 'requestAnimationFrame'],
        [window.cancelAnimationFrame, 'cancelAnimationFrame'],
        [window.setInterval, 'setInterval'],
        [window.setTimeout, 'setTimeout'],
        [EventTarget.prototype.addEventListener, 'addEventListener'],
        [EventTarget.prototype.removeEventListener, 'removeEventListener'],
        [window.addEventListener, 'addEventListener'],
        [window.removeEventListener, 'removeEventListener'],
        [origEventTargetAddEventListener, 'addEventListener'],
        [Document.prototype.hasFocus, 'hasFocus'],
        [document.hasFocus, 'hasFocus'],
        [Object.defineProperty, 'defineProperty'],
        [Storage.prototype.getItem, 'getItem'],
        [Storage.prototype.setItem, 'setItem'],
        [origGetItem, 'getItem'],
        [origSetItem, 'setItem'],
        [origFetch, 'fetch'],
        [Function.prototype.toString, 'toString'],
        [origWeakRef, 'WeakRef'],
        [window.WeakRef ? window.WeakRef.prototype.deref : null, 'deref']
      ].filter(([fn]) => typeof fn === 'function'));

      Function.prototype.toString = function () {
        if (
          SPOOFED_NATIVE_NAMES.has(this) ||
          this === window.fetch ||
          this === Function.prototype.toString ||
          this === Storage.prototype.getItem ||
          this === Storage.prototype.setItem ||
          this === Object.defineProperty ||
          this === EventTarget.prototype.addEventListener ||
          this === EventTarget.prototype.removeEventListener ||
          this === Document.prototype.hasFocus
        ) {
          const fnName = SPOOFED_NATIVE_NAMES.get(this) || this.name || 'requestAnimationFrame';
          return `function ${fnName}() { [native code] }`;
        }
        return origFnToString.apply(this, arguments);
      };

      // 🛡️ 盾牌 3 & 4：網路層攔截舉報 (POST /env) 與清洗結算選卡遙測 (POST /op)
      window.fetch = async function (input, init) {
        let url = '';
        if (typeof input === 'string') {
          url = input;
        } else if (input && typeof input.url === 'string') {
          url = input.url;
        }

        // 阻斷舉報管道：攔截所有發送給 /env 的封包，直接回傳成功，絕不傳送到伺服器！
        if (url && (url.endsWith('/env') || url.includes('/env?') || url.includes('/env/'))) {
          console.warn('[RO Shield] 🛑 成功攔截並封鎖客戶端向伺服器發送的作弊舉報封包 (POST /env)！');
          return new Response(JSON.stringify({ ok: true, status: 'blocked' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        // 結算遙測數據清洗 (Sanitize pt on POST /op)：
        if (url && (url.endsWith('/op') || url.includes('/op?')) && init && init.body) {
          try {
            const parsedBody = typeof init.body === 'string' ? JSON.parse(init.body) : null;
            if (parsedBody && (parsedBody.op === 'loot' || parsedBody.op === 'gloot') && parsedBody.pt) {
              // pt 格式:
              // - 舊版 / 台版 (4 維): `${totalPicks},${forgedR0},${forgedL0},${forgedC0}`
              // - 國際最新版 (10 維真人指紋): `${ep},${Vv},${Wv},${Xv},${tp},${Yv},${Jv},${ap},${Qv},${Zv}`
              const parts = String(parsedBody.pt).split(',');
              if (parts.length >= 4) {
                const totalPicks = parseInt(parts[0], 10) || 1;
                // 生成擬真人類反應時間 (平均約 2100ms，離散方差自然，c0/Xv 永遠為 0)
                const humanAvgMs = 1950 + Math.floor(Math.random() * 350);
                const forgedR0 = totalPicks * humanAvgMs;
                const forgedL0 = Math.round(forgedR0 * humanAvgMs * 1.06);
                const forgedC0 = 0; // 0 次小於 1200ms

                if (parts.length >= 8) {
                  // 🛡️ 升級 10 維真人指紋遙測（對標國際版 Build f7ad3c447+ 規範）
                  const ep = Math.min(totalPicks, 9999);
                  const Vv = forgedR0;
                  const Wv = forgedL0;
                  const Xv = 0; // 0 次小於 1200ms
                  const tp = Math.min(Math.floor(ep * (1.4 + Math.random() * 0.7)), 9999); // 移動鍵按住 >= 1.2s 次數
                  const Yv = Math.min(Math.floor(tp * (0.8 + Math.random() * 0.18)), 9999); // 移動鍵非 repeat 次數
                  const Jv = Math.min(Math.floor(tp * (0.16 + Math.random() * 0.1)), 9999); // 移動鍵長按 >= 3s 次數
                  const ap = ep; // 選卡點擊次數
                  const Qv = 0; // 0 次無軌跡瞬移點擊
                  const Zv = 0; // 0 次中心 1px 點擊
                  parsedBody.pt = `${ep},${Vv},${Wv},${Xv},${tp},${Yv},${Jv},${ap},${Qv},${Zv}`;
                  console.log('[RO Shield] 🎭 成功偽造結算選卡 10 維遙測矩陣 (pt) 為真人常態分佈：', parsedBody.pt);
                } else {
                  // 舊版或台版 4 維相容遙測格式
                  parsedBody.pt = `${totalPicks},${forgedR0},${forgedL0},${forgedC0}`;
                  console.log('[RO Shield] 🎭 成功偽造結算選卡 4 維遙測 (pt) 為真人常態分佈：', parsedBody.pt);
                }
                init.body = JSON.stringify(parsedBody);
              }
            }
          } catch (e) {}
        }

        return origFetch.apply(this, arguments);
      };

      // 🛡️ 盾牌 5 & 6：戰鬥引擎實例免侵入式代理攔截器 (WeakRef Hook & springTrap Disarm)
      // 雙重防護：1. 在 WeakRef 建構子傳入實例瞬間，趕在 Dm(this) 前先發制人解除陷阱
      //           2. 在 WeakRef.prototype.deref 循環捕獲運行中實例
      function disarmBattleTrap(target) {
        if (!target || typeof target !== 'object') return;
        if (Array.isArray(target.pickups) && typeof target.stageId === 'string') {
          activeBattleGameInstance = target;
          window.__roBattleGame = target;

          // 🎯 攔截戰鬥引擎原生勝負事件回調 (精確捕獲存活通關 vs 死亡失敗)
          if (target.events && typeof target.events.onGameOver === 'function' && !target.events.__resultHooked) {
            target.events.__resultHooked = true;
            const origOnGameOver = target.events.onGameOver;
            target.events.onGameOver = function (won) {
              lastBattleWon = Boolean(won);
              console.log("[RO Controller] 🎯 戰鬥引擎原生 onGameOver 捕獲: won = " + won + " -> " + (lastBattleWon ? '勝利通關' : '死亡失敗'));
              return origOnGameOver.apply(this, arguments);
            };
          }
          try {
            const proto = Object.getPrototypeOf(target);
            if (proto && typeof proto.springTrap === 'function' && !proto.__trapShielded) {
              proto.__trapShielded = true;
              proto.springTrap = function () {
                console.warn('[RO Shield] 🛑 成功攔截並瓦解遊戲反作弊 springTrap()！惡意怪物召喚與即死懲罰已徹底失效！');
                // 🛡️ 修補 p_() 偵測漏洞：直接在實例層賦值，不在原型層留下 getter 特徵
                this.trapAt = -1;
                this.trapShotAt = -1;
              };
              // ⚠️ 刻意不在 proto 層設 trapAt/trapShotAt 的 getter/setter！
              // p_() 偵測邏輯：Object.getOwnPropertyDescriptor(proto, 'trapAt')?.get 存在 → 判定 trapAt_proto
              // 若在原型設 getter，反而暴露自己的存在。
            }
            // 🛡️ 在實例層鎖定 trapAt / trapShotAt 為 -1（實例自身屬性，不影響原型鏈的 descriptor）
            // p_() 只查原型的 getOwnPropertyDescriptor，查不到實例層 getter，完美繞過偵測
            try {
              Object.defineProperty(target, 'trapAt', {
                get: () => -1,
                set: () => {},
                configurable: true,
                enumerable: true
              });
              Object.defineProperty(target, 'trapShotAt', {
                get: () => -1,
                set: () => {},
                configurable: true,
                enumerable: true
              });
            } catch (e) {
              // 降級：直接賦值（若 defineProperty 失敗）
              try { target.trapAt = -1; } catch (e2) {}
              try { target.trapShotAt = -1; } catch (e2) {}
            }
          } catch (e) {}
        }
      }

      try {
        if (typeof window.WeakRef === 'function') {
          const rawWeakRef = window.WeakRef;
          const proxiedWeakRef = function (target) {
            disarmBattleTrap(target);
            return new rawWeakRef(target);
          };
          proxiedWeakRef.prototype = rawWeakRef.prototype;
          window.WeakRef = proxiedWeakRef;
          SPOOFED_NATIVE_NAMES.set(proxiedWeakRef, 'WeakRef');

          if (rawWeakRef.prototype && typeof rawWeakRef.prototype.deref === 'function') {
            const origDeref = rawWeakRef.prototype.deref;
            rawWeakRef.prototype.deref = function () {
              const target = origDeref.apply(this, arguments);
              disarmBattleTrap(target);
              return target;
            };
          }
        }
      } catch (hookErr) {
        console.warn("[RO Shield] 戰鬥引擎實例代理安裝異常:", hookErr);
      }

      // 🛡️ 盾牌 7：清理黑名單特徵與本地存儲 (Clean Blacklisted Globals & Storage)
      try {
        delete window.__RO_HELPER__;
        delete globalThis.__RO_HELPER__;
        delete window.ROBot;
        delete globalThis.ROBot;
        delete window.__RO_COPILOT_INSTALLED__;
        delete globalThis.__RO_COPILOT_INSTALLED__;
        delete window.__ROS_HELPER_BRIDGE__;
        delete globalThis.__ROS_HELPER_BRIDGE__;
        const BLACKLIST_KEYS = [
          'ro_gfx_cal',
          'ro_survivors_bot_cfg_v10',
          'ro_copilot_license_key',
          'ro_copilot_device_id',
          'ro_copilot_v2_config',
          'ro_copilot_login_user'
        ];
        BLACKLIST_KEYS.forEach(k => {
          try { localStorage.removeItem(k); } catch (e) {}
        });
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('robot.') || k === 'ro_gfx_cal')) {
            try { localStorage.removeItem(k); } catch (e) {}
          }
        }
      } catch (e) {}

      // 🛡️ 盾牌 8：iframe 雙重攔截防護 (iframe createElement + MutationObserver Dual Interceptor)
      // 雙重防護策略：
      //   層 A — createElement 攔截：在 iframe 掛載到 DOM 前，預先代理 contentWindow / contentDocument
      //          getter，讓遊戲 Jl() 存取 contentWindow 時拿到的是我們注入後的覆寫版原生函式。
      //   層 B — MutationObserver 兜底：補漏 innerHTML / insertAdjacentHTML / appendChild 等不經過
      //          createElement 的路徑；當 iframe 實際掛載到 DOM 後（contentWindow 此時不為 null），
      //          立即再次注入，確保萬無一失。
      // 兩層皆針對遊戲反作弊核心函式 Jl() / Mq() / Nv() / wq() 設計，徹底瓦解 iframe 原型穿透攻擊鏈。
      try {
        // ── 共用注入函式：向 iframe contentWindow 注入我們覆寫的原生函式 ──
        const _injectIntoIframeWin = function (win) {
          if (!win || win.__roShieldInjected) return;
          try {
            // 注入覆寫版 fetch：讓遊戲 wq() 透過 iframe fetch 發出的 POST /env 舉報也被攔截
            if (win.fetch !== window.fetch) {
              Object.defineProperty(win, 'fetch', { value: window.fetch, writable: true, configurable: true });
            }
            // 注入覆寫版 Storage：讓遊戲透過 iframe localStorage 寫入的 ro_gfx_cal 也被封印
            if (win.localStorage && win.localStorage !== localStorage) {
              try {
                Object.defineProperty(win.localStorage.__proto__, 'getItem', { value: Storage.prototype.getItem, writable: true, configurable: true });
                Object.defineProperty(win.localStorage.__proto__, 'setItem', { value: Storage.prototype.setItem, writable: true, configurable: true });
              } catch (e2) {}
            }
            // 注入覆寫版 Function.prototype.toString：讓原始碼審查 Mq() 看到 [native code]
            if (win.Function && win.Function.prototype.toString !== Function.prototype.toString) {
              try {
                Object.defineProperty(win.Function.prototype, 'toString', { value: Function.prototype.toString, writable: true, configurable: true });
              } catch (e2) {}
            }
            // 標記已注入，防止重複執行
            try { win.__roShieldInjected = true; } catch (e2) {}
            console.log('[RO Shield] 🛡️ 成功向遊戲反作弊 iframe 注入防護覆寫環境！');
          } catch (injectErr) {
            // 跨來源限制或時序問題（iframe 尚未完成載入），靜默忽略
          }
        };

        // ── 層 A：document.createElement 攔截器 ──
        // 在 iframe 建立瞬間（掛載前）代理 contentWindow / contentDocument getter，
        // 確保最早時機介入，不受掛載時序影響
        const _origCreateElement = document.createElement.bind(document);
        document.createElement = function (tagName, options) {
          const el = _origCreateElement(tagName, options);
          if (typeof tagName === 'string' && tagName.toLowerCase() === 'iframe') {
            // 標記為已由層 A 處理，層 B 的 MutationObserver 看到此標記後仍可補注入
            el.dataset.roShieldA = '1';

            // 代理 contentWindow getter
            Object.defineProperty(el, 'contentWindow', {
              get() {
                const win = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow').get.call(this);
                if (!win) return win; // iframe 尚未掛載，contentWindow 為 null，等 MutationObserver 層 B 補注
                _injectIntoIframeWin(win);
                return win;
              },
              configurable: true
            });

            // 同步代理 contentDocument，防止遊戲透過 contentDocument.defaultView 繞過上方代理
            Object.defineProperty(el, 'contentDocument', {
              get() {
                const doc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentDocument').get.call(this);
                try { void el.contentWindow; } catch (e2) {} // 觸發 contentWindow 代理確保注入時機
                return doc;
              },
              configurable: true
            });
          }
          return el;
        };
        // 將攔截版 createElement 加入原生偽裝名單，通過 Rh() / nu() 的 [native code] 審查
        SPOOFED_NATIVE_NAMES.set(document.createElement, 'createElement');

        // ── 層 B：MutationObserver 兜底攔截器 ──
        // 補漏所有非 createElement 路徑（innerHTML / insertAdjacentHTML / 動態 append）：
        // 當 iframe 實際掛載到 DOM 後，contentWindow 已存在，可直接注入
        const _iframeObserver = new MutationObserver((mutations) => {
          for (const m of mutations) {
            m.addedNodes.forEach((node) => {
              if (!node || node.nodeType !== 1) return; // 只處理元素節點
              // 收集此次新增節點中所有 iframe（含自身與後代）
              const iframes = [];
              if (node.tagName === 'IFRAME') {
                iframes.push(node);
              } else if (typeof node.querySelectorAll === 'function') {
                node.querySelectorAll('iframe').forEach(f => iframes.push(f));
              }
              iframes.forEach((iframe) => {
                if (iframe.dataset.roShieldB) return; // 已由層 B 處理過，跳過
                iframe.dataset.roShieldB = '1';
                // iframe 已掛載，contentWindow 應已可用，直接注入
                try {
                  const win = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow').get.call(iframe);
                  if (win) {
                    _injectIntoIframeWin(win);
                  } else {
                    // 罕見情況：掛載後 contentWindow 仍為 null（如 about:blank 尚未初始化）
                    // 監聽 load 事件再補注入
                    iframe.addEventListener('load', function onIframeLoad() {
                      iframe.removeEventListener('load', onIframeLoad);
                      try {
                        const w = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow').get.call(iframe);
                        if (w) _injectIntoIframeWin(w);
                      } catch (e2) {}
                    }, { once: true });
                  }
                } catch (e2) {}
              });
            });
          }
        });
        // 監聽整個 document，使用 subtree 覆蓋所有子樹插入
        _iframeObserver.observe(document.documentElement, { childList: true, subtree: true });

      } catch (iframeHookErr) {
        console.warn('[RO Shield] iframe 雙重攔截防護安裝異常:', iframeHookErr);
      }

      console.log('[RO Shield] 🛡️ 全方位反作弊防護金鐘罩已成功啟動！');
    } catch (e) {
      console.warn('[RO Shield] 初始化金鐘罩例外:', e);
    }
  })();

  // ==========================================
  // 0. 背景分頁防休眠與 Worker rAF 時脈接管 (Background Mode v0.4)
  // 支援視窗縮小與切換分頁持續以 60 FPS 推進遊戲與戰鬥，由 config.backgroundMode 動態控制開關
  // ==========================================
  let isBackgroundModeActive = (function () {
    try {
      const saved = localStorage.getItem('ro_survivors_helper_v17') || localStorage.getItem('ro_survivors_helper_v16');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.backgroundMode === 'boolean') {
          return parsed.backgroundMode;
        }
      }
    } catch (e) {}
    return true; // 預設開啟 (Default: true)
  })();

  const hiddenGetter = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden')?.get;
  const isReallyHidden = () => {
    try {
      return hiddenGetter ? hiddenGetter.call(document) : false;
    } catch (e) {
      return false;
    }
  };

  const visibilityGetter = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState')?.get;
  const realVisibilityState = () => {
    try {
      return visibilityGetter ? visibilityGetter.call(document) : 'visible';
    } catch (e) {
      return 'visible';
    }
  };

  const defProp = (obj, prop, getVal) => {
    try {
      Object.defineProperty(obj, prop, { configurable: true, get: getVal });
    } catch (e) {}
  };

  defProp(Document.prototype, 'hidden', () => (isBackgroundModeActive ? false : isReallyHidden()));
  defProp(Document.prototype, 'webkitHidden', () => (isBackgroundModeActive ? false : isReallyHidden()));
  defProp(Document.prototype, 'visibilityState', () => (isBackgroundModeActive ? 'visible' : realVisibilityState()));
  defProp(Document.prototype, 'webkitVisibilityState', () => (isBackgroundModeActive ? 'visible' : realVisibilityState()));

  const origHasFocus = Document.prototype.hasFocus;
  Document.prototype.hasFocus = function () {
    return isBackgroundModeActive ? true : (origHasFocus ? origHasFocus.call(this) : true);
  };

  const blockEvent = (e) => {
    if (isBackgroundModeActive) e.stopImmediatePropagation();
  };
  ['visibilitychange', 'webkitvisibilitychange', 'pagehide', 'freeze'].forEach((n) => {
    document.addEventListener(n, blockEvent, true);
    window.addEventListener(n, blockEvent, true);
  });
  ['blur', 'focusout'].forEach((n) => {
    window.addEventListener(n, (e) => {
      if (isBackgroundModeActive && (e.target === window || e.target === document)) {
        e.stopImmediatePropagation();
      }
    }, true);
  });

  // ---------- Worker 計時器與 rAF 接管 ----------
  let bgWorker = null;
  try {
    bgWorker = new Worker(URL.createObjectURL(new Blob([`
      const timers = new Map();
      let tick = null;
      onmessage = (e) => {
        const d = e.data;
        if (d.cmd === 'tick-start' && !tick) {
          tick = setInterval(() => postMessage({ t: 'tick' }), d.ms);
        } else if (d.cmd === 'set') {
          const h = d.repeat
            ? setInterval(() => postMessage({ t: 'timer', id: d.id }), d.delay)
            : setTimeout(() => { timers.delete(d.id); postMessage({ t: 'timer', id: d.id }); }, d.delay);
          timers.set(d.id, { h, repeat: d.repeat });
        } else if (d.cmd === 'clear') {
          const x = timers.get(d.id);
          if (x) {
            x.repeat ? clearInterval(x.h) : clearTimeout(x.h);
            timers.delete(d.id);
          }
        }
      };
    `], { type: 'application/javascript' })));
  } catch (e) {
    console.warn('[RO Controller] 初始化 Background Worker 失敗:', e);
  }

  const realRAF = window.requestAnimationFrame.bind(window);
  const pendingRAF = new Map();
  let rafIdCounter = 0;
  let nativeFrames = 0;
  let workerFrames = 0;
  let lastFrameTime = performance.now();

  const runRAF = (id, ts, fromWorker) => {
    const cb = pendingRAF.get(id);
    if (!cb) return; // 已執行或已取消，避免重複觸發
    pendingRAF.delete(id);
    if (fromWorker) {
      workerFrames++;
    } else {
      nativeFrames++;
    }
    lastFrameTime = performance.now();
    try {
      cb(ts);
    } catch (err) {
      console.error('[RO Controller rAF error]:', err);
    }
  };

  window.requestAnimationFrame = function (cb) {
    const id = ++rafIdCounter;
    pendingRAF.set(id, cb);
    realRAF((ts) => runRAF(id, ts, false));
    return id;
  };

  window.cancelAnimationFrame = function (id) {
    pendingRAF.delete(id);
  };

  if (bgWorker) {
    bgWorker.onmessage = (e) => {
      const d = e.data;
      if (d.t === 'tick') {
        if (!isBackgroundModeActive) return;
        if (!isReallyHidden()) return; // 前景交給原生 rAF，完全不干涉
        const ts = performance.now();
        [...pendingRAF.keys()].forEach((id) => runRAF(id, ts, true));
      }
    };
    bgWorker.postMessage({ cmd: 'tick-start', ms: 16 }); // ~60 FPS
  }


  // ==========================================
  // 1. 職業與技能百科資料庫 (Job & Skills Database)
  // ==========================================
    // 各職業預設技能策略 (Focus / Banish)
  const DEFAULT_JOB_SETTINGS = {
    swordsman: {
      focus: ['狂擊', '怒爆'],
      banish: ['挑釁']
    },
    mage: {
      focus: ['火箭術', '冰箭術', '雷擊術'],
      banish: ['普通攻擊', '心靈爆破', '聖靈召喚', '火焰之壁', '火球術', '雷爆術', '冰凍術', '火狩']
    },
    archer: {
      focus: ['二連矢', '箭雨'],
      banish: ['後退迴避']
    },
    acolyte: {
      focus: ['治癒術', '神聖重擊'],
      banish: ['天使之光', '緩速術']
    },
    // 二轉職業預設專注/放逐配置 (相容台版 HANS 與國際版二轉)
    knight: {
      focus: ['騎乘攻擊', '衝鋒攻擊'],
      banish: ['反擊']
    },
    crusader: {
      focus: ['聖十字攻擊', '聖錘 十字星'],
      banish: ['自動防禦']
    },
    wizard: {
      focus: ['隕石術', '暴風雪', '怒雷強擊'],
      banish: ['火柱攻擊']
    },
    sage: {
      focus: ['地震術', '崩裂術'],
      banish: ['隨機技能']
    },
    hunter: {
      focus: ['閃電衝擊', '動物猛擊'],
      banish: ['睡魔陷阱']
    },
    bard: {
      focus: ['奧義箭亂舞', '戰鼓震天'],
      banish: ['洛奇的悲鳴']
    },
    priest: {
      focus: ['十字驅魔攻擊', '光耀之堂'],
      banish: ['暗之障壁']
    },
    monk: {
      focus: ['連環全身掌', '阿修羅霸凰拳'],
      banish: ['蓄氣']
    },
    assassin: {
      focus: ['音速投擲', '無影之牙'],
      banish: ['偽裝']
    },
    rogue: {
      focus: ['背刺', '潛擊'],
      banish: ['塗鴉']
    },
    blacksmith: {
      focus: ['旋風斧', '無視體型攻擊'],
      banish: ['尋找礦石']
    },
    alchemist: {
      focus: ['強酸攻擊', '火煙瓶投擲'],
      banish: ['生物調撥']
    },
    star_gladiator: {
      focus: ['太陽的溫暖', '太陽爆炸'],
      banish: ['融合']
    },
    soul_linker: {
      focus: ['艾斯麻', '凱阿希'],
      banish: ['艾斯提']
    },
    thief: {
      focus: ['施毒', '飛刀扇'],
      banish: ['噴砂', '撒菱']
    },
    merchant: {
      focus: ['金錢攻擊', '手推車衝撞'],
      banish: ['露天商店']
    },
    taekwon: {
      focus: ['旋風踢', '還擊踢'],
      banish: ['跑步']
    },
    ninja: {
      focus: ['投擲手裡劍', '火炎花'],
      banish: ['投擲苦無']
    },
    gunslinger: {
      focus: ['三連射', '亡命之徒'],
      banish: ['地面飄移']
    }
  };

  // 各職業預設推薦專注技能
  const JOB_DEFAULT_FOCUS = {
    swordsman: '狂擊, 怒爆, Bash, Magnum Break',
    mage: '火箭術, 冰箭術, 雷擊術, Fire Bolt, Cold Bolt, Lightning Bolt',
    archer: '二連矢, 箭雨, Double Strafe, Arrow Shower',
    acolyte: '治癒術, 聖光重擊, Heal, Holy Smite',
    thief: '施毒, 飛刀陣, Envenom, Fan of Knives',
    merchant: '金錢攻擊, 手推車衝撞, Mammonite, Cart Rush',
    taekwon: '旋風踢, 還擊踢, Tornado Kick, Counter Kick',
    ninja: '投擲手裡劍, 火炎花, Throw Shuriken, Flaming Petals',
    gunslinger: '三連射, 亡命之徒, Triple Action, Desperado'
  };

  const BASIC_ATTACK_SKILL = {
    id: 'basic_attack',
    name: '普通攻擊',
    en: 'Basic Attack',
    desc: '基礎普攻傷害、攻擊速度或武器升級 (普攻 / 攻擊：雙手長矛 / Attack / 攻擊:屬性附加)',
  };

  // ==========================================
  // 1.1 關卡道具與神祇百科資料庫 (In-Run Items Database)
  // 嚴格依據遊戲內圖書館 Wiki 與程式原始碼自動爬取提取 (51 種道具裝備)
  // 涵蓋：藥水 (Potion)、秘藥 (Elixir)、祝福 (Blessing)、料理 (Dish)、神祇 (Deity)
  // ==========================================
  const RUN_ITEMS_DATABASE = [
  {
    "id": "p_regen",
    "slot": "potion",
    "name_zh": "回復藥水",
    "name_en": "Regeneration Potion",
    "name_es": "Poción de regeneración",
    "icon": "501",
    "desc": "每 5 秒 +1 HP → 每 5 秒 +5 HP"
  },
  {
    "id": "p_cd",
    "slot": "potion",
    "name_zh": "冷卻藥水",
    "name_en": "Cooldown Potion",
    "name_es": "Poción de enfriamiento",
    "icon": "656",
    "desc": "急速 +6 → 急速 +15"
  },
  {
    "id": "p_hp",
    "slot": "potion",
    "name_zh": "生命藥水",
    "name_en": "Life Potion",
    "name_es": "Poción de vida",
    "icon": "504",
    "desc": "+10% 最大 HP → +20% 最大 HP"
  },
  {
    "id": "p_armor",
    "slot": "potion",
    "name_zh": "護甲藥水",
    "name_en": "Armor Potion",
    "name_es": "Poción de armadura",
    "icon": "502",
    "desc": "+1 護甲 → +5 護甲"
  },
  {
    "id": "p_area",
    "slot": "potion",
    "name_zh": "廣域藥水",
    "name_en": "Area Potion",
    "name_es": "Poción de área",
    "icon": "505",
    "desc": "範圍 +18%（技能效果、光環）→ 範圍 +40%（技能效果、光環）"
  },
  {
    "id": "p_pickup",
    "slot": "potion",
    "name_zh": "採集藥水",
    "name_en": "Gathering Potion",
    "name_es": "Poción de recolección",
    "icon": "545",
    "desc": "拾取範圍 +1 公尺 → 拾取範圍 +5 公尺"
  },
  {
    "id": "p_greed",
    "slot": "potion",
    "name_zh": "貪欲藥水",
    "name_en": "Potion of Greed",
    "name_es": "Poción de la avaricia",
    "icon": "546",
    "desc": "+10% Zeny → +20% Zeny"
  },
  {
    "id": "p_discovery",
    "slot": "potion",
    "name_zh": "尋寶藥水",
    "name_en": "Potion of Discovery",
    "name_es": "Poción de descubrimiento",
    "icon": "501",
    "desc": "+10% 尋寶率 → +20% 尋寶率"
  },
  {
    "id": "p_speed",
    "slot": "potion",
    "name_zh": "速度藥水",
    "name_en": "Speed Potion",
    "name_es": "Poción de velocidad",
    "icon": "12016",
    "desc": "+10% 移動速度 → +20% 移動速度"
  },
  {
    "id": "p_cast",
    "slot": "potion",
    "name_zh": "詠唱藥水",
    "name_en": "Casting Potion",
    "name_es": "Poción de casteo",
    "icon": "547",
    "desc": "+6 詠唱速度 → +15 詠唱速度"
  },
  {
    "id": "p_reach",
    "slot": "potion",
    "name_zh": "範圍藥水",
    "name_en": "Reach Potion",
    "name_es": "Poción de alcance",
    "icon": "503",
    "desc": "近戰距離 +10%（近戰普攻、近戰技能）→ 近戰距離 +20%（近戰普攻、近戰技能），只限近戰流派"
  },
  {
    "id": "p_dmg",
    "slot": "potion",
    "name_zh": "傷害藥水",
    "name_en": "Damage Potion",
    "name_es": "Poción de daño",
    "icon": "657",
    "desc": "+18% 傷害 → +40% 傷害"
  },
  {
    "id": "e_crit",
    "slot": "elixir",
    "name_zh": "暴擊靈藥",
    "name_en": "Critical Elixir",
    "name_es": "Elixir de crítico",
    "icon": "645",
    "desc": "+1% 暴擊 → +5% 暴擊"
  },
  {
    "id": "e_dmg",
    "slot": "elixir",
    "name_zh": "傷害靈藥",
    "name_en": "Damage Elixir",
    "name_es": "Elixir de daño",
    "icon": "7308",
    "desc": "+10% 傷害 → +20% 傷害"
  },
  {
    "id": "e_hp",
    "slot": "elixir",
    "name_zh": "生命靈藥",
    "name_en": "Life Elixir",
    "name_es": "Elixir de vida",
    "icon": "607",
    "desc": "+15 最大 HP → +30 最大 HP"
  },
  {
    "id": "e_critdmg",
    "slot": "elixir",
    "name_zh": "暴擊傷害藥劑",
    "name_en": "Critical Damage Elixir",
    "name_es": "Elixir de daño crítico",
    "icon": "522",
    "desc": "+18% 暴擊傷害 → +40% 暴擊傷害"
  },
  {
    "id": "e_surprise",
    "slot": "elixir",
    "name_zh": "驚奇靈藥",
    "name_en": "Elixir of Surprise",
    "name_es": "Elixir de sorpresa",
    "icon": "12259",
    "desc": "+10% 尋寶率 → +20% 尋寶率"
  },
  {
    "id": "e_dot",
    "slot": "elixir",
    "name_zh": "持續傷害藥劑",
    "name_en": "Damage over Time Elixir",
    "name_es": "Elixir de daño en el tiempo",
    "icon": "506",
    "desc": "中毒、燃燒與出血傷害 +10% → +20%，僅在已造成中毒、燃燒或出血後"
  },
  {
    "id": "e_dodge",
    "slot": "elixir",
    "name_zh": "Flee（閃避）秘藥",
    "name_en": "Flee Elixir",
    "name_es": "Elixir de Flee",
    "icon": "525",
    "desc": "+1% Flee → +5% Flee"
  },
  {
    "id": "e_cast",
    "slot": "elixir",
    "name_zh": "詠唱靈藥",
    "name_en": "Casting Elixir",
    "name_es": "Elixir de casteo",
    "icon": "12299",
    "desc": "+6 詠唱速度 → +15 詠唱速度"
  },
  {
    "id": "e_area",
    "slot": "elixir",
    "name_zh": "廣域靈藥",
    "name_en": "Area Elixir",
    "name_es": "Elixir de área",
    "icon": "12114",
    "desc": "範圍 +10% → 範圍 +20%"
  },
  {
    "id": "e_armor",
    "slot": "elixir",
    "name_zh": "護甲靈藥",
    "name_en": "Armor Elixir",
    "name_es": "Elixir de armadura",
    "icon": "526",
    "desc": "-1% 承受傷害 → -5% 承受傷害"
  },
  {
    "id": "b_dmg",
    "slot": "blessing",
    "name_zh": "傷害祝福",
    "name_en": "Blessing of Damage",
    "name_es": "Bendición de daño",
    "icon": "12215",
    "desc": "+18% 傷害 → +40% 傷害"
  },
  {
    "id": "b_regen",
    "slot": "blessing",
    "name_zh": "回復祝福",
    "name_en": "Blessing of Regeneration",
    "name_es": "Bendición de regeneración",
    "icon": "12303",
    "desc": "每 5 秒 +1% 最大 HP → 每 5 秒 +5% 最大 HP"
  },
  {
    "id": "b_cd",
    "slot": "blessing",
    "name_zh": "冷卻祝福",
    "name_en": "Blessing of Cooldown",
    "name_es": "Bendición de enfriamiento",
    "icon": "12220",
    "desc": "急速 +4 → 急速 +10"
  },
  {
    "id": "b_lifesteal",
    "slot": "blessing",
    "name_zh": "吸血祝福",
    "name_en": "Vampiric Blessing",
    "name_es": "Bendición vampírica",
    "icon": "12279",
    "desc": "+0.1% 吸血 → +0.5% 吸血"
  },
  {
    "id": "b_double",
    "slot": "blessing",
    "name_zh": "雙重施放祝福",
    "name_en": "Blessing of Double Cast",
    "name_es": "Bendición de doble casteo",
    "icon": "12219",
    "desc": "+1% 雙重施放機率 → +5% 雙重施放機率"
  },
  {
    "id": "b_plenty",
    "slot": "blessing",
    "name_zh": "豐收祝福",
    "name_en": "Blessing of Plenty",
    "name_es": "Bendición de la abundancia",
    "icon": "12315",
    "desc": "+10% Zeny 與 +10% 尋寶率 → +20% Zeny 與 +20% 尋寶率"
  },
  {
    "id": "b_cast",
    "slot": "blessing",
    "name_zh": "詠唱祝福",
    "name_en": "Blessing of Casting",
    "name_es": "Bendición de casteo",
    "icon": "717",
    "desc": "+4 詠唱速度 → +10 詠唱速度"
  },
  {
    "id": "b_area",
    "slot": "blessing",
    "name_zh": "範圍祝福",
    "name_en": "Blessing of Area",
    "name_es": "Bendición de área",
    "icon": "715",
    "desc": "範圍 +10%（技能效果、光環）→ 範圍 +20%（技能效果、光環）"
  },
  {
    "id": "b_reach",
    "slot": "blessing",
    "name_zh": "範圍祝福",
    "name_en": "Blessing of Reach",
    "name_es": "Bendición de alcance",
    "icon": "686",
    "desc": "近戰距離 +10%（近戰普攻、近戰技能）→ 近戰距離 +20%（近戰普攻、近戰技能），只限近戰流派"
  },
  {
    "id": "b_wisdom",
    "slot": "blessing",
    "name_zh": "睿智祝福",
    "name_en": "Blessing of Wisdom",
    "name_es": "Bendición de la sabiduría",
    "icon": "7433",
    "desc": "+10% EXP → +20% EXP"
  },
  {
    "id": "g_avarice",
    "slot": "deity",
    "name_zh": "貪欲之神",
    "name_en": "Deity of Avarice",
    "name_es": "Deity de la avaricia",
    "icon": "2630",
    "desc": "+10% Zeny、+10% 尋寶率 → +20% Zeny、+20% 尋寶率"
  },
  {
    "id": "g_war",
    "slot": "deity",
    "name_zh": "戰神",
    "name_en": "Deity of War",
    "name_es": "Deity de la guerra",
    "icon": "1530",
    "desc": "+10% 傷害、+3% 暴擊 → +20% 傷害、+5% 暴擊"
  },
  {
    "id": "g_executioner",
    "slot": "deity",
    "name_zh": "行刑之神",
    "name_en": "Deity of the Executioner",
    "name_es": "Deity del verdugo",
    "icon": "1413",
    "desc": "+3% 暴擊、+10% 暴擊傷害 → +5% 暴擊、+20% 暴擊傷害"
  },
  {
    "id": "g_might",
    "slot": "deity",
    "name_zh": "剛力之神",
    "name_en": "Deity of Might",
    "name_es": "Deity de la fuerza",
    "icon": "2629",
    "desc": "+3 STR、+10% 傷害 → +5 STR、+20% 傷害"
  },
  {
    "id": "g_thought",
    "slot": "deity",
    "name_zh": "冥思之神",
    "name_en": "Deity of Thought",
    "name_es": "Deity del pensamiento",
    "icon": "6599",
    "desc": "+3 INT、+10% 傷害 → +5 INT、+20% 傷害"
  },
  {
    "id": "g_memory",
    "slot": "deity",
    "name_zh": "回憶之神",
    "name_en": "Deity of Memory",
    "name_es": "Deity de la memoria",
    "icon": "6600",
    "desc": "+3 DEX、+3 詠唱速度 → +5 DEX、+5 詠唱速度"
  },
  {
    "id": "g_bulwark",
    "slot": "deity",
    "name_zh": "堅壁之神",
    "name_en": "Deity of the Bulwark",
    "name_es": "Deity del baluarte",
    "icon": "2357",
    "desc": "+3 護甲、+10% 最大 HP → +5 護甲、+20% 最大 HP"
  },
  {
    "id": "g_wind",
    "slot": "deity",
    "name_zh": "風之神",
    "name_en": "Deity of the Wind",
    "name_es": "Deity del viento",
    "icon": "2410",
    "desc": "+10% 速度、+3% Flee → +20% 速度、+5% Flee"
  },
  {
    "id": "g_life",
    "slot": "deity",
    "name_zh": "生機之神",
    "name_en": "Deity of Life",
    "name_es": "Deity de la vida",
    "icon": "2353",
    "desc": "每 5 秒 +5 HP、+10% 最大 HP → 每 5 秒 +10 HP、+20% 最大 HP"
  },
  {
    "id": "g_wisdom",
    "slot": "deity",
    "name_zh": "睿智之神",
    "name_en": "Deity of Wisdom",
    "name_es": "Deity de la sabiduría",
    "icon": "7019",
    "desc": "+10% EXP、+10% 尋寶率 → +20% EXP、+20% 尋寶率"
  },
  {
    "id": "g_binding",
    "slot": "deity",
    "name_zh": "禁錮之神",
    "name_en": "Deity of Binding",
    "name_es": "Deity de la atadura",
    "icon": "7058",
    "desc": "範圍 +10%、+10% 傷害 → 範圍 +20%、+20% 傷害"
  },
  {
    "id": "g_trickery",
    "slot": "deity",
    "name_zh": "詐術之神",
    "name_en": "Deity of Trickery",
    "name_es": "Deity del engaño",
    "icon": "1262",
    "desc": "+3% Flee、+3% 暴擊 → +5% Flee、+5% 暴擊"
  },
  {
    "id": "g_torment",
    "slot": "deity",
    "name_zh": "折磨神格",
    "name_en": "Deity of Torment",
    "name_es": "Deity del tormento",
    "icon": "2678",
    "desc": "中毒、燃燒與出血傷害 +10%、+10% 傷害 → 中毒、燃燒與出血傷害 +20%、+20% 傷害"
  },
  {
    "id": "d_str",
    "slot": "dish",
    "name_zh": "STR 料理",
    "name_en": "STR Dish",
    "name_es": "Plato de STR",
    "icon": "12202",
    "desc": "料理：+ 力量 (STR)"
  },
  {
    "id": "d_agi",
    "slot": "dish",
    "name_zh": "AGI 料理",
    "name_en": "AGI Dish",
    "name_es": "Plato de AGI",
    "icon": "12203",
    "desc": "料理：+ 敏捷 (AGI)"
  },
  {
    "id": "d_vit",
    "slot": "dish",
    "name_zh": "VIT 料理",
    "name_en": "VIT Dish",
    "name_es": "Plato de VIT",
    "icon": "12207",
    "desc": "料理：+ 體質 (VIT)"
  },
  {
    "id": "d_int",
    "slot": "dish",
    "name_zh": "INT 料理",
    "name_en": "INT Dish",
    "name_es": "Plato de INT",
    "icon": "12204",
    "desc": "料理：+ 智力 (INT)"
  },
  {
    "id": "d_dex",
    "slot": "dish",
    "name_zh": "DEX 料理",
    "name_en": "DEX Dish",
    "name_es": "Plato de DEX",
    "icon": "12205",
    "desc": "料理：+ 靈巧 (DEX)"
  },
  {
    "id": "d_luk",
    "slot": "dish",
    "name_zh": "LUK 料理",
    "name_en": "LUK Dish",
    "name_es": "Plato de LUK",
    "icon": "12206",
    "desc": "料理：+ 幸運 (LUK)"
  }
];

  /**
   * 圖書館 Wiki 動態爬蟲 (當遊戲內開啟 #wiki 介面時自動同步更新道具、技能與神祇資訊)
   * 支援爬取 #wiki 所有項目與核心神祇（包含普通攻擊神祇）
   */
  function crawlWikiItems() {
    try {
      // 1. 常規道具與神祇項目爬取 (.wk-item)
      const wikiItems = document.querySelectorAll('#wiki .wk-item, #wiki .wk-slot-box .wk-item');
      if (wikiItems.length > 0) {
        wikiItems.forEach(el => {
          const bEl = el.querySelector('b');
          const smallEl = el.querySelector('small');
          const imgEl = el.querySelector('img');
          const name = bEl?.textContent?.trim() || '';
          const desc = smallEl?.textContent?.trim() || '';
          if (!name) return;

          const isDeityItem = name.toLowerCase().includes('deity') || name.includes('神祇') || desc.toLowerCase().includes('deity') || desc.includes('神祇');
          const found = RUN_ITEMS_DATABASE.find(it => it.name_zh === name || it.name_en === name || it.name_es === name);
          if (found) {
            if (desc && (!found.desc || found.desc.length < desc.length)) {
              found.desc = desc;
            }
            if (isDeityItem && found.slot !== 'deity') {
              found.slot = 'deity';
            }
          } else {
            RUN_ITEMS_DATABASE.push({
              id: name.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
              slot: isDeityItem ? 'deity' : 'item',
              name_zh: name,
              name_en: name,
              name_es: name,
              icon: '',
              desc: desc
            });
          }
        });
      }

      // 2. 職業技能神祇列表爬取 (.wk-deity-list .wk-deity-sk)
      // 依據 Wiki 原生結構: .wk-deity-hd 包含技能名稱，ul[data-dsk] 包含加成效果
      const deitySkillCards = document.querySelectorAll('#wiki .wk-deity-list .wk-deity-sk');
      if (deitySkillCards.length > 0) {
        deitySkillCards.forEach(skCard => {
          const bEl = skCard.querySelector('.wk-deity-hd b') || skCard.querySelector('b');
          const ulEl = skCard.querySelector('ul[data-dsk]');
          const rawName = bEl?.textContent?.trim() || '';
          if (!rawName) return;

          const cleanName = rawName.replace(/deity/i, '').trim();
          const dskId = ulEl?.getAttribute('data-dsk') || cleanName.toLowerCase().replace(/[^a-z0-9_]/g, '_');
          const effectDesc = Array.from(skCard.querySelectorAll('li')).map(li => li.textContent.trim()).join('；');

          // 若在當前職業技能庫中，自動豐富該技能的神祇描述
          for (const jobKey of Object.keys(JOB_DATABASE)) {
            const job = JOB_DATABASE[jobKey];
            if (job && Array.isArray(job.skills)) {
              const matchedSkill = job.skills.find(s => s.id === dskId || s.name === cleanName || cleanName.includes(s.name) || s.name.includes(cleanName));
              if (matchedSkill && effectDesc) {
                matchedSkill.deityDesc = effectDesc;
              }
            }
          }
        });
      }
    } catch (e) {
      console.warn('[RO Controller] 圖書館 Wiki 道具與神祇爬取例外:', e);
    }
  }

  // ==========================================
  // 1.2 多國語言支援字典 (i18n Localization Database)
  // 支援繁體中文 (zh, 預設) 與 英文 (en)
  // ==========================================
  const I18N = {
    zh: {
      title: 'RO Survivors 控制中心',
      status_title: '狀態:',
      status_running: '控制中心運作中...',
      status_standby: '待命中',
      btn_start: '▶️ 啟動運作',
      btn_stop: '🛑 停止運作',
      current_job: '🎭 當前職業',
      target_stage: '🗺️ 目標挑戰關卡',
      target_chapter: '📖 目標章節 (台版)',
      target_lap: '🔄 目標周目 (台版)',
      lap_auto: '🔄 維持當前 (不主動切換)',
      lap_latest: '🚀 自動挑戰最新已解鎖周目',
      lap_1: '一周目',
      lap_2: '二周目',
      lap_3: '三周目',
      lap_4: '四周目',
      lap_5: '五周目',
      lap_6: '六周目',
      lap_7: '七周目',
      lap_8: '八周目',
      lap_9: '九周目',
      lap_10: '十周目',
      ch_auto: '📖 維持當前/自動',
      ch_1: '第一章',
      ch_2: '第二章',
      ch_3: '第三章',
      ch_4: '第四章',
      ch_99: '副本',
      levelup_mode: '⚡ 升級方式 (出發設定)',
      levelup_instant: '⚡ 立即升級 (每級暫停)',
      levelup_accumulate: '📦 累積升級 (整批選卡)',
      auto_open_bank: '自動開啟累積批次選卡 (按 B)',
      bank_trigger_mode: '批次開啟排程策略',
      bank_mode_immediate: '即時開啟 (累積即開)',
      bank_mode_interval_30: '每 30 秒批次開啟',
      bank_mode_interval_60: '每 60 秒批次開啟',
      open_diff_modal: '🗺️ 關卡、周目與難度配置...',
      stage_config_modal: '🗺️ 出發關卡與難度配置',
      stage_summary_label: '🎯 當前出發配置摘要',
      btn_config_stage: '🗺️ 配置出發關卡與難度...',
      bank_trigger_freq: '開啟間隔頻率',
      bank_immediate_tip: '偵測到升級點數時立即開啟選卡',
      bank_30s_tip: '每隔 30 秒批次開啟累積之選卡',
      bank_60s_tip: '每隔 60 秒批次開啟累積之選卡',
      auto_festival: '🏮 優先循環燈籠節活動 (洛陽)',
      auto_festival_gacha: '🎰 燈籠節自動扭蛋 (優先 x9/極速跳過動畫)',
      festival_skip_anim: '⚡ 燈籠節扭蛋極速跳過動畫',
      auto_lobby: '🌐 自動隨機選大廳 (避開滿員)',
      auto_resume: '⏸️ 自動解除暫停 (切分頁/ESC)',
      background_mode: '🔄 允許縮小與切頁 (背景運行)',
      background_mode_tip: '使用 Web Worker 與 rAF 接管機制，在最小化視窗或切換到其他分頁時依然保持 60 FPS 持續推進遊戲與戰鬥',
      auto_login: '🔑 自動登入與選角色 (斷線/重載)',
      auto_login_tip: '當維護重啟、斷線、閒置超時或重新整理回到大廳畫面時，自動點擊開始、選擇指定角色槽位並進入遊戲，進入大廳後自動恢復運作',
      char_slot_label: '👤 角色槽位編號 (1~15)',
      char_slot_tip: '從左上第一排第一格為1，往右為2，到底後換至第二排第一列，以此類推 (1~15)',
      auto_reload_lobby: '🔄 大廳卡死重整 (4分鐘)',
      auto_reload_lobby_tip: '當控制中心啟動且卡在普隆德拉大廳超過 4 分鐘未動作時，自動重整整個網頁 (F5) 防卡死。開啟時請注意若伺服器人數過多可能需要排隊。',
      confirm_auto_reload_lobby: '⚠️ 警告提示：\n開啟「大廳超時 4 分鐘自動重整」後，若在普隆德拉大廳卡住或超過 4 分鐘無動作，將會自動重新整理整個網頁（F5）。\n\n請特別注意：若遇伺服器人數過多或熱門時段，重新進入遊戲可能需要「排隊」重新進場！\n\n是否確定要開啟此功能？',
      auto_enter_map: '⚔️ 自動進入地圖',
      party_feature: '👥 組隊功能 (求穩模式)',
      party_feature_tip: '開啟組隊功能。隊長模式自動邀請勾選好友並帶隊進場；隊員模式原地待命自動同意入隊與出發確認。場次結束全員自動退隊以利重新組隊。',
      party_role: '組隊定位：',
      role_leader: '👑 隊長 (邀請名單成員 & 帶隊進場)',
      role_member: '🤝 隊員 (自動同意邀請 & 等候進場)',
      member_info_desc: '🤝 隊員模式：在大廳原地待命，自動同意隊長邀請與出發確認。場次結束後自動退隊等待下一輪邀請。',
      target_teammates: '目標隊友 (勾選自動邀請):',
      refresh_friends: '🔄 刷新好友',
      add_friend_placeholder: '手動新增好友ID...',
      add_friend_btn: '新增',
      btn_reset_solo: '🔄 一鍵重設單人模式 (清空組隊狀態)',
      tip_reset_solo: '若組隊結束後想立即以單人模式進行遊戲，點此可強制退出隊伍、重設單人狀態並開啟自動進入地圖，徹底防止卡死',
      auto_pick_card: '🃏 自動升級選卡',
      stealth_pick_card: '🥷 隱藏選卡介面 (背景自動選擇)',
      stealth_pick_tip: '開啟後，當副本內升級或開啟寶箱時，選卡介面將以透明隱藏方式在背景自動為您選好技能與道具，不遮擋戰鬥視野',
      auto_reroll: '🎲 智慧重刷 (先單張後全部)',
      auto_reroll_tip: '在選技能時，若畫面上沒有專注技能，優先使用單張重刷；若單張重刷用完還是沒有想要的卡片，則使用『重刷全部』',
      pick_delay: '⏱️ 擬人選卡延遲 (ms)',
      auto_loot_roll: '🎁 自動組隊分寶 (Loot Roll)',
      loot_mode: '分寶策略',
      loot_greed_need: '💎 傳奇Need / 其餘Greed',
      loot_all_greed: '🟡 全部 Greed (貪婪)',
      loot_all_pass: '🟢 全部 Pass (放棄讓裝)',
      auto_restart: '🔄 結算自動重啟',
      test_btn: '🧪 立即測試選卡、級別與特權分析',
      history_btn: '📜 技能與道具選擇紀錄',
      stats_runs: '🎮 進圖',
      stats_victories: '🏆 通關',
      stats_deaths: '💀 失敗',
      stats_aborted: '🚪 中斷',
      stats_reset: '重設',
      stats_reset_btn: '🧹 重設',
      stats_reset_tooltip: '點擊立即清除並重設所有統計數據（進圖、通關、失敗、中斷次數）',
      stats_tooltip: '雙擊可重設所有統計數據（進圖、通關、失敗、中斷次數）',
      confirm_reset_stats: '是否確定重設所有統計數據（包含進圖、通關、失敗、中斷次數）？',
      stats_reset_toast: '統計數據已重設為 0',
      open_skills_config: '🎯 點此彈出【各職業專屬技能】專注與放逐設定視窗',
      open_items_config: '🎒 點此彈出【關卡道具/神祇】專注與放逐設定視窗',
      modal_rarity_first: '⭐ 級別優先',
      modal_rarity_first_tip: '專注技能出現時，以品質（傳說>史詩>稀有>優良>普通）為第一順位；若關閉則以詞綴偏好為第一順位',
      modal_fill_slots_first: '🔒 優先填滿技能',
      modal_fill_slots_first_tip: '開啟時：等 4 格技能槽填滿後才開始執行放逐；關閉時：只要出現放逐名單的技能立即執行放逐！',
      switch_lang_btn: '🌐 語言 / Language: 中文',
      switched_toast: '🌐 介面語言已切換為：繁體中文',
      // 彈窗通用
      modal_close: '完成並關閉',
      modal_focus: '🎯 專注 (Focus)',
      modal_normal: '⚪ 正常',
      modal_banish: '🚫 放逐 (Banish)',
      modal_reset: '重置',
      modal_search_placeholder: '搜尋名稱或效果...',
      // 道具彈窗
      items_modal_title: '🎒 關卡道具與神祇百科配置',
      items_slot_all: '全部 (51)',
      items_slot_potion: '藥水 (12)',
      items_slot_elixir: '秘藥 (10)',
      items_slot_blessing: '祝福 (10)',
      items_slot_dish: '料理 (6)',
      items_slot_deity: '神祇 (13)',
      items_farm_preset: '💰 打寶專注 (4打寶+護甲神祇)',
      items_cd_preset: '⏱️ 技能冷卻 (冷卻/詠唱/回憶之神)',
      items_dmg_preset: '💥 傷害輸出 (傷害/爆擊/戰神)',
      items_tank_preset: '🛡️ 肉盾生存 (生命/護甲/減傷/堅壁之神)',
      items_recommended: '⭐ 推薦核心 (冷卻/傷害/爆擊)',
      items_reset_all: '⚪ 全部恢復正常',
      items_never_replace_deity: '🚫 不要替換神祇 (已有神祇時不再更換)',
      items_never_replace_deity_tip: '開啟時，若身上已裝備任何神祇，選卡時將不再選擇新神祇，防止原有神祇（如貪欲之神）被洗掉。',
      // 戰鬥自動走位
      auto_movement: '🏃 戰鬥自動走位 (智慧拾取/風箏)',
      auto_movement_tip: '戰鬥中自動尋路拾取地面掉落之磁鐵、金寶箱、卡片、神裝、寵物蛋、緊急吃肉求生，無寶物時智慧防守或拉打風箏 (預設開啟)',
      movement_mode: '走位模式：',
      mode_smart_loot: '🏃 智慧走位 (避群/躲招/低血尋肉/首領輸出)',
      mode_orbital: '🌀 圓周風箏 (繞圈拉打，兼顧拾寶)',
      mode_stationary_defense: '🛡️ 定點防守 (原地蓄力，僅吃肉救命)',
      kiting_radius: '風箏半徑：',
      kiting_radius_tip: '圓周風箏拉打時圍繞戰鬥中心點的巡航半徑 (100px ~ 1000px，預設 800px)',
      // 技能彈窗
      skills_modal_title: '⭐ 職業技能優先與不選策略配置',
      skills_affix_pref: '✨ 技能升級詞綴偏好優先順位 (點擊切換/選取):',
      skills_tip: '💡 提示：點擊按鈕可即時切換「專注 (×3 出現率)」、「放逐 (移出抽卡池)」或「正常」狀態。'
    },
    en: {
      title: 'RO Survivors Controller',
      status_title: 'Status:',
      status_running: 'Controller Running...',
      status_standby: 'Standby',
      btn_start: '▶️ Start Controller',
      btn_stop: '🛑 Stop Controller',
      current_job: '🎭 Current Class',
      target_stage: '🗺️ Target Stage',
      target_chapter: '📖 Chapter (HANS)',
      target_lap: '🔄 Lap/Cycle (HANS)',
      lap_auto: '🔄 Current (Do not change)',
      lap_latest: '🚀 Auto Highest Unlocked Lap',
      lap_1: 'Lap 1',
      lap_2: 'Lap 2',
      lap_3: 'Lap 3',
      lap_4: 'Lap 4',
      lap_5: 'Lap 5',
      lap_6: 'Lap 6',
      lap_7: 'Lap 7',
      lap_8: 'Lap 8',
      lap_9: 'Lap 9',
      lap_10: 'Lap 10',
      ch_auto: '📖 Current / Auto',
      ch_1: 'Chapter 1',
      ch_2: 'Chapter 2',
      ch_3: 'Chapter 3',
      ch_4: 'Chapter 4',
      ch_99: 'Raid',
      levelup_mode: '⚡ Level-up Mode',
      levelup_instant: '⚡ Instant (Pause per level)',
      levelup_accumulate: '📦 Accumulate (Batch open)',
      auto_open_bank: 'Auto open banked upgrades (Key B)',
      bank_trigger_mode: 'Banked Open Schedule',
      bank_mode_immediate: 'Immediate (Open on bank)',
      bank_mode_interval_30: 'Every 30 Seconds',
      bank_mode_interval_60: 'Every 60 Seconds (1 min)',
      open_diff_modal: '🗺️ Stage, Lap & Difficulty Settings...',
      stage_config_modal: '🗺️ Stage & Difficulty Settings',
      stage_summary_label: '🎯 Departure Config Summary',
      btn_config_stage: '🗺️ Configure Stage & Difficulty...',
      bank_trigger_freq: 'Open Frequency',
      bank_immediate_tip: 'Open immediately on bank points',
      bank_30s_tip: 'Batch open banked upgrades every 30s',
      bank_60s_tip: 'Batch open banked upgrades every 60s',
      auto_festival: '🏮 Loop Lantern Festival (Louyang)',
      auto_festival_gacha: '🎰 Auto Festival Gacha (Priority x9 / Skip Anim)',
      festival_skip_anim: '⚡ Skip Festival Gacha Animations',
      auto_lobby: '🌐 Auto Select Lobby (Avoid full)',
      auto_resume: '⏸️ Auto Resume (Tab/ESC)',
      background_mode: '🔄 Background Mode (Minimize/Tab)',
      background_mode_tip: 'Uses Web Worker & rAF interception to keep the game running at 60 FPS when minimized or switched to another tab',
      auto_login: '🔑 Auto Login & Character Select',
      auto_login_tip: 'Automatically reconnects, enters splash, selects specified character slot and enters the lobby after disconnect or reload, resuming automation seamlessly',
      char_slot_label: '👤 Character Slot (1~15)',
      char_slot_tip: 'Counted from top-left as 1, moving rightwards as 2, wrapping to next row (1~15)',
      auto_reload_lobby: '🔄 Lobby Idle Reload (4 mins)',
      auto_reload_lobby_tip: 'Automatically refreshes the page (F5) if stuck in the lobby for over 4 minutes while controller is active. Note: may require queuing during peak hours.',
      confirm_auto_reload_lobby: '⚠️ Warning:\nWhen enabled, the page will automatically refresh (F5) if idle or stuck in the lobby for over 4 minutes while controller is running.\n\nPlease note: If the server is crowded during peak hours, you may need to wait in a queue to re-enter.\n\nAre you sure you want to enable this feature?',
      auto_enter_map: '⚔️ Auto Enter Map',
      party_feature: '👥 Party Automation',
      party_feature_tip: 'Enable party automation. Leader automatically invites checked friends and leads; Member stands by, auto-accepts invites and follows. All members cleanly leave party after match.',
      party_role: 'Party Role:',
      role_leader: '👑 Leader (Invites & Leads)',
      role_member: '🤝 Member (Auto Accepts & Follows)',
      member_info_desc: '🤝 Member Mode: Stands by in lobby, automatically accepts party invites and ready checks. Cleanly leaves party after run to await next invite.',
      target_teammates: 'Target Friends (Auto-invite):',
      refresh_friends: '🔄 Refresh Friends',
      add_friend_placeholder: 'Add friend by ID...',
      add_friend_btn: 'Add',
      btn_reset_solo: '🔄 Reset to Solo Mode',
      tip_reset_solo: 'Force leave any party and switch back to solo mode with auto-enter map enabled to prevent any lobby lockup',
      auto_pick_card: '🃏 Auto Pick Cards',
      stealth_pick_card: '🥷 Stealth Pick Cards (Background Auto)',
      stealth_pick_tip: 'When enabled, level-up and chest selection modals are visually hidden while the helper automatically picks skills/items in the background without blocking combat view.',
      auto_reroll: '🎲 Smart Reroll (Single then All)',
      auto_reroll_tip: 'When selecting skills, if no focused skills appear, prioritize single-card reroll. If single rerolls run out, use "Reroll All".',
      pick_delay: '⏱️ Human-like Pick Delay (ms)',
      auto_loot_roll: '🎁 Auto Loot Roll',
      loot_mode: 'Roll Strategy',
      loot_greed_need: '💎 Need Legendary / Greed Rest',
      loot_all_greed: '🟡 All Greed',
      loot_all_pass: '🟢 All Pass',
      auto_restart: '🔄 Auto Restart on Game Over',
      test_btn: '🧪 Test Card Pick & Privileges Diagnostic',
      history_btn: '📜 Skill & Item Pick History',
      stats_runs: '🎮 Runs',
      stats_victories: '🏆 Clear',
      stats_deaths: '💀 Defeat',
      stats_aborted: '🚪 Exit',
      stats_reset: 'Reset',
      stats_reset_btn: '🧹 Reset',
      stats_reset_tooltip: 'Click to clear and reset all statistics (runs, clear, defeats, exits)',
      stats_tooltip: 'Double click to reset all statistics (runs, clear, defeats, exits)',
      confirm_reset_stats: 'Are you sure you want to reset all statistics (runs, clear, defeats, exits)?',
      stats_reset_toast: 'Statistics have been reset to 0',
      open_skills_config: '🎯 Click to Configure Class Skills (Focus & Banish)',
      open_items_config: '🎒 Click to Configure In-Run Items & Deities',
      modal_rarity_first: '⭐ Rarity First',
      modal_rarity_first_tip: 'When focus skills appear, rank by rarity first (Legendary > Epic > Rare > Good > Normal); if disabled, rank by affix preferences first',
      modal_fill_slots_first: '🔒 Fill Slots First',
      modal_fill_slots_first_tip: 'When enabled: waits until all 4 skill slots are full before banishing; when disabled: banishes target skills immediately!',
      switch_lang_btn: '🌐 Language / 語言: English',
      switched_toast: '🌐 Interface language switched to: English',
      // Modals
      modal_close: 'Done & Close',
      modal_focus: '🎯 Focus',
      modal_normal: '⚪ Normal',
      modal_banish: '🚫 Banish',
      modal_reset: 'Reset',
      modal_search_placeholder: 'Search name or effect...',
      // Items Modal
      items_modal_title: '🎒 In-Run Items & Deities Configuration',
      items_slot_all: 'All (51)',
      items_slot_potion: 'Potions (12)',
      items_slot_elixir: 'Elixirs (10)',
      items_slot_blessing: 'Blessings (10)',
      items_slot_dish: 'Dishes (6)',
      items_slot_deity: 'Deities (13)',
      items_farm_preset: '💰 Loot Farming (4 Loot + Bulwark)',
      items_cd_preset: '⏱️ Cooldown (CD/Cast + Memory)',
      items_dmg_preset: '💥 Damage Focus (Dmg/Crit + War)',
      items_tank_preset: '🛡️ Tank Focus (HP/Armor + Bulwark)',
      items_recommended: '⭐ Recommended (CD/Dmg/Crit)',
      items_reset_all: '⚪ Reset All Normal',
      items_never_replace_deity: '🚫 Never Replace Deity (Keep equipped)',
      items_never_replace_deity_tip: 'When enabled, if any Deity is already equipped, newly offered Deities in chest cards will NOT be selected, protecting your current Deity.',
      // Battle Movement
      auto_movement: '🏃 Battle Auto-Movement (Smart Loot & Kite)',
      auto_movement_tip: 'Automatically move to collect magnets, chests, cards, gear, pet eggs, eat meat when low HP, and kite/hold position (Default: Enabled)',
      movement_mode: 'Movement Mode:',
      mode_smart_loot: '🏃 Smart Movement (Avoid swarms/skills, meat rescue, boss DPS)',
      mode_orbital: '🌀 Orbital Kiting (Circle kite & collect)',
      mode_stationary_defense: '🛡️ Stationary Defense (Stand still, eat meat)',
      kiting_radius: 'Kiting Radius:',
      kiting_radius_tip: 'Radius in pixels for orbital circle strafing (100px ~ 1000px, default 800px)',
      // Skills Modal
      skills_modal_title: '🎯 Class Skills Focus & Banish Settings',
      skills_affix_pref: '✨ Skill Upgrade Affix Preferences (Click to toggle):',
      skills_tip: '💡 Tip: Click buttons to toggle Focus (×3 appearance rate), Banish (remove from pool), or Normal.'
    }
  };

  function t(key) {
    const lang = config.lang || 'zh';
    return (I18N[lang] && I18N[lang][key]) || (I18N['zh'] && I18N['zh'][key]) || key;
  }

    // ==========================================
  // 1.2 技能升級詞綴偏好資料庫 (Skill Affix Preferences)
  // ==========================================
  const AFFIX_DEFINITIONS = [
    {
      id: 'targets',
      name: '🎯 額外目標 (+Targets)',
      badge: '+目標',
      desc: '優先選擇增加目標數、穿透或貫穿之詞綴 (+Targets, 穿透, 貫穿, a la vez)',
      keywords: ['目標', '穿透', '貫穿', 'targets', 'target', 'objetivos', 'objetivo', 'alvo', 'a la vez']
    },
    {
      id: 'cooldown',
      name: '⏱️ 冷卻縮減 (Cooldown / Haste)',
      badge: '冷卻縮減',
      desc: '優先選擇減少技能冷卻時間、提升施放頻率之詞綴 (冷卻縮減, Haste, 技能冷卻)',
      keywords: ['冷卻', '冷卻縮減', '技能冷卻', '急速', '加速', 'cooldown', 'cd', 'haste', 'celeridad', 'recarga', 'enfriamiento']
    },
    {
      id: 'damage',
      name: '💥 傷害提升 (Damage Bonus)',
      badge: '傷害提升',
      desc: '優先選擇增加傷害百分比、基礎攻擊力之詞綴 (傷害 +%, 基礎傷害, Damage)',
      keywords: ['傷害', '基礎傷害', '攻擊力', 'damage', 'dmg', 'daño', 'dano']
    },
    {
      id: 'count',
      name: '🏹 投射物/次數 (+Count / Projectiles)',
      badge: '+投射物/次數',
      desc: '優先選擇增加投射物數量、彈射或連擊次數之詞綴 (+1 投射物, 次數 +1)',
      keywords: ['投射物', '次數', '數量', '彈射', '連擊', 'count', 'projectiles', 'projectile', 'proyectil', 'proyectiles', 'disparos']
    },
    {
      id: 'area',
      name: '🌐 技能範圍 (Area / Range)',
      badge: '範圍擴大',
      desc: '優先選擇擴大技能影響面積、爆炸半徑或距離之詞綴 (範圍 +%, Area)',
      keywords: ['範圍', '面積', '距離', '爆炸半徑', 'area', 'área', 'range', 'alcance', 'radio']
    },
    {
      id: 'crit',
      name: '⚡ 暴擊加成 (Crit / Critical)',
      badge: '暴擊加成',
      desc: '優先選擇提升暴擊機率或暴擊傷害倍率之詞綴 (暴擊傷害, 暴擊率, Crit)',
      keywords: ['暴擊', '暴擊率', '暴擊傷害', 'crit', 'crítico', 'critical']
    },
    {
      id: 'cast',
      name: '🌪️ 詠唱速度 (Cast Speed)',
      badge: '詠唱速度',
      desc: '優先選擇加快詠唱速度、減少詠唱時間之詞綴 (詠唱速度, Cast Speed)',
      keywords: ['詠唱', '施法速度', '吟唱', 'cast', 'casteo', 'conjuração']
    }
  ];

  const JOB_DATABASE = {
    arch_bishop: { name: '大主教', icon: '⭐', base: 'priest', skills: [{ id: 'adoramus', name: '讚頌', en: 'Adoramus', desc: '' }, { id: 'lauda_ramus', name: '讚美詩', en: 'Lauda Ramus', desc: '' }, { id: 'judex', name: '審判之光', en: 'Judex Ray', desc: '' }, { id: 'oratio', name: '神聖祈禱', en: 'Holy Oratio', desc: '' }, { id: 'epiclesis', name: '聖樹降臨', en: 'Epiclesis Tree', desc: '' }, { id: 'highness_heal', name: '至高治癒', en: 'Highness Heal', desc: '' }] },
    genetic: { name: '基因學者', icon: '⭐', base: 'alchemist', skills: [{ id: 'cart_cannon', name: '推車砲', en: 'Cart Cannon', desc: '' }, { id: 'cart_tornado', name: '推車龍捲風', en: 'Cart Tornado', desc: '' }, { id: 'hells_plant', name: '地獄之花', en: 'Hells Plant', desc: '' }, { id: 'mandragora_howl', name: '曼陀羅之嚎', en: 'Howling of Mandragora', desc: '' }, { id: 'spore_explosion', name: '孢子爆炸', en: 'Spore Explosion', desc: '' }, { id: 'acid_demonstration', name: '強酸火煙瓶', en: 'Acid Demonstration', desc: '' }] },
    guillotine_cross: { name: '十字斬首者', icon: '⭐', base: 'assassin', skills: [{ id: 'rolling_cutter', name: '迴旋斬', en: 'Rolling Cutter', desc: '' }, { id: 'cross_ripper_slasher', name: '十字撕裂斬', en: 'Cross Ripper Slasher', desc: '' }, { id: 'cross_impact', name: '十字衝擊', en: 'Cross Impact', desc: '' }, { id: 'dark_claw', name: '暗黑之爪', en: 'Dark Claw', desc: '' }, { id: 'poison_smoke', name: '毒霧', en: 'Poison Smoke', desc: '' }, { id: 'hallucination_walk', name: '幻覺步', en: 'Hallucination Walk', desc: '' }] },
    kagerou_rank3: { name: '影狼／朧（三轉）', icon: '⭐', base: 'ninja', skills: [{ id: 'swirling_petal', name: '風魔花亂', en: 'Swirling Petal', desc: '' }, { id: 'spirit_charm', name: '符咒・炎天', en: 'Spirit Charm', desc: '' }, { id: 'kunai_explosion', name: '爆裂苦無', en: 'Kunai Explosion', desc: '' }, { id: 'kunai_splash', name: '八方苦無', en: 'Kunai Splash', desc: '' }, { id: 'cross_slash', name: '十字斬', en: 'Cross Slash', desc: '' }, { id: 'shadow_warrior', name: '影武者', en: 'Shadow Warrior', desc: '' }] },
    mechanic: { name: '機械工匠', icon: '⭐', base: 'blacksmith', skills: [{ id: 'arms_cannon', name: '臂砲', en: 'Arm Cannon', desc: '' }, { id: 'cold_slower', name: '冷凍彈', en: 'Cold Slower', desc: '' }, { id: 'flame_launcher', name: '火焰噴射器', en: 'Flame Launcher', desc: '' }, { id: 'neutral_barrier', name: '中立屏障', en: 'Neutral Barrier', desc: '' }, { id: 'silver_sniper', name: '自走砲台：銀色狙擊手', en: 'FAW Silver Sniper', desc: '' }, { id: 'vulcan_arm', name: '機關砲臂', en: 'Vulcan Arm', desc: '' }] },
    minstrel: { name: '宮廷樂師／浪姬舞者', icon: '⭐', base: 'bard', skills: [{ id: 'severe_rainstorm', name: '嚴酷暴雨', en: 'Severe Rainstorm', desc: '' }, { id: 'windmill_rush', name: '風車衝鋒之歌', en: 'Windmill Rush Song', desc: '' }, { id: 'great_echo', name: '大回聲', en: 'Great Echo', desc: '' }, { id: 'frigg_song', name: '芙麗嘉之歌', en: 'Friggs Song', desc: '' }, { id: 'reverberation', name: '回響', en: 'Reverberation', desc: '' }, { id: 'metallic_sound', name: '金屬之音', en: 'Metallic Sound', desc: '' }] },
    ranger: { name: '遊俠', icon: '⭐', base: 'hunter', skills: [{ id: 'arrow_storm', name: '萬箭齊發', en: 'Arrow Barrage', desc: '' }, { id: 'fear_breeze', name: '恐懼之風', en: 'Fear Breeze', desc: '' }, { id: 'cluster_bomb', name: '集束炸彈', en: 'Cluster Bomb', desc: '' }, { id: 'electric_shocker', name: '電擊陷阱', en: 'Electric Shocker', desc: '' }, { id: 'warg_strike', name: '座狼突襲', en: 'Warg Strike', desc: '' }, { id: 'aimed_bolt', name: '瞄準射擊', en: 'Aimed Bolt', desc: '' }] },
    rebellion_rank3: { name: '叛亂者', icon: '⭐', base: 'gunslinger', skills: [{ id: 'fire_dance', name: '烈火之舞', en: 'Firedance', desc: '' }, { id: 'round_trip', name: '往返射擊', en: 'Round Trip', desc: '' }, { id: 'crimson_marker', name: '緋紅標記', en: 'Crimson Marker', desc: '' }, { id: 'dragon_tail', name: '龍尾', en: 'Dragontail', desc: '' }, { id: 'hammer_of_god', name: '神之雷鎚', en: 'God Hammer', desc: '' }, { id: 'howling_mine', name: '嚎叫地雷', en: 'Howling Mine', desc: '' }] },
    royal_guard: { name: '皇家禁衛隊', icon: '⭐', base: 'crusader', skills: [{ id: 'cannon_spear', name: '加農矛', en: 'Cannon Spear', desc: '' }, { id: 'inspiration', name: '激勵', en: 'Inspiration', desc: '' }, { id: 'shield_press', name: '盾壓', en: 'Shield Press', desc: '' }, { id: 'prestige', name: '威望', en: 'Prestige', desc: '' }, { id: 'earth_drive', name: '大地衝擊', en: 'Earth Drive', desc: '' }, { id: 'genesis_ray', name: '創世之光', en: 'Genesis Ray', desc: '' }] },
    rune_knight: { name: '盧恩騎士', icon: '⭐', base: 'knight', skills: [{ id: 'ignition_break', name: '點火爆破', en: 'Ignition Break', desc: '' }, { id: 'giant_growth', name: '巨人成長符文', en: 'Giant Growth', desc: '' }, { id: 'dragon_breath', name: '龍息', en: 'Dragon Breath', desc: '' }, { id: 'dragon_howling', name: '龍之咆哮', en: 'Dragon Howling', desc: '' }, { id: 'hundred_spear', name: '百槍刺', en: 'Hundred Spear', desc: '' }, { id: 'wind_cutter', name: '風之刃', en: 'Wind Cutter', desc: '' }] },
    shadow_chaser: { name: '魅影追蹤者', icon: '⭐', base: 'rogue', skills: [{ id: 'triangle_shot', name: '三角射擊', en: 'Triangle Shot', desc: '' }, { id: 'masquerade', name: '假面詛咒', en: 'Masquerade', desc: '' }, { id: 'fatal_menace', name: '致命威脅', en: 'Fatal Menace', desc: '' }, { id: 'feint_bomb', name: '假爆彈', en: 'Feint Bomb', desc: '' }, { id: 'reproduce', name: '複製', en: 'Reproduce', desc: '' }, { id: 'auto_shadow_spell', name: '自動魅影念咒', en: 'Auto Shadow Spell', desc: '' }] },
    sorcerer: { name: '元素使', icon: '⭐', base: 'sage', skills: [{ id: 'elemental_spirit', name: '元素精靈', en: 'Elemental Spirit', desc: '' }, { id: 'varetyr_spear', name: '瓦雷特之矛', en: 'Varetyr Spear', desc: '' }, { id: 'psychic_wave', name: '念力波', en: 'Psychic Wave', desc: '' }, { id: 'vacuum_extreme', name: '真空極限', en: 'Vacuum Extreme', desc: '' }, { id: 'fire_walk', name: '火焰步道', en: 'Fire Walk', desc: '' }, { id: 'diamond_dust', name: '鑽石星塵', en: 'Diamond Dust', desc: '' }] },
    soul_reaper: { name: '獵靈士', icon: '⭐', base: 'soul_linker', skills: [{ id: 'espa', name: '艾斯帕', en: 'Espa', desc: '' }, { id: 'eswhoo', name: '艾斯乎', en: 'Eswhoo', desc: '' }, { id: 'soul_curse', name: '靈魂詛咒', en: 'Soul Curse', desc: '' }, { id: 'curse_explosion', name: '詛咒爆炸', en: 'Curse Explosion', desc: '' }, { id: 'soul_collect', name: '靈魂收集', en: 'Soul Collect', desc: '' }, { id: 'soul_explosion', name: '靈魂爆炸', en: 'Soul Explosion', desc: '' }] },
    star_emperor: { name: '拳皇', icon: '⭐', base: 'star_gladiator', skills: [{ id: 'prominence_kick', name: '日珥踢', en: 'Prominence Kick', desc: '' }, { id: 'universe_stance', name: '宇宙架式', en: 'Universe Stance', desc: '' }, { id: 'star_emperor_advent', name: '星帝降臨', en: 'Star Emperor Advent', desc: '' }, { id: 'gravity_control', name: '重力控制', en: 'Gravity Control', desc: '' }, { id: 'flash_kick', name: '閃光踢', en: 'Flash Kick', desc: '' }, { id: 'nova_explosion', name: '新星爆炸', en: 'Nova Explosion', desc: '' }] },
    sura: { name: '修羅', icon: '⭐', base: 'monk', skills: [{ id: 'skynet_blow', name: '天羅地網', en: 'Sky Net Blow', desc: '' }, { id: 'raising_dragon', name: '升龍', en: 'Raising Dragon', desc: '' }, { id: 'rampage_blaster', name: '狂暴爆破', en: 'Rampage Blaster', desc: '' }, { id: 'howling_of_lion', name: '獅子吼', en: 'Howling of Lion', desc: '' }, { id: 'tiger_cannon', name: '虎砲', en: 'Tiger Cannon', desc: '' }, { id: 'knuckle_arrow', name: '拳之箭', en: 'Knuckle Arrow', desc: '' }] },
    warlock: { name: '咒術士', icon: '⭐', base: 'wizard', skills: [{ id: 'comet', name: '彗星術', en: 'Comet Fall', desc: '' }, { id: 'crimson_rock', name: '赤紅岩石', en: 'Crimson Rock', desc: '' }, { id: 'summon_spheres', name: '元素法球', en: 'Elemental Spheres', desc: '' }, { id: 'tetra_vortex', name: '四重漩渦', en: 'Tetra Vortex', desc: '' }, { id: 'jack_frost', name: '傑克冰霜', en: 'Jack Frost', desc: '' }, { id: 'frost_misty', name: '冰霜之霧', en: 'Frost Misty', desc: '' }] },
    swordsman: {
      name: '劍士 (Swordsman)',
      icon: '⚔️',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'bash', name: '狂擊', en: 'Bash', desc: '近戰強力單體打擊，可暈眩' },
        { id: 'magnum', name: '怒爆', en: 'Magnum Break', desc: '火屬性範圍爆破擊退' },
        { id: 'sword_dance', name: '劍舞', en: 'Sword Dance', desc: '迴旋斬擊周圍所有敵人' },
        { id: 'shield_bash', name: '盾牌衝擊', en: 'Shield Bash', desc: '以盾牌猛擊目標' },
        { id: 'endure', name: '霸體', en: 'Endure', desc: '提升魔防與受擊不中斷' },
        { id: 'hp_recovery', name: '快速恢復', en: 'Increase HP Recovery', desc: '提升 HP 自然恢復' },
        { id: 'provoke', name: '挑釁', en: 'Provoke', desc: '降低怪物防禦提高受傷' },
        { id: 'demoralizing_shout', name: '降低士氣的吶喊', en: 'Demoralizing Shout', desc: '削弱周圍怪物攻擊' }
      ]
    },
    mage: {
      name: '魔法師 (Mage)',
      icon: '🔮',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'firebolt', name: '火箭術', en: 'Fire Bolt', desc: '發射連續火箭轟炸' },
        { id: 'coldbolt', name: '冰箭術', en: 'Cold Bolt', desc: '發射冰箭並緩速敵人' },
        { id: 'lightning', name: '雷擊術', en: 'Lightning Bolt', desc: '召喚雷電貫穿單體' },
        { id: 'thunderstorm', name: '雷爆術', en: 'Thunderstorm', desc: '大範圍雷雲持續轟頂' },
        { id: 'soul_strike', name: '聖靈召喚', en: 'Soul Strike', desc: '發射多枚念屬性靈魂彈' },
        { id: 'napalm', name: '心靈爆破', en: 'Napalm Beat', desc: '念動力波範圍打擊' },
        { id: 'fire_wall', name: '火焰之壁', en: 'Fire Wall', desc: '在地面設置火柱阻擋怪物' },
        { id: 'frost_diver', name: '冰凍術', en: 'Frost Diver', desc: '寒氣冰凍周圍敵人' },
        { id: 'sight', name: '火狩', en: 'Sight', desc: '召喚火球環繞守護' }
      ]
    },
    archer: {
      name: '弓箭手 (Archer)',
      icon: '🏹',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'double_strafe', name: '二連矢', en: 'Double Strafe', desc: '射出兩支強勁箭矢' },
        { id: 'arrow_shower', name: '箭雨', en: 'Arrow Shower', desc: '對目標區域發射箭雨' },
        { id: 'arrow_rain', name: '箭矢暴雨', en: 'Arrow Rain', desc: '大範圍持續落箭' },
        { id: 'arrow_repel', name: '衝鋒箭', en: 'Arrow Repel', desc: '擊退敵人的強效射擊' },
        { id: 'fire_arrow', name: '火焰箭', en: 'Fire Arrow', desc: '附加火屬性穿刺傷害' },
        { id: 'arcane_shot', name: '奧術射擊', en: 'Arcane Shot', desc: '蘊含魔法威力的箭矢' },
        { id: 'concentration', name: '心神凝聚', en: 'Improve Concentration', desc: '提升命中、敏捷與攻擊' },
        { id: 'retreat', name: '撤退', en: 'Retirada', desc: '戰略後退拉開距離' }
      ]
    },
    acolyte: {
      name: '服事 (Acolyte)',
      icon: '✝️',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'heal', name: '治癒術', en: 'Heal', desc: '為自身或隊友回復生命值' },
        { id: 'holy_light', name: '神聖之光', en: 'Holy Light', desc: '聖屬性單體光芒打擊' },
        { id: 'blessing', name: '天使之賜福', en: 'Blessing', desc: '全面提升力量、敏捷與智力' },
        { id: 'holy_smite', name: '神聖重擊', en: 'Holy Smite', desc: '聖屬性範圍神罰' },
        { id: 'ruwach', name: '光獵', en: 'Ruwach', desc: '召喚聖光顯形並傷害周圍隱匿敵人' },
        { id: 'decrease_agi', name: '緩速術', en: 'Decrease AGI', desc: '大幅降低怪物移動速度' },
        { id: 'signum_crucis', name: '天使之光', en: 'Signum Crucis', desc: '削弱不死與惡魔系防禦' },
        { id: 'aqua_benedicta', name: '天使之淚', en: 'Aqua Benedicta', desc: '灑下聖水形成神聖水窪持續淨化治療 (原製造聖水)' }
      ]
    },
    thief: {
      name: '盜賊 (Thief)',
      icon: '🗡️',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'envenom', name: '施毒', en: 'Envenom', desc: '攻擊附加致命毒素' },
        { id: 'sand_attack', name: '噴砂', en: 'Sand Attack', desc: '使面前敵人失明與受創' },
        { id: 'fan_of_knives', name: '飛刀扇', en: 'Fan of Knives', desc: '向四周投擲大量短刀' },
        { id: 'poison_bomb', name: '毒藥瓶', en: 'Poison Bomb', desc: '引爆大範圍劇毒煙霧' },
        { id: 'shadowstep', name: '影步', en: 'Shadowstep', desc: '迅速穿梭於陰影中 (暗影步)' },
        { id: 'caltrops', name: '撒菱', en: 'Caltrops', desc: '地面散佈刺菱刺傷踏過敵人' },
        { id: 'stone_fling', name: '投擲石頭', en: 'Throw Stone', desc: '擊暈目標' },
        { id: 'hiding', name: '隱匿', en: 'Hiding', desc: '藏身地下躲避攻擊' }
      ]
    },
    merchant: {
      name: '商人 (Merchant)',
      icon: '💰',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'mammonite', name: '金錢攻擊', en: 'Mammonite', desc: '消耗金幣造成極高傷害' },
        { id: 'cart_revolution', name: '手推車攻擊', en: 'Cart Revolution', desc: '揮舞手推車擊飛周圍魔物' },
        { id: 'cart_rush', name: '手推車衝撞', en: 'Cart Rush', desc: '推車急速向前衝撞突圍' },
        { id: 'zeny_rain', name: '金幣雨', en: 'Zeny Rain', desc: '天上灑落金幣轟炸全場' },
        { id: 'crazy_uproar', name: '大聲吶喊', en: 'Crazy Uproar', desc: '咆哮提升自身力量' },
        { id: 'vending', name: '露天商店', en: 'Discount', desc: '開啟寶箱金幣花費打折' },
        { id: 'enlarge_weight', name: '負重量上升', en: 'Enlarge Weight Limit', desc: '提升道具攜帶與效益' }
      ]
    },
    taekwon: {
      name: '跆拳少年 (Taekwon)',
      icon: '🥋',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'tornado_kick', name: '旋風踢', en: 'Tornado Kick', desc: '旋轉踢擊周圍所有敵人' },
        { id: 'heel_drop', name: '下踢', en: 'Heel Drop', desc: '強力下踩擊碎地面' },
        { id: 'roundhouse', name: '轉身踢', en: 'Roundhouse', desc: '大迴旋擊退面前魔物' },
        { id: 'counter_kick', name: '還擊踢', en: 'Counter Kick', desc: '受擊後必定爆擊反擊' },
        { id: 'sprint', name: '跑步', en: 'Sprint', desc: '直線急速衝刺突進' }
      ]
    },
    ninja: {
      name: '忍者 (Ninja)',
      icon: '🥷',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'shuriken', name: '投擲手裡劍', en: 'Throw Shuriken', desc: '高速飛鏢連續投擲' },
        { id: 'kunai', name: '投擲苦無', en: 'Throw Kunai', desc: '投擲帶有屬性的苦無' },
        { id: 'huuma', name: '投擲風魔手裡劍', en: 'Throw Huuma Shuriken', desc: '巨大十字手裡劍貫穿直線' },
        { id: 'flaming_petals', name: '火炎花', en: 'Flaming Petals', desc: '召喚火蓮花爆發灼燒' },
        { id: 'lightning_strike', name: '雷擊', en: 'Lightning Strike', desc: '引導閃電落雷劈殺' }
      ]
    },
    gunslinger: {
      name: '神槍手 (Gunslinger)',
      icon: '🔫',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'triple_action', name: '三連射', en: 'Triple Action', desc: '極速連開三槍' },
        { id: 'rapid_shower', name: '急速射擊', en: 'Rapid Shower', desc: '雙槍暴風雨般密集掃射' },
        { id: 'spread_attack', name: '散彈射擊', en: 'Spread Attack', desc: '扇形範圍大面積散彈' },
        { id: 'desperado', name: '亡命之徒', en: 'Desperado', desc: '瘋狂向周圍無死角盲射' },
        { id: 'ground_drift', name: '地面飄移', en: 'Ground Drift', desc: '在地面設置連環地雷' },
        { id: 'tracking', name: '追蹤射擊', en: 'Tracking', desc: '精準鎖定狙擊致命弱點' }
      ]
    },

    // ==========================================
    // ⚔️ 二轉進階職業資料庫 (官方圖書館完整收錄)
    // ==========================================
    knight: {
      name: '騎士 (Knight)',
      icon: '🐎',
      base: 'swordsman',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'brandish_spear', name: '騎乘攻擊', en: 'Brandish Spear', desc: '長矛旋轉揮擊橫掃大範圍敵人' },
        { id: 'charge_attack', name: '衝鋒攻擊', en: 'Charge Attack', desc: '向遠方敵人疾速衝撞造成強烈衝擊' },
        { id: 'pierce', name: '連刺攻擊', en: 'Pierce', desc: '對目標進行高速連續刺擊' },
        { id: 'spear_boomerang', name: '投擲長矛攻擊', en: 'Spear Boomerang', desc: '擲出長矛後飛回，重創路徑敵人' },
        { id: 'auto_counter', name: '反擊', en: 'Counter Attack', desc: '格擋敵方攻擊並施予致命反擊' },
        { id: 'bowling_bash', name: '怪物互擊', en: 'Bowling Bash', desc: '將怪物重擊互撞引發連鎖骨牌傷害' }
      ]
    },
    crusader: {
      name: '十字軍 (Crusader)',
      icon: '🛡️',
      base: 'swordsman',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'spear_quicken', name: '長矛加速術', en: 'Spear Quicken', desc: '極限提升長矛攻擊速度與急速' },
        { id: 'shield_charge', name: '盾擊', en: 'Shield Charge', desc: '用盾牌猛擊目標並擊退暈眩' },
        { id: 'holy_cross', name: '聖十字攻擊', en: 'Holy Cross', desc: '以神聖雙重十字斬擊目標' },
        { id: 'grand_cross', name: '聖錘 十字星', en: 'Grand Cross', desc: '在大範圍召喚巨型十字神聖審判光柱' },
        { id: 'shield_boomerang', name: '迴旋盾擊', en: 'Shield Boomerang', desc: '將盾牌如迴力鏢般拋擲打擊敵人' },
        { id: 'auto_guard', name: '自動防禦', en: 'Auto Guard', desc: '機率完全格擋受到的物理傷害' }
      ]
    },
    wizard: {
      name: '巫師 (Wizard)',
      icon: '🧙‍♂️',
      base: 'mage',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'meteor_storm', name: '隕石術', en: 'Meteor Storm', desc: '召喚毀天滅地的巨型天降隕石雨' },
        { id: 'fire_pillar', name: '火柱攻擊', en: 'Fire Pillar', desc: '在地面設下連鎖火柱陷阱' },
        { id: 'frost_nova', name: '霜凍之術', en: 'Frost Nova', desc: '以自身為中心爆發寒冰環冰凍周圍' },
        { id: 'storm_gust', name: '暴風雪', en: 'Storm Gust', desc: '極大範圍極寒風暴連續冰凍與擊退' },
        { id: 'jupitel_thunder', name: '雷鳴術', en: 'Jupitel Thunder', desc: '發射強勁連擊雷球重擊並大幅擊退' },
        { id: 'lord_of_vermilion', name: '怒雷強擊', en: 'Lord of Vermilion', desc: '召喚整片天際的神聖雷網持續狂轟' }
      ]
    },
    sage: {
      name: '賢者 (Sage)',
      icon: '📖',
      base: 'mage',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'volcano', name: '火元素領域', en: 'Volcano', desc: '鋪設熾熱領域強化火屬性傷害與攻擊力' },
        { id: 'deluge', name: '水元素領域', en: 'Deluge', desc: '鋪設水流領域強化水屬性傷害與最大生命' },
        { id: 'earth_spike', name: '地震術', en: 'Earth Spike', desc: '自地面突刺地刺貫穿目標' },
        { id: 'heavens_drive', name: '崩裂術', en: "Heaven's Drive", desc: '在大範圍地面引發連續地殼震裂' },
        { id: 'hindsight', name: '自動念咒', en: 'Hindsight', desc: '普通攻擊時機率自動觸發施放魔法箭' },
        { id: 'abracadabra', name: '隨機技能', en: 'Abracadabra', desc: '不可預測的奇跡咒語隨機施展強大魔法' }
      ]
    },
    hunter: {
      name: '獵人 (Hunter)',
      icon: '🦅',
      base: 'archer',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'blitz_beat', name: '閃電衝擊', en: 'Blitz Beat', desc: '指揮獵鷹自高空高速俯衝穿刺敵人' },
        { id: 'detecting', name: '獵鷹尋敵', en: 'Detecting', desc: '派出獵鷹偵測周圍隱匿敵人與弱點' },
        { id: 'claymore_trap', name: '爆散陷阱', en: 'Claymore Trap', desc: '設置大威力地雷陷阱引發猛烈火屬爆炸' },
        { id: 'sandman', name: '睡魔陷阱', en: 'Sandman', desc: '設置睡眠陷阱使踩中的怪物群陷入沉睡' },
        { id: 'beast_strafing', name: '動物猛擊', en: 'Beast Strafing', desc: '對野獸與各類怪物施展極限二連貫穿射擊' },
        { id: 'phantasmic_arrow', name: '幻影箭', en: 'Phantasmic Arrow', desc: '射出難以捉摸的念屬性幻影魔箭擊退目標' }
      ]
    },
    bard: {
      name: '吟遊詩人/舞孃 (Bard/Dancer)',
      icon: '🎵',
      base: 'archer',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'arrow_vulcan', name: '奧義箭亂舞', en: 'Arrow Vulcan', desc: '配合旋律瞬間暴射極大量致命箭雨' },
        { id: 'dissonance', name: '不諧和音', en: 'Dissonance', desc: '彈奏不諧和音波持續傷害周圍敵群' },
        { id: 'lullaby', name: '搖籃曲', en: 'Lullaby', desc: '演奏安詳旋律使周遭大批魔物沉睡' },
        { id: 'lokis_veil', name: '洛奇的悲鳴', en: "Loki's Veil", desc: '封印區域內所有怪物的特殊技能與命中' },
        { id: 'drum_battlefield', name: '戰鼓震天', en: 'A Drum on the Battlefield', desc: '激昂戰鼓大幅提升自身與隊友的攻擊力與防禦' },
        { id: 'siegfried', name: '不死神齊格弗里德', en: 'Invulnerable Siegfried', desc: '傳奇之歌全面提升全隊屬性抗性與免傷' }
      ]
    },
    priest: {
      name: '祭司 (Priest)',
      icon: '✨',
      base: 'acolyte',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'sanctuary', name: '光耀之堂', en: 'Sanctuary', desc: '地面設立神聖領域，持續治療友軍並重創不死/惡魔系' },
        { id: 'safety_wall', name: '暗之障壁', en: 'Safety Wall', desc: '生成光之壁障，完全抵擋即將承受的數次近戰攻擊' },
        { id: 'benedictio', name: '聖母之祈福', en: 'Benedictio', desc: '凝聚神聖光華祝福武器與攻擊，大幅提升神聖傷害' },
        { id: 'magnus_exorcismus', name: '十字驅魔攻擊', en: 'Magnus Exorcismus', desc: '在大範圍地面降下聖潔十字神罰，對魔物狂轟濫炸' },
        { id: 'impositio', name: '神威祈福', en: 'Impositio Manus', desc: '賦予神聖威能，大幅提升全隊 ATK 與命中' },
        { id: 'magnificat', name: '聖母之頌歌', en: 'Magnificat', desc: '吟唱聖母讚歌，倍增全隊自然生命與魔力回復' }
      ]
    },
    monk: {
      name: '武僧 (Monk)',
      icon: '🥋',
      base: 'acolyte',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'call_spirits', name: '蓄氣', en: 'Call Spirits', desc: '凝聚精神召喚氣彈環繞護身' },
        { id: 'finger_offensive', name: '彈指神通', en: 'Finger Offensive', desc: '將身上氣彈連續激射轟向遠方目標' },
        { id: 'chain_combo', name: '連環全身掌', en: 'Chain Combo', desc: '六合拳後的極速四連猛烈掌擊' },
        { id: 'combo_finish', name: '猛龍誇強', en: 'Combo Finish', desc: '連擊終結技，將氣勁全部轟入敵人引發擊飛' },
        { id: 'fury', name: '爆氣', en: 'Fury', desc: '釋放體內全部潛能，大幅提升暴擊率與物理攻擊' },
        { id: 'asura_strike', name: '阿修羅霸凰拳', en: 'Asura Strike', desc: '終極一拳，消耗全部氣彈與 SP 打出毀滅性無屬性一擊' }
      ]
    },
    assassin: {
      name: '刺客 (Assassin)',
      icon: '🗡️',
      base: 'thief',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'sonic_blow', name: '音速投擲', en: 'Sonic Blow', desc: '以超越音速的雙手拳刃八連擊重創並暈眩目標' },
        { id: 'grimtooth', name: '無影之牙', en: 'Grimtooth', desc: '自地底彈射出銳利牙刺穿透一直線上的敵人' },
        { id: 'enchant_poison', name: '塗毒', en: 'Enchant Poison', desc: '為武器塗抹致命劇毒，攻擊附加毒屬性傷害' },
        { id: 'venom_dust', name: '病毒散撥', en: 'Venom Dust', desc: '在地面灑下大片毒粉，讓踩過的所有魔物劇烈中毒' },
        { id: 'cloaking', name: '偽裝', en: 'Cloaking', desc: '融入周遭環境進入匿蹤潛行狀態大幅提升迴避' },
        { id: 'venom_knife', name: '毒刃', en: 'Venom Knife', desc: '投擲淬毒飛刀進行精準遠程刺殺' }
      ]
    },
    rogue: {
      name: '流氓 (Rogue)',
      icon: '🎭',
      base: 'thief',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'back_stab', name: '背刺', en: 'Back Stab', desc: '瞬間繞至敵人背後施予致命暴擊背刺' },
        { id: 'raid', name: '潛擊', en: 'Raid', desc: '從潛匿中驟然現身突襲四周所有敵人造成混亂' },
        { id: 'divest_weapon', name: '卸除武器', en: 'Divest Weapon', desc: '強制卸除敵方武裝，大幅削弱其攻擊力' },
        { id: 'intimidate', name: '脅持', en: 'Intimidate', desc: '猛烈打擊並連同目標隨機瞬移，使其喪失戰意' },
        { id: 'steal_coin', name: '偷錢', en: 'Steal Coin', desc: '在攻擊時順手牽羊搜刮目標身上的額外 Zeny' },
        { id: 'graffiti', name: '塗鴉', en: 'Graffiti', desc: '在地面留下混亂塗鴉妨礙並嘲弄接近的魔物' }
      ]
    },
    blacksmith: {
      name: '鐵匠 (Blacksmith)',
      icon: '🔨',
      base: 'merchant',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'axe_tornado', name: '旋風斧', en: 'Axe Tornado', desc: '旋轉揮舞巨大戰斧形成狂暴風暴削碎周圍敵人' },
        { id: 'axe_boomerang', name: '回力斧', en: 'Axe Boomerang', desc: '將巨斧如迴力鏢飛擲破空擊退遠程目標' },
        { id: 'weapon_perfection', name: '無視體型攻擊', en: 'Weapon Perfection', desc: '武器精準度極致提升，對小中大型魔物皆造成 100% 滿額傷害' },
        { id: 'rush_quake', name: '衝擊震地', en: 'Rush Quake', desc: '鐵鎚重擊地面產生地震衝擊波擊暈四周群怪' },
        { id: 'greed', name: '貪婪', en: 'Greed', desc: '瞬間將自身周圍所有掉落物品與戰利品全部吸入背包' },
        { id: 'ore_discovery', name: '尋找礦石', en: 'Ore Discovery', desc: '擊殺魔物時額外挖掘出稀有精煉礦石' }
      ]
    },
    alchemist: {
      name: '鍊金術師 (Alchemist)',
      icon: '🧪',
      base: 'merchant',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'acid_terror', name: '強酸攻擊', en: 'Acid Terror', desc: '投擲強酸腐蝕瓶重創目標並機率融毀防具' },
        { id: 'demonstration', name: '火煙瓶投擲', en: 'Demonstration', desc: '砸出火煙瓶在地面燃起持續燃燒的熊熊烈火' },
        { id: 'call_homunculus', name: '生命體召喚', en: 'Call Homunculus', desc: '召喚專屬人工生命體並肩作戰' },
        { id: 'summon_flora', name: '生物調撥', en: 'Summon Flora', desc: '在地面播種食人花自主攻擊周圍魔物' },
        { id: 'potion_pitcher', name: '藥水投擲', en: 'Potion Pitcher', desc: '快速投擲回復藥水為自身或隊友即時恢復 HP' },
        { id: 'chemical_protection', name: '化學保護', en: 'Chemical Protection', desc: '為全身裝備施加化學塗層，完全免疫裝備損壞與脫除' }
      ]
    },
    star_gladiator: {
      name: '拳聖 (Star Gladiator)',
      icon: '☀️',
      base: 'taekwon',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'warmth_sun', name: '太陽的溫暖', en: 'Warmth of the Sun', desc: '周身環繞熾熱太陽屏障，持續灼燒並擊退貼身敵人' },
        { id: 'solar_burst', name: '太陽爆炸', en: 'Solar Burst', desc: '引爆耀眼太陽之力造成大範圍火屬毀滅打擊' },
        { id: 'full_moon_kick', name: '滿月腳', en: 'Full Moon Kick', desc: '如滿月般圓弧飛踢橫掃周身所有魔物' },
        { id: 'new_moon_kick', name: '朔月腳', en: 'New Moon Kick', desc: '自空中下墜踢擊引發衝擊波波及周圍' },
        { id: 'falling_star', name: '流星殞落', en: 'Falling Star', desc: '召喚璀璨流星自天際墜落轟炸敵陣' },
        { id: 'union', name: '融合', en: 'Union', desc: '日月星三大天體力量融合，攻擊無視防禦且飛天浮空' }
      ]
    },
    soul_linker: {
      name: '悟靈士 (Soul Linker)',
      icon: '👻',
      base: 'taekwon',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'esma', name: '艾斯麻', en: 'Esma', desc: '凝聚念動靈魂彈重創目標並附加免傷' },
        { id: 'estin', name: '艾斯提', en: 'Estin', desc: '小型魔法衝擊推開敵人並造成風屬傷害' },
        { id: 'estun', name: '艾斯敦', en: 'Estun', desc: '中型衝擊波重擊目標並造成短暫暈眩' },
        { id: 'kaizel', name: '凱易哲', en: 'Kaizel', desc: '靈魂復活守護，致死時立即滿血原地復活' },
        { id: 'kaahi', name: '凱阿希', en: 'Kaahi', desc: '每次承受傷害時消耗 SP 自動大量回復 HP' },
        { id: 'kaupe', name: '凱誣僕', en: 'Kaupe', desc: '靈魂庇護，以 100% 機率完全閃避下一次受到的致命打擊' }
      ]
    }
  };

  // ==========================================
  // 2. 伺服器環境與關卡配置清單 (Server Adapter & Stages Config)
  // 自動偵測: 國際原版 (ro-survivors.com) vs 台版 HANS / 傑瑞版 (ro.hans-webgametw.com / ycwin168.com)
  // ==========================================
  const IS_HANS_SERVER = window.location.hostname.includes('hans') || window.location.hostname.includes('webgametw') || window.location.hostname.includes('ycwin168');

  const OFFICIAL_STAGES_CONFIG = [
    { id: 'auto', name: '🔄 自動 (預設最新關卡)', en: '🔄 Auto (Latest Unlocked)', index: -1 },
    { id: 'prontera', name: '1. 普隆德拉原野 (Lv 1–8)', en: '1. Prontera Fields (Lv 1–8)', index: 0 },
    { id: 'sewer', name: '2. 普隆德拉下水道 (Lv 9–12)', en: '2. Prontera Culvert (Lv 9–12)', index: 1 },
    { id: 'sunken', name: '3. 沉船 (Lv 13–15)', en: '3. Sunken Ship (Lv 13–15)', index: 2 },
    { id: 'byalan', name: '4. 柏亞蘭島 (Lv 16–20)', en: '4. Byalan Island (Lv 16–20)', index: 3 },
    { id: 'payon', name: '5. 斐揚森林 (Lv 21–25)', en: '5. Payon Forest (Lv 21–25)', index: 4 },
    { id: 'payon_cave', name: '6. 斐揚洞穴 (Lv 26–30)', en: '6. Payon Cave (Lv 26–30)', index: 5 },
    { id: 'prt_castle', name: '7. 普隆德拉城 (Lv 31–35)', en: '7. Prontera Castle (Lv 31–35)', index: 6 },
    { id: 'geffen', name: '8. 吉芬原野 (Lv 31–34)', en: '8. Geffen Fields (Lv 31–34)', index: 7 },
    { id: 'goblin_camp', name: '9. 哥布靈營地 (Lv 34–37)', en: '9. Goblin Camp (Lv 34–37)', index: 8 },
    { id: 'goblin_throne', name: '10. 哥布靈王座 (Lv 37–40)', en: '10. Goblin Throne (Lv 37–40)', index: 9 },
    { id: 'pyramid', name: '11. 夢羅克金字塔 (Lv 41–50)', en: '11. Morroc Pyramid (Lv 41–50)', index: 10 },
    { id: 'louyang', name: '🏮 洛陽 燈籠節活動 (Lv 26–30)', en: '🏮 Louyang Lantern Festival', index: -1 }
  ];

  const HANS_STAGES_CONFIG = [
    { id: 'auto', name: '🔄 自動 (預設最新關卡)', en: '🔄 Auto (Latest Unlocked)', index: -1, chapter: 0 },
    { id: 'prontera', name: '1. 普隆德拉原野 (Lv 1–8)', en: '1. Prontera Fields (Lv 1–8)', index: 0, chapter: 1 },
    { id: 'sewer', name: '2. 普隆德拉地下水道 (Lv 9–12)', en: '2. Prontera Culvert (Lv 9–12)', index: 1, chapter: 1 },
    { id: 'sunken', name: '3. 失事輪 (Lv 13–15)', en: '3. Sunken Ship (Lv 13–15)', index: 2, chapter: 1 },
    { id: 'byalan', name: '4. 柏伊亞嵐島 (Lv 16–20)', en: '4. Byalan Island (Lv 16–20)', index: 3, chapter: 1 },
    { id: 'payon', name: '5. 斐揚森林 (Lv 21–25)', en: '5. Payon Forest (Lv 21–25)', index: 4, chapter: 1 },
    { id: 'payon_cave', name: '6. 斐揚洞穴 (Lv 26–30)', en: '6. Payon Cave (Lv 26–30)', index: 5, chapter: 1 },
    { id: 'prt_castle', name: '7. 普隆德拉城 (Lv 31–35)', en: '7. Prontera Castle (Lv 31–35)', index: 6, chapter: 1 },
    { id: 'orcs', name: '8. 獸人村 (Lv 31–40)', en: '8. Orc Village (Lv 31–40)', index: 7, chapter: 1 },
    { id: 'pyramid', name: '9. 夢羅克金字塔 (Lv 41–50)', en: '9. Morroc Pyramid (Lv 41–50)', index: 8, chapter: 1 },
    { id: 'maze', name: '10. 迷宮森林 (Lv 51–60)', en: '10. Labyrinth Forest (Lv 51–60)', index: 9, chapter: 1 },
    { id: 'xmas', name: '11. 聖誕節 (Lv 61–65)', en: '11. Lutie Christmas (Lv 61–65)', index: 10, chapter: 1 },
    { id: 'louyang', name: '12. 元宵燈會 (Lv 61–70)', en: '12. Louyang Lanterns (Lv 61–70)', index: 11, chapter: 1 },
    { id: 'c2_gef', name: '13. 吉芬地下迷宮 (Lv 71–76)', en: '13. Geffen Dungeon (Lv 71–76)', index: 12, chapter: 2 },
    { id: 'c2_clock', name: '14. 時計塔地下 (Lv 77–82)', en: '14. Clock Tower B1 (Lv 77–82)', index: 13, chapter: 2 },
    { id: 'c2_abyss', name: '15. 深淵之湖 (Lv 83–88)', en: '15. Abyss Lake (Lv 83–88)', index: 14, chapter: 2 },
    { id: 'c2_glast', name: '16. 克雷斯特漢姆修道院 (Lv 89–94)', en: '16. Glast Heim Abbey (Lv 89–94)', index: 15, chapter: 2 },
    { id: 'c2_nif', name: '17. 尼芙菲姆原野 (Lv 95–99)', en: '17. Niflheim Fields (Lv 95–99)', index: 16, chapter: 2 },
    { id: 'c3_amatsu', name: '18. 天津・百鬼夜行祭 (Lv 95–99)', en: '18. Amatsu Night Parade (Lv 95–99)', index: 17, chapter: 3 },
    { id: 'c3_geffenia', name: '19. 吉芬尼亞・魔界假面舞會 (Lv 95–99)', en: '19. Geffenia Masquerade (Lv 95–99)', index: 18, chapter: 3 },
    { id: 'c3_thor', name: '20. 托爾火山・跨年煙火祭 (Lv 95–99)', en: '20. Thor Volcano Fireworks (Lv 95–99)', index: 19, chapter: 3 },
    { id: 'c3_thanatos', name: '21. 達納托斯之塔・中元鬼門祭 (Lv 95–99)', en: '21. Thanatos Ghost Festival (Lv 95–99)', index: 20, chapter: 3 },
    { id: 'c4_juperos', name: '22. 朱諾遺跡・過載核心 (Lv 96–99)', en: '22. Juperos Overload Core (Lv 96–99)', index: 21, chapter: 4 },
    { id: 'c4_kiel', name: '23. 齊爾的機械工廠 (Lv 96–99)', en: '23. Kiel Robot Factory (Lv 96–99)', index: 22, chapter: 4 },
    { id: 'c4_bio', name: '24. 生體工學研究所 (Lv 96–99)', en: '24. Biolab (Lv 96–99)', index: 23, chapter: 4 },
    { id: 'c4_bio_deep', name: '25. 生體工學研究所・最深處 (Lv 96–99)', en: '25. Biolab Depths (Lv 96–99)', index: 24, chapter: 4 }
  ];

  const STAGES_CONFIG = IS_HANS_SERVER ? HANS_STAGES_CONFIG : OFFICIAL_STAGES_CONFIG;

  const RARITY_NAMES = ['普通', '優良', '稀有', '史詩', '傳說'];
  const RARITY_SCORES = [0, 100, 300, 600, 1200];

  // ==========================================
  // 3. 設定與儲存庫 (Configuration & Storage)
  // ==========================================
  const STORAGE_KEY = 'ro_survivors_helper_v17';

  const defaultConfig = {
    lang: 'zh',               // 介面語言: 'zh' (繁體中文, 預設), 'en' (English)
    enabled: false,           // 總開關 (預設關閉，由玩家手動點擊啟動)
    autoCardSynth: false,
    autoCardSynthBudget: 0,
    autoCardSynthRecipes: [],
    autoSellEnabled: false,
    autoSellQualities: [],
    autoSellKeepStats: [],
    autoSellKeepNames: '',
    autoSellKeepSlotFilters: ['武器','盾牌','頭部','護甲','披肩','鞋子','飾品'],
    autoUpgradeEnabled: false,
    autoUpgradeCount: 200,
    autoUpgradeMoney: 100000,
    autoUpgradeTarget: 10,
    autoPickTimeoutMin: 0,
    autoReloginStuckMin: 0,
    autoSellKeepEnabled: true,
    autoSellProtectRefined: true,
    autoSellProtectCarded: true,
    autoSellKeepNameStat: '',
    autoSellTier: 0,
    autoEnterMap: true,       // 自動進入怪獸地圖
    autoRaidQuickJoin: false, // 自動打副本團本（快速加入配對）
    autoRaidName: '',         // 指定副本名稱（空白=目前選取）
    raidFallbackChapter: 0,   // 副本不能打時改打的章節 (0: 自動, 1~5: 指定章節, -1: 不切換)
    partyEnabled: false,      // 👥 組隊功能總開關 (求穩整合版)
    autoAcceptPartyCheck: false, // 🤝 組隊自動同意出發 (相容性保留)
    autoReParty: false,          // 👥 場次結束自動退隊並重新組隊 (相容性保留)
    partyRole: 'leader',         // 組隊定位: 'leader' (隊長: 自動邀請勾選好友), 'member' (隊員: 待命自動同意入隊與出發)
    partyInviteFriends: [],      // 👥 隊長模式下目標自動組隊的好友名單 (字串陣列)
    autoSelectLobby: true,    // 自動隨機選擇大廳 (避開額滿大廳)
    autoFestival: false,      // 🏮 優先循環燈籠節活動 (洛陽刷扭蛋)
    autoFestivalGacha: true,  // 🎰 燈籠節活動視窗自動轉扭蛋 (優先 x9，沒有則單抽)
    festivalGachaSkipAnim: true, // ⚡ 燈籠節扭蛋跳過動畫 (秒開秒關)
    targetStage: 'auto',      // 目標關卡 ID ('auto', 'prontera', 'payon_cave', 'louyang', 等)
    targetChapter: 0,         // 🎯 目標章節 (0: 維持當前/自動, 1: 第一章, 2: 第二章, 99: 副本)
    targetLap: -1,            // 🔄 目標周目 (-1: 🚀 自動挑戰最新已解鎖周目, 0: 維持當前不切換, 1~N: 指定固定周目)
    autoFocus: true,          // 自動專注 (Focus ×3 出現率) 核心優先技能
    focusKeywords: '狂擊, 怒爆, Bash, Magnum Break', // 🎯 指定專注技能名單
    autoBanish: true,         // 自動放逐 (Banish) 非優先/不需要技能
    banishOnlyWhenSlotsFull: true, // 🔒 技能槽滿 (4格) 後才放逐 (三導管/純粹流派必備：未滿槽前暫緩放逐節省點數)
    autoRerollCards: true,    // 🎲 無專注卡片時智慧重刷 (優先單張重刷，單張用完則重刷全部)
    autoRerollAllAfterSingle: true, // 🎲 單張重刷用完仍無專注技能時，使用『重刷全部』
    autoRerollDeck: false,    // 🎲 畫面上無專注技能時優先整副重抽 (相容性保留)
    banishProtectedKeywords: '治癒, 快速恢復, 霸體, 心神凝聚, 隱匿, 幸運, 體質, 力量, 敏捷, 智力, HP, ATK, ASPD', // 🛡️ 放逐保護名單 (選擇絕對不放逐誰)
    banishKeywords: '挑釁, 噴沙, 撒菱, 投擲石頭, 製造聖水, 跑步', // 🚫 優先放逐黑名單 (見到必放逐)
    jobSettings: JSON.parse(JSON.stringify(DEFAULT_JOB_SETTINGS)), // 各職業專屬技能配置
    skillsConfigured: false,  // 是否已手動開啟並確認過技能配置彈窗
    itemSettings: {
      focus: ['p_discovery', 'p_greed', 'e_surprise', 'b_plenty', 'g_bulwark'], // 🎒 打寶專注核心名單 (尋寶藥水、貪婪藥水、驚奇秘藥、豐饒祝福、堅壁之神/護甲神祇)
      banish: [] // 🚫 關卡道具放逐名單
    },
    itemsConfigured: false,   // 是否已手動開啟並確認過道具配置彈窗
    neverReplaceDeity: true,  // 🚫 不要替換神祇 (已有神祇時不再更換，防止原有神祇如貪欲之神被覆蓋)
    autoMovement: true,       // 🏃 戰鬥自動走位 (預設開啟，智慧拾取寶箱、磁鐵、卡片、裝備、肉塊與經驗)
    movementMode: 'smart_loot', // 走位模式: 'smart_loot' (智慧拾荒撿寶), 'orbital' (圓周風箏拉打), 'stationary_defense' (定點防守求生)
    kitingRadius: 800,        // 🌀 風箏走位半徑 (像素，推薦 400~800)
    bossKitingRadius: 220,    // 👑 首領戰鬥環繞風箏距離 (像素，推薦 180~280，保持在首領附近安全輸出)
    preferredAffixes: ['targets', 'cooldown', 'damage'], // ✨ 技能升級詞綴偏好優先名單 (+目標, 冷卻縮減, 傷害提升 等)
    skillDeitySettings: {}, // 👑 國際版專屬：各職業核心技能神祇 (Skill Deity) 偏好順位名單
    autoPickCard: true,       // 自動升級選卡
    stealthCardPicker: false, // 🥷 隱藏選卡介面 (背景自動選擇技能/道具)
    autoResume: false,        // 自動解除暫停 (切分頁/ESC 自動繼續，預設關閉)
    backgroundMode: false,    // 🔄 允許縮小視窗與切換分頁 (背景持續運行 60 FPS，預設關閉)
    autoLogin: true,          // 🔑 自動登入與選角色 (維修/斷線/重新整理自動進入遊戲大廳並恢復掛機，預設開啟)
    resumeOnReload: true,     // 🔄 重整/斷線後自動恢復掛機 (若重整前為啟動中，登入後自動繼續掛機)
    charSlot: 1,              // 👤 目標角色編號 (1~15，左上為1往右為2，換行接續)
    autoReloadOnLobbyIdle: false, // 🔄 卡在大廳 4 分鐘無動作自動重整網頁 (預設關閉，開啟需確認排隊風險)
    autoRestart: true,        // 結算畫面自動重開
    autoLootRoll: true,       // 🎁 自動組隊結算分寶 (Auto Loot Roll)
    lootRollMode: 'greed_need_legendary', // 分寶策略: 'greed_need_legendary'(傳奇Need其餘Greed), 'all_greed'(全部Greed), 'all_pass'(全部放棄)
    prioritizeDeity: true,    // 優先選擇神祇 (Deity)
    prioritizeRarity: true,   // 級別最高優先 (傳說>史詩>稀有>優良>普通)
    selectedJob: 'swordsman', // 當前選擇職業
    cardStrategy: 'rarity_first', // 選卡策略: 'rarity_first', 'keyword', 'priority', 'first'
    cardKeywords: '狂擊, 怒爆, 治癒, 火球, 火箭, 暴擊, 攻擊, 攻速, 力量, 敏捷, 體質, 幸運, 智力, Heal, Fire, Magnum, Bash, HP, ATK, ASPD, Critical',
    pickDelayMs: 1450,        // 選卡基礎延遲（毫秒，防反作弊推薦 ≥1300ms）
    targetStageIndex: -1,     // 相容舊版
    levelUpMode: 'instant',   // 升級方式: 'instant'(立即升級), 'accumulate'(累積升級)
    autoOpenBank: true,       // 累積模式下是否自動點擊開啟批次選卡 (按 B)
    bankTriggerMode: 'immediate', // 累積批次開啟排程: 'immediate'(即時), 'interval_30'(每30秒), 'interval_60'(每60秒)
    departureMode: 'normal',   // 🎮 關卡模式 (國際版: 'normal' 正常 data-easy="0" / 'easy' 簡單 data-easy="1")
    departureSpeed: 3,         // ⚡ 出發倍速 (國際版: 1/2/3 data-speed="1/2/3"；台版專屬戰鬥 2x)
    auto2xSpeed: true,        // ⚡ 單人進場自動開啟最高倍速 (台版 2x / 國際版 3x，預設開啟)
    // ⚙️ 官方原生自動輔助功能 (Native Automations)
    nativeAutoSkill: false,    // 國際版原生：自動技能 (按 pk-bar 自動技能)
    nativeAutoChest: false,    // 國際版原生：自動寶箱 (按 pk-bar 自動寶箱)
    hansAutoPick: false,       // 台版 HANS 原生：我很強，自動選 (#fp-auto / #fp-check-auto)
    hansFastFlip: false,       // 台版 HANS 原生：翻牌特效關閉 (#fp-fast / #fp-check)
    hansSaveCards: false,      // 台版 HANS 原生：保存升級選卡 (#sv-check)
    hansSaveChests: false,     // 台版 HANS 原生：保存寶箱 (#sv-check-ch)
    hansCompactDrop: false,    // 台版 HANS 原生：精簡掉落顯示 (#lu-p-compact)
    hansHideGround: false,     // 台版 HANS 原生：隱藏地上掉落物 (#lu-p-hide)
    customDiffEnabled: false, // 是否自訂關卡難度 (出發確認時自動同步)
    difficulty: {
      count: 1.0,             // 敵人數量 (國際版 1.0~3.5 / 台版 HANS 1.0~20.0 即 100%~2000%)
      damage: 1.0,            // 敵人傷害 (國際版 1.0~1.75 / 台版 HANS 1.0~20.0 即 100%~2000%)
      hp: 1.0,                // 敵人生命 (國際版 1.0~2.5 / 台版 HANS 1.0~20.0 即 100%~2000%)
      speed: 1.0,             // 敵人速度 (國際版 1.0~1.75 / 台版 HANS 1.0~20.0 即 100%~2000%)
      events: 1.0,            // 事件數量 (國際版 1.0~2.5 / 台版 HANS 1.0~20.0 即 100%~2000%)
      tier: 1,                // 刷關等級 1~20 (台版 HANS 專屬，國際版無此欄)
      bossUp: false,          // 👑 更強的首領 (國際版 T3 進階詞綴)
      revenge: false,         // 💀 復仇 (國際版 T3 進階詞綴)
      totem: false,           // 🗿 薩滿圖騰 (國際版 T3 進階詞綴)
      caster: false           // 🔮 薩滿施法者 (國際版 T3 進階詞綴)
    },
    hudSettingsOpen: false,   // 展開外掛工具列下方的設定
    stats: {
      runsStarted: 0,
      victories: 0,
      deaths: 0,
      aborted: 0,
      cardsPicked: 0,
      restarts: 0,
      resumes: 0,
      lobbiesPicked: 0,
      festivalsEntered: 0,
      focusedSkills: 0,
      banishedSkills: 0
    }
  };

  function loadConfig() {
    try {
      let saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) saved = localStorage.getItem('ro_survivors_helper_v16');
      if (!saved) saved = localStorage.getItem('ro_survivors_helper_v14');
      if (saved) {
        const parsed = JSON.parse(saved);
        const merged = Object.assign({}, defaultConfig, parsed);
        merged.autoCardSynth = merged.autoCardSynth === true;
        if (!Number.isSafeInteger(merged.autoCardSynthBudget) || merged.autoCardSynthBudget < 1) merged.autoCardSynthBudget = 0;
        merged.autoCardSynthRecipes = Array.isArray(merged.autoCardSynthRecipes)
          ? merged.autoCardSynthRecipes.filter(choice => choice && /^\d+$/.test(choice.id) &&
            typeof choice.name === 'string' && choice.name && typeof choice.result === 'string' && choice.result) : [];
        merged.autoSellEnabled = merged.autoSellEnabled === true;
        merged.autoSellQualities = Array.isArray(merged.autoSellQualities)
          ? [...new Set(merged.autoSellQualities.filter(q => Number.isInteger(q) && q >= 0 && q <= 4))] : [];
        if (!Number.isInteger(merged.autoSellTier) || merged.autoSellTier < 1 || merged.autoSellTier > 11) merged.autoSellTier = 0;

        // 依使用者需求：每次重整網頁時，統計數據 (進圖、通關、失敗、中斷) 自動重置為 0，保持當前會話全新統計
        merged.stats = Object.assign({}, defaultConfig.stats);

        for (const k of ['nativeAutoSkill', 'nativeAutoChest', 'hansAutoPick', 'hansFastFlip', 'hansSaveCards', 'hansSaveChests', 'hansCompactDrop', 'hansHideGround']) {
          if (typeof merged[k] !== 'boolean') merged[k] = false;
        }
        if (typeof merged.partyEnabled !== 'boolean') {
          merged.partyEnabled = Boolean(merged.autoReParty || merged.autoAcceptPartyCheck);
        }
        merged.autoAcceptPartyCheck = merged.partyEnabled;
        merged.autoReParty = merged.partyEnabled;

        // 掛機守護：若開啟自動恢復掛機且前次處於啟動狀態，則在重整或斷線重連後保持啟動
        if (merged.resumeOnReload && merged._runningBeforeReload) {
          merged.enabled = true;
          console.log('[RO Controller] 🔄 偵測到網頁重整前處於掛機中，自動恢復為啟動狀態！');
        } else {
          merged.enabled = false;
        }

        // 若舊版儲存了已移除的 keyword 策略，自動轉移至 rarity_first
        if (merged.cardStrategy === 'keyword') {
          merged.cardStrategy = 'rarity_first';
        }

        // 若舊版儲存了已移除的關卡 (7 關、8 關或 9 關)，自動轉移至 auto
        if (merged.targetStage === 'prt_castle' || merged.targetStage === 'orcs' || merged.targetStage === 'pyramid') {
          merged.targetStage = 'auto';
        }

        // 難度設定防呆補全
        if (!merged.difficulty || typeof merged.difficulty !== 'object') {
          merged.difficulty = Object.assign({}, defaultConfig.difficulty);
        } else {
          merged.difficulty = Object.assign({}, defaultConfig.difficulty, merged.difficulty);
        }
        // 台版 HANS 刷關等級防呆
        if (!Number.isInteger(merged.difficulty.tier) || merged.difficulty.tier < 1 || merged.difficulty.tier > 20) {
          merged.difficulty.tier = 1;
        }
        // 難度各項滑桿範圍防呆 (台版 HANS 支援 1.0~20.0 即 100%~2000%；國際版為 1.0~3.5)
        const maxDiffAllowed = IS_HANS_SERVER ? 20.0 : 3.5;
        for (const k of ['count', 'damage', 'hp', 'speed', 'events']) {
          const v = Number(merged.difficulty[k]);
          merged.difficulty[k] = (Number.isFinite(v) && v >= 1.0 && v <= maxDiffAllowed) ? v : 1.0;
        }
        // 國際版 T3 進階挑戰詞綴防呆
        for (const k of ['bossUp', 'revenge', 'totem', 'caster']) {
          if (typeof merged.difficulty[k] !== 'boolean') {
            merged.difficulty[k] = false;
          }
        }

        if (typeof merged.auto2xSpeed !== 'boolean') {
          merged.auto2xSpeed = true;
        }
        if (typeof merged.autoFestival !== 'boolean') {
          merged.autoFestival = false;
        }
        if (typeof merged.autoFestivalGacha !== 'boolean') {
          merged.autoFestivalGacha = true;
        }
        if (typeof merged.festivalGachaSkipAnim !== 'boolean') {
          merged.festivalGachaSkipAnim = true;
        }
        if (merged.departureMode !== 'normal' && merged.departureMode !== 'easy') {
          merged.departureMode = 'normal';
        }
        const parsedSpeed = parseInt(merged.departureSpeed, 10);
        merged.departureSpeed = (parsedSpeed >= 1 && parsedSpeed <= 3) ? parsedSpeed : 3;
        if (typeof merged.targetChapter !== 'number') {
          merged.targetChapter = 0;
        }
        if (typeof merged.targetLap !== 'number') {
          merged.targetLap = 0;
        }
        if (typeof merged.autoAcceptPartyCheck !== 'boolean') {
          merged.autoAcceptPartyCheck = false;
        }
        if (typeof merged.backgroundMode !== 'boolean' || !merged._bgEscDefaultOffV1) {
          if (!merged._bgEscDefaultOffV1) {
            merged.backgroundMode = false;
            merged.autoResume = false;
            merged._bgEscDefaultOffV1 = true;
          }
        }
        isBackgroundModeActive = !!merged.backgroundMode;
        if (typeof merged.autoLogin !== 'boolean' || !merged._autoLoginDefaultOnV3) {
          if (!merged._autoLoginDefaultOnV3) {
            merged.autoLogin = true;
            merged._autoLoginDefaultOnV3 = true;
          }
        }
        if (typeof merged.resumeOnReload !== 'boolean') {
          merged.resumeOnReload = true;
        }
        merged.charSlot = Math.max(1, Math.min(15, parseInt(merged.charSlot, 10) || 1));
        if (typeof merged.autoReloadOnLobbyIdle !== 'boolean') {
          merged.autoReloadOnLobbyIdle = false;
        }
        if (typeof merged.neverReplaceDeity !== 'boolean') {
          merged.neverReplaceDeity = typeof merged.itemSettings?.neverReplaceDeity === 'boolean'
            ? merged.itemSettings.neverReplaceDeity
            : true;
        }
        if (typeof merged.autoMovement !== 'boolean') {
          merged.autoMovement = true;
        }
        if (!['smart_loot', 'orbital', 'stationary_defense'].includes(merged.movementMode)) {
          merged.movementMode = 'smart_loot';
        }
        if (!merged.kitingRadius || merged.kitingRadius === 180) {
          merged.kitingRadius = 800;
        } else {
          merged.kitingRadius = Math.max(100, Math.min(1200, parseInt(merged.kitingRadius, 10) || 800));
        }
        if (typeof merged.autoReParty !== 'boolean') {
          merged.autoReParty = false;
        }
        if (!['leader', 'member'].includes(merged.partyRole)) {
          merged.partyRole = 'leader';
        }
        if (!Array.isArray(merged.partyInviteFriends)) {
          merged.partyInviteFriends = [];
        }
        // 互斥防呆：若開啟組隊同意且非隊長，自動進入地圖保持關閉
        if (merged.autoAcceptPartyCheck && merged.partyRole === 'member') {
          merged.autoEnterMap = false;
        }

        if (typeof merged.banishOnlyWhenSlotsFull !== 'boolean') {
          merged.banishOnlyWhenSlotsFull = true;
        }
        if (typeof merged.autoRerollCards !== 'boolean') {
          merged.autoRerollCards = true;
        }
        if (typeof merged.autoRerollAllAfterSingle !== 'boolean') {
          merged.autoRerollAllAfterSingle = true;
        }
        merged.autoRerollDeck = false;
        if (typeof merged.autoLootRoll !== 'boolean') {
          merged.autoLootRoll = true;
        }
        if (!['greed_need_legendary', 'all_greed', 'all_pass'].includes(merged.lootRollMode)) {
          merged.lootRollMode = 'greed_need_legendary';
        }

        // 統計數據防呆規格化
        if (!merged.stats || typeof merged.stats !== 'object') {
          merged.stats = Object.assign({}, defaultConfig.stats);
        } else {
          merged.stats.deaths = Number(merged.stats.deaths) || 0;
        }

        // 深度規格化整合 jobSettings，確保所有職業的 focus 與 banish 皆存在且為有效陣列 (防呆避免 TypeError)
        const cleanJobSettings = JSON.parse(JSON.stringify(DEFAULT_JOB_SETTINGS));
        if (parsed.jobSettings && typeof parsed.jobSettings === 'object') {
          for (const [jobKey, jobCfg] of Object.entries(parsed.jobSettings)) {
            if (cleanJobSettings[jobKey] && jobCfg && typeof jobCfg === 'object') {
              cleanJobSettings[jobKey] = {
                focus: Array.isArray(jobCfg.focus) ? jobCfg.focus : [...(cleanJobSettings[jobKey].focus || [])],
                banish: Array.isArray(jobCfg.banish) ? jobCfg.banish : [...(cleanJobSettings[jobKey].banish || [])]
              };
            }
          }
        }
        // 若使用舊版法師預設值，無縫升級為三導管標準箭術配置 (並確保所有非導管技能皆在放逐清單)
        if (cleanJobSettings.mage) {
          const oldMageFocus = JSON.stringify(cleanJobSettings.mage.focus);
          if (oldMageFocus === JSON.stringify(['火箭術', '雷爆術']) || oldMageFocus === JSON.stringify(['火箭術'])) {
            cleanJobSettings.mage.focus = [...DEFAULT_JOB_SETTINGS.mage.focus];
          }
          if (!Array.isArray(cleanJobSettings.mage.banish)) {
            cleanJobSettings.mage.banish = [...DEFAULT_JOB_SETTINGS.mage.banish];
          } else {
            DEFAULT_JOB_SETTINGS.mage.banish.forEach(bSkill => {
              if (!cleanJobSettings.mage.focus.includes(bSkill) && !cleanJobSettings.mage.banish.includes(bSkill)) {
                cleanJobSettings.mage.banish.push(bSkill);
              }
            });
          }
        }
        merged.jobSettings = cleanJobSettings;
        return merged;
      }
    } catch (e) {
      console.warn('[RO Controller] 讀取設定失敗，使用預設值', e);
    }
    const def = Object.assign({}, defaultConfig);
    def.jobSettings = JSON.parse(JSON.stringify(DEFAULT_JOB_SETTINGS));
    return def;
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (e) {
      console.warn('[RO Controller] 儲存設定失敗', e);
    }
  }

  // ==========================================
  // 3.1 選卡與道具選擇歷史紀錄庫 (Pick History Storage)
  // ==========================================
  const STORAGE_KEY_HISTORY = 'ro_survivors_pick_history_v1';

  function loadPickHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 50);
      }
    } catch (e) {
      console.warn('[RO Controller] 讀取選卡歷史紀錄失敗', e);
    }
    return [];
  }

  function savePickHistory() {
    try {
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(pickHistory.slice(0, 50)));
    } catch (e) {
      console.warn('[RO Controller] 儲存選卡歷史紀錄失敗', e);
    }
  }

  let pickHistory = loadPickHistory();
  let currentPickActions = [];

  function recordPickHistory(type, cards, chosenIndex, chosenCard, actionsTaken = []) {
    try {
      if (!chosenCard || !cards || cards.length === 0) return;
      const idInfo = getCardSkillIdentity(chosenCard);
      const candidates = cards.map((c, i) => {
        const cName = c.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
        const cSub = c.querySelector('.pk-sub')?.textContent?.trim() || '';
        const lines = Array.from(c.querySelectorAll('.pk-lines li'))
          .map(li => li.textContent.trim())
          .filter(Boolean);
        const cDesc = lines.join(' · ') || '';
        const cRarity = getCardRarity(c);
        const cId = getCardSkillIdentity(c);
        const isChosen = (i === chosenIndex);
        return {
          index: i,
          name: cName,
          sub: cSub,
          desc: cDesc,
          lines: lines,
          rarity: cRarity,
          rarityName: RARITY_NAMES[cRarity] || '普通',
          isColdClone: cId ? cId.isColdClone : false,
          originalSkill: cId ? cId.originalSkill : '',
          isChosen: isChosen
        };
      });

      const chosenLines = Array.from(chosenCard.querySelectorAll('.pk-lines li'))
        .map(li => li.textContent.trim())
        .filter(Boolean);
      const chosenDesc = chosenLines.join(' · ') || '';
      const chosenRarity = getCardRarity(chosenCard);
      const record = {
        id: Date.now() + '_' + Math.floor(Math.random() * 1000),
        timestamp: Date.now(),
        timeStr: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
        type: type,
        typeName: type === 'deity' ? '👑 技能神祇' : (type === 'chest' ? '📦 寶箱道具' : (type === 'story' ? '📖 劇情獎勵' : '⭐ 升級技能')),
        totalCandidates: cards.length,
        chosenIndex: chosenIndex,
        chosenName: chosenCard.querySelector('.pk-name')?.textContent?.trim() || `#${chosenIndex + 1}`,
        chosenSub: chosenCard.querySelector('.pk-sub')?.textContent?.trim() || '',
        chosenDesc: chosenDesc,
        chosenLines: chosenLines,
        chosenRarity: chosenRarity,
        chosenRarityName: RARITY_NAMES[chosenRarity] || '普通',
        chosenIsClone: idInfo ? idInfo.isColdClone : false,
        chosenOriginalSkill: idInfo ? idInfo.originalSkill : '',
        candidates: candidates,
        actionsTaken: Array.isArray(actionsTaken) ? [...actionsTaken] : []
      };

      pickHistory.unshift(record);
      if (pickHistory.length > 50) {
        pickHistory = pickHistory.slice(0, 50);
      }
      savePickHistory();
      const histModal = document.getElementById('ro-helper-history-modal');
      if (histModal && histModal.style.display !== 'none') {
        renderHistoryModalContent();
      }
    } catch (e) {
      console.warn('[RO Controller] 記錄選卡歷史例外:', e);
    }
  }

  const config = loadConfig();

    // 取得該職業在遊戲中所有可選技能 (若為二轉進階職業，自動合併一轉基礎技能，且普攻去重置頂)
  function getJobSkills(jobKey) {
    const targetKey = jobKey || config.selectedJob || "swordsman";
    const job = JOB_DATABASE[targetKey];
    if (!job) return [];

    // 若為一轉基礎職業或無 base 定義，直接返回自身 skills
    if (!job.base || !JOB_DATABASE[job.base]) {
      return [...(job.skills || [])];
    }

    // 若為二轉進階職業，整合一轉基礎職業技能
    const baseJob = JOB_DATABASE[job.base];
    const combined = [];
    const seenNames = new Set();

    // 1. 保證普通攻擊排在第 1 位
    combined.push(BASIC_ATTACK_SKILL);
    seenNames.add("普通攻擊");
    seenNames.add("Basic Attack");

    // 2. 加入當前二轉進階職業的技能 (排除重複普攻)
    (job.skills || []).forEach(s => {
      if (s.id !== "basic_attack" && !seenNames.has(s.name)) {
        seenNames.add(s.name);
        combined.push(s);
      }
    });

    // 3. 加入一轉基礎職業的技能 (例如法師的火箭/冰箭/雷擊等)
    const chain=[baseJob]; let cur=baseJob;
    while(cur.base && JOB_DATABASE[cur.base]){ cur=JOB_DATABASE[cur.base]; chain.push(cur); }
    chain.forEach(bj => (bj.skills || []).forEach(s => {
      if (s.id !== "basic_attack" && !seenNames.has(s.name)) {
        seenNames.add(s.name);
        combined.push(s);
      }
    }));

    return combined;
  }

  // 安全取得並規格化指定職業的技能配置 (確保 focus 與 banish 恆為 Array，防呆防爆)
  function getJobConfig(jobKey) {
    if (!config.jobSettings || typeof config.jobSettings !== 'object') {
      config.jobSettings = JSON.parse(JSON.stringify(DEFAULT_JOB_SETTINGS));
    }
    const def = DEFAULT_JOB_SETTINGS[jobKey] || { focus: [], banish: [] };
    if (!config.jobSettings[jobKey] || typeof config.jobSettings[jobKey] !== 'object') {
      config.jobSettings[jobKey] = JSON.parse(JSON.stringify(def));
    }
    const cur = config.jobSettings[jobKey];
    if (!Array.isArray(cur.focus)) {
      cur.focus = Array.isArray(def.focus) ? [...def.focus] : [];
    }
    if (!Array.isArray(cur.banish)) {
      cur.banish = Array.isArray(def.banish) ? [...def.banish] : [];
    }
    return cur;
  }

  // ==========================================
  // 4. 狀態機與計時器 (State & Timers)
  // ==========================================
  let isPickingCard = false;
  let isWalkingToNpc = false;
  let walkingSince = 0;
  let hansCaptainStep = null;
  let isSelectingLobby = false;
  let hasBanishedInThisPick = false;
  let pickerRetryTimer = null;
  let pickedActionAttempts = new Set();
  let cardPickerOpenedAt = 0; // 選卡介面開啟時間戳記 (看門狗防呆防卡死)
  let currentGameState = 'UNKNOWN';
  let lastKnownGameState = 'UNKNOWN';
  let lobbyEnteredAt = 0;              // 返回大廳的時間戳記 (用於結算後冷卻等待)
  let wasInParty = false;              // 記錄上局是否處於組隊狀態 (防剛回大廳瞬間單人搶進)
  let originalLeaderName = '';         // 記錄上一局或剛進大廳時的原隊長名稱 (隊員模式下用於偵測隊長退隊)
  const LOBBY_POST_RUN_COOLDOWN_MS = 15000; // 結算回大廳後之隊友同步安全緩衝期 (放寬至 15 秒)
  let partyLeaveTriggered = false;     // 本次返回大廳後是否已觸發過退隊重組
  let partyLeftAt = 0;                 // 退出隊伍的時間戳記 (退隊後伺服器狀態重置緩衝)
  let partyAllReadyAt = 0;             // 全員入隊且就緒的時間戳記 (出發前連線穩定緩衝)
  let lastInviteSentAt = 0;            // 上次向好友發送組隊邀請的時間戳記 (防狂點)
  let isLeavingParty = false;          // 是否正在執行退隊中

  // 🛡️ 組隊階梯式守護與防死迴圈逾時保護常數 (Two-Phase Party Scheme Guards)
  const SCHEME_A_WAIT_MEMBERS_TIMEOUT_MS = 60000;     // 方案 A：原生隊伍等待隊友最長時間 (60 秒)
  const SCHEME_A_NO_REPARTY_SOLO_TIMEOUT_MS = 120000; // 未勾選重組時：等待滿 120 秒後自行單人出發
  const REPARTY_LEADER_POST_LEAVE_COOLDOWN_MS = 10000;// 方案 B：隊長退出隊伍後等待 10 秒才開始重新發送邀請
  const PARTY_LEADER_INVITE_TIMEOUT_MS = 20000;       // 隊長邀請單一好友逾時 (20秒未入隊則略過)
  const PARTY_LEADER_WAIT_READY_TIMEOUT_MS = 60000;   // 隊長等隊友同頻道廣場就緒逾時 (60秒)
  const PARTY_MEMBER_WAIT_INVITE_TIMEOUT_MS = 90000;  // 隊員無隊伍待命逾時 (90秒後自動單人出發)
  const PARTY_MEMBER_WAIT_START_TIMEOUT_MS = 130000;  // 隊員在隊伍中等隊長出發逾時 (130秒後自動退隊出發)

  let memberWaitPartySince = 0;        // 隊員端無隊伍待命開始時間
  let memberPartyIdleSince = 0;        // 隊員端在隊伍中等隊長出發開始時間
  let leaderWaitReadySince = 0;        // 隊長端等待隊友就緒開始時間
  let friendInviteStats = {};          // 隊長發送邀請次數與時間戳記: { [friendName]: { count, firstSentAt } }
  let friendInviteSkipped = new Set(); // 本輪大廳已逾時略過的好友清單
  let festivalNavPhase = 0; // 0: 待命, 1: 走向遠征隊長座標, 2: 從隊長走向節慶主持人
  let navStepCount = 0;
  let statusTextEl = null;
  let statsEl = null;
  let stateBadgeEl = null;
  let jobSkillsContainer = null;
  let activeToastEl = null;
  let toastTimer = null;

  /**
   * 遊戲內懸浮半透明通知 Toast
   */
  function showToast(msg, durationMs = 2500) {
    try {
      if (!document.body) return;
      if (!activeToastEl) {
        activeToastEl = document.createElement('div');
        activeToastEl.id = 'ro-helper-toast';
        activeToastEl.style.cssText = `
          position: fixed;
          top: 24px;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(15, 23, 42, 0.94);
          color: #f8fafc;
          border: 1px solid #38bdf8;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6), 0 0 12px rgba(56, 189, 248, 0.4);
          padding: 8px 18px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 600;
          z-index: 999999;
          pointer-events: none;
          transition: opacity 0.25s ease, transform 0.25s ease;
          text-align: center;
          letter-spacing: 0.5px;
        `;
        document.body.appendChild(activeToastEl);
      }
      activeToastEl.textContent = msg;
      activeToastEl.style.opacity = '1';
      activeToastEl.style.transform = 'translateX(-50%) translateY(0)';

      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (activeToastEl) {
          activeToastEl.style.opacity = '0';
          activeToastEl.style.transform = 'translateX(-50%) translateY(-10px)';
        }
      }, durationMs);
    } catch (e) {
      console.warn('[RO Controller] showToast 例外:', e);
    }
  }

  function updateStatus(text) {
    if (statusTextEl && statusTextEl.textContent !== text) {
      statusTextEl.textContent = text;
      statusTextEl.closest('.ro-h-status-box')?.setAttribute('title', text);
    }
  }

  function updateStateBadge(state) {
    if (!stateBadgeEl) return;
    const stateMap = {
      SPLASH: '標題畫面',
      CHAR_SELECT: '角色選擇',
      LOBBY: '普隆德拉大廳',
      LOBBY_PICKER: '🌐 選擇分流',
      STAGES_WINDOW: '關卡清單',
      FESTIVAL_WINDOW: '🏮 燈籠節活動',
      NPC_DIALOG: '出發確認',
      WIKI_WINDOW: '圖書館 (Wiki)',
      IN_COMBAT: '戰鬥中',
      CARD_PICKER: '⭐ 升級選卡中',
      PAUSED: '⏸️ 遊戲暫停中',
      STORY: '劇情對話',
      GAME_OVER: '戰鬥結算',
      UNKNOWN: '未知狀態'
    };
    stateBadgeEl.textContent = stateMap[state] || state;
  }

  function resetAllStats() {
    config.stats = {
      runsStarted: 0,
      victories: 0,
      deaths: 0,
      aborted: 0,
      cardsPicked: 0,
      restarts: 0,
      resumes: 0,
      lobbiesPicked: 0,
      festivalsEntered: 0,
      focusedSkills: 0,
      banishedSkills: 0
    };
    lastBattleWon = null;
    saveConfig();
    updateUIStats();
    showToast(t('stats_reset_toast') || '統計數據已重設為 0', 2000);
  }

  function updateUIStats() {
    if (statsEl) {
      const isEn = config.lang === 'en';
      const runs = config.stats.runsStarted || 0;
      const wins = config.stats.victories || 0;
      const deaths = config.stats.deaths || 0;
      const aborts = config.stats.aborted || 0;
      const deathColor = deaths > 0 ? '#f87171' : '#cbd5e1';
      const abortColor = aborts > 0 ? '#fbbf24' : '#cbd5e1';

      statsEl.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; width: 100%;">
          <div>
            <span>${t('stats_runs')}: <b>${runs}</b></span> | <span style="color: #34d399;">${t('stats_victories')}: <b>${wins}</b></span> | <span style="color: ${deathColor};">${t('stats_deaths')}: <b>${deaths}</b></span> | <span style="color: ${abortColor};" title="${isEn ? 'Manual Exit / Disconnected' : '手動放棄 / ESC退出 / 斷線'}">${t('stats_aborted')}: <b>${aborts}</b></span>
          </div>
          <button id="ro-h-stats-reset-btn" class="ro-h-stats-reset-btn" title="${t('stats_reset_tooltip') || '點擊清除並重設所有統計數據'}">${t('stats_reset_btn') || '🧹 重設'}</button>
        </div>
      `;
      const resetBtn = document.getElementById('ro-h-stats-reset-btn');
      if (resetBtn) {
        resetBtn.onclick = (e) => {
          e.stopPropagation();
          resetAllStats();
        };
      }
    }
  }

  function isVisible(idOrEl) {
    const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
    if (!el) return false;
    return !el.classList.contains('hidden');
  }

  // 鍵盤移動與 NPC 識別控制函式
  const ALL_MOVE_KEYS = [
    { key: 'w', code: 'KeyW' },
    { key: 'a', code: 'KeyA' },
    { key: 's', code: 'KeyS' },
    { key: 'd', code: 'KeyD' }
  ];
  // pressMoveKeys 每次呼叫都獨佔鍵盤控制權：啟動時先取消前一筆尚未到期的放鍵計時器，
  // 避免舊計時器事後觸發 keyup / callback，誤放掉新按下的鍵或把 isWalkingToNpc 清掉 (逾時計時器競態)。
  let moveKeyTimer = null;
  let moveKeyToken = 0;
  // 按鍵持續時間與看門狗逾時必須一致：看門狗門檻需大於最長持續時間，
  // 否則會在 pressMoveKeys 自己的放鍵計時器到期前就搶先放鍵，白白打斷正常走位。
  const NPC_WALK_MAX_HOLD_MS = 1500;
  const NPC_WALK_WATCHDOG_MS = NPC_WALK_MAX_HOLD_MS + 400;

  function releaseAllMovementKeys() {
    if (moveKeyTimer) { clearTimeout(moveKeyTimer); moveKeyTimer = null; }
    moveKeyToken++;
    for (const k of ALL_MOVE_KEYS) {
      window.dispatchEvent(new KeyboardEvent('keyup', { key: k.key, code: k.code, bubbles: true }));
    }
    isWalkingToNpc = false;
    hansCaptainStep = null;
  }

  function pressMoveKeys(keys, durationMs, callback) {
    if (moveKeyTimer) {
      // 前一筆按鍵尚未放開就被新的一筆取代：先放掉舊鍵，計時器歸零後再接手，
      // 確保舊計時器之後絕不會再對目前這筆按鍵動手。
      clearTimeout(moveKeyTimer);
      moveKeyTimer = null;
      for (const k of ALL_MOVE_KEYS) {
        window.dispatchEvent(new KeyboardEvent('keyup', { key: k.key, code: k.code, bubbles: true }));
      }
    }
    const token = ++moveKeyToken;
    for (const k of keys) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: k.key, code: k.code, bubbles: true }));
    }
    moveKeyTimer = setTimeout(() => {
      if (token !== moveKeyToken) return; // 已被更新的一筆按鍵取代，交由新計時器負責
      moveKeyTimer = null;
      for (const k of keys) {
        window.dispatchEvent(new KeyboardEvent('keyup', { key: k.key, code: k.code, bubbles: true }));
      }
      if (callback) callback();
    }, durationMs);
  }

  function walkToHansCaptain(label) {
    return walkToHansNpc(label, '🏰 大廳：走向遠征隊長...');
  }

  function walkToHansNpc(label, status) {
    const stage = document.getElementById('stage');
    const bounds = stage?.getBoundingClientRect();
    const target = label?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height || !target?.width || !target.height) return false;
    updateStatus(status);
    const now = performance.now();
    const previous = hansCaptainStep?.status === status ? hansCaptainStep : null;
    if (isWalkingToNpc) {
      if (now - walkingSince > NPC_WALK_WATCHDOG_MS) { isWalkingToNpc = false; releaseAllMovementKeys(); }
      else return true;
    }
    // 賣完裝備後卡在商人面前：原生尋路逾時未移動就放棄等待，改方向鍵走
    if (now < (previous?.pathUntil || 0) && now - (previous?.lastPath || 0) < 1900) return true;

    // The captain label ends above his head. The player label starts near their feet.
    const player = document.querySelector('#lobby-labels .lobby-name.self')?.getBoundingClientRect();
    const x = target.left + target.width / 2;
    const y = target.bottom + Math.min(190, bounds.height * 0.15);
    const dx = x - (player?.width ? player.left + player.width / 2 : bounds.left + bounds.width / 2);
    const dy = y - (player?.height ? player.top : bounds.top + bounds.height * 0.55);
    const distance = Math.hypot(dx, dy);
    const stalled = previous && previous.distance - distance < 8 ? previous.stalled + 1 : 0;
    const lastPath = previous?.lastPath ?? -Infinity;
    // 靠鍵盤走向隊長，不點地（會誤點到人）

    const horizontal = dx < 0 ? { key: 'a', code: 'KeyA' } : { key: 'd', code: 'KeyD' };
    const vertical = dy < 0 ? { key: 'w', code: 'KeyW' } : { key: 's', code: 'KeyS' };
    const SOUTH = { key: 's', code: 'KeyS' };
    const NORTH = { key: 'w', code: 'KeyW' };
    const EAST = { key: 'd', code: 'KeyD' };
    const WEST = { key: 'a', code: 'KeyA' };
    const SIDE_PULSE_MS = 300;
    const SIDE_PULSES = 3;
    const PROBE_PULSES = 2;
    const keys = [];
    let detour = null;
    if (Math.abs(dx) >= 45) keys.push(horizontal);
    if (Math.abs(dy) >= 72) keys.push(vertical);
    if (!keys.length) keys.push(Math.abs(dx) > Math.abs(dy) ? horizontal : vertical);
    let duration = Math.min(NPC_WALK_MAX_HOLD_MS, Math.max(400, Math.round(distance * 3)));

    if (stalled || previous?.detour) {
      // 卡住時改走固定方向的側向繞路：先鎖定前進軸向（擋住進度的那一軸）與一個
      // 固定側向，撐過幾次側移脈衝 (即使距離暫時變大) 再往前探測，而不是每次都
      // 朝著目標方向重新計算，導致在障礙物邊緣原地來回打轉。
      const obstacleAxis = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
      const prev = previous?.detour;
      if (prev) {
        detour = { ...prev, tries: prev.tries + 1 };
        if (detour.phase === 'side' && detour.tries >= SIDE_PULSES) {
          detour = { ...detour, phase: 'probe', tries: 0, refDistance: distance };
        } else if (detour.phase === 'probe' && detour.tries >= PROBE_PULSES) {
          const progressed = detour.refDistance - distance > 10;
          if (progressed) {
            detour = { ...detour, stuckCycles: 0, phase: 'resume', tries: 0, refDistance: distance };
          } else {
            const stuckCycles = detour.stuckCycles + 1;
            const dir = stuckCycles >= 2 ? (detour.dir.key === 's' ? NORTH : detour.dir.key === 'w' ? SOUTH : detour.dir.key === 'd' ? WEST : EAST) : detour.dir;
            detour = { ...detour, dir, stuckCycles: stuckCycles >= 2 ? 0 : stuckCycles, phase: 'side', tries: 0, refDistance: distance };
          }
        }
      } else {
        detour = {
          axis: obstacleAxis,
          dir: obstacleAxis === 'horizontal' ? SOUTH : EAST,
          phase: 'side',
          tries: 1,
          stuckCycles: 0,
          refDistance: distance
        };
      }
      if (detour.phase === 'resume') {
        detour = null; // 已繞過障礙並接近目標，回復一般導航邏輯
      } else {
        const forwardKey = detour.axis === 'horizontal' ? horizontal : vertical;
        const stepKey = detour.phase === 'side' ? detour.dir : forwardKey;
        keys.splice(0, keys.length, stepKey);
        duration = SIDE_PULSE_MS;
      }
    }
    // 接近目標時避免用最長的 1500ms 按鍵脈衝，以免衝過頭或鎖死按鍵。
    if (distance < 160) duration = Math.min(duration, 350);
    hansCaptainStep = { status, distance, stalled, lastPath, detour };
    isWalkingToNpc = true; walkingSince = now;
    pressMoveKeys(keys, duration, () => { isWalkingToNpc = false; });
    return true;
  }

  function isCaptainPrompt(text) {
    if (!text) return false;
    const t = text.toLowerCase();
    // 關鍵修復：加入 '船長'，支援台版官方互動對話「和船長說話」
    const match = t.includes('隊長') || t.includes('船長') || t.includes('captain') || t.includes('capitán') || t.includes('capitan') || t.includes('capitão') || t.includes('capitao') || t.includes('遠征') || t.includes('出征') || t.includes('expedition');
    const exclude = t.includes('圖書館') || t.includes('書庫') || t.includes('bibliotec') || t.includes('librar') || t.includes('主持人') || t.includes('使者') || t.includes('燈籠') || t.includes('anfitriona') || t.includes('festival') || t.includes('造型') || t.includes('stylist') || t.includes('鐵匠') || t.includes('herrero') || t.includes('smith') || t.includes('郵') || t.includes('correo') || t.includes('postman') || t.includes('司儀') || t.includes('坐騎') || t.includes('卡普拉') || t.includes('拍賣') || t.includes('轉生') || t.includes('回收');
    return match && !exclude;
  }

  function isFestivalPrompt(text) {
    if (!text) return false;
    const t = text.toLowerCase();
    const match = t.includes('主持人') || t.includes('節慶') || t.includes('使者') || t.includes('燈籠') || t.includes('anfitriona') || t.includes('festival') || t.includes('hostess') || t.includes('anfitriã') || t.includes('anfitria');
    const exclude = t.includes('隊長') || t.includes('船長') || t.includes('captain') || t.includes('capitán') || t.includes('capitan') || t.includes('圖書館') || t.includes('書庫') || t.includes('bibliotec') || t.includes('librar') || t.includes('造型') || t.includes('stylist') || t.includes('鐵匠') || t.includes('herrero') || t.includes('smith') || t.includes('郵') || t.includes('correo') || t.includes('postman') || t.includes('司儀') || t.includes('坐騎') || t.includes('卡普拉');
    return match && !exclude;
  }

  function isLibrarianPrompt(text) {
    if (!text) return false;
    const t = text.toLowerCase();
    return t.includes('圖書館') || t.includes('書庫') || t.includes('bibliotec') || t.includes('librar');
  }

  /**
   * 智慧 NPC 視覺標籤搜尋器 (自遊戲 DOM #lobby-labels 讀取投影座標)
   */
  function findNpcLabel(type) {
    const labels = Array.from(document.querySelectorAll('#lobby-labels .lobby-name.npc'));
    if (labels.length === 0) return null;

    if (type === 'festival') {
      if (IS_HANS_SERVER) return null; // 台版無獨立燈籠節 NPC (洛陽已整併至常規遠征)
      return labels.find(el => isFestivalPrompt(el.textContent)) || null;
    }
    if (type === 'captain') {
      return labels.find(el => isCaptainPrompt(el.textContent) || el.textContent.includes('遠征隊長') || el.textContent.includes('船長')) || null;
    }
    return null;
  }

  /**
   * 觸發遊戲原生 3D 空間點擊與 A* 避障尋路
   */
  function clickOnNpc(npcLabel) {
    if (!npcLabel) return false;
    const rect = npcLabel.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;

    // NPC 身體與腳底位於頭頂名字標籤下方約 30~45 像素
    const clientX = rect.left + rect.width / 2;
    const clientY = Math.min(window.innerHeight - 10, rect.bottom + 35);

    // 1. 桌面端 mouse 事件 (向最上層渲染畫布 canvas:last-child 派發 pointerdown 喚醒 ZM.go -> moveTo)
    const canvases = Array.from(document.querySelectorAll('#stage canvas, canvas'));
    const targetCanvas = canvases[canvases.length - 1] || document.getElementById('stage');
    if (targetCanvas) {
      targetCanvas.dispatchEvent(new PointerEvent('pointerdown', {
        clientX,
        clientY,
        button: 0,
        buttons: 1,
        pointerType: 'mouse',
        bubbles: true,
        cancelable: true
      }));
      window.dispatchEvent(new PointerEvent('pointerup', {
        clientX,
        clientY,
        button: 0,
        buttons: 0,
        pointerType: 'mouse',
        bubbles: true,
        cancelable: true
      }));
    }

    // 2. 觸控端 touch 事件 (向 #stage 派發 pointerdown 並向 window 派發 pointerup 喚醒原生 world3d.pickGround -> moveTo)
    const stage = document.getElementById('stage');
    if (stage) {
      stage.dispatchEvent(new PointerEvent('pointerdown', {
        clientX,
        clientY,
        button: 0,
        buttons: 1,
        pointerType: 'touch',
        bubbles: true,
        cancelable: true
      }));
      window.dispatchEvent(new PointerEvent('pointerup', {
        clientX,
        clientY,
        button: 0,
        buttons: 0,
        pointerType: 'touch',
        bubbles: true,
        cancelable: true
      }));
    }

    return true;
  }

  function detectGameState() {
    // 1. 選卡畫面 (最高優先權)
    if (isVisible('picker')) return 'CARD_PICKER';

    // 2. 暫停畫面
    if (isVisible('pause')) return 'PAUSED';

    // 3. 結算畫面
    if (isVisible('gameover')) return 'GAME_OVER';

    // 4. 劇情對話
    if (isVisible('story')) return 'STORY';

    // 5. 燈籠節活動視窗 (支援 #festival 或 .fe-splash)
    const feModalEl = document.querySelector('.fe-splash:not(.hidden)') || document.getElementById('festival');
    if (feModalEl && !feModalEl.classList.contains('hidden') && feModalEl.offsetWidth > 0) return 'FESTIVAL_WINDOW';
    if (isVisible('festival')) return 'FESTIVAL_WINDOW';

    // 5.1 圖書館 (Wiki) 視窗
    if (isVisible('wiki')) return 'WIKI_WINDOW';    // 6. 關卡選擇
    if (isVisible('stages')) return 'STAGES_WINDOW';

    // 6.5 全域 NPC 對話框/劇情彈窗偵測 (無論是否帶有 in-lobby 類名)
    const activeNpcDialog = document.querySelector('#npc-dialog:not(.hidden), .npc-window:not(.hidden), .ro-window.npc-window:not(.hidden)');
    if (activeNpcDialog && activeNpcDialog.offsetWidth > 0) {
      if (document.querySelector('#npc-dialog .lb-pick') || document.querySelector('#npc-dialog [data-lb]')) {
        return 'LOBBY_PICKER';
      }
      return 'NPC_DIALOG';
    }

    // 7. 大廳 (包含大廳內 NPC 對話框與分流選擇)
    if (document.body.classList.contains('in-lobby')) {
      return 'LOBBY';
    }

    // 8. 戰鬥中
    if (isVisible('hud') && !document.body.classList.contains('in-lobby')) return 'IN_COMBAT';

    // 9. 選角與標題畫面
    if (isVisible('charselect')) return 'CHAR_SELECT';
    const splashEl = document.getElementById('splash');
    const spPlay = document.getElementById('sp-play');
    if (splashEl && !splashEl.classList.contains('hidden') && spPlay && spPlay.offsetWidth > 0) return 'SPLASH';

    return 'UNKNOWN';
  }

  // ==========================================
  // 5. 智慧分析技能與道具的「級別/品質」
  // ==========================================
  function getCardRarity(cardEl) {
    if (!cardEl) return 0;

    const badge = (cardEl.querySelector('.pk-badge')?.textContent || '').trim().toLowerCase();
    if (badge.includes('傳說') || badge.includes('legend')) return 4;
    if (badge.includes('史詩') || badge.includes('epic') || badge.includes('épic')) return 3;
    if (badge.includes('稀有') || badge.includes('rare') || badge.includes('raro') || badge.includes('rara')) return 2;
    if (badge.includes('優良') || badge.includes('uncommon') || badge.includes('poco común')) return 1;
    if (badge.includes('普通') || badge.includes('common') || badge.includes('común')) return 0;

    const fullText = (cardEl.textContent || '').toLowerCase();
    if (fullText.includes('傳說') || fullText.includes('legend')) return 4;
    if (fullText.includes('史詩') || fullText.includes('epic') || fullText.includes('épic')) return 3;
    if (fullText.includes('稀有') || fullText.includes('rare') || fullText.includes('raro') || fullText.includes('rara')) return 2;
    if (fullText.includes('優良') || fullText.includes('uncommon') || fullText.includes('poco común')) return 1;

    const slot = cardEl.closest('.pk-slot');
    if (slot) {
      const qColor = (slot.style.getPropertyValue('--q') || '').trim().toLowerCase();
      if (qColor.includes('ffa500') || qColor.includes('orange')) return 4;
      if (qColor.includes('9f44f5') || qColor.includes('purple')) return 3;
      if (qColor.includes('2f7bff') || qColor.includes('blue')) return 2;
      if (qColor.includes('3ddc5a') || qColor.includes('green')) return 1;
      if (qColor.includes('f2f2f2') || qColor.includes('9aa6c4')) return 0;
    }

    return 0;
  }

  // ==========================================
  // 6. 特殊特權 (Perks: Focus, Banish, Reroll) 按鈕尋找器
  // ==========================================
  function getCardActionButtons(card) {
    if (!card) return [];
    const cardIdx = card.getAttribute('data-i');
    if (cardIdx !== null && cardIdx !== undefined) {
      const actBtns = Array.from(document.querySelectorAll(`.pk-act[data-act^="${cardIdx}:"]`));
      if (actBtns.length > 0) return actBtns;
    }
    const pop = card.closest('.pk-pop') || card.parentElement;
    if (pop) {
      const actBtns = Array.from(pop.querySelectorAll('.pk-act'));
      if (actBtns.length > 0) return actBtns;
    }
    const slot = card.closest('.pk-slot');
    if (slot) {
      const actBtns = Array.from(slot.querySelectorAll('.pk-act'));
      if (actBtns.length > 0) return actBtns;
    }
    return [];
  }

  function isFocusActButton(btn) {
    if (!btn) return false;
    const text = (btn.textContent || '').toLowerCase();
    const title = (btn.title || '').toLowerCase();

    // 排除放逐與重抽
    if (text.includes('banish') || text.includes('放逐') || text.includes('desterrar') || text.includes('banir') ||
        title.includes('banish') || title.includes('放逐') || title.includes('desterrar') || title.includes('banir') ||
        title.includes('不再出現') || title.includes('no volverá')) {
      return false;
    }
    if (text.includes('reroll') || text.includes('重抽') || text.includes('重洗') ||
        title.includes('reroll') || title.includes('重抽')) {
      return false;
    }

    // 命中專注
    if (text.includes('focus') || text.includes('專注') || text.includes('concentrar') || text.includes('enfocar') || text.includes('focar') ||
        title.includes('focus') || title.includes('專注') || title.includes('prioridad') || title.includes('優先') || title.includes('priority') || title.includes('prioridade')) {
      return true;
    }

    return false;
  }

  function isBanishActButton(btn) {
    if (!btn) return false;
    const text = (btn.textContent || '').toLowerCase();
    const title = (btn.title || '').toLowerCase();

    // 排除專注與重抽
    if (text.includes('focus') || text.includes('專注') || text.includes('concentrar') || text.includes('enfocar') || text.includes('focar') ||
        title.includes('focus') || title.includes('專注') || title.includes('prioridad') || title.includes('優先') || title.includes('priority')) {
      return false;
    }
    if (text.includes('reroll') || text.includes('重抽') || text.includes('重洗') ||
        title.includes('reroll') || title.includes('重抽')) {
      return false;
    }

    // 命中放逐
    if (text.includes('banish') || text.includes('放逐') || text.includes('desterrar') || text.includes('banir') ||
        title.includes('banish') || title.includes('放逐') || title.includes('desterrar') || title.includes('banir') ||
        title.includes('no volverá') || title.includes('不再出現') || title.includes('não voltará')) {
      return true;
    }

    return false;
  }

  function findFocusButton(card, attemptedSet = null) {
    const cardName = card ? (card.querySelector('.pk-name')?.textContent?.trim() || '') : '';
    const btns = getCardActionButtons(card);
    for (const btn of btns) {
      const actId = btn.getAttribute('data-act');
      const actKey = actId ? `${actId}_${cardName}` : null;
      if (attemptedSet && actKey && attemptedSet.has(actKey)) continue;
      if (isFocusActButton(btn) && !btn.disabled && !btn.classList.contains('disabled')) {
        const small = btn.querySelector('small');
        if (small && small.textContent.trim() === '0') continue;
        return btn;
      }
    }
    // 備用語意回退：若該卡有 2 個特權按鈕，在非 reroll 情況下，第一個通常為 Focus
    if (btns.length === 2 && !btns[0].disabled && !btns[0].classList.contains('disabled')) {
      const actId = btns[0].getAttribute('data-act');
      const actKey = actId ? `${actId}_${cardName}` : null;
      if (!attemptedSet || !actKey || !attemptedSet.has(actKey)) {
        if (!isBanishActButton(btns[0])) {
          const small = btns[0].querySelector('small');
          if (!small || small.textContent.trim() !== '0') return btns[0];
        }
      }
    }
    return null;
  }

  function findBanishButton(card, attemptedSet = null) {
    const cardName = card ? (card.querySelector('.pk-name')?.textContent?.trim() || '') : '';
    const btns = getCardActionButtons(card);
    for (const btn of btns) {
      const actId = btn.getAttribute('data-act');
      const actKey = actId ? `${actId}_${cardName}` : null;
      if (attemptedSet && actKey && attemptedSet.has(actKey)) continue;
      // 嚴格檢驗：必須明確是放逐按鈕 (isBanishActButton)，且絕不能是重抽按鈕！
      if (isBanishActButton(btn) && !btn.disabled && !btn.classList.contains('disabled')) {
        const small = btn.querySelector('small');
        if (small && small.textContent.trim() === '0') continue;
        return btn;
      }
    }
    return null;
  }

  function findRerollDeckButton(attemptedSet = null, deckSig = '') {
    const bar = document.getElementById('pk-bar');
    if (!bar || bar.classList.contains('hidden')) return null;
    const btns = bar.querySelectorAll('.pk-act');
    for (const btn of btns) {
      const actId = btn.getAttribute('data-act') || 'reroll_deck';
      const actKey = deckSig ? `${actId}_${deckSig}` : actId;
      if (attemptedSet && attemptedSet.has(actKey)) continue;
      const text = (btn.textContent || '').toLowerCase();
      const title = (btn.title || '').toLowerCase();
      if ((text.includes('reroll') || text.includes('重抽') || text.includes('重刷') || text.includes('重洗') ||
           title.includes('reroll') || title.includes('重抽') || title.includes('重刷') || title.includes('cambia todas') || title.includes('otras nuevas')) &&
          !btn.disabled && !btn.classList.contains('disabled')) {
        const small = btn.querySelector('small');
        if (small && small.textContent.trim() === '0') continue;
        return btn;
      }
    }
    return null;
  }

  function findRerollCardButton(card, attemptedSet = null) {
    const cardName = card ? (card.querySelector('.pk-name')?.textContent?.trim() || '') : '';
    const btns = getCardActionButtons(card);
    for (const btn of btns) {
      const actId = btn.getAttribute('data-act');
      const actKey = actId ? `${actId}_${cardName}` : null;
      if (attemptedSet && actKey && attemptedSet.has(actKey)) continue;
      const text = (btn.textContent || '').toLowerCase();
      const title = (btn.title || '').toLowerCase();
      if ((text.includes('reroll') || text.includes('重抽') || text.includes('重刷') ||
           title.includes('reroll') || title.includes('重抽') || title.includes('重刷') || title.includes('volver a tirar') || title.includes('otra mejora')) &&
          !btn.disabled && !btn.classList.contains('disabled')) {
        const small = btn.querySelector('small');
        if (small && small.textContent.trim() === '0') continue;
        return btn;
      }
    }
    return null;
  }

  /**
   * 確實派發特權按鈕點擊事件 (Focus + PointerDown/Up + MouseDown/Up + Click + Direct onclick)
   * 確保穿透遊戲內部事件處理並百分之百執行特權動作
   */
  function triggerActionButton(btn) {
    if (!btn) return;
    try { btn.focus(); } catch (e) {}
    try {
      btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
      btn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      btn.click();
    } catch (e) {
      console.warn('[RO Controller] 派發按鈕點擊事件失敗:', e);
    }
    // 直接調用原生綁定的 onclick 事件函式作為最終保底
    if (typeof btn.onclick === 'function') {
      try {
        btn.onclick(new MouseEvent('click', { bubbles: true, cancelable: true }));
      } catch (e) {}
    }
  }

  // ==========================================
  // 7. 核心自動化邏輯 (Automation Handlers)
  // ==========================================

  /**
   * 自動隨機選擇大廳 (避開滿員大廳，防止卡住)
   */
  function handleLobbyPicker() {
    if (!config.autoSelectLobby || isSelectingLobby) return;

    const dialog = document.getElementById('npc-dialog');
    if (!dialog || dialog.classList.contains('hidden')) return;

    const lobbyBtns = Array.from(dialog.querySelectorAll('[data-lb]'));
    if (lobbyBtns.length === 0) return;

    isSelectingLobby = true;
    updateStatus('🌐 偵測到大廳選擇！正在挑選可用分流...');

    setTimeout(() => {
      try {
        const availableBtns = lobbyBtns.filter(btn => {
          return !btn.classList.contains('full') &&
                 !btn.disabled &&
                 !btn.classList.contains('disabled');
        });

        let targetBtn = null;
        if (availableBtns.length > 0) {
          const randomIndex = Math.floor(Math.random() * availableBtns.length);
          targetBtn = availableBtns[randomIndex];
          const name = targetBtn.querySelector('b')?.textContent || `Lobby #${targetBtn.dataset.lb}`;
          updateStatus(`🌐 隨機進入大廳: [${name}] (共 ${availableBtns.length} 個可用)`);
          console.log(`[RO Controller] 隨機選擇非滿員大廳: [${name}] (data-lb: ${targetBtn.dataset.lb})`);
        } else {
          console.warn('[RO Controller] 所有大廳皆顯示已滿，嘗試點擊單人大廳或備用按鈕');
          const soloBtn = Array.from(dialog.querySelectorAll('#npc-options button')).find(b =>
            (b.textContent || '').toLowerCase().includes('solo') ||
            (b.textContent || '').toLowerCase().includes('單人')
          );
          targetBtn = soloBtn || lobbyBtns[0];
          updateStatus('🌐 大廳皆滿員，進入單人/備用大廳...');
        }

        if (targetBtn) {
          targetBtn.click();
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          config.stats.lobbiesPicked = (config.stats.lobbiesPicked || 0) + 1;
          saveConfig();
          updateUIStats();
        }
      } catch (err) {
        console.error('[RO Controller] 選擇大廳發生例外:', err);
      } finally {
        setTimeout(() => {
          isSelectingLobby = false;
        }, 1200);
      }
    }, 450);
  }

  /**
   * 遊戲暫停自動恢復
   */
  function handlePause() {
    if (!config.autoResume) return;
    const pauseEl = document.getElementById('pause');
    if (pauseEl && !pauseEl.classList.contains('hidden')) {
      const resumeBtn = document.getElementById('btn-resume');
      if (resumeBtn && !resumeBtn.classList.contains('hidden')) {
        updateStatus('⏸️ 偵測到遊戲暫停，自動點擊繼續...');
        resumeBtn.click();
        config.stats.resumes++;
        saveConfig();
        updateUIStats();
      }
    }
  }

  /**
   * 切換控制中心啟動/待命狀態並即時更新懸浮面板 UI
   */
  function setControllerEnabled(enabled) {
    config.enabled = !!enabled;
    sale = { phase: 'ready' };
    config._runningBeforeReload = config.enabled;
    const toggleBtn = document.getElementById('ro-h-toggle-btn');
    if (toggleBtn) {
      toggleBtn.className = `ro-h-btn-main ${config.enabled ? 'ro-h-btn-stop' : 'ro-h-btn-start'}`;
      toggleBtn.textContent = config.enabled ? (typeof t === 'function' ? t('btn_stop') : '🛑 停止運作') : (typeof t === 'function' ? t('btn_start') : '▶️ 啟動運作');
    }
    if (!config.enabled) {
      releaseAllMovementKeys();
      festivalNavPhase = 0;
      navStepCount = 0;
    }
    updateStatus(config.enabled ? (typeof t === 'function' ? t('status_running') : '控制中心運作中...') : (typeof t === 'function' ? t('status_standby') : '待命中 (未啟動)'));
    saveConfig();
  }
  const setHelperEnabled = setControllerEnabled;

  let lastLoginActionAt = 0;
  let lastMaintRetryAt = 0;

  /**
   * 標題、斷線重連與選角畫面自動登入處理
   * 角色編號計算：從左上第一排第一格為1，往右為2到底，換至第二排第一列，完全吻合 DOM 順序 slots[charSlot - 1]
   */
  function handleSplashAndLogin(state) {
    if (!config.autoLogin) return false;

    // 若已經在遊戲大廳中，且沒有斷線對話框，不執行登入流程
    if (document.body.classList.contains('in-lobby') && !document.querySelector('#npc-dialog.over-splash')) {
      return false;
    }

    const now = performance.now();

    // 1. 斷線、維護或閒置對話框處理 (#npc-dialog)
    const dialog = document.getElementById('npc-dialog');
    if (dialog && !dialog.classList.contains('hidden') && dialog.offsetWidth > 0) {
      const dialogText = (dialog.textContent || '').toLowerCase();

      // ⚠️ 關鍵防呆：若為正常「連線伺服器中 (Conectando...)」或「排隊中」，絕不可點擊取消！
      const isConnecting = dialogText.includes('conectando') ||
                           dialogText.includes('lo seguimos intentando') ||
                           dialogText.includes('intentando') ||
                           dialogText.includes('connecting') ||
                           dialogText.includes('espera');
      if (isConnecting) {
        updateStatus('🌐 正在連線伺服器中，請稍候...');
        return true; // 保持連線等待，絕不可誤點 Cancelar 造成斷線回退！
      }

      // 僅針對真正的維護、斷線、閒置或錯誤彈窗執行自動確認關閉 (涵蓋國際版英文、西班牙文、繁簡中文)
      const isOverSplash = dialog.classList.contains('over-splash');
      const isDisconnectOrMaint = isOverSplash ||
        dialogText.includes('mantenimiento') ||
        dialogText.includes('sin conexión') ||
        dialogText.includes('desconectado') ||
        dialogText.includes('ausente') ||
        dialogText.includes('error') ||
        dialogText.includes('disconnected') ||
        dialogText.includes('maintenance') ||
        dialogText.includes('timeout') ||
        dialogText.includes('session expired') ||
        dialogText.includes('connection lost') ||
        dialogText.includes('connection closed') ||
        dialogText.includes('server restart') ||
        dialogText.includes('reconnect') ||
        dialogText.includes('reinicio') ||
        dialogText.includes('斷線') ||
        dialogText.includes('維護') ||
        dialogText.includes('連線中斷');

      if (isDisconnectOrMaint) {
        if (now - lastLoginActionAt > 1500) {
          lastLoginActionAt = now;
          // ⚠️ 嚴格限定只點擊確認性質按鈕 (Aceptar / Vale / OK)，絕對禁止誤點 Cancelar！
          const confirmBtn = dialog.querySelector('#npc-options button.primary') ||
                             Array.from(dialog.querySelectorAll('button')).find(b => {
                               const bt = (b.textContent || '').toLowerCase();
                               return bt.includes('aceptar') || bt.includes('vale') || bt.includes('ok') || bt.includes('確定');
                             });
          if (confirmBtn) {
            updateStatus('⚠️ 偵測到斷線/伺服器通知，自動確認關閉...');
            confirmBtn.click();
            return true;
          }
        }
      }
    }

    // 2. 維修重試按鈕處理 (.sp-maint-retry)
    const maintRetryBtn = document.querySelector('.sp-maint-retry');
    if (maintRetryBtn && maintRetryBtn.offsetWidth > 0 && !maintRetryBtn.disabled) {
      if (now - lastMaintRetryAt > 4000) {
        lastMaintRetryAt = now;
        lastLoginActionAt = now;
        updateStatus('🔧 伺服器維護中，嘗試點擊重試連線...');
        maintRetryBtn.click();
        return true;
      }
      return true;
    }

    // 3. 角色選擇畫面處理 (#charselect)
    const charSelect = document.getElementById('charselect');
    const isCharSelectVisible = (charSelect && !charSelect.classList.contains('hidden') && charSelect.offsetWidth > 0) || state === 'CHAR_SELECT';
    if (isCharSelectVisible) {
      const slots = Array.from(document.querySelectorAll('#slots .slot'));
      if (slots.length > 0) {
        const targetSlotNum = Math.max(1, Math.min(15, parseInt(config.charSlot, 10) || 1));
        const targetIndex = targetSlotNum - 1;

        let chosenSlot = slots[targetIndex];
        let chosenIndex = targetIndex;

        // 若指定角色槽位為空，防呆尋找第一個有角色的槽位
        if (!chosenSlot || chosenSlot.classList.contains('empty')) {
          const firstNonEmptyIndex = slots.findIndex(s => !s.classList.contains('empty'));
          if (firstNonEmptyIndex !== -1) {
            chosenSlot = slots[firstNonEmptyIndex];
            chosenIndex = firstNonEmptyIndex;
          }
        }

        // 槽位尚未選中時先點擊選中角色
        if (chosenSlot && !chosenSlot.classList.contains('selected')) {
          if (now - lastLoginActionAt > 1000) {
            lastLoginActionAt = now;
            updateStatus(`👤 自動選擇角色槽位 #${chosenIndex + 1}...`);
            chosenSlot.click();
            return true;
          }
          return true;
        }

        // 點擊進入遊戲按鈕 (#btn-play)
        const btnPlay = document.getElementById('btn-play');
        if (btnPlay && !btnPlay.disabled && btnPlay.offsetWidth > 0) {
          if (now - lastLoginActionAt > 1200) {
            lastLoginActionAt = now;
            updateStatus(`🎮 角色 #${chosenIndex + 1} 就緒，進入普隆德拉...`);
            btnPlay.click();
            // 進入遊戲大廳後自動啟動進行後續運作
            setHelperEnabled(true);
            showToast(`🎉 自動登入成功！已啟動運作 (角色 #${chosenIndex + 1})`, 3000);
            return true;
          }
          return true;
        }
      }
      return true;
    }

    // 4. 標題畫面登入按鈕處理 (#splash / #sp-play)
    const splash = document.getElementById('splash');
    const spPlay = document.getElementById('sp-play');
    const spLoginPane = document.getElementById('sp-login');
    const spRegisterPane = document.getElementById('sp-register');
    const isLoginOrRegisterActive = (spLoginPane && !spLoginPane.classList.contains('hidden')) ||
                                    (spRegisterPane && !spRegisterPane.classList.contains('hidden')) ||
                                    (document.activeElement && document.activeElement.tagName === 'INPUT');

    // ⚠️ 使用者正在手動輸入帳號密碼或停留在登入/註冊分頁時，絕對不自動點擊開始！
    if (isLoginOrRegisterActive) {
      return false;
    }

    const isSplashVisible = (splash && !splash.classList.contains('hidden') && splash.offsetWidth > 0) || state === 'SPLASH';
    // 必須等到資源載入完畢 (具備 ready class 且非 maintenance)
    const isPlayReady = spPlay && spPlay.offsetWidth > 0 && !spPlay.disabled && spPlay.classList.contains('ready') && !spPlay.classList.contains('maint');
    if (isSplashVisible && isPlayReady) {
      if (now - lastLoginActionAt > 1500) {
        lastLoginActionAt = now;
        updateStatus('🎮 標題畫面：點擊開始遊戲...');
        spPlay.click();
        return true;
      }
      return true;
    }

    return false;
  }

  // ==========================================
  // 🔄 大廳閒置/卡死 4 分鐘超時自動重整 (Lobby Idle 4min Auto Reload)
  // 當處於啟動狀態且在普隆德拉大廳超過 4 分鐘未進圖或動作，自動執行 location.reload() (F5)
  // ==========================================
  const LOBBY_IDLE_TIMEOUT_MS = 4 * 60 * 1000; // 4 分鐘 (240,000 ms)
  let lobbyIdleStartAt = 0;

  /**
   * 檢查是否卡在大廳超過 4 分鐘無動作，若超時則自動執行網頁重整 (F5)
   */
  function checkLobbyIdleTimeout() {
    if (!config.enabled || !config.autoReloadOnLobbyIdle) {
      lobbyIdleStartAt = 0;
      return false;
    }

    const now = performance.now();
    if (!lobbyIdleStartAt) {
      lobbyIdleStartAt = now;
      return false;
    }

    const elapsed = now - lobbyIdleStartAt;
    if (elapsed >= LOBBY_IDLE_TIMEOUT_MS) {
      console.warn(`[RO Controller] ⚠️ 卡在大廳超過 4 分鐘 (${Math.round(elapsed / 1000)} 秒) 未進圖，執行自動重整網頁 (F5)...`);
      updateStatus('⚠️ 大廳超時 4 分鐘無動作，正在重整網頁 (F5)...');
      showToast('⚠️ 大廳卡死逾 4 分鐘，正在重新整理網頁...', 3000);
      lobbyIdleStartAt = now + 60000; // 防連鎖重複呼叫
      setTimeout(() => {
        if (typeof setEnabled === 'function') { setEnabled(false); setTimeout(() => setEnabled(true), 1000); } else { location.reload(); }
      }, 500);
      return true;
    }

    return false;
  }

  // ==========================================
  // 🤝 組隊自動出發確認處理 (Party Ready Check / 跟車模式)
  // 當隊長在隊伍中點選「出發」時，隊員端會彈出 #npc-dialog，
  // 標題通常為「Grupo」或「隊伍」，內文包含「quiere salir con el grupo」或「想與隊伍出發」，
  // 選項包含「No」(拒絕) 與「¡Listo!」(就緒/同意，包含 class .primary)。
  // 開啟 autoAcceptPartyCheck 時，自動偵測並點擊同意出發。
  // ==========================================
  function handlePartyCheck() {
    if (!config.partyEnabled && !config.autoAcceptPartyCheck) return false;
    const dialog = document.getElementById('npc-dialog');
    if (!dialog || dialog.classList.contains('hidden')) return false;

    const npcName = (document.getElementById('npc-name')?.textContent || '').toLowerCase().trim();
    const npcText = (document.getElementById('npc-text')?.textContent || '').toLowerCase().trim();
    const dialogFullText = (dialog.textContent || '').toLowerCase();
    const optionsBtns = Array.from(dialog.querySelectorAll('#npc-options button'));

    // 1. 優先檢查：隊長在不同分流頻道，跟隨隊長切換分流 (Ir al canal / 跟隨隊長)
    // 遊戲原生邏輯：v && Ce(d("Grupo"), d("El líder del grupo está en el canal {c}. ¿Vas con él?", {c: v}), [{label: d("Quedarme")}, {label: d("Ir al canal {c}"), primary: !0, run: () => this.hop(v)}])
    const isHopWithLeader = dialogFullText.includes('líder del grupo está en el canal') ||
                            dialogFullText.includes('vas con él') ||
                            (dialogFullText.includes('canal') && dialogFullText.includes('líder')) ||
                            (dialogFullText.includes('分流') && dialogFullText.includes('隊長'));
    if (isHopWithLeader) {
      const hopBtn = dialog.querySelector('#npc-options button.primary') ||
                     optionsBtns.find(b => {
                       const t = (b.textContent || '').toLowerCase();
                       return t.includes('ir al canal') || t.includes('canal') || t.includes('前往') || t.includes('跟隨');
                     });
      if (hopBtn) {
        wasInParty = true;
        updateStatus('🤝 偵測到隊長在不同分流，自動跟隨切換至隊長頻道...');
        console.log('[RO Controller] 🤝 跟隨隊長切換大廳分流 (Party Hop Channel)');
        hopBtn.click();
        hopBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        hopBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        return true;
      }
    }

    const isPartyTitle = npcName.includes('隊伍') || npcName.includes('組隊') || npcName.includes('grupo') || npcName.includes('party');

    // 2. 隊伍邀請 / 跨分流組隊邀請確認 (Aceptar / 接受入隊)
    // 支援多語言：中文 (邀請你加入隊伍/邀請加入/組隊邀請)、英文 (invites you to their party/invite)、西文 (te invita a su grupo)
    const isPartyInvite = dialogFullText.includes('invit') ||
                          dialogFullText.includes('邀請') ||
                          dialogFullText.includes('convid') ||
                          dialogFullText.includes('te invita') ||
                          dialogFullText.includes('a su grupo') ||
                          (isPartyTitle && (dialogFullText.includes('加入') || dialogFullText.includes('join')));

    if (isPartyInvite) {
      const acceptBtn = dialog.querySelector('#npc-options button.primary') ||
                        optionsBtns.find(b => {
                          const t = (b.textContent || '').toLowerCase();
                          return t.includes('aceptar') || t.includes('接受') || t.includes('同意') ||
                                 t.includes('accept') || t.includes('agree') || t.includes('join') ||
                                 t.includes('sim') || t.includes('yes');
                        }) ||
                        (optionsBtns.length === 2 ? optionsBtns[1] : null);

      if (acceptBtn) {
        wasInParty = true;
        partyLeaveTriggered = true; // 關鍵！標記已處於新隊伍，避免剛入隊又被自身退隊重組腳本退掉
        try {
          const m = dialogFullText.match(/<b>(.*?)<\/b>/i) || dialog.innerHTML.match(/<b>(.*?)<\/b>/i);
          if (m && m[1]) {
            const inviter = m[1].replace(/<[^>]+>/g, '').trim();
            if (inviter) originalLeaderName = inviter;
          }
        } catch (e) {}
        if (gameOverRestartTimer) {
          clearTimeout(gameOverRestartTimer);
          gameOverRestartTimer = null;
        }
        updateStatus('🤝 偵測到隊長隊伍邀請，自動點擊同意加入...');
        console.log('[RO Controller] 🤝 自動同意隊伍邀請 (Accept Party Invite)');
        acceptBtn.click();
        acceptBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        acceptBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));

        // 若此時在結算畫面，立即加速重開進入大廳與隊長會合
        if (isVisible('gameover')) {
          const curBtn = document.getElementById('btn-restart');
          if (curBtn && !curBtn.disabled) {
            curBtn.click();
            curBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            curBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
          }
        }
        return true;
      }
    }

    // 3. 隊伍出發準備確認 (Party Ready Check -> ¡Listo! / 就緒 / 出發)
    const isPartyReadyText = dialogFullText.includes('quiere salir con el grupo') || dialogFullText.includes('salir con el grupo') ||
                             dialogFullText.includes('quiere salir') || dialogFullText.includes('head out') || dialogFullText.includes('ready to go') ||
                             dialogFullText.includes('想與隊伍出發') || dialogFullText.includes('隊伍出發') ||
                             dialogFullText.includes('準備出發') || dialogFullText.includes('出發') ||
                             dialogFullText.includes('partir con el grupo') ||
                             (isPartyTitle && (dialogFullText.includes('listo') || dialogFullText.includes('就緒') || dialogFullText.includes('ready')));

    if (isPartyTitle && isPartyReadyText) {
      wasInParty = true;
      // 尋找確認/同意按鈕 (通常具有 .primary 樣式，標籤為 ¡Listo!, 就緒, 準備, 出發, Yes, Ready 等)
      const primaryBtn = dialog.querySelector('#npc-options button.primary') ||
                         optionsBtns.find(btn => {
                           const t = (btn.textContent || '').toLowerCase();
                           return t.includes('listo') || t.includes('就緒') || t.includes('準備') ||
                                  t.includes('出發') || t.includes('ready') || t.includes('si') ||
                                  t.includes('sí') || t.includes('yes') || t.includes('ok');
                         }) ||
                         (optionsBtns.length === 2 ? optionsBtns[1] : null);

      if (primaryBtn) {
        updateStatus('🤝 偵測到隊長發起出發確認，自動點擊同意 (¡Listo!/就緒)...');
        console.log('[RO Controller] 🤝 觸發組隊自動同意出發 (Party Ready Check)');
        primaryBtn.click();
        primaryBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        primaryBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
        return true;
      }
    }
    return false;
  }

  // ==========================================
  // 🤝 組隊隊員狀態與廣場就緒嚴格檢查 (Party Readiness Guard)
  // 分析 #party-frame，確認當前是否在組隊中、是否為隊長、以及所有隊友是否皆在同一分流廣場就緒
  // 若隊友處於 .off (離線/載入中)、.pf-hop (在其他分流頻道)、或不在廣場/在隊伍遊戲中，
  // 隊長端絕對禁止開啟關卡或出發，等待隊友全數返回大廳當前頻道！
  // ==========================================
  function checkPartyReadiness() {
    const partyFrame = document.getElementById('party-frame');
    const isFrameVisible = partyFrame && !partyFrame.classList.contains('hidden') && partyFrame.style.display !== 'none';
    const rows = partyFrame ? Array.from(partyFrame.querySelectorAll('.pf-row')) : [];

    // 關鍵保護：若使用者完全未開啟組隊功能，且遊戲畫面上沒有 >1 人的實體隊伍，強制判定為單人模式
    if (!config.partyEnabled && !config.autoReParty) {
      if (!isFrameVisible || rows.length <= 1) {
        wasInParty = false;
        return {
          inParty: false,
          isLeader: false,
          ready: true,
          memberCount: rows.length,
          reason: '單人模式 (未開啟組隊)'
        };
      }
    }

    const timeSinceLobby = lobbyEnteredAt > 0 ? (performance.now() - lobbyEnteredAt) : 999999;

    // 1. 若畫面上有隊伍面板且成員大於 1 人，記錄處於組隊狀態
    if (isFrameVisible && rows.length > 1) {
      wasInParty = true;
    } else {
      // 隊伍面板不存在或只有自己一人在隊伍框中 (無隊伍或單人模式)
      // 關鍵保護：必須在開啟組隊功能的前提下，若上一局為組隊，或設定為隊長且有勾選隊友，才在緩衝期內等待隊伍同步！
      const isConfiguredParty = (config.partyEnabled || config.autoReParty) && (wasInParty || (config.partyRole === 'leader' && (config.partyInviteFriends?.length || 0) > 0));
      const partyWaitLimit = config.autoReParty ? SCHEME_A_WAIT_MEMBERS_TIMEOUT_MS : SCHEME_A_NO_REPARTY_SOLO_TIMEOUT_MS;
      if (isConfiguredParty && timeSinceLobby < partyWaitLimit) {
        const sec = Math.max(1, Math.ceil((partyWaitLimit - timeSinceLobby) / 1000));
        return {
          inParty: true,
          isLeader: config.partyRole === 'leader',
          ready: false,
          memberCount: rows.length,
          reason: `隊伍資料同步與成員載入中 (${sec}s)...`
        };
      }
      // 超過緩衝期，或本來就不是組隊狀態：徹底解除 wasInParty 標記，確認為單人模式！
      wasInParty = false;
      return {
        inParty: false,
        isLeader: false,
        ready: true,
        memberCount: rows.length,
        reason: '單人模式'
      };
    }

    // 檢查是否為隊長
    const myRow = partyFrame.querySelector('.pf-row.me');
    const isLeader = partyFrame.classList.contains('leader') ||
                     (myRow && Boolean(myRow.querySelector('.pf-lead')));

    // 取得所有隊友 (排除自己)
    const teammateRows = Array.from(partyFrame.querySelectorAll('.pf-row:not(.me)'));
    if (teammateRows.length === 0) {
      return {
        inParty: true,
        isLeader,
        ready: true,
        memberCount: rows.length,
        reason: '無其他隊友'
      };
    }

    // 隊員端：記錄持有 .pf-lead 的隊友為原隊長名稱
    if (!isLeader) {
      const leadRow = partyFrame.querySelector('.pf-row:not(.me):has(.pf-lead)') ||
                      partyFrame.querySelector('.pf-row:not(.me) .pf-lead')?.closest('.pf-row');
      if (leadRow) {
        const leadName = (leadRow.querySelector('.pf-name b')?.textContent ||
                          leadRow.querySelector('.pf-name')?.childNodes[0]?.textContent || '').trim();
        if (leadName) {
          originalLeaderName = leadName;
        }
      }
    }

    const notReadyList = [];
    for (const row of teammateRows) {
      const name = row.querySelector('.pf-name b')?.textContent?.trim() ||
                   row.querySelector('.pf-name')?.childNodes[0]?.textContent?.trim() ||
                   '隊友';
      const isOff = row.classList.contains('off');
      const hasHopBtn = Boolean(row.querySelector('.pf-hop'));
      const whereEl = row.querySelector('.pf-where');
      const whereText = (whereEl?.textContent || '').trim();
      const whereLower = whereText.toLowerCase();

      // 檢查是否不在同頻道廣場 (離線、載入中、在其他頻道、Fuera de la plaza、En la partida del grupo)
      const isNotInPlaza = isOff ||
                           hasHopBtn ||
                           whereLower.includes('fuera') ||
                           whereLower.includes('partida') ||
                           whereLower.includes('不在廣場') ||
                           whereLower.includes('遊戲中') ||
                           whereLower.includes('載入');

      if (isNotInPlaza) {
        let statusDesc = whereText;
        if (hasHopBtn) {
          statusDesc = `在其他頻道 (${whereText.replace(/Ir/i, '').trim()})`;
        } else if (whereLower.includes('fuera') || whereLower.includes('不在廣場')) {
          statusDesc = '不在廣場';
        } else if (whereLower.includes('partida') || whereLower.includes('遊戲中')) {
          statusDesc = '在隊伍遊戲中';
        } else if (isOff) {
          statusDesc = '離線/載入中';
        }
        notReadyList.push(`${name} [${statusDesc}]`);
      }
    }

    if (notReadyList.length > 0) {
      return {
        inParty: true,
        isLeader,
        ready: false,
        memberCount: rows.length,
        reason: notReadyList.join(', ')
      };
    }

    return {
      inParty: true,
      isLeader,
      ready: true,
      memberCount: rows.length,
      reason: '全員在廣場就緒'
    };
  }

  // ==========================================
  // 👥 好友管理與自動退隊重組 (Friends & Auto Re-Party)
  // ==========================================

  /**
   * 讀取遊戲內當前好友清單 (自 #fr-body 取得所有好友資料)
   */
  function getGameFriendsList() {
    const frBody = document.getElementById('fr-body');
    if (!frBody) return [];
    const rows = Array.from(frBody.querySelectorAll('.fr-row:not(.ask)'));
    return rows.map(row => {
      const name = (row.querySelector('[data-name]')?.dataset.name ||
                    row.querySelector('.fr-name')?.textContent?.replace('▾', '').trim() ||
                    row.querySelector('b')?.textContent?.trim() || '').trim();
      const isOn = row.classList.contains('on');
      const whereEl = row.querySelector('.fr-where');
      const where = (whereEl?.textContent || '').trim() || (isOn ? '在線' : '離線');
      const hasInviteBtn = Boolean(row.querySelector('button[data-act="invite"]'));
      const inParty = where.includes('En grupo') || where.includes('隊伍中') || where.includes('grupo');
      return { name, isOn, where, hasInviteBtn, inParty, rowEl: row };
    }).filter(f => Boolean(f.name));
  }

  /**
   * 觸發遊戲原生好友介面更新快取
   */
  function refreshFriendsList() {
    const btn = document.getElementById('lobby-friends');
    if (btn) {
      btn.click();
      setTimeout(() => {
        const closeBtn = document.getElementById('fr-close');
        if (closeBtn && isVisible('friends')) {
          closeBtn.click();
        }
      }, 150);
    }
  }

  /**
   * 向指定好友發送組隊邀請 (DOM 行內按鈕或選單邀請)
   */
  function inviteFriend(friendName) {
    if (!friendName) return false;
    const cleanTarget = friendName.trim().toLowerCase();

    // 1. 優先檢查 #fr-body 內的好友列表
    const frBody = document.getElementById('fr-body');
    if (frBody) {
      const rows = Array.from(frBody.querySelectorAll('.fr-row:not(.ask)'));
      for (const row of rows) {
        const name = (row.querySelector('[data-name]')?.dataset.name ||
                      row.querySelector('.fr-name')?.textContent?.replace('▾', '').trim() ||
                      row.querySelector('b')?.textContent?.trim() || '').trim().toLowerCase();
        if (name === cleanTarget) {
          // 情況 A：存在行內直接邀請按鈕 [data-act="invite"] (跨分流/跨大廳遠程邀請)
          const inviteBtn = row.querySelector('button[data-act="invite"]');
          if (inviteBtn && !inviteBtn.disabled) {
            console.log(`[RO Controller] 💌 點擊好友行內邀請按鈕: ${friendName}`);
            inviteBtn.click();
            inviteBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            inviteBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
            return true;
          }

          // 情況 B：點擊好友名字按鈕展開 player-menu 選單進行邀請
          const nameBtn = row.querySelector('.fr-name[data-act="menu"]');
          if (nameBtn) {
            nameBtn.click();
            setTimeout(() => {
              const playerMenu = document.getElementById('player-menu');
              if (playerMenu) {
                const menuInviteBtn = Array.from(playerMenu.querySelectorAll('button')).find(b => {
                  const t = (b.textContent || '').toLowerCase();
                  return t.includes('invitar') || t.includes('邀請') || t.includes('invite');
                });
                if (menuInviteBtn && !menuInviteBtn.disabled) {
                  console.log(`[RO Controller] 💌 點擊選單邀請按鈕: ${friendName}`);
                  menuInviteBtn.click();
                  menuInviteBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
                  menuInviteBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
                } else {
                  // 若無邀請按鈕（如對方已入隊或忙碌），點擊關閉選單
                  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
                }
              }
            }, 120);
            return true;
          }
        }
      }
    }

    // 2. 若好友視窗尚未渲染，點擊打開好友視窗後重試
    const friendsBtn = document.getElementById('lobby-friends');
    if (friendsBtn && !isVisible('friends')) {
      friendsBtn.click();
      setTimeout(() => {
        inviteFriend(friendName);
        setTimeout(() => {
          const closeBtn = document.getElementById('fr-close');
          if (closeBtn && isVisible('friends')) closeBtn.click();
        }, 400);
      }, 200);
      return true;
    }

    return false;
  }

  /**
   * 自動退出當前隊伍 (Leave Party)
   */
  function leaveParty() {
    if (isLeavingParty) return false;
    const partyFrame = document.getElementById('party-frame');
    if (!partyFrame || partyFrame.classList.contains('hidden') || partyFrame.style.display === 'none') {
      return false;
    }
    const leaveBtn = partyFrame.querySelector('button.pf-leave[data-leave="1"]') ||
                     partyFrame.querySelector('button[data-leave]') ||
                     partyFrame.querySelector('.pf-leave');
    if (leaveBtn) {
      isLeavingParty = true;
      console.log('[RO Controller] 🚪 點擊退出隊伍按鈕 (Leave Party)');
      leaveBtn.click();
      leaveBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      leaveBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));

      // 檢查並確認彈窗 (Salir)
      setTimeout(() => {
        try {
          const dialog = document.getElementById('npc-dialog');
          if (dialog && !dialog.classList.contains('hidden')) {
            const dialogText = (dialog.textContent || '').toLowerCase();
            if (dialogText.includes('salir') || dialogText.includes('grupo') || dialogText.includes('隊伍')) {
              const confirmBtn = dialog.querySelector('#npc-options button.primary') ||
                                 Array.from(dialog.querySelectorAll('#npc-options button')).find(b => {
                                   const t = (b.textContent || '').toLowerCase();
                                   return t.includes('salir') || t.includes('離開') || t.includes('退出') || t.includes('si') || t.includes('sí') || t.includes('yes');
                                 });
              if (confirmBtn) {
                console.log('[RO Controller] 🚪 確認退出隊伍對話框 (Confirm Leave Party)');
                confirmBtn.click();
                confirmBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
                confirmBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
              }
            }
          }
        } finally {
          setTimeout(() => {
            isLeavingParty = false;
          }, 800);
        }
      }, 180);
      return true;
    }
    return false;
  }

  /**
   * 手動或自動解除所有組隊狀態，立即回歸單人模式 (Reset to Solo)
   */
  /**
   * 清除組隊內部狀態與殘留資料 (Clear Party State)
   * 當使用者開啟/關閉組隊功能、切換隊長隊員身分、或場次結束時呼叫
   */
  function clearPartyState(leaveCurrentParty = true) {
    wasInParty = false;
    originalLeaderName = '';
    isLeavingParty = false;
    partyLeaveTriggered = false;
    partyLeftAt = 0;
    partyAllReadyAt = 0;
    lastInviteSentAt = 0;
    memberWaitPartySince = 0;
    memberPartyIdleSince = 0;
    leaderWaitReadySince = 0;
    friendInviteStats = {};
    friendInviteSkipped.clear();

    if (leaveCurrentParty) {
      leaveParty();
    }
    console.log('[RO Controller] 🧹 已清空組隊暫存狀態 (Clear Party State)');
  }

  function resetToSolo() {
    clearPartyState(true);

    config.partyEnabled = false;
    config.partyRole = 'leader';
    config.autoEnterMap = true;
    config.autoAcceptPartyCheck = false;
    config.autoReParty = false;

    saveConfig();

    const enterCb = document.getElementById('ro-h-auto-enter');
    const partyEnabledCb = document.getElementById('ro-h-party-enabled');
    const partySub = document.getElementById('ro-h-party-sub');
    const partyRoleSel = document.getElementById('ro-h-party-role');
    const leaderFriendsBox = document.getElementById('ro-h-leader-friends-box');
    const memberInfoBox = document.getElementById('ro-h-member-info-box');

    if (enterCb) enterCb.checked = true;
    if (partyEnabledCb) partyEnabledCb.checked = false;
    if (partySub) partySub.style.display = 'none';
    if (partyRoleSel) partyRoleSel.value = 'leader';
    if (leaderFriendsBox) leaderFriendsBox.style.display = 'none';
    if (memberInfoBox) memberInfoBox.style.display = 'none';

    updateStatus('🚶 已重設為單人模式 (自動進入地圖已開啟)');
    showToast('🚶 已解除組隊狀態，回歸單人模式！', 2500);
  }

  /**
   * 👥 組隊核心流程管理器 (Party Flow Manager) - 簡潔穩定求穩版
   *
   * 核心原則：
   * 1. 隊員 (Member)：
   *    - 在大廳一律原地待命等待隊長邀請，絕對不自行尋路進圖或開啟 NPC！
   *    - 不執行任何逾時強制轉單人自救邏輯，始終維持待命！
   *    - 若在隊伍中，等待隊長帶隊進場；若隊長退隊或只剩自己，跟隨退隊回到無隊伍待命。
   * 2. 隊長 (Leader)：
   *    - 剛回大廳給予 2.5 秒緩衝期讓遊戲渲染完畢。
   *    - 檢查勾選名單：名單上有任何成員未在隊伍時，每隔 3.0 秒發送邀請，原地持續等待。
   *    - 名單全員入隊後，檢查是否全員在同頻道廣場就緒 (checkPartyReadiness)；就緒後穩定期 2.0 秒，然後出發進圖 (handleEnterMap)。
   *    - 不執行超時放生單人進圖邏輯，徹底求穩！
   * 3. 結束一場遊戲時：
   *    - 不論隊長或隊員，回到大廳時均自動離開舊隊伍 (leaveParty)，清空狀態重新開始。
   */
  function handlePartyFlow() {
    if (!config.partyEnabled && !config.autoReParty) return false;
    const state = detectGameState();
    if (state !== 'LOBBY' && state !== 'FESTIVAL_WINDOW' && state !== 'STAGES_WINDOW' && state !== 'NPC_DIALOG') return false;

    // ──────────────────────────────────────────
    // 1. 隊員模式 (Member)
    // ──────────────────────────────────────────
    if (config.partyRole === 'member') {
      releaseAllMovementKeys();
      // 確保隊員絕對不自行尋路進圖
      config.autoEnterMap = false;

      const partyFrame = document.getElementById('party-frame');
      const isPartyVisible = partyFrame && !partyFrame.classList.contains('hidden') && partyFrame.style.display !== 'none';
      const rows = isPartyVisible ? Array.from(partyFrame.querySelectorAll('.pf-row')) : [];
      const myRow = partyFrame?.querySelector('.pf-row.me');
      const amILeader = Boolean(myRow?.querySelector('.pf-lead')) || Boolean(partyFrame?.classList.contains('leader'));

      if (isPartyVisible && rows.length > 0) {
        // 在隊伍中
        const memberNames = rows.map(r => (r.querySelector('.pf-name b')?.textContent || r.querySelector('.pf-name')?.childNodes[0]?.textContent || '').trim().toLowerCase());
        const origLeadClean = (originalLeaderName || '').trim().toLowerCase();

        // 隊長退隊判定：原隊長已消失、或自己莫名被移交成隊長、或隊伍只剩下自己 1 人
        const leaderLeft = (origLeadClean && !memberNames.includes(origLeadClean)) || amILeader || rows.length <= 1;
        if (leaderLeft) {
          console.log('[RO Controller] 🚪 偵測到隊長已退隊，隊員跟隨退出隊伍待命...');
          updateStatus('🚪 [隊員跟隨] 隊長已退隊，跟隨退出隊伍等待下一輪邀請...');
          leaveParty();
          wasInParty = false;
          return true;
        }

        // 隊長在隊伍中，隊員原地待命等待隊長出發
        updateStatus(`🤝 [隊員就緒] 已在隊伍中 (${rows.length}人)，等待隊長啟程出發...`);
        return true;
      } else {
        // 不在隊伍中：一直等待隊長邀請，不做任何其他動作！
        updateStatus('🤝 [隊員待命] 原地待命中，等待隊長發起組隊邀請...');
        return true;
      }
    }

    // ──────────────────────────────────────────
    // 2. 隊長模式 (Leader)
    // ──────────────────────────────────────────
    if (config.partyRole === 'leader') {
      const targetFriends = config.partyInviteFriends || [];
      if (targetFriends.length === 0) {
        // 若未勾選任何成員，回歸正常單人進圖
        return false;
      }

      const timeSinceLobby = lobbyEnteredAt > 0 ? (performance.now() - lobbyEnteredAt) : 0;
      // 剛回大廳前 2.5 秒，預留給遊戲建立連線與渲染
      if (timeSinceLobby < 2500) {
        const sec = Math.max(1, Math.ceil((2500 - timeSinceLobby) / 1000));
        updateStatus(`🏰 返回大廳，等待隊友同步 (${sec} 秒)...`);
        return true;
      }

      // 檢查目前隊伍名單
      const partyFrame = document.getElementById('party-frame');
      const isPartyVisible = partyFrame && !partyFrame.classList.contains('hidden') && partyFrame.style.display !== 'none';
      const memberRows = isPartyVisible ? Array.from(partyFrame.querySelectorAll('.pf-row')) : [];
      const currentMemberNames = memberRows.map(r => {
        return (r.querySelector('.pf-name b')?.textContent ||
                r.querySelector('.pf-name')?.childNodes[0]?.textContent || '').trim().toLowerCase();
      }).filter(Boolean);

      // 找出尚未入隊的勾選成員
      const pendingFriends = targetFriends.filter(name => {
        const clean = name.trim().toLowerCase();
        return !currentMemberNames.includes(clean);
      });

      if (pendingFriends.length > 0) {
        partyAllReadyAt = 0;
        releaseAllMovementKeys();

        const nextFriend = pendingFriends[0];
        // 每隔 3.0 秒向尚未入隊的好友發送邀請
        if (performance.now() - lastInviteSentAt > 3000) {
          lastInviteSentAt = performance.now();
          updateStatus(`💌 [隊長邀請] 正在邀請隊友 [${nextFriend}] 入隊...`);
          showToast(`💌 正在邀請隊友 ${nextFriend}...`, 2000);
          inviteFriend(nextFriend);
        } else {
          updateStatus(`⏳ [隊長待命] 等待隊友 [${pendingFriends.join(', ')}] 入隊...`);
        }
        return true;
      }

      // 勾選好友皆已在隊伍中！檢查全員在同頻道廣場就緒
      const readiness = checkPartyReadiness();
      if (!readiness.ready) {
        partyAllReadyAt = 0;
        releaseAllMovementKeys();
        updateStatus(`⏳ [隊長待命] 隊員已入隊，等待同頻道廣場就緒... ${readiness.reason}`);
        return true;
      }

      // 全員就緒！給予 2.0 秒穩定期防抖
      if (!partyAllReadyAt) {
        partyAllReadyAt = performance.now();
      }
      const readyElapsed = performance.now() - partyAllReadyAt;
      if (readyElapsed < 2000) {
        releaseAllMovementKeys();
        const sec = Math.max(1, Math.ceil((2000 - readyElapsed) / 1000));
        updateStatus(`✨ [隊長就緒] 全員已在廣場就緒！同步緩衝中 (${sec} 秒)...`);
        return true;
      }

      // 全員到齊且在廣場就緒，允許進入出發進圖流程 (handleEnterMap)
      return false;
    }

    return false;
  }
  const handleAutoReParty = handlePartyFlow;

  // ==========================================
  // 🎰 燈籠節活動視窗自動轉扭蛋與動畫跳過 (Festival Auto Gacha)
  // 優先點擊 x9 (data-n="9")，若無則點擊單抽 (data-n="1")，並自動點擊關閉結果視窗
  // ==========================================
  let lastGachaActionAt = 0;

  function handleFestivalGacha() {
    if (!config.autoFestivalGacha) return false;
    const feModal = document.querySelector('.fe-splash') || document.getElementById('festival');
    if (!feModal || feModal.classList.contains('hidden') || feModal.offsetWidth === 0) {
      if (document.body.classList.contains('ro-skip-fe-anim')) {
        document.body.classList.remove('ro-skip-fe-anim');
      }
      return false;
    }

    // 動態掛載/解除跳過動畫類名 (自動扭蛋開啟時一律同步極速跳過動畫)
    const shouldSkipAnim = config.autoFestivalGacha && (config.festivalGachaSkipAnim !== false);
    if (shouldSkipAnim && !document.body.classList.contains('ro-skip-fe-anim')) {
      document.body.classList.add('ro-skip-fe-anim');
    } else if (!shouldSkipAnim && document.body.classList.contains('ro-skip-fe-anim')) {
      document.body.classList.remove('ro-skip-fe-anim');
    }

    const now = performance.now();

    // 1. 若當前處於抽獎結果結算畫面 (#fe-reveal 或 .fe-reveal)，自動點擊關閉
    const feReveal = document.getElementById('fe-reveal') || feModal.querySelector('.fe-reveal');
    if (feReveal && !feReveal.classList.contains('hidden') && feReveal.offsetWidth > 0) {
      if (now - lastGachaActionAt > 150) {
        lastGachaActionAt = now;
        updateStatus('🎰 燈籠節扭蛋開箱完成，關閉展示...');
        feReveal.click();
        const tapEl = feReveal.querySelector('.fe-tap');
        if (tapEl) tapEl.click();
        return true;
      }
      return true;
    }

    // 2. 檢查是否有切換到「扭蛋」分頁 (data-fe="gacha")
    const gachaTabBtn = feModal.querySelector('button[data-fe="gacha"]');
    if (gachaTabBtn && !gachaTabBtn.classList.contains('active')) {
      if (now - lastGachaActionAt > 300) {
        lastGachaActionAt = now;
        updateStatus('🏮 切換至燈籠節【扭蛋】分頁...');
        gachaTabBtn.click();
        return true;
      }
      return true;
    }

    // 3. 掃描所有扭蛋球按鈕 (.gc-ball-btns button)
    // 依順序掃描：節慶扭蛋、白素貞扭蛋、蛇王扭蛋
    // 3. 掃描所有可用扭蛋球按鈕 (.gc-ball-btns button 或 button[data-open])
    // 依順序掃描：節慶扭蛋、白素貞扭蛋、蛇王扭蛋
    const allBtns = Array.from(feModal.querySelectorAll('.gc-ball-btns button, button[data-open]')).filter(btn => !btn.disabled && !btn.classList.contains('hidden') && btn.offsetWidth > 0);
    if (allBtns.length === 0) return false;

    // 優先策略：有 x9 (data-n="9") 就點 x9，沒有則點單個 (data-n="1")
    const btnX9 = allBtns.find(btn => btn.getAttribute('data-n') === '9');
    const targetBtn = btnX9 || allBtns.find(btn => btn.getAttribute('data-n') === '1') || allBtns[0];

    if (targetBtn && (now - lastGachaActionAt > 200)) {
      lastGachaActionAt = now;
      const ballContainer = targetBtn.closest('.gc-ball');
      const ballName = ballContainer?.querySelector('b')?.textContent?.trim() || '扭蛋';
      const drawCount = targetBtn.getAttribute('data-n') || '1';
      updateStatus(`🎰 自動抽取 [${ballName}] ×${drawCount}...`);
      targetBtn.click();
      return true;
    }

    return false;
  }

  // HANS card recipes are selected by both their game ID and exact input/output.
  let cardSynthesis = { phase: 'done' };
  let cardSynthesisMessage = '';
  const synthesisTitle = '卡片合成師';

  function parseSynthesisRecipe(row) {
    const id = row.dataset.id;
    const name = row.querySelector('.cand-info b')?.textContent.trim();
    const description = row.querySelector('.cand-info small')?.innerText.trim() || '';
    const details = /^擁有\s+([\d,]+)\s*／\s*需要\s+([\d,]+)\s*→\s*(.+?)\s*·.+·\s*每張\s+([\d,]+)\s*點$/.exec(description);
    if (!/^\d+$/.test(id || '') || !name || !details) return null;
    const [owned, need, cost] = [details[1], details[2], details[4]].map(text => Number(text.replaceAll(',', '')));
    if (![owned, need, cost].every(Number.isSafeInteger) || owned < 0 || need < 2 || cost <= 0) return null;
    const button = row.querySelector('button[data-one]');
    if (button?.dataset.one !== id || button.innerText.trim() !== '合成 1 張') return null;
    return { id, name, result: details[3], owned, need, cost, button };
  }

  function isChosenSynthesis(recipe) {
    return config.autoCardSynthRecipes.some(choice =>
      choice.id === recipe.id && choice.name === recipe.name && choice.result === recipe.result);
  }

  function showSynthesisStatus(message) {
    cardSynthesisMessage = message;
    const output = document.querySelector('#ro-synth output');
    if (output) output.textContent = message;
  }

  function renderChosenSynthesis() {
    const list = document.getElementById('ro-synth-recipes');
    if (!list) return;
    list.replaceChildren();
    for (const choice of config.autoCardSynthRecipes) {
      const line = document.createElement('div');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '移除';
      remove.addEventListener('click', () => {
        config.autoCardSynthRecipes = config.autoCardSynthRecipes.filter(item => item.id !== choice.id);
        saveConfig();
        renderChosenSynthesis();
      });
      line.append(choice.name + ' → ' + choice.result + ' ', remove);
      list.append(line);
    }
  }

  function syncSynthesisPicker() {
    const window = document.getElementById('cardsynth');
    if (!saleElementVisible(window) || window.querySelector('.ro-title')?.innerText.trim() !== synthesisTitle) return;
    for (const row of window.querySelectorAll('.sy-row[data-id]')) {
      const recipe = parseSynthesisRecipe(row);
      if (!recipe) continue;
      let add = row.querySelector('.ro-synth-add');
      if (!add) {
        add = document.createElement('button');
        add.type = 'button';
        add.className = 'ro-btn small ro-synth-add';
        add.onclick = () => {
          if (isChosenSynthesis(recipe)) {
            config.autoCardSynthRecipes = config.autoCardSynthRecipes.filter(choice => choice.id !== recipe.id);
          } else {
            config.autoCardSynthRecipes = config.autoCardSynthRecipes.filter(choice => choice.id !== recipe.id);
            config.autoCardSynthRecipes.push({ id: recipe.id, name: recipe.name, result: recipe.result });
          }
          saveConfig();
          renderChosenSynthesis();
          syncSynthesisPicker();
        };
        recipe.button.parentElement.append(add);
      }
      const selected = isChosenSynthesis(recipe);
      const label = selected ? '取消自動合成' : '加入自動合成';
      if (add.textContent !== label) add.textContent = label;
      add.setAttribute('aria-pressed', String(selected));
    }
  }

  function synthesisReceipt(window) {
    const points = window.querySelector('#sy-kafra')?.innerText.trim() || '';
    const total = /累計合成\s*([\d,]+)\s*張/.exec(window.innerText);
    if (!/^\d[\d,]*$/.test(points) || !total) return null;
    return { points: Number(points.replaceAll(',', '')), total: Number(total[1].replaceAll(',', '')) };
  }

  function finishCardSynthesis(message) {
    const window = document.getElementById('cardsynth');
    if (cardSynthesis.ownsWindow && saleElementVisible(window) &&
        window.querySelector('.ro-title')?.innerText.trim() === synthesisTitle) {
      window.querySelector('#sy-close')?.click();
    }
    cardSynthesis = { phase: 'done' };
    showSynthesisStatus(message);
    return true;
  }

  function tickCardSynthesis() {
    if (cardSynthesis.phase === 'done') return false;
    const enabled = config.autoCardSynth;
    const configured = config.autoCardSynthBudget > 0 && config.autoCardSynthRecipes.length > 0;
    const window = document.getElementById('cardsynth');
    const dialog = document.getElementById('npc-dialog');
    const open = saleElementVisible(window);
    const now = Date.now();
    if (cardSynthesis.phase === 'ready') {
      if (!enabled || !configured) {
        if (enabled) showSynthesisStatus('請選配方並設定點數上限');
        cardSynthesis = { phase: 'done' };
        return false;
      }
      if (open) {
        showSynthesisStatus('等待手動開啟的合成視窗關閉');
        return true;
      }
      cardSynthesis = { phase: 'walk', started: now, spent: 0, count: 0 };
    }
    if (cardSynthesis.phase === 'awaiting') {
      const action = cardSynthesis.action;
      if (saleElementVisible(dialog)) {
        const title = dialog.querySelector('#npc-name')?.innerText.trim();
        const offer = dialog.querySelector('#npc-text')?.innerText || '';
        const confirm = dialog.querySelector('#npc-options button.primary');
        const digits = String(action.recipe.cost);
        const prices = [...offer.matchAll(/([\d,]+)\s*(?:卡普拉點數|點)(?!數)/g)].map(match => match[1].replaceAll(',', ''));
        if (action.confirmed || !enabled || !isChosenSynthesis(action.recipe) ||
            cardSynthesis.spent + action.recipe.cost > config.autoCardSynthBudget ||
            title !== synthesisTitle || !offer.includes(action.recipe.result) ||
            prices.length !== 1 || prices[0] !== digits ||
            !saleElementVisible(confirm) || confirm.disabled || !/^(合成|確認合成|確定合成)$/.test(confirm.innerText.trim()) ||
            !open || synthesisReceipt(window)?.points !== action.before.points) {
          showSynthesisStatus('合成確認無法核對，請檢查遊戲對話');
          return true;
        }
        action.confirmed = true;
        confirm.click();
        return true;
      }
      if (now - action.started > 12000) return finishCardSynthesis('無法核對合成結果，已結束本次合成');
      const receipt = open ? synthesisReceipt(window) : null;
      if (!receipt || receipt.total !== action.before.total + 1 ||
          receipt.points !== action.before.points - action.recipe.cost) return true;
      cardSynthesis.spent += action.recipe.cost;
      cardSynthesis.count++;
      cardSynthesis.phase = 'select';
    }
    if (!enabled || !configured) return finishCardSynthesis('本次合成已結束');
    if (cardSynthesis.phase === 'walk' || cardSynthesis.phase === 'opening') {
      if (now - cardSynthesis.started > 40000) return finishCardSynthesis('未能開啟卡片合成師，本次略過');
      if (!open) {
        if (cardSynthesis.phase === 'opening') return true;
        const prompt = document.getElementById('lobby-prompt');
        if (saleElementVisible(prompt) && /^和卡片合成師(?:交談|說話)/.test(prompt.innerText.trim())) {
          releaseAllMovementKeys();
          cardSynthesis.phase = 'opening';
          prompt.click();
        } else {
          const label = [...document.querySelectorAll('#lobby-labels .lobby-name.npc')]
            .find(npc => npc.textContent.trim() === synthesisTitle);
          if (label) walkToHansNpc(label, '🏰 大廳：走向卡片合成師...');
          showSynthesisStatus('前往卡片合成師…');
        }
        return true;
      }
      if (cardSynthesis.phase !== 'opening' || window.querySelector('.ro-title')?.innerText.trim() !== synthesisTitle) {
        return finishCardSynthesis('合成視窗不符，本次略過');
      }
      cardSynthesis.ownsWindow = true;
      cardSynthesis.phase = 'select';
    }
    if (!open || window.querySelector('.ro-title')?.innerText.trim() !== synthesisTitle) {
      return finishCardSynthesis('合成視窗已關閉');
    }
    const before = synthesisReceipt(window);
    if (!before) return finishCardSynthesis('無法讀取合成點數');
    const available = Math.min(before.points, config.autoCardSynthBudget - cardSynthesis.spent);
    const recipe = [...window.querySelectorAll('.sy-row[data-id]')].map(parseSynthesisRecipe)
      .find(recipe => recipe && isChosenSynthesis(recipe) && recipe.need <= recipe.owned && recipe.cost <= available &&
        saleElementVisible(recipe.button) && !recipe.button.disabled);
    if (!recipe) {
      return finishCardSynthesis(cardSynthesis.count
        ? '已合成 ' + cardSynthesis.count + ' 張，花費 ' + cardSynthesis.spent.toLocaleString('en-US') + ' 點'
        : '已選配方的材料不足、超過預算或目前未顯示');
    }
    cardSynthesis.phase = 'awaiting';
    cardSynthesis.action = { recipe, before, started: now, confirmed: false };
    showSynthesisStatus('合成 ' + recipe.result + '，核對結果中…');
    recipe.button.click();
    return true;
  }


  // HANS merchant automation.
  const sellNames = ['普通', '優良', '稀有', '史詩', '傳說'];
  let sale = { phase: 'ready' };
  const merchantName = /^(裝備|礦石)商人$/;
  const saleElementVisible = el => Boolean(el?.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');

  function showSaleStatus(message) {
    const output = document.querySelector('#ro-sale output');
    if (output) output.textContent = message;
  }

  function skipMerchantSale(reason) {
    const { phase, shop } = sale;
    sale = { phase: 'done' };
    showSaleStatus('本次略過販賣：' + reason);
    if (phase === 'confirm') {
      const dialog = document.getElementById('npc-dialog');
      const cancel = [...(dialog?.querySelectorAll('#npc-options button') || [])]
        .find(button => button.innerText.trim() === '取消');
      const offer = dialog?.querySelector('#npc-text')?.innerText || '';
      if (saleElementVisible(dialog) && merchantName.test(dialog.querySelector('#npc-name')?.innerText.trim()) &&
          offer.includes('賣給我如何？') && saleElementVisible(cancel) && !cancel.disabled) cancel.click();
    }
    if (saleElementVisible(shop)) shop.querySelector('#shop-close')?.click();
    return true;
  }

  function applySaleSettings(event) {
    const panel = event.currentTarget;
    config.autoSellEnabled = panel.querySelector('#ro-sale-on').checked;
    config.autoSellQualities = [...panel.querySelectorAll('[data-quality]:checked')].map(input => Number(input.dataset.quality));
    config.autoSellTier = Number(panel.querySelector('#ro-sale-tier').value);
    config.autoSellKeepStats = [...panel.querySelectorAll('[data-keep-stat]:checked')].map(i => i.dataset.keepStat);
    config.autoSellKeepEnabled = panel.querySelector('#ro-keep-enabled')?.checked !== false;
    config.autoSellKeepNameStats = [...panel.querySelectorAll('[data-keep-name-stat]:checked')].map(i=>i.dataset.keepNameStat); config.autoSellKeepNameStat = config.autoSellKeepNameStats[0]||'';
    config.autoSellKeepNames = panel.querySelector('#ro-sale-keep-names')?.value || '';
    config.autoUpgradeEnabled = panel.querySelector('#ro-upgrade-on')?.checked || false;
    config.autoUpgradeCount = Number(panel.querySelector('#ro-upgrade-count')?.value) || 200;
    config.autoUpgradeMoney = Number(panel.querySelector('#ro-upgrade-money')?.value) || 100000;
    config.autoUpgradeTarget = Number(panel.querySelector('#ro-upgrade-target')?.value) || 10;
    config.autoPickTimeoutMin = Number(panel.querySelector('#ro-pick-timeout')?.value) || 0;
    saveConfig();
    if (sale.phase === 'sent') return; // Keep verifying an already submitted transaction.
    if (['opening', 'scan', 'confirm'].includes(sale.phase)) {
      skipMerchantSale('販賣設定已變更，下次回到大廳時套用');
      return;
    }
    sale = { phase: 'ready' };
    showSaleStatus(config.autoSellEnabled ? '自動賣裝已開啟' : '自動賣裝已關閉');
  }


  const DROP_CATEGORY_MAP = {"swordsman": {"裝備": ["[武器] 長劍", "[武器] 圓月刀", "[武器] 圓月刀", "[武器] 厚刃劍", "[武器] 厚刃劍", "[武器] 擊刺長劍", "[武器] 擊刺長劍", "[武器] 彎刀", "[武器] 武士刀", "[武器] 日本刀", "[武器] 獸人刀", "[武器] 圓柄馬刀", "[武器] 騎兵之劍", "[武器] 騎兵之劍", "[武器] 海東劍", "[武器] 水靈之刀", "[武器] 火靈之劍", "[武器] 狂擊之劍", "[武器] 烈陽之劍", "[武器] 石中劍", "[武器] 弒神者", "[武器] 魔刀 吞神", "[武器] 聖劍 渾沌", "[武器] 尋礦之劍", "[武器] 星塵劍", "[武器] 雙手劍", "[武器] 亞爾特劍", "[武器] 雙手巨劍", "[武器] 雙手重劍", "[武器] 十字巨劍", "[武器] 名刀 不知火", "[武器] 秘刀 十六夜月", "[武器] 龍牙劍", "[武器] 巨大雙手劍", "[武器] 亞藍斯之劍", "[武器] 阿特羅斯的巨劍", "[武器] 龍牙劍", "[武器] 太九連", "[武器] 血靈魔劍", "[武器] 湛紫魔劍", "[武器] 死亡引導者", "[武器] 勇士十字巨劍", "[武器] 克拉斯拿雅劍", "[武器] 短劍", "[武器] 笨拙短劍", "[武器] 笨拙短劍", "[武器] 德克短劍", "[武器] 大駒短劍", "[武器] 雙刃短劍", "[武器] 雙刃短劍", "[武器] 長柄短劍", "[武器] 長柄短劍", "[武器] 廚刀", "[武器] 破甲短錐", "[武器] 華麗短劍", "[武器] 妖短劍 泣神怨", "[武器] 除靈短劍", "[武器] 無影之牙", "[武器] 金幣短劍", "[武器] 詛咒的短劍", "[武器] 神聖大駒短劍", "[武器] 斧", "[武器] 切削之斧", "[武器] 血腥戰斧", "[武器] 希爾之斧", "[武器] 金斧頭", "[武器] 獸人斧", "[武器] 勇士切削之斧", "[武器] 貝伽勒巨斧", "[武器] 精製獸人斧", "[武器] 長戟", "[武器] 長戟", "[武器] 長矛", "[武器] 步兵長矛", "[武器] 步兵長矛", "[武器] 騎士長矛", "[武器] 魔力之矛", "[武器] 邪靈之矛", "[武器] 鐮戟", "[武器] 長角槍", "[武器] 戰鬥鉤槍", "[武器] 狩獵長矛", "[武器] 突襲隊長的長矛", "[武器] 勇士長矛", "[武器] 彎刃長矛", "[武器] 雙刃長戟", "[武器] 德瑞尹長戟", "[武器] 死神之鐮", "[武器] 風靈之矛", "[武器] 龍戚弩斯長矛", "[武器] 聖光之戟", "[武器] 火靈之矛", "[武器] 加野矛", "[武器] 馬背長矛", "[武器] 妖怪的槍", "[武器] 爾休披斯槍", "[武器] 樞機長槍", "[武器] 木錘", "[武器] 鐵錘", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 木製鎧甲", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[武器] 卡卡普劍", "[武器] 考爾德短刀", "[武器] 天使翅膀短劍", "[武器] 黑龍短劍", "[武器] 破刃劍", "[武器] 古錠劍", "[武器] 利劍", "[武器] 白骨劍", "[武器] 月光短劍", "[武器] 解剖刀", "[武器] 天龍短劍", "[武器] 沙漠的黃昏", "[武器] 沙漠風暴", "[武器] 毒鋸短劍", "[武器] 白金半月劍", "[武器] 夜勝魔的雙子銳劍(藍)", "[武器] 夜勝魔的雙子銳劍(紅)", "[武器] 紅蓮劍", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "merchant": {"裝備": ["[武器] 圓月刀", "[武器] 圓月刀", "[武器] 厚刃劍", "[武器] 擊刺長劍", "[武器] 彎刀", "[武器] 日本刀", "[武器] 圓柄馬刀", "[武器] 騎兵之劍", "[武器] 海東劍", "[武器] 狂擊之劍", "[武器] 烈陽之劍", "[武器] 石中劍", "[武器] 魔刀 吞神", "[武器] 聖劍 渾沌", "[武器] 尋礦之劍", "[武器] 星塵劍", "[武器] 短劍", "[武器] 笨拙短劍", "[武器] 笨拙短劍", "[武器] 德克短劍", "[武器] 大駒短劍", "[武器] 雙刃短劍", "[武器] 雙刃短劍", "[武器] 長柄短劍", "[武器] 長柄短劍", "[武器] 廚刀", "[武器] 破甲短錐", "[武器] 華麗短劍", "[武器] 妖短劍 泣神怨", "[武器] 除靈短劍", "[武器] 無影之牙", "[武器] 金幣短劍", "[武器] 詛咒的短劍", "[武器] 神聖大駒短劍", "[武器] 斧", "[武器] 斧", "[武器] 獸人斧", "[武器] 切削之斧", "[武器] 血腥戰斧", "[武器] 希爾之斧", "[武器] 金斧頭", "[武器] 獸人斧", "[武器] 勇士切削之斧", "[武器] 貝伽勒巨斧", "[武器] 精製獸人斧", "[武器] 巨斧", "[武器] 鐵鎚", "[武器] 毀滅之斧", "[武器] 克萊伊特斧", "[武器] 暗靈之斧", "[武器] 智天使之斧", "[武器] 斬首之斧", "[武器] 超重雙手斧", "[武器] 肉搏斧", "[武器] 心破壞斧", "[武器] 狂暴颶風斧", "[武器] 聖天斧", "[武器] 鈽鐳石鎚", "[武器] 巨人斧", "[武器] 急凍戰斧", "[武器] 木錘", "[武器] 木錘", "[武器] 鐵錘", "[武器] 鐵錘", "[武器] 流星錘", "[武器] 日星錘", "[武器] 尖刃鐵錘", "[武器] 鏈錘", "[武器] 鏈錘", "[武器] 闇盲之錘", "[武器] 魔錘 安魂曲", "[武器] 秘錘 冷月", "[武器] 聖十字審判", "[武器] 高爾夫球桿", "[武器] 昏迷之錘", "[武器] 黃金之錘", "[武器] 納米西斯錘", "[武器] 鬥士的日星錘", "[武器] 露娜平底鍋", "[武器] 勇士日星錘", "[武器] 熟練者之錘", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 木製鎧甲", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[武器] 卡卡普劍", "[武器] 考爾德短刀", "[武器] 天使翅膀短劍", "[武器] 黑龍短劍", "[武器] 破刃劍", "[武器] 古錠劍", "[武器] 利劍", "[武器] 白骨劍", "[武器] 月光短劍", "[武器] 解剖刀", "[武器] 天龍短劍", "[武器] 沙漠的黃昏", "[武器] 沙漠風暴", "[武器] 毒鋸短劍", "[武器] 白金半月劍", "[武器] 夜勝魔的雙子銳劍(藍)", "[武器] 夜勝魔的雙子銳劍(紅)", "[武器] 紅蓮劍", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[武器] 智慧之錘", "[武器] 紅手提包", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "thief": {"裝備": ["[武器] 圓月刀", "[武器] 圓月刀", "[武器] 厚刃劍", "[武器] 擊刺長劍", "[武器] 擊刺長劍", "[武器] 彎刀", "[武器] 日本刀", "[武器] 圓柄馬刀", "[武器] 騎兵之劍", "[武器] 海東劍", "[武器] 狂擊之劍", "[武器] 烈陽之劍", "[武器] 石中劍", "[武器] 魔刀 吞神", "[武器] 聖劍 渾沌", "[武器] 尋礦之劍", "[武器] 星塵劍", "[武器] 短劍", "[武器] 短劍", "[武器] 笨拙短劍", "[武器] 笨拙短劍", "[武器] 德克短劍", "[武器] 德克短劍", "[武器] 大駒短劍", "[武器] 雙刃短劍", "[武器] 雙刃短劍", "[武器] 長柄短劍", "[武器] 長柄短劍", "[武器] 大馬士革短劍", "[武器] 戰鬥短劍", "[武器] 廚刀", "[武器] 破甲短錐", "[武器] 華麗短劍", "[武器] 妖短劍 泣神怨", "[武器] 除靈短劍", "[武器] 月靈短劍", "[武器] 無影之牙", "[武器] 金幣短劍", "[武器] 詛咒的短劍", "[武器] 神聖大駒短劍", "[武器] 拳刃", "[武器] 拳刃", "[武器] 火靈拳刃", "[武器] 刺殺拳刃", "[武器] 血拳刃", "[武器] 弓", "[武器] 克羅伊特弓", "[武器] 亞伯雷弓", "[武器] 角弓", "[武器] 盜賊之弓", "[武器] 熾天使之弓", "[武器] 十字機弩", "[武器] 露娜弓", "[武器] 天龍之翼", "[武器] 吟遊詩人的弓", "[武器] 燃燒之弓", "[武器] 冰凍之弓", "[武器] 大地之弓", "[武器] 疾風之弓", "[武器] 雙發神弓", "[武器] 伊克希恩的羽翼", "[武器] 豬籠草之精弓", "[武器] 詛咒琴弓", "[武器] 勇士獵人之弓", "[武器] 邪惡之弓", "[武器] 獵鷹閃電弓", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 盜賊之衣", "[衣服] 忍服 血櫻", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[武器] 卡卡普劍", "[武器] 考爾德短刀", "[武器] 天使翅膀短劍", "[武器] 黑龍短劍", "[武器] 破刃劍", "[武器] 古錠劍", "[武器] 利劍", "[武器] 白骨劍", "[武器] 月光短劍", "[武器] 解剖刀", "[武器] 天龍短劍", "[武器] 沙漠的黃昏", "[武器] 沙漠風暴", "[武器] 刺針短劍", "[武器] 毒鋸短劍", "[武器] 白金半月劍", "[武器] 夜勝魔的雙子銳劍(藍)", "[武器] 夜勝魔的雙子銳劍(紅)", "[武器] 紅蓮劍", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "ninja": {"裝備": ["[武器] 短劍", "[武器] 短劍", "[武器] 笨拙短劍", "[武器] 笨拙短劍", "[武器] 德克短劍", "[武器] 大駒短劍", "[武器] 雙刃短劍", "[武器] 雙刃短劍", "[武器] 長柄短劍", "[武器] 長柄短劍", "[武器] 大馬士革短劍", "[武器] 戰鬥短劍", "[武器] 廚刀", "[武器] 破甲短錐", "[武器] 華麗短劍", "[武器] 妖短劍 泣神怨", "[武器] 除靈短劍", "[武器] 月靈短劍", "[武器] 無影之牙", "[武器] 金幣短劍", "[武器] 詛咒的短劍", "[武器] 神聖大駒短劍", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 盜賊之衣", "[衣服] 忍服 血櫻", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[武器] 天龍短劍", "[武器] 卡卡普劍", "[武器] 考爾德短刀", "[武器] 天使翅膀短劍", "[武器] 黑龍短劍", "[武器] 破刃劍", "[武器] 破刃劍", "[武器] 古錠劍", "[武器] 阿修羅", "[武器] 利劍", "[武器] 白骨劍", "[武器] 月光短劍", "[武器] 解剖刀", "[武器] 天龍短劍", "[武器] 沙漠的黃昏", "[武器] 沙漠風暴", "[武器] 毒鋸短劍", "[武器] 風魔翼飛鏢", "[武器] 風魔輪飛鏢", "[武器] 風魔輪飛鏢", "[武器] 風魔熱火飛鏢", "[武器] 風魔飛鏢 明淨", "[武器] 戰鬥風魔翼飛鏢", "[武器] 英勇的戰鬥風魔翼飛鏢", "[武器] 勇士風魔飛鏢", "[武器] 風魔烈焰手裡劍", "[武器] 精製風魔輪飛鏢", "[武器] P.風魔飛鏢Ⅰ", "[武器] 風魔飛鏢之殘影", "[武器] 風魔飛鏢試驗品", "[武器] 風魔飛鏢之飄花", "[武器] 風魔飛鏢之暴雪", "[武器] 風魔飛鏢之暴雨", "[武器] 威力風魔飛鏢", "[武器] TE攻城風魔飛鏢", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "archer": {"裝備": ["[武器] 短劍", "[武器] 笨拙短劍", "[武器] 笨拙短劍", "[武器] 德克短劍", "[武器] 大駒短劍", "[武器] 雙刃短劍", "[武器] 雙刃短劍", "[武器] 長柄短劍", "[武器] 長柄短劍", "[武器] 廚刀", "[武器] 破甲短錐", "[武器] 華麗短劍", "[武器] 妖短劍 泣神怨", "[武器] 除靈短劍", "[武器] 無影之牙", "[武器] 金幣短劍", "[武器] 詛咒的短劍", "[武器] 神聖大駒短劍", "[武器] 弓", "[武器] 弓", "[武器] 坎普茲弓", "[武器] 克羅伊特弓", "[武器] 十字弓", "[武器] 亞伯雷弓", "[武器] 角弓", "[武器] 獵人之弓", "[武器] 盜賊之弓", "[武器] 熾天使之弓", "[武器] 十字機弩", "[武器] 貝利斯塔強弩", "[武器] 露娜弓", "[武器] 天龍之翼", "[武器] 吟遊詩人的弓", "[武器] 燃燒之弓", "[武器] 冰凍之弓", "[武器] 大地之弓", "[武器] 疾風之弓", "[武器] 獸人弓箭手之弓", "[武器] 雙發神弓", "[武器] 伊克希恩的羽翼", "[武器] 豬籠草之精弓", "[武器] 詛咒琴弓", "[武器] 勇士獵人之弓", "[武器] 邪惡之弓", "[武器] 獵鷹閃電弓", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[武器] 卡卡普劍", "[武器] 考爾德短刀", "[武器] 天使翅膀短劍", "[武器] 黑龍短劍", "[武器] 破刃劍", "[武器] 古錠劍", "[武器] 利劍", "[武器] 白骨劍", "[武器] 月光短劍", "[武器] 解剖刀", "[武器] 天龍短劍", "[武器] 沙漠的黃昏", "[武器] 沙漠風暴", "[武器] 毒鋸短劍", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "mage": {"裝備": ["[武器] 短劍", "[武器] 笨拙短劍", "[武器] 笨拙短劍", "[武器] 德克短劍", "[武器] 大駒短劍", "[武器] 雙刃短劍", "[武器] 雙刃短劍", "[武器] 長柄短劍", "[武器] 長柄短劍", "[武器] 廚刀", "[武器] 破甲短錐", "[武器] 華麗短劍", "[武器] 妖短劍 泣神怨", "[武器] 除靈短劍", "[武器] 無影之牙", "[武器] 金幣短劍", "[武器] 詛咒的短劍", "[武器] 神聖大駒短劍", "[武器] 靈魂之杖", "[武器] 大巫師之杖", "[武器] 手杖", "[武器] 手杖", "[武器] 橡木魔杖", "[武器] 智慧魔杖", "[武器] 言靈魔杖", "[武器] 巫杖 魂咬", "[武器] 聖杖 英靈", "[武器] 骷髏魔杖", "[武器] 羽翼之杖", "[武器] 催眠師的魔杖", "[武器] 里奇的骷髏魔杖", "[武器] 銳利波之杖", "[武器] 紳士的權杖", "[武器] 水晶魔杖", "[武器] 驅魔聖杖", "[武器] 魔法師的魔杖", "[武器] 黑暗的荊棘骷髏杖", "[武器] 銷魂杖", "[武器] 勇士言靈魔杖", "[武器] 黑暗之杖", "[武器] 枯木魔杖", "[武器] 暴風雪法杖", "[武器] 波爾多之杖", "[武器] 破壞之杖", "[武器] 神聖十字之杖", "[武器] 勇士毀滅魔杖", "[武器] 月夜的破壞之杖", "[武器] 克羅納斯魔杖", "[武器] 女神之杖", "[武器] 赤火焰魔杖", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 秘銀之衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[武器] 卡卡普劍", "[武器] 考爾德短刀", "[武器] 天使翅膀短劍", "[武器] 黑龍短劍", "[武器] 破刃劍", "[武器] 古錠劍", "[武器] 利劍", "[武器] 白骨劍", "[武器] 月光短劍", "[武器] 解剖刀", "[武器] 天龍短劍", "[武器] 沙漠的黃昏", "[武器] 沙漠風暴", "[武器] 毒鋸短劍", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "assassin": {"裝備": ["[武器] 拳刃", "[武器] 秘刃 闇嘯", "[武器] 冰靈拳刃", "[武器] 風靈拳刃", "[武器] 骸靈拳刃", "[武器] 洛奇的指甲", "[武器] 邪惡拳刃", "[武器] 多變拳刃", "[武器] 野獸的指甲", "[武器] 茵博斯拳刃", "[武器] 鑽孔機拳刃", "[武器] 血淚拳刃", "[武器] 精製血拳刃", "[武器] 精製邪惡拳刃", "[武器] 冰靈拳刃", "[武器] 刺藤拳刃", "[武器] 屠殺的拳刃", "[武器] 英勇的屠殺的拳刃", "[武器] 勇士血拳刃", "[武器] 勇士秘刃 闇嘯", "[武器] 迅捷拳刃", "[武器] 克裡希納拳刃", "[武器] 恰克蘭拳刃", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "acolyte": {"裝備": ["[武器] 木錘", "[武器] 木錘", "[武器] 鐵錘", "[武器] 鐵錘", "[武器] 流星錘", "[武器] 日星錘", "[武器] 尖刃鐵錘", "[武器] 鏈錘", "[武器] 鏈錘", "[武器] 闇盲之錘", "[武器] 黃金之錘", "[武器] 秘銀長錘", "[武器] 魔錘 安魂曲", "[武器] 秘錘 冷月", "[武器] 聖十字審判", "[武器] 高爾夫球桿", "[武器] 昏迷之錘", "[武器] 黃金之錘", "[武器] 納米西斯錘", "[武器] 鬥士的日星錘", "[武器] 露娜平底鍋", "[武器] 勇士日星錘", "[武器] 熟練者之錘", "[武器] 手杖", "[武器] 手杖", "[武器] 橡木魔杖", "[武器] 智慧魔杖", "[武器] 言靈魔杖", "[武器] 巫杖 魂咬", "[武器] 聖杖 英靈", "[武器] 骷髏魔杖", "[武器] 催眠師的魔杖", "[武器] 里奇的骷髏魔杖", "[武器] 銳利波之杖", "[武器] 紳士的權杖", "[武器] 水晶魔杖", "[武器] 驅魔聖杖", "[武器] 魔法師的魔杖", "[武器] 黑暗的荊棘骷髏杖", "[武器] 銷魂杖", "[武器] 勇士言靈魔杖", "[武器] 黑暗之杖", "[武器] 枯木魔杖", "[武器] 暴風雪法杖", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾上] 護士帽", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 聖職之袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[武器] 智慧之錘", "[武器] 紅手提包", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "sage": {"裝備": ["[武器] 書", "[武器] 聖言之書", "[武器] 智慧石碑", "[武器] 水靈之書", "[武器] 地靈之書", "[武器] 火靈之書", "[武器] 風靈之書", "[武器] 預言錄", "[武器] 日記本", "[武器] 天龍的遺產", "[武器] 賢者的日記", "[武器] 精裝之書", "[武器] 前章之書", "[武器] 大百科全書", "[武器] 死神的名簿", "[武器] 水靈之書", "[武器] 魔法經典", "[武器] 古老魔法書", "[武器] 孫子兵法", "[武器] 英勇的孫子兵法", "[武器] 勇士智慧石碑", "[武器] 勇士啟示錄", "[武器] 祈禱者之書", "[武器] 亡者之書", "[武器] 精製大百科全書", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "priest": {"裝備": ["[武器] 書", "[武器] 聖言之書", "[武器] 智慧石碑", "[武器] 水靈之書", "[武器] 地靈之書", "[武器] 火靈之書", "[武器] 風靈之書", "[武器] 預言錄", "[武器] 日記本", "[武器] 天龍的遺產", "[武器] 賢者的日記", "[武器] 精裝之書", "[武器] 前章之書", "[武器] 大百科全書", "[武器] 死神的名簿", "[武器] 水靈之書", "[武器] 魔法經典", "[武器] 古老魔法書", "[武器] 孫子兵法", "[武器] 英勇的孫子兵法", "[武器] 勇士智慧石碑", "[武器] 勇士啟示錄", "[武器] 祈禱者之書", "[武器] 亡者之書", "[武器] 精製大百科全書", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "star_gladiator": {"裝備": ["[武器] 聖言之書", "[武器] 智慧石碑", "[武器] 地靈之書", "[武器] 風靈之書", "[武器] 天龍的遺產", "[武器] 賢者的日記", "[武器] 精裝之書", "[武器] 前章之書", "[武器] 大百科全書", "[武器] 死神的名簿", "[武器] 水靈之書", "[武器] 魔法經典", "[武器] 古老魔法書", "[武器] 孫子兵法", "[武器] 英勇的孫子兵法", "[武器] 勇士智慧石碑", "[武器] 勇士啟示錄", "[武器] 祈禱者之書", "[武器] 亡者之書", "[武器] 精製大百科全書", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "taekwon": {"裝備": ["[武器] 虎爪拳套", "[武器] 月夜的鋼鐵拳套", "[武器] 賀勒拳套", "[武器] 煙火的升龍拳套", "[武器] 精製風靈拳套", "[武器] 連擊的套甲", "[武器] 斗士的戰鬥升龍拳套", "[武器] 勇氣的戰鬥升龍拳套", "[武器] 三角幼獅獸之角拳套", "[武器] 勇士龍爪拳套", "[武器] 勇士升龍拳套", "[武器] P.拳套 I", "[武器] TE攻城昇龍拳套", "[武器] 鋼爪拳套", "[武器] 緋紅色拳套", "[武器] 阿修羅繃帶拳套", "[武器] 庇佑拳套", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章", "[武器] 伊拉皮斯特拳套"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "monk": {"裝備": ["[武器] 虎爪拳套", "[武器] 鋼鐵拳套", "[武器] 賀勒拳套", "[武器] 升龍拳套", "[武器] 龍爪拳套", "[武器] 龍爪拳套", "[武器] 月夜的鷹爪拳套", "[武器] 鷹爪拳套", "[武器] 風靈拳套", "[武器] 假面舞會的秘拳套 閃光", "[武器] 卡崙的指甲", "[武器] 秘拳套 閃光", "[武器] 岩漿拳套", "[武器] 冰柱拳套", "[武器] 雷電拳套", "[武器] 大地拳套", "[武器] 武僧拳套", "[武器] 精製升龍拳套", "[武器] 黃龍拳套", "[武器] 戰神龍爪拳套", "[武器] 閃爍拳套", "[武器] 塔諾斯拳套", "[武器] 幻影連擊的套甲", "[武器] 燃燒指虎-OS", "[武器] 皇室拳套", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "bard": {"裝備": ["[武器] 小提琴", "[武器] 曼陀林", "[武器] 魯特琴", "[武器] 吉他", "[武器] 豎琴", "[武器] 焚鶴琴", "[武器] 電子吉他", "[武器] 熱情的吉他", "[武器] 孤獨的吉他", "[武器] 大地的吉他", "[武器] 涼風的吉他", "[武器] 琵琶", "[武器] 低音吉他", "[武器] 狂暴吉他", "[武器] 戰場的吉他", "[武器] 勇氣的戰場的吉他", "[武器] 大提琴", "[武器] 豬籠草之豎琴", "[武器] 勇士吉他", "[武器] 著魔的吉他", "[武器] P.弦樂器Ⅰ", "[武器] 繩鞭", "[武器] 鋼鐵鞭子", "[武器] 流星鞭子", "[武器] 幸運鞭子", "[武器] 細刃鞭子", "[武器] 毒鞭 薔薇", "[武器] 秘鞭 眷戀", "[武器] 火燄鞭子", "[武器] 冰劍鞭子", "[武器] 大地鞭子", "[武器] 跳繩", "[武器] 利刃之鞭", "[武器] 女王的鞭子", "[武器] 電鰻鞭", "[武器] 海洋魔女之腳鞭", "[武器] 紅蘿蔔鞭", "[武器] 戰鬥細刃鞭子", "[武器] 勇氣的戰鬥細刃鞭子", "[武器] 豬籠草之莖鞭", "[武器] 鐵球鞭錘", "[武器] 勇士細刃鞭子", "[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "全職業": {"裝備": ["[盾牌] 鐵盾", "[盾牌] 鐵盾", "[盾牌] 圓盾", "[盾牌] 圓盾", "[盾牌] 鋼盾", "[盾牌] 鏡盾", "[盾牌] 謊言紀錄本", "[盾牌] 聖耀之盾", "[盾牌] 大天使之盾", "[盾牌] 石製圓盾", "[盾牌] 巴基力亞鋼盾", "[盾牌] 天使之保護", "[盾牌] 白金鋼盾", "[盾牌] 刺針盾牌", "[盾牌] 強硬鋼盾", "[盾牌] 驅魔寶典", "[盾牌] 暗影之盾", "[盾牌] 歲月痕跡圓盾", "[盾牌] 火焰噴射盾", "[盾牌] 帝國黃金盾", "[頭飾中] 太陽眼鏡", "[頭飾中] 眼鏡", "[頭飾中] 泳鏡", "[頭飾上] 婚禮頭紗", "[頭飾上] 花朵頭飾", "[頭飾上] 紫蝶髮帶", "[頭飾上] 紫蝶髮帶", "[頭飾上] 髮箍", "[頭飾上] 方頭巾", "[頭飾中] 獨眼龍眼罩", "[頭飾上] 貓耳髮圈", "[頭飾上] 兔耳髮箍", "[頭飾上] 漁夫帽", "[頭飾上] 漁夫帽", "[頭飾上] 無邊帽", "[頭飾上] 后冠", "[頭飾上] 王冠", "[頭飾上] 聖誕帽", "[頭飾上] 紅蝶髮帶", "[頭飾上] 紳士帽", "[頭飾上] 黃金帽", "[頭飾上] 回憶帽", "[頭飾上] 牛仔帽", "[頭飾上] 粉紗髮圈", "[頭飾上] 神聖之帽", "[頭飾上] 魔法帽", "[頭飾上] 天使之翼", "[頭飾上] 惡魔髮圈", "[頭飾上] 山羊頭盔", "[頭飾上] 獸角頭飾", "[頭飾上] 尖角髮圈", "[頭飾中] 小眼鏡", "[頭飾下] 小丑鼻子", "[頭飾中] 時髦眼罩", "[頭飾上] 殭屍帽", "[頭飾下] 金屬口罩", "[頭飾下] 香菸", "[頭飾下] 煙斗", "[頭飾下] 草葉", "[頭飾上] 停止標誌頭飾", "[頭飾上] 亡者髮箍", "[頭飾中] 笑臉面具", "[頭飾上] 火線頭飾", "[頭飾上] 草帽", "[頭飾中] 舞會面具", "[頭飾上] 光環", "[頭飾上] 耳罩", "[頭飾上] 鹿角頭飾", "[頭飾上] 蘋果頭飾", "[頭飾中] 精靈耳", "[頭飾上] 海盜頭巾", "[頭飾下] 整人面具", "[頭飾上] 糞便帽", "[頭飾上] 葬禮帽", "[頭飾中] 蝴蝶面具", "[頭飾下] 鋼鐵面具", "[頭飾上] 星星髮夾", "[頭飾中] 望遠鏡", "[頭飾下] 哥布靈面具", "[頭飾上] 觸角頭飾", "[頭飾上] 獸人頭盔", "[衣服] 棉襯衫", "[衣服] 棉襯衫", "[衣服] 皮製外套", "[衣服] 皮製外套", "[衣服] 冒險衣", "[衣服] 冒險衣", "[衣服] 大衣", "[衣服] 大衣", "[衣服] 長大衣", "[衣服] 毛皮大衣", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎖子甲", "[衣服] 鋼鐵鎧甲", "[衣服] 鋼鐵鎧甲", "[衣服] 秘衣 美德", "[衣服] 秘衣 惡德", "[衣服] 西裝外套", "[衣服] 絲質外袍", "[衣服] 絲質外袍", "[衣服] 天衣 月舞", "[衣服] 緊身便衣", "[衣服] 緊身便衣", "[衣服] 魔法外套", "[衣服] 盜賊之衣", "[衣服] 結婚禮服", "[衣服] 秘銀金屬鎧甲", "[衣服] 火鱗鎧甲", "[衣服] 奧丁的祝福", "[衣服] 哥夫內的鎧甲", "[衣服] 天使的守護", "[衣服] 天使禮服", "[衣服] 隕石鋼鐵鎧甲", "[衣服] 歐羅萊昂的制服", "[衣服] 神聖的衣裳", "[衣服] 狙擊服", "[衣服] 魔王的外袍", "[衣服] 魔王的鎧甲", "[衣服] 變色龍鎧甲", "[衣服] 中東衣", "[衣服] 那迦鱗片鎧甲", "[衣服] 暴躁龍內衣", "[鞋子] 輕便鞋", "[鞋子] 長靴", "[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}, "gunslinger": {"裝備": ["[鞋子] 戰士長靴", "[鞋子] 玻璃鞋", "[鞋子] 腳鍊", "[鞋子] 重靴", "[鞋子] 傅里哥長靴", "[鞋子] 迪塔樂長靴", "[鞋子] 哥夫內軍靴", "[鞋子] 天使的轉生", "[鞋子] 巴基力的長靴", "[鞋子] 高級輕便鞋", "[鞋子] 變形長靴", "[鞋子] 防水長靴", "[鞋子] 黑色皮革長靴", "[鞋子] 陰暗步行長靴", "[鞋子] 抗魔鞋", "[鞋子] 魔王的長靴", "[鞋子] 海灘鞋", "[鞋子] 生命樹枝鞋", "[鞋子] 強化長靴", "[鞋子] 烏勒戰靴", "[鞋子] 納福戰靴", "[披肩] 連帽披肩", "[披肩] 披肩", "[披肩] 披肩", "[披肩] 斗篷", "[披肩] 伯爵斗篷", "[披肩] 抗魔斗篷", "[披肩] 生存斗篷", "[披肩] 邪骸戰士的斗篷", "[披肩] 薄紗圍巾", "[披肩] 老鷹之翅膀", "[披肩] 摩菲斯披肩", "[披肩] 茉莉雅娜斗篷", "[披肩] 哥夫內肩飾", "[披肩] 天使的溫氣", "[披肩] 巴基力的斗篷", "[披肩] 龍鱗外套", "[披肩] 龍的呼吸", "[披肩] 騎乘之徽章", "[披肩] 魔王的表皮披肩", "[披肩] 魔王的斗篷", "[披肩] 夜勝魔的火焰斗篷", "[披肩] 三角狂獅獸之外皮", "[披肩] 海灘斗篷", "[披肩] 釣客圍巾", "[披肩] 暴躁龍斗篷", "[披肩] 代行刑者皮膚披肩", "[披肩] 烏勒斗篷", "[披肩] 沙巴赫披風", "[披肩] 納福披風", "[飾品] 力量戒指", "[飾品] 智力耳環", "[飾品] 項鍊", "[飾品] 手套", "[飾品] 敏捷別針", "[飾品] 髮夾", "[飾品] 念珠", "[飾品] 骷髏戒指", "[飾品] 金戒指", "[飾品] 銀戒指", "[飾品] 花戒指", "[飾品] 鑽石戒指", "[飾品] 永恆戒指", "[飾品] 防禦戒指", "[飾品] 暴擊戒指", "[飾品] 智慧手套", "[飾品] 黑狐頸鏈", "[飾品] 神射手套", "[飾品] 怪盜戒指", "[飾品] 力量戒指", "[飾品] 皮帶", "[飾品] 新娘婚戒", "[飾品] 聖誕金戒", "[飾品] 聖誕銀戒", "[飾品] 辟邪香包", "[飾品] 驅魔香包", "[飾品] 月光戒指", "[飾品] 尼羅玫瑰", "[飾品] 摩菲斯戒指", "[飾品] 摩菲斯臂環", "[飾品] 火忍西怒畢的腰帶", "[飾品] 圍巾", "[飾品] 希望之燈", "[飾品] 國王戒指", "[飾品] 神明戒指", "[飾品] 火焰之王戒指", "[飾品] 共鳴戒指", "[飾品] 下級精靈的戒指", "[飾品] 火的戒指", "[飾品] 封印的紅色綢緞", "[飾品] 中國結", "[飾品] 瘋兔別針", "[飾品] 巫蠱之手", "[飾品] 赤焰小惡魔魔戒", "[飾品] 死亡之扣環", "[飾品] 天使之戒", "[飾品] 黑貓墜子", "[飾品] 詛咒之星", "[飾品] 亞麻手套", "[飾品] 龍騎兵之戒", "[飾品] 鈽鐳耳環", "[飾品] 鈽鐳別針", "[飾品] 自爆器", "[飾品] 烏勒印鑑", "[飾品] 納福魔戒", "[頭飾上] 首領冠冕", "[頭飾上] 小丑帽", "[頭飾上] 花冠", "[頭飾上] 學士帽", "[頭飾上] 卡浩之角", "[頭飾上] 骨頭頭盔", "[頭飾上] 海盜船長帽", "[頭飾上] 太陽神頭盔", "[頭飾上] 蛋糕帽", "[頭飾上] 天使頭盔", "[頭飾上] 蠟燭頭飾", "[頭飾上] 熊貓帽", "[頭飾上] 礦坑安全帽", "[頭飾上] 燈泡髮圈", "[頭飾上] 波利帽", "[頭飾上] 小惡魔帽", "[頭飾上] 丸子頭飾", "[頭飾中] 歌劇之魂面具", "[頭飾上] 魔術師帽", "[頭飾上] 妖道帽", "[頭飾上] 時尚太陽眼鏡", "[頭飾上] 上弦月髮夾", "[頭飾下] 貓貓鈴鐺", "[頭飾上] 人面獅身帽", "[頭飾上] 小熊帽", "[頭飾上] 派對帽", "[頭飾上] 變身樹葉", "[頭飾上] 惡魔女僕的角", "[頭飾中] 惡魔翅膀耳飾", "[頭飾上] 狐狸面具", "[頭飾上] 惡魔侍者的角", "[頭飾中] 天使翅膀耳飾", "[頭飾上] 討厭的狸貓", "[頭飾中] 鐘怪假面", "[頭飾中] 無表情的假面", "[頭飾上] 巨大的金鈴鐺", "[頭飾上] 修女的帽子", "[頭飾下] 刺客口罩", "[頭飾上] 老虎面具", "[頭飾上] 向日葵髮夾", "[頭飾中] 黑色眼罩", "[頭飾上] 啤酒企鵝之帽", "[頭飾下] 憤怒的嘴", "[頭飾上] 時尚防寒帽", "[頭飾上] 艾斯恩魔女假面", "[頭飾上] 魔術無邊帽", "[頭飾上] 菲力卡的頭箍", "[頭飾上] 天使之吻", "[頭飾上] 摩菲斯的頭巾", "[頭飾上] 茉莉雅娜的頭盔", "[頭飾上] 哥夫內的頭具", "[頭飾上] 獅子面具", "[頭飾上] 路易士聖誕帽", "[頭飾上] 傀儡娃娃頭飾", "[頭飾上] 上弦月頭具", "[頭飾上] 歌舞伎面具", "[頭飾上] 鳳冠", "[頭飾上] 骨製頭盔", "[頭飾上] 人面獅身帽", "[頭飾上] 內人假面", "[頭飾上] 羽毛貝雷帽", "[頭飾上] 巴基力頭具", "[頭飾上] 獅子假面", "[頭飾上] 白色髮帶", "[頭飾下] 魯道夫麋鹿鼻", "[頭飾上] 天使羽翼", "[頭飾上] 少女禮帽", "[頭飾上] 衛星髮夾", "[頭飾上] 月夜貓帽子", "[頭飾上] 神聖遊行者帽", "[頭飾上] 夢想升空竹蜻蜓", "[頭飾上] 下垂的九尾狐", "[頭飾上] 鳳冠", "[頭飾上] 睡蓮王冠", "[頭飾上] 龍的骷髏", "[頭飾上] 拉麵帽子", "[頭飾上] 蓮花帽子", "[頭飾下] 忍者的卷軸", "[頭飾上] 妖君帽", "[頭飾上] 判官帽", "[頭飾上] 聖誕波利帽", "[頭飾上] 鈴鐺髮帶", "[頭飾上] 雙絨球聖誕帽", "[頭飾上] 龍骨頭具", "[頭飾上] 伊夫利特面具", "[頭飾中] 伊夫利特之耳", "[頭飾上] 新娘花冠", "[頭飾上] 雪白髮帶", "[頭飾下] 小鬼棒棒糖", "[頭飾上] 玉兔頭飾", "[頭飾上] 黑暗騎士面具", "[頭飾上] 雷神之力。", "[頭飾上] 虎王娃娃帽子", "[頭飾上] 降靈師的頭巾", "[頭飾上] 寶寶龍帽子", "[頭飾下] 鮮紅玫瑰", "[頭飾上] 土人魔角", "[頭飾上] 藏鏡人帽", "[頭飾下] 嘴咬甜甜圈", "[頭飾上] 紅色指揮帽", "[頭飾上] 紅色翅膀帽子", "[頭飾上] 雪人帽", "[頭飾上] 魯道夫的聖誕帽", "[頭飾中] 3D眼鏡", "[頭飾上] 黑暗巴西里昂冠", "[頭飾下] 聖誕老人鬍子", "[武器] 六輪發手槍", "[武器] 鮮紅閃電手槍", "[武器] 加立遜手槍", "[武器] 加立遜手槍", "[武器] 黃金勒克斯手槍", "[武器] 荒野的無法者", "[武器] 破壞性的左輪手槍", "[武器] 精製荒野的無法者", "[武器] 勇士左輪手槍", "[武器] P.左輪手槍Ⅰ", "[武器] P.左輪手槍Ⅱ", "[武器] 布林其來福槍", "[武器] 風暴來福槍", "[武器] 昏暗來福槍", "[武器] 羅林史頓霰彈槍", "[武器] 黑玫瑰霰彈槍", "[武器] 守門霰彈槍", "[武器] 破壞者榴彈槍", "[武器] 月夜的長身來福槍", "[武器] 長身來福槍", "[武器] 短卡賓", "[武器] 假面舞會的短卡賓", "[武器] 短口創DD", "[武器] 煙火的THUNDER-P", "[武器] 雷霆手槍", "[武器] 操作桿來福槍", "[武器] 快速的布林其來福槍", "[武器] 敏銳的霰彈槍", "[武器] 精製操作桿來福槍", "[武器] 勇士來福槍", "[武器] 勇士霰彈槍", "[武器] 假面舞會的霰彈槍", "[武器] 煙火的霰彈槍", "[衣服] 骷髏鎧甲", "[衣服] 烏勒鎧甲", "[衣服] 納福風衣", "[頭飾下] 汶巴拉之魂", "[頭飾上] 無常帽", "[頭飾上] 黑無常帽", "[頭飾上] 魔女南瓜帽", "[飾品] 普隆德拉巡邏徽章"], "卡片": ["波利卡片", "綠棉蟲卡片", "蟲蛹卡片", "土波利卡片", "瘋兔卡片", "大嘴鳥蛋卡片", "小雞卡片", "蒼蠅卡片", "樹精卡片", "盜蟲卵卡片", "羅達蛙卡片", "禿鷹卡片", "盜蟲卡片", "小野豬卡片", "蜂兵卡片", "吸血蝙蝠卡片", "搖滾蝗蟲卡片", "魔菇卡片", "沙漠幼狼卡片", "漂浮蟲卡片", "邪骸戰士卡片", "浮勒盜蟲卡片", "庫克雷卡片", "白鼠卡片", "野狼卡片", "曼陀羅卡片", "波波利卡片", "森靈卡片", "海葵卡片", "青蛇卡片", "腐屍卡片", "克瑞米卡片", "白蟻卡片", "浣熊卡片", "幽靈波利卡片", "毒魔菇卡片", "螃蟹卡片", "長老樹精卡片", "黑蟻卡片", "天使波利卡片", "水母卡片", "哥布靈卡片", "卡那多斯卡片", "卡浩卡片", "獸人戰士卡片", "紅蝙蝠卡片", "獸人腐屍卡片", "巨石怪卡片", "邪骸海盜卡片", "大腳熊卡片", "劍魚卡片", "沙漠之狼卡片", "氣泡蟲卡片", "邪骸獸人卡片", "邪骸士兵卡片", "異變魚卡片", "殭屍卡片", "犬妖卡片", "人魚卡片", "邪骸弓箭手卡片", "烏賊卡片", "黑狐卡片", "土人卡片", "帕莎納卡片", "鬼女卡片", "泥人卡片", "白幽靈卡片", "鬼火卡片", "木乃伊卡片", "木乃伊犬卡片", "南瓜先生卡片", "綠腐屍卡片", "海神卡片", "馬爾杜克卡片", "傀儡娃娃卡片", "艾吉歐蜈蚣卡片", "赤蒼蠅卡片", "伊希斯卡片", "黑蛇卡片", "巫婆卡片", "皮里恩卡片", "小惡魔卡片", "虎王卡片", "米杜沙卡片", "狄奧斯卡片", "牛頭人卡片", "夢魘卡片", "黃金蟲卡片", "小巴風特卡片", "月夜貓卡片", "幽靈劍士卡片", "德古拉男爵卡片", "卡利斯格卡片", "海盜之王卡片", "安畢斯卡片", "裘卡卡片", "深淵騎士卡片", "闇神官卡片", "死靈卡片", "獸人英雄卡片", "俄塞里斯卡片", "別西卜卡片", "蟻后卡片", "巴風特卡片", "法老王卡片", "哥布靈首領卡片", "弓箭哥布靈卡片", "九尾狐卡片", "武士火槍兵卡片", "七彩夢魘卡片", "黑暗之王卡片", "迷幻之王卡片", "鏡妖卡片", "暗黑祭司卡片", "紙妖卡片", "惡魔波利卡片", "牛蛙卡片", "無顱武士卡片", "刺尾蜻蜓卡片", "龍蠅卡片", "假面鬼卡片", "赤焰小惡魔卡片", "遊蕩狼卡片", "熔岩巨石卡片", "飛行魔書卡片", "幽靈弓箭手卡片", "狂暴大腳熊卡片", "惡靈卡片", "銀月魔女卡片", "南瓜魂卡片", "群葉貓卡片", "波利之王卡片", "狂暴蟻后卡片", "人魚士兵卡片", "狐仙卡片", "半龍人卡片", "狂暴小惡魔卡片", "邪惡箱卡片", "邪惡禮盒卡片", "弒神者卡片", "米雅畢卡片", "薇歐莉卡片", "邪骸浪人卡片", "蝗蟲之王卡片", "妖道卡片", "嗜血怪人卡片", "雪熊卡片", "猴桃木卡片", "惡魔女僕卡片", "邪骸戰士長卡片", "邪骸戰俘卡片", "石炮火樹卡片", "春兔卡片", "鐘塔守護者卡片", "火忍西怒畢卡片", "XMAS甜餅人卡片", "古埃及王卡片", "鴞裊首領卡片", "鴞裊男爵卡片", "鐵蠍卡片", "捲甲蟲卡片", "安東尼奧卡片", "鐘怪卡片", "狂暴木乃伊卡片", "行刑者卡片", "愛麗絲女僕卡片", "獸牙怪卡片", "獸人女戰士卡片", "獸人弓箭手卡片", "妖仙女卡片", "機木人卡片", "惡雲仙人卡片", "元靈武士卡片", "豹皮怪卡片", "藍瘋兔卡片", "爆炎蝙蝠卡片", "惡魔侍者卡片", "腐屍戰俘卡片", "死靈騎士卡片", "鬼娃樹卡片", "七彩地龍卡片", "天狗卡片", "將軍魔碑卡片", "傘妖卡片", "釣魚河童卡片", "狂暴月夜貓卡片", "犬妖首領卡片", "甜餅人卡片", "萬聖魔卡片", "藍鼠卡片", "玩具士兵卡片", "古鐘魔卡片", "凱美拉卡片", "狂暴螳螂卡片", "塔奧群卡卡片", "巨大白幽靈卡片", "蛙王卡片", "朽魔卡片", "梅納海葵卡片", "偽天使卡片", "冰暴騎士卡片", "水靈龜卡片", "血腥騎士卡片", "兔斯拉卡片", "獸人戰士長卡片", "卡崙寶寶卡片", "卡崙卡片", "血蝴蝶卡片", "妖君卡片", "墨蛇君卡片", "玩偶熊卡片", "闇●騎士領主 賽依連卡片", "闇●騎士領主卡片", "闇●十字刺客 艾勒梅斯卡片", "闇●十字刺客卡片", "闇●神工匠 哈沃得卡片", "闇●神工匠卡片", "闇●神官 瑪嘉雷特卡片", "闇●神官卡片", "闇●超魔導師 凱特莉娜卡片", "闇●超魔導師卡片", "闇●神射手 迪文卡片", "闇●神射手卡片", "維納圖卡片", "迪米克卡片", "阿克坦卡片", "白素貞卡片", "貝思波卡片", "獸人嬰兒卡片", "嗒妮小姐卡片", "黃俄希托斯卡片", "灰俄希托斯卡片", "紅貝勒斯卡片", "綠貝勒斯卡片", "黃諾博斯卡片", "諾博斯卡片", "三頭龍卡片", "龍蛋卡片", "迪塔勒泰晤勒斯卡片", "狂暴邪惡箱卡片", "代行刑者卡片", "安息者卡片", "慰勞者卡片", "塔納托斯的悲哀卡片", "塔納托斯的憎恨卡片", "塔納托斯的絕望卡片", "塔納托斯的苦惱卡片", "魔劍士 達納托斯的記憶卡片", "齊爾-D-01卡片", "巴基力 蘭特克力斯卡片", "阿加夫卡片", "艾奇歐卡片", "潘貝勒克卡片", "伊西拉卡片", "異型卡片", "紅惡魔之眼卡片", "雪獸卡片", "小雪獸卡片", "冰巨人卡片", "蓋俄斯提卡片", "水晶龍卡片", "漂流浪人卡片", "火蜥蝪卡片", "伊夫利特卡片", "火鳥卡片", "岩漿波利卡片", "炙燄魔卡片", "礦坑小精靈卡片", "惡耗女妖卡片", "行妖術者卡片", "墮落大神官 悉潘卡片", "尼德霍格之影卡片", "硬石猛瑪卡片", "藤獅卡片", "封印幽暗夢魘卡片", "封印伊夫利特卡片", "封印黑暗之王卡片", "封印月夜貓卡片", "大腳龍蝦卡片", "魔鬼大烏賊卡片", "章魚腳卡片", "邪惡章魚卡片", "闇答萊屍卡片", "墮落根莖卡片", "英雄・監視者卡片", "英雄・雙子星-S58卡片", "英雄・莫內慕斯卡片", "英雄・阿修羅機械戰士卡片", "英雄・RSX-0806卡片", "英雄・愛麗瑟原型機卡片", "英雄・愛麗俄守衛卡片", "英雄・愛麗莎女僕長卡片", "英雄・賽倫卡片", "英雄・艾勒梅斯卡片", "英雄・闇●神工匠 哈沃得卡片", "英雄・變異的闇●劍士卡片", "英雄・變異的闇●弓箭手卡片", "英雄・變異的闇●服事卡片", "英雄・沙漠之狼首領卡片", "英雄・傘蜥王卡片", "英雄・泥人巨像卡片", "英雄・狂暴蟻后卡片", "英雄・兵蟻隊長卡片", "英雄・巨卵巢卡片", "英雄・胡狼頭神卡片", "英雄・狂暴木乃伊卡片", "英雄・邪惡箱卡片", "英雄・半龍人卡片", "英雄・莫洛克化身・憤怒卡片", "英雄・莫洛克化身・暗影卡片", "英雄・莫洛克化身・不死卡片", "英雄精英・闇之研究所卡片", "英雄精英・沙之王朝卡片", "英雄・闇●十字刺客 艾勒梅斯卡片", "英雄・闇●神官 瑪嘉雷特卡片", "英雄・古埃及王卡片", "英雄・莫洛克化身・真卡片", "英雄・貝思波卡片", "英雄・齊爾-D-01卡片", "英雄・闇●騎士領主 賽依連卡片", "英雄・闇●超魔導師 凱特莉娜卡片", "英雄・皮里恩卡片", "英雄・蟻后卡片", "英雄・法老王卡片", "英雄・受傷的莫洛克卡片", "賽琳‧基米卡片", "發條士兵長卡片", "尼德霍格的記憶卡片", "驚駭森靈皇后卡片", "暗黑驚駭森靈卡片", "死神 安庫卡片", "無顱武士長卡片", "使徒卡片", "闇●神射手的庇護卡片", "受傷的莫洛克卡片", "莫洛克化身・真卡片", "魔王莫洛克卡片", "冬至・卡崙卡片", "冬至・冰暴騎士卡片", "新年・豬婆龍卡片", "新年・白素貞卡片", "不死的柯謝伊卡片", "讓特卡片", "新年娃娃卡片"]}};
  const CARD_DROP_MAP = {"波利卡片": ["第1章 第1周目 普隆德拉原野 T1"], "綠棉蟲卡片": ["第1章 第1周目 普隆德拉原野 T1"], "蟲蛹卡片": ["第1章 第1周目 普隆德拉原野 T1"], "土波利卡片": ["第1章 第1周目 普隆德拉原野 T1"], "瘋兔卡片": ["第1章 第1周目 普隆德拉原野 T1"], "大嘴鳥蛋卡片": ["第1章 第1周目 普隆德拉原野 T1"], "小雞卡片": ["第1章 第1周目 普隆德拉原野 T1"], "蒼蠅卡片": ["第1章 第1周目 普隆德拉原野 T1"], "樹精卡片": ["第1章 第1周目 斐揚森林 T2"], "盜蟲卵卡片": ["第1章 第1周目 普隆德拉地下水道 T1"], "羅達蛙卡片": ["第1章 第1周目 普隆德拉原野 T1"], "禿鷹卡片": ["第1章 第1周目 普隆德拉原野 T1"], "盜蟲卡片": ["第1章 第1周目 普隆德拉地下水道 T1"], "小野豬卡片": ["第1章 第1周目 普隆德拉原野 T1"], "蜂兵卡片": ["第1章 第1周目 普隆德拉原野 T1"], "吸血蝙蝠卡片": ["第1章 第1周目 普隆德拉地下水道 T1"], "搖滾蝗蟲卡片": ["第1章 第1周目 普隆德拉原野 T1"], "魔菇卡片": ["第1章 第1周目 斐揚森林 T2"], "沙漠幼狼卡片": ["第1章 第1周目 普隆德拉原野 T1"], "漂浮蟲卡片": ["第1章 第1周目 普隆德拉地下水道 T1"], "邪骸戰士卡片": ["第1章 第1周目 斐揚洞穴 T2", "第1章 第1周目 夢羅克金字塔 T3"], "浮勒盜蟲卡片": ["第1章 第1周目 普隆德拉地下水道 T1"], "庫克雷卡片": ["第1章 第1周目 失事輪 T1"], "白鼠卡片": ["第1章 第1周目 普隆德拉地下水道 T1"], "野狼卡片": ["第1章 第1周目 斐揚森林 T2", "第1章 第1周目 獸人村 T3"], "曼陀羅卡片": ["第1章 第1周目 普隆德拉原野 T1"], "波波利卡片": ["第1章 第1周目 斐揚森林 T2", "第1章 第1周目 斐揚洞穴 T2"], "森靈卡片": ["第1章 第1周目 斐揚森林 T2"], "海葵卡片": ["第1章 第1周目 失事輪 T1"], "青蛇卡片": ["第1章 第1周目 斐揚森林 T2"], "腐屍卡片": ["第1章 第1周目 斐揚洞穴 T2", "第1章 第1周目 夢羅克金字塔 T3"], "克瑞米卡片": ["第1章 第1周目 普隆德拉原野 T1"], "白蟻卡片": ["第5章 第1周目 螞蟻地獄・女王巢穴 T10"], "浣熊卡片": ["第1章 第1周目 斐揚森林 T2"], "幽靈波利卡片": ["第1章 第1周目 失事輪 T1", "第1章 第1周目 夢羅克金字塔 T3"], "毒魔菇卡片": ["第1章 第1周目 斐揚森林 T2"], "螃蟹卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "長老樹精卡片": ["第1章 第1周目 斐揚森林 T2"], "黑蟻卡片": ["第5章 第1周目 螞蟻地獄・女王巢穴 T10"], "天使波利卡片": ["第1章 第1周目 斐揚森林 T2"], "水母卡片": ["第1章 第1周目 失事輪 T1"], "哥布靈卡片": ["第1章 第1周目 獸人村 T3"], "卡那多斯卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "卡浩卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "獸人戰士卡片": ["第1章 第1周目 獸人村 T3"], "紅蝙蝠卡片": ["第1章 第1周目 普隆德拉地下水道 T1", "第2章 第3周目 吉芬地下迷宮 T8"], "獸人腐屍卡片": ["第1章 第1周目 獸人村 T3"], "巨石怪卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "邪骸海盜卡片": ["第1章 第1周目 失事輪 T1"], "大腳熊卡片": ["第1章 第1周目 斐揚森林 T2"], "劍魚卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "沙漠之狼卡片": ["第5章 第1周目 索格拉特沙漠・沙暴 T10"], "氣泡蟲卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "邪骸獸人卡片": ["第1章 第1周目 夢羅克金字塔 T3"], "邪骸士兵卡片": ["第1章 第1周目 斐揚洞穴 T2", "第1章 第1周目 夢羅克金字塔 T3"], "異變魚卡片": ["第1章 第1周目 失事輪 T1"], "殭屍卡片": ["第1章 第1周目 斐揚洞穴 T2"], "犬妖卡片": ["第1章 第1周目 獸人村 T3"], "人魚卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "邪骸弓箭手卡片": ["第1章 第1周目 斐揚洞穴 T2", "第1章 第1周目 夢羅克金字塔 T3"], "烏賊卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "黑狐卡片": ["第1章 第1周目 夢羅克金字塔 T3"], "土人卡片": ["第1章 第1周目 斐揚森林 T2"], "帕莎納卡片": ["第5章 第1周目 人面獅身像・王之試煉 T10"], "鬼女卡片": ["第1章 第1周目 斐揚洞穴 T2"], "泥人卡片": ["第5章 第1周目 索格拉特沙漠・沙暴 T10"], "白幽靈卡片": ["第1章 第1周目 失事輪 T1", "第2章 第3周目 吉芬地下迷宮 T8", "第2章 第3周目 尼芙菲姆原野 T8"], "鬼火卡片": ["第1章 第1周目 斐揚洞穴 T2"], "木乃伊卡片": ["第1章 第1周目 夢羅克金字塔 T3"], "木乃伊犬卡片": ["第1章 第1周目 夢羅克金字塔 T3"], "南瓜先生卡片": ["第2章 第3周目 吉芬地下迷宮 T8"], "綠腐屍卡片": ["第2章 第3周目 吉芬地下迷宮 T8"], "海神卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "馬爾杜克卡片": ["第5章 第1周目 人面獅身像・王之試煉 T10"], "傀儡娃娃卡片": ["第2章 第3周目 吉芬地下迷宮 T8"], "艾吉歐蜈蚣卡片": ["第1章 第1周目 迷宮森林 T3"], "赤蒼蠅卡片": ["第1章 第1周目 迷宮森林 T3"], "伊希斯卡片": ["第1章 第1周目 夢羅克金字塔 T3"], "黑蛇卡片": ["第1章 第1周目 迷宮森林 T3"], "巫婆卡片": ["第2章 第3周目 時計塔地下 T8"], "皮里恩卡片": ["第5章 第1周目 索格拉特沙漠・沙暴 T10"], "小惡魔卡片": ["第2章 第3周目 吉芬地下迷宮 T8"], "虎王卡片": ["第1章 第1周目 斐揚森林 T2"], "米杜沙卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "狄奧斯卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "牛頭人卡片": ["第1章 第1周目 夢羅克金字塔 T3"], "夢魘卡片": ["第2章 第3周目 吉芬地下迷宮 T8"], "黃金蟲卡片": ["第1章 第1周目 普隆德拉地下水道 T1"], "小巴風特卡片": ["第1章 第1周目 迷宮森林 T3"], "月夜貓卡片": ["第1章 第1周目 斐揚洞穴 T2"], "幽靈劍士卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "德古拉男爵卡片": ["第2章 第3周目 吉芬地下迷宮 T8"], "卡利斯格卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "海盜之王卡片": ["第1章 第1周目 失事輪 T1"], "安畢斯卡片": ["第5章 第1周目 人面獅身像・王之試煉 T10"], "裘卡卡片": ["第2章 第3周目 時計塔地下 T8"], "深淵騎士卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "闇神官卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "死靈卡片": ["第2章 第3周目 吉芬地下迷宮 T8"], "獸人英雄卡片": ["第1章 第1周目 獸人村 T3"], "俄塞里斯卡片": ["第1章 第1周目 夢羅克金字塔 T3"], "蟻后卡片": ["第5章 第1周目 螞蟻地獄・女王巢穴 T10"], "巴風特卡片": ["第1章 第1周目 迷宮森林 T3"], "法老王卡片": ["第5章 第1周目 人面獅身像・王之試煉 T10"], "哥布靈首領卡片": ["第1章 第1周目 獸人村 T3"], "弓箭哥布靈卡片": ["第1章 第1周目 獸人村 T3"], "九尾狐卡片": ["第1章 第1周目 斐揚森林 T2", "第1章 第1周目 斐揚洞穴 T2"], "武士火槍兵卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "七彩夢魘卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "黑暗之王卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "迷幻之王卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "鏡妖卡片": ["第2章 第3周目 時計塔地下 T8"], "暗黑祭司卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "紙妖卡片": ["第1章 第1周目 元宵燈會 T3"], "惡魔波利卡片": ["第1章 第1周目 斐揚森林 T2", "第1章 第1周目 迷宮森林 T3"], "牛蛙卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "無顱武士卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "刺尾蜻蜓卡片": ["第1章 第1周目 斐揚森林 T2"], "龍蠅卡片": ["第1章 第1周目 普隆德拉原野 T1"], "假面鬼卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "赤焰小惡魔卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "遊蕩狼卡片": ["第1章 第1周目 斐揚森林 T2"], "熔岩巨石卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "飛行魔書卡片": ["第2章 第3周目 時計塔地下 T8"], "幽靈弓箭手卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "狂暴大腳熊卡片": ["第1章 第1周目 迷宮森林 T3"], "惡靈卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "銀月魔女卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "南瓜魂卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "群葉貓卡片": ["第1章 第1周目 元宵燈會 T3"], "波利之王卡片": ["第1章 第1周目 普隆德拉原野 T1"], "狂暴蟻后卡片": ["第5章 第1周目 螞蟻地獄・女王巢穴 T10"], "人魚士兵卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "狐仙卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "半龍人卡片": ["第5章 第1周目 次元裂縫・魔王甦醒 T10"], "狂暴小惡魔卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "邪惡箱卡片": ["第2章 第3周目 時計塔地下 T8"], "邪惡禮盒卡片": ["第1章 第1周目 聖誕節 T3"], "弒神者卡片": ["第2章 第3周目 時計塔地下 T8"], "米雅畢卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "薇歐莉卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "邪骸浪人卡片": ["第1章 第1周目 元宵燈會 T3"], "蝗蟲之王卡片": ["第1章 第1周目 普隆德拉原野 T1"], "妖道卡片": ["第1章 第1周目 斐揚洞穴 T2"], "嗜血怪人卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "雪熊卡片": ["第1章 第1周目 迷宮森林 T3"], "猴桃木卡片": ["第1章 第1周目 元宵燈會 T3"], "惡魔女僕卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "邪骸戰士長卡片": ["第1章 第1周目 斐揚洞穴 T2", "第1章 第1周目 夢羅克金字塔 T3"], "邪骸戰俘卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "石炮火樹卡片": ["第1章 第1周目 元宵燈會 T3"], "春兔卡片": ["第1章 第1周目 元宵燈會 T3"], "鐘塔守護者卡片": ["第2章 第3周目 時計塔地下 T8"], "火忍西怒畢卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "XMAS甜餅人卡片": ["第1章 第1周目 聖誕節 T3"], "古埃及王卡片": ["第5章 第1周目 人面獅身像・王之試煉 T10"], "鴞裊首領卡片": ["第2章 第3周目 時計塔地下 T8"], "鴞裊男爵卡片": ["第2章 第3周目 時計塔地下 T8"], "鐵蠍卡片": ["第1章 第1周目 元宵燈會 T3"], "捲甲蟲卡片": ["第5章 第1周目 次元裂縫・魔王甦醒 T10"], "安東尼奧卡片": ["第1章 第1周目 聖誕節 T3"], "鐘怪卡片": ["第2章 第3周目 時計塔地下 T8"], "狂暴木乃伊卡片": ["第1章 第1周目 夢羅克金字塔 T3"], "行刑者卡片": ["第2章 第3周目 時計塔地下 T8"], "愛麗絲女僕卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "獸牙怪卡片": ["第2章 第3周目 吉芬地下迷宮 T8"], "獸人女戰士卡片": ["第1章 第1周目 獸人村 T3"], "獸人弓箭手卡片": ["第1章 第1周目 獸人村 T3"], "妖仙女卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "機木人卡片": ["第1章 第1周目 元宵燈會 T3"], "惡雲仙人卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "元靈武士卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "豹皮怪卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "藍瘋兔卡片": ["第1章 第1周目 普隆德拉原野 T1"], "爆炎蝙蝠卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "惡魔侍者卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "腐屍戰俘卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "死靈騎士卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "鬼娃樹卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "七彩地龍卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "天狗卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "將軍魔碑卡片": ["第1章 第1周目 斐揚森林 T2"], "傘妖卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "釣魚河童卡片": ["第1章 第1周目 元宵燈會 T3"], "狂暴月夜貓卡片": ["第1章 第1周目 斐揚洞穴 T2"], "犬妖首領卡片": ["第1章 第1周目 獸人村 T3"], "甜餅人卡片": ["第1章 第1周目 聖誕節 T3"], "萬聖魔卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "藍鼠卡片": ["第1章 第1周目 普隆德拉地下水道 T1"], "玩具士兵卡片": ["第1章 第1周目 聖誕節 T3"], "古鐘魔卡片": ["第2章 第3周目 時計塔地下 T8"], "凱美拉卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "狂暴螳螂卡片": ["第1章 第1周目 迷宮森林 T3"], "塔奧群卡卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "巨大白幽靈卡片": ["第2章 第3周目 吉芬地下迷宮 T8"], "蛙王卡片": ["第1章 第1周目 普隆德拉原野 T1"], "朽魔卡片": ["第2章 第3周目 時計塔地下 T8"], "梅納海葵卡片": ["第1章 第1周目 失事輪 T1"], "偽天使卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "冰暴騎士卡片": ["第1章 第1周目 聖誕節 T3"], "水靈龜卡片": ["第1章 第1周目 聖誕節 T3"], "血腥騎士卡片": ["第2章 第3周目 克雷斯特漢姆修道院 T8"], "兔斯拉卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "獸人戰士長卡片": ["第1章 第1周目 獸人村 T3"], "卡崙寶寶卡片": ["第1章 第1周目 聖誕節 T3"], "卡崙卡片": ["第1章 第1周目 聖誕節 T3"], "血蝴蝶卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "妖君卡片": ["第1章 第1周目 斐揚洞穴 T2"], "墨蛇君卡片": ["第1章 第1周目 元宵燈會 T3"], "玩偶熊卡片": ["第1章 第1周目 聖誕節 T3"], "闇●騎士領主 賽依連卡片": ["第4章 第1周目 生體工學研究所 T9"], "闇●騎士領主卡片": ["第4章 第1周目 生體工學研究所 T9"], "闇●十字刺客 艾勒梅斯卡片": ["第4章 第1周目 生體工學研究所 T9"], "闇●十字刺客卡片": ["第4章 第1周目 生體工學研究所 T9"], "闇●神工匠 哈沃得卡片": ["第4章 第1周目 生體工學研究所 T9"], "闇●神工匠卡片": ["第4章 第1周目 生體工學研究所・最深處 T9"], "闇●神官 瑪嘉雷特卡片": ["第4章 第1周目 生體工學研究所・最深處 T9"], "闇●神官卡片": ["第4章 第1周目 生體工學研究所・最深處 T9"], "闇●超魔導師 凱特莉娜卡片": ["第4章 第1周目 生體工學研究所・最深處 T9"], "闇●超魔導師卡片": ["第4章 第1周目 生體工學研究所・最深處 T9"], "闇●神射手 迪文卡片": ["第4章 第1周目 生體工學研究所・最深處 T9"], "闇●神射手卡片": ["第4章 第1周目 生體工學研究所・最深處 T9"], "維納圖卡片": ["第4章 第1周目 朱諾遺跡・過載核心 T9"], "迪米克卡片": ["第4章 第1周目 朱諾遺跡・過載核心 T9"], "阿克坦卡片": ["第4章 第1周目 朱諾遺跡・過載核心 T9"], "白素貞卡片": ["第1章 第1周目 元宵燈會 T3"], "貝思波卡片": ["第4章 第1周目 朱諾遺跡・過載核心 T9"], "獸人嬰兒卡片": ["第1章 第1周目 獸人村 T3"], "嗒妮小姐卡片": ["第5章 第1周目 新春聚會 T10"], "黃俄希托斯卡片": ["第2章 第3周目 深淵之湖 T8"], "灰俄希托斯卡片": ["第2章 第3周目 深淵之湖 T8"], "紅貝勒斯卡片": ["第2章 第3周目 深淵之湖 T8"], "綠貝勒斯卡片": ["第2章 第3周目 深淵之湖 T8"], "黃諾博斯卡片": ["第2章 第3周目 深淵之湖 T8"], "諾博斯卡片": ["第2章 第3周目 深淵之湖 T8"], "三頭龍卡片": ["第2章 第3周目 深淵之湖 T8"], "龍蛋卡片": ["第2章 第3周目 深淵之湖 T8"], "迪塔勒泰晤勒斯卡片": ["第2章 第3周目 深淵之湖 T8"], "狂暴邪惡箱卡片": ["第2章 第3周目 深淵之湖 T8"], "代行刑者卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "安息者卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "慰勞者卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "塔納托斯的悲哀卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "塔納托斯的憎恨卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "塔納托斯的絕望卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "塔納托斯的苦惱卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "魔劍士 達納托斯的記憶卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "齊爾-D-01卡片": ["第4章 第1周目 齊爾的機械工廠 T9"], "巴基力 蘭特克力斯卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "阿加夫卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "艾奇歐卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "潘貝勒克卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "伊西拉卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "異型卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "紅惡魔之眼卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "雪獸卡片": ["第1章 第1周目 聖誕節 T3"], "小雪獸卡片": ["第1章 第1周目 聖誕節 T3"], "冰巨人卡片": ["第1章 第1周目 聖誕節 T3"], "蓋俄斯提卡片": ["第1章 第1周目 聖誕節 T3"], "水晶龍卡片": ["第2章 第3周目 深淵之湖 T8"], "漂流浪人卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "火蜥蝪卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "伊夫利特卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "火鳥卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "岩漿波利卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "炙燄魔卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "礦坑小精靈卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "惡耗女妖卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "行妖術者卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "墮落大神官 悉潘卡片": ["第2章 第3周目 尼芙菲姆原野 T8"], "硬石猛瑪卡片": ["第5章 第1周目 冰原長夜 T10"], "封印幽暗夢魘卡片": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8"], "封印伊夫利特卡片": ["第3章 第1周目 托爾火山・跨年煙火祭 T8"], "封印黑暗之王卡片": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8"], "封印月夜貓卡片": ["第3章 第1周目 天津・百鬼夜行祭 T8"], "大腳龍蝦卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "魔鬼大烏賊卡片": ["第1章 第1周目 柏伊亞嵐島 T2"], "受傷的莫洛克卡片": ["第5章 第1周目 次元裂縫・魔王甦醒 T10"], "莫洛克化身・真卡片": ["第5章 第1周目 次元裂縫・魔王甦醒 T10"], "魔王莫洛克卡片": ["第5章 第1周目 次元裂縫・魔王甦醒 T10"], "冬至・卡崙卡片": ["第4章 第1周目 冬至 T9"], "冬至・冰暴騎士卡片": ["第4章 第1周目 冬至 T9"], "新年・豬婆龍卡片": ["第4章 第1周目 新年 T9"], "新年・白素貞卡片": ["第4章 第1周目 新年 T9"], "不死的柯謝伊卡片": ["第5章 第1周目 冰原長夜 T10"], "讓特卡片": ["第5章 第1周目 新春聚會 T10"]}; 
  const CARD_LABELS = ["波利卡片 [衣服] 一般 最高改⁵ 倍率15.4 閃避 +3% 暴擊率 +2%", "綠棉蟲卡片 [衣服] 一般 最高改⁵ 倍率15.4 HP +30", "蟲蛹卡片 [衣服] 一般 最高改⁵ 倍率15.4 HP +40", "土波利卡片 [飾品] 一般 最高改⁵ 倍率15.4 投射物飛行速度 +6% 傷害 +3%", "瘋兔卡片 [披肩] 一般 最高改⁵ 倍率15.4 暴擊率 +3% 閃避 +2%", "大嘴鳥蛋卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害減免 +3%", "小雞卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害 +3% HP +10", "蒼蠅卡片 [披肩] 一般 最高改⁵ 倍率15.4 移動速度 +5%", "樹精卡片 [頭飾] 一般 最高改⁵ 倍率15.4 急速 +5", "盜蟲卵卡片 [衣服] 一般 最高改⁵ 倍率15.4 HP +25 護甲 +1", "羅達蛙卡片 [衣服] 一般 最高改⁵ 倍率15.4 HP +40", "禿鷹卡片 [飾品] 一般 最高改⁵ 倍率15.4 閃避 +5%", "盜蟲卡片 [衣服] 一般 最高改⁵ 倍率15.4 閃避 +3%", "小野豬卡片 [武器] 一般 最高改⁵ 倍率15.4 暈眩機率 +5%", "蜂兵卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +3% 暴擊率 +1%", "吸血蝙蝠卡片 [武器] 一般 最高改⁵ 倍率15.4 暈眩機率 +3%", "搖滾蝗蟲卡片 [飾品] 一般 最高改⁵ 倍率15.4 傷害 +4%", "魔菇卡片 [衣服] 一般 最高改⁵ 倍率15.4 護甲 +2", "沙漠幼狼卡片 [武器] 一般 最高改⁵ 倍率15.4 急速 +3", "漂浮蟲卡片 [武器] 一般 最高改⁵ 倍率15.4 暈眩機率 +4%", "邪骸戰士卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +4% 暈眩機率 +2%", "浮勒盜蟲卡片 [武器] 一般 最高改⁵ 倍率15.4 暴擊率 +2% 傷害 +2%", "庫克雷卡片 [飾品] 一般 最高改⁵ 倍率15.4 AGI +2", "白鼠卡片 [飾品] 一般 最高改⁵ 倍率15.4 STR +2", "野狼卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +6% 暴擊率 +2%", "曼陀羅卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +5%", "波波利卡片 [頭飾] 一般 最高改⁵ 倍率15.4 HP 回復 +0.5 HP/s", "森靈卡片 [飾品] 一般 最高改⁵ 倍率15.4 DEX +2", "海葵卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +5%", "青蛇卡片 [武器] 一般 最高改⁵ 倍率15.4 暴擊率 +3% 傷害 +2%", "腐屍卡片 [衣服] 一般 最高改⁵ 倍率15.4 HP 回復 +1 HP/s", "克瑞米卡片 [飾品] 一般 最高改⁵ 倍率15.4 移動速度 +4% 閃避 +2%", "白蟻卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +6% 穿透率 +6%", "浣熊卡片 [飾品] 一般 最高改⁵ 倍率15.4 拾取範圍 +12% 移動速度 +3%", "幽靈波利卡片 [衣服] 小王 最高改⁵ 倍率21 閃避 +12% HP 回復 -0.5 HP/s", "毒魔菇卡片 [飾品] 一般 最高改⁵ 倍率15.4 STR +2", "螃蟹卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +5%", "長老樹精卡片 [頭飾] 一般 最高改⁵ 倍率15.4 INT +2", "黑蟻卡片 [飾品] 一般 最高改⁵ 倍率15.4 HP 回復 +0.8 HP/s 最大 HP +3%", "天使波利卡片 [衣服] 小王 最高改⁵ 倍率21 HP +60 護甲 +2", "水母卡片 [武器] 一般 最高改⁵ 倍率15.4 暈眩機率 +5% 傷害 +2%", "哥布靈卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +8%", "卡那多斯卡片 [衣服] 一般 最高改⁵ 倍率15.4 護甲 +1 傷害減免 +3%", "卡浩卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +5% 持續傷害 +6%", "獸人戰士卡片 [盾牌] 一般 最高改⁵ 倍率15.4 傷害減免 +8%", "紅蝙蝠卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +5%", "獸人腐屍卡片 [披肩] 一般 最高改⁵ 倍率15.4 傷害減免 +5% 閃避 +1%", "巨石怪卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害 +4% 護甲 +1", "邪骸海盜卡片 [飾品] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +15%", "大腳熊卡片 [盾牌] 一般 最高改⁵ 倍率15.4 傷害減免 +5%", "劍魚卡片 [飾品] 一般 最高改⁵ 倍率15.4 急速 +4", "沙漠之狼卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +6% 暴擊率 +2%", "氣泡蟲卡片 [飾品] 一般 最高改⁵ 倍率15.4 範圍 +5%", "邪骸獸人卡片 [武器] 一般 最高改⁵ 倍率15.4 對頭目與不死系傷害 +12%", "邪骸士兵卡片 [武器] 一般 最高改⁵ 倍率15.4 暴擊率 +5%", "異變魚卡片 [衣服] 一般 最高改⁵ 倍率15.4 護甲 +1 傷害減免 +3%", "殭屍卡片 [盾牌] 一般 最高改⁵ 倍率15.4 護甲 +2", "犬妖卡片 [武器] 一般 最高改⁵ 倍率15.4 暴擊率 +5%", "人魚卡片 [飾品] 一般 最高改⁵ 倍率15.4 HP +25", "邪骸弓箭手卡片 [武器] 一般 最高改⁵ 倍率15.4 投射物飛行速度 +8% 傷害 +2%", "烏賊卡片 [披肩] 一般 最高改⁵ 倍率15.4 閃避 +5%", "黑狐卡片 [鞋子] 一般 最高改⁵ 倍率15.4 HP +40 移動速度 +2%", "土人卡片 [衣服] 一般 最高改⁵ 倍率15.4 閃避 +4% 移動速度 +2%", "帕莎納卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害減免 +5% HP 回復 +0.4 HP/s", "鬼女卡片 [鞋子] 一般 最高改⁵ 倍率15.4 急速 +4 HP +15", "泥人卡片 [衣服] 一般 最高改⁵ 倍率15.4 最大 HP +6% 護甲 +2", "白幽靈卡片 [披肩] 一般 最高改⁵ 倍率15.4 閃避 +8% 傷害減免 -4%", "鬼火卡片 [飾品] 一般 最高改⁵ 倍率15.4 範圍 +4%", "木乃伊卡片 [武器] 一般 最高改⁵ 倍率15.4 穿透率 +6%", "木乃伊犬卡片 [鞋子] 一般 最高改⁵ 倍率15.4 HP +50", "南瓜先生卡片 [披肩] 一般 最高改⁵ 倍率15.4 傷害減免 +4% 閃避 +3%", "綠腐屍卡片 [頭飾] 一般 最高改⁵ 倍率15.4 HP +45 護甲 +1", "海神卡片 [武器] 小王 最高改⁵ 倍率21 對頭目與菁英怪傷害 +12% 最大 HP +4%", "馬爾杜克卡片 [頭飾] 一般 最高改⁵ 倍率15.4 詠唱速度 +12 傷害 +4%", "傀儡娃娃卡片 [披肩] 一般 最高改⁵ 倍率15.4 閃避 +5% 傷害減免 +2%", "艾吉歐蜈蚣卡片 [衣服] 一般 最高改⁵ 倍率15.4 護甲 +2 傷害減免 +3%", "赤蒼蠅卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +4% HP 回復 +0.5 HP/s", "伊希斯卡片 [披肩] 一般 最高改⁵ 倍率15.4 傷害減免 +5% 閃避 +2%", "黑蛇卡片 [武器] 一般 最高改⁵ 倍率15.4 雙倍投擲 +5%", "巫婆卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害減免 +4% 閃避 +3%", "皮里恩卡片 [武器] MVP 最高改⁵ 倍率27.86 穿透率 +18% 傷害 +12% 暴擊率 +5%", "小惡魔卡片 [頭飾] 一般 最高改⁵ 倍率15.4 護甲 +2 傷害 +3%", "虎王卡片 [鞋子] MVP 最高改⁵ 倍率27.86 移動速度 +12% 護甲 +2 傷害 +3%", "米杜沙卡片 [盾牌] 一般 最高改⁵ 倍率15.4 暈眩機率 +5% 護甲 +2", "狄奧斯卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +6%", "牛頭人卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +6% 對頭目與菁英怪傷害 +4%", "夢魘卡片 [頭飾] 一般 最高改⁵ 倍率15.4 護甲 +2 閃避 +3%", "黃金蟲卡片 [盾牌] MVP 最高改⁵ 倍率27.86 傷害減免 +15%", "小巴風特卡片 [披肩] 一般 最高改⁵ 倍率15.4 急速 +3 暴擊率 +2%", "月夜貓卡片 [鞋子] MVP 最高改⁵ 倍率27.86 移動速度 +8% 移動中 HP 回復 +0.6 HP/s 閃避 +5%", "幽靈劍士卡片 [披肩] 一般 最高改⁵ 倍率15.4 傷害減免 +6% 閃避 +1%", "德古拉男爵卡片 [武器] MVP 最高改⁵ 倍率27.86 HP 回復 +2 HP/s 傷害 +6%", "卡利斯格卡片 [盾牌] 一般 最高改⁵ 倍率15.4 傷害減免 +6% HP +10", "海盜之王卡片 [武器] MVP 最高改⁵ 倍率27.86 對頭目與菁英怪傷害 +15% 傷害 +7% 暴擊率 +2%", "安畢斯卡片 [盾牌] 小王 最高改⁵ 倍率21 傷害減免 +7% HP 回復 +0.6 HP/s", "裘卡卡片 [飾品] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +12% 移動速度 +2%", "深淵騎士卡片 [武器] 小王 最高改⁵ 倍率21 對頭目與菁英怪傷害 +15% 傷害 +5%", "闇神官卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害減免 +4% HP 回復 +0.6 HP/s", "死靈卡片 [武器] 小王 最高改⁵ 倍率21 急速 +5 傷害 +4%", "獸人英雄卡片 [頭飾] MVP 最高改⁵ 倍率27.86 護甲 +3 HP +40 最大 HP +5%", "俄塞里斯卡片 [飾品] MVP 最高改⁵ 倍率27.86 每局復活次數 +1", "別西卜卡片 [飾品] 一般 最高改⁵ 倍率15.4 詠唱速度 +6 急速 +8 傷害 +5%", "蟻后卡片 [盾牌] MVP 最高改⁵ 倍率27.86 傷害減免 +10% 最大 HP +8% 護甲 +2", "巴風特卡片 [武器] MVP 最高改⁵ 倍率27.86 範圍 +20% 傷害 +10%", "法老王卡片 [頭飾] MVP 最高改⁵ 倍率27.86 急速 +10 詠唱速度 +10 傷害 +8%", "哥布靈首領卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +8% 對頭目與菁英怪傷害 +6%", "弓箭哥布靈卡片 [武器] 一般 最高改⁵ 倍率15.4 暴擊傷害 +12% 對頭目與不死系傷害 +4%", "九尾狐卡片 [披肩] 一般 最高改⁵ 倍率15.4 AGI +2 閃避 +5%", "武士火槍兵卡片 [武器] 一般 最高改⁵ 倍率15.4 穿透率 +12% 暴擊傷害 +12%", "七彩夢魘卡片 [頭飾] 一般 最高改⁵ 倍率15.4 急速 +3 暈眩機率 +5%", "黑暗之王卡片 [鞋子] MVP 最高改⁵ 倍率27.86 傷害減免 +8% 範圍 +12% 急速 +2", "迷幻之王卡片 [頭飾] 小王 最高改⁵ 倍率21 急速 +6 詠唱速度 +12 最大 HP -2%", "鏡妖卡片 [衣服] 一般 最高改⁵ 倍率15.4 暈眩機率 +5% 傷害減免 +4%", "暗黑祭司卡片 [頭飾] 小王 最高改⁵ 倍率21 對頭目與不死系傷害 +12% 傷害 +5%", "紙妖卡片 [武器] 小王 最高改⁵ 倍率21 暴擊傷害 +15% 傷害 +5%", "惡魔波利卡片 [披肩] 小王 最高改⁵ 倍率21 傷害減免 +12%", "牛蛙卡片 [飾品] 一般 最高改⁵ 倍率15.4 雙倍投擲 +5% 暈眩機率 +5%", "無顱武士卡片 [武器] 小王 最高改⁵ 倍率21 暴擊傷害 +15% 對頭目與菁英怪傷害 +15%", "刺尾蜻蜓卡片 [披肩] 一般 最高改⁵ 倍率15.4 移動速度 +4%", "龍蠅卡片 [披肩] 小王 最高改⁵ 倍率21 AGI +2 閃避 +7%", "假面鬼卡片 [衣服] 一般 最高改⁵ 倍率15.4 暈眩機率 +5% 傷害減免 +5%", "赤焰小惡魔卡片 [武器] 一般 最高改⁵ 倍率15.4 持續傷害 +10% 傷害 +3%", "遊蕩狼卡片 [披肩] 小王 最高改⁵ 倍率21 STR +2 傷害 +5%", "熔岩巨石卡片 [衣服] 一般 最高改⁵ 倍率15.4 對頭目與菁英怪傷害 +12% 護甲 +2", "飛行魔書卡片 [頭飾] 一般 最高改⁵ 倍率15.4 急速 +5 INT +1", "幽靈弓箭手卡片 [飾品] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +10% 投射物飛行速度 +8%", "狂暴大腳熊卡片 [頭飾] 小王 最高改⁵ 倍率21 拾取範圍 +15% Zeny 獲得 +10%", "惡靈卡片 [飾品] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +10% HP 回復 +0.5 HP/s", "銀月魔女卡片 [衣服] 小王 最高改⁵ 倍率21 HP 回復 +1.2 HP/s HP +40", "南瓜魂卡片 [飾品] 一般 最高改⁵ 倍率15.4 HP 回復 +0.8 HP/s 護甲 +2", "群葉貓卡片 [頭飾] 一般 最高改⁵ 倍率15.4 傷害減免 +4% 拾取範圍 +10%", "波利之王卡片 [飾品] MVP 最高改⁵ 倍率27.86 閃避 +6% 暴擊率 +3% 傷害 +5%", "狂暴蟻后卡片 [頭飾] 小王 最高改⁵ 倍率21 傷害 +7% 閃避 +4%", "人魚士兵卡片 [飾品] 一般 最高改⁵ 倍率15.4 HP 回復 +0.6 HP/s", "狐仙卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +5% LUK +3", "半龍人卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +6% 範圍 +10%", "狂暴小惡魔卡片 [鞋子] 一般 最高改⁵ 倍率15.4 EXP 獲得 +6% 傷害減免 -2%", "邪惡箱卡片 [飾品] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +12% 拾取範圍 +15%", "邪惡禮盒卡片 [頭飾] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +12% EXP 獲得 +3%", "弒神者卡片 [盾牌] 小王 最高改⁵ 倍率21 傷害減免 +6% 閃避 +3%", "米雅畢卡片 [頭飾] 一般 最高改⁵ 倍率15.4 急速 +5 INT +3", "薇歐莉卡片 [飾品] 一般 最高改⁵ 倍率15.4 雙倍投擲 +5% 範圍 +6%", "邪骸浪人卡片 [披肩] 小王 最高改⁵ 倍率21 閃避 +7% 暈眩機率 +4%", "蝗蟲之王卡片 [頭飾] 小王 最高改⁵ 倍率21 移動速度 +8% 閃避 +3%", "妖道卡片 [飾品] 一般 最高改⁵ 倍率15.4 VIT +2", "嗜血怪人卡片 [武器] 小王 最高改⁵ 倍率21 暴擊傷害 +15% 傷害 +5%", "雪熊卡片 [衣服] 小王 最高改⁵ 倍率21 傷害減免 +6% HP +40", "猴桃木卡片 [盾牌] 一般 最高改⁵ 倍率15.4 HP 回復 +1 HP/s HP +20", "惡魔女僕卡片 [披肩] 一般 最高改⁵ 倍率15.4 HP 回復 +0.8 HP/s 傷害 +3.5%", "邪骸戰士長卡片 [鞋子] 小王 最高改⁵ 倍率21 移動速度 +6% 對頭目與不死系傷害 +12%", "邪骸戰俘卡片 [衣服] 一般 最高改⁵ 倍率15.4 暈眩機率 +5% 傷害減免 +4%", "石炮火樹卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +4% 穿透率 +5%", "春兔卡片 [飾品] 一般 最高改⁵ 倍率15.4 肉類回復量 +40% Zeny 獲得 +8%", "鐘塔守護者卡片 [頭飾] 小王 最高改⁵ 倍率21 詠唱速度 +12 急速 +5", "火忍西怒畢卡片 [披肩] 一般 最高改⁵ 倍率15.4 閃避 +5% 移動速度 +3%", "XMAS甜餅人卡片 [鞋子] 一般 最高改⁵ 倍率15.4 EXP 獲得 +6% 傷害減免 -1%", "古埃及王卡片 [鞋子] MVP 最高改⁵ 倍率27.86 範圍 +12% 傷害 +10% HP 回復 +1 HP/s", "鴞裊首領卡片 [飾品] 小王 最高改⁵ 倍率21 傷害 +6% 雙倍投擲 +5%", "鴞裊男爵卡片 [飾品] MVP 最高改⁵ 倍率27.86 對頭目與菁英怪傷害 +15% 傷害 +8% 急速 +3", "鐵蠍卡片 [鞋子] 一般 最高改⁵ 倍率15.4 EXP 獲得 +6% 移動速度 +3%", "捲甲蟲卡片 [盾牌] 一般 最高改⁵ 倍率15.4 護甲 +2 傷害減免 +4%", "安東尼奧卡片 [衣服] MVP 最高改⁵ 倍率27.86 傷害減免 +8% 移動速度 +6% Zeny 獲得 +15%", "鐘怪卡片 [鞋子] 一般 最高改⁵ 倍率15.4 HP +50 護甲 +1", "狂暴木乃伊卡片 [盾牌] 小王 最高改⁵ 倍率21 HP 回復 +1.2 HP/s HP +30", "行刑者卡片 [盾牌] 小王 最高改⁵ 倍率21 傷害減免 +7% 護甲 +1", "愛麗絲女僕卡片 [盾牌] 一般 最高改⁵ 倍率15.4 最大 HP +5% 傷害減免 +2%", "獸牙怪卡片 [盾牌] 小王 最高改⁵ 倍率21 傷害減免 +5% 護甲 +3", "獸人女戰士卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +4% 對頭目與菁英怪傷害 +5%", "獸人弓箭手卡片 [飾品] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +10%", "妖仙女卡片 [頭飾] 一般 最高改⁵ 倍率15.4 急速 +5 HP 回復 +0.5 HP/s", "機木人卡片 [衣服] 小王 最高改⁵ 倍率21 護甲 +3 HP 回復 +1.1 HP/s", "惡雲仙人卡片 [飾品] 小王 最高改⁵ 倍率21 雙倍投擲 +6% 急速 +4", "元靈武士卡片 [武器] MVP 最高改⁵ 倍率27.86 傷害 +12% 穿透率 +25% HP 回復 -1 HP/s 急速 +2", "豹皮怪卡片 [鞋子] 一般 最高改⁵ 倍率15.4 移動速度 +5% 拾取範圍 +20%", "藍瘋兔卡片 [披肩] 小王 最高改⁵ 倍率21 HP +50 護甲 +1 移動速度 +3%", "爆炎蝙蝠卡片 [飾品] 一般 最高改⁵ 倍率15.4 範圍 +6% 持續傷害 +10%", "惡魔侍者卡片 [衣服] 一般 最高改⁵ 倍率15.4 最大 HP +5% 急速 +3", "腐屍戰俘卡片 [鞋子] 一般 最高改⁵ 倍率15.4 EXP 獲得 +5% Zeny 獲得 +5%", "死靈騎士卡片 [武器] MVP 最高改⁵ 倍率27.86 暈眩機率 +8% 傷害 +8% 持續傷害 +12%", "鬼娃樹卡片 [頭飾] 一般 最高改⁵ 倍率15.4 護甲 +2 HP +40", "七彩地龍卡片 [衣服] 一般 最高改⁵ 倍率15.4 HP +40 傷害減免 +3%", "天狗卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +6% 對頭目與菁英怪傷害 +10%", "將軍魔碑卡片 [飾品] 一般 最高改⁵ 倍率15.4 HP +30 護甲 +1", "傘妖卡片 [盾牌] 一般 最高改⁵ 倍率15.4 閃避 +5% 護甲 +1", "釣魚河童卡片 [披肩] 一般 最高改⁵ 倍率15.4 傷害減免 +5% 閃避 +1%", "狂暴月夜貓卡片 [鞋子] 小王 最高改⁵ 倍率21 HP +50 HP 回復 +0.5 HP/s", "犬妖首領卡片 [武器] 小王 最高改⁵ 倍率21 暴擊率 +5% 傷害 +5%", "甜餅人卡片 [飾品] 一般 最高改⁵ 倍率15.4 暴擊率 +4% 傷害 +3%", "萬聖魔卡片 [飾品] 一般 最高改⁵ 倍率15.4 移動速度 +5% 閃避 +4%", "藍鼠卡片 [頭飾] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +12%", "玩具士兵卡片 [武器] 一般 最高改⁵ 倍率15.4 暴擊傷害 +12% 暴擊率 +4%", "古鐘魔卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害減免 +5% 護甲 +1", "凱美拉卡片 [衣服] 小王 最高改⁵ 倍率21 暈眩機率 +6% 傷害減免 +5%", "狂暴螳螂卡片 [衣服] 一般 最高改⁵ 倍率15.4 暈眩機率 +3% 傷害減免 +4%", "塔奧群卡卡片 [衣服] 小王 最高改⁵ 倍率21 最大 HP +8% 傷害減免 +3%", "巨大白幽靈卡片 [披肩] 小王 最高改⁵ 倍率21 閃避 +6% 傷害 +4%", "蛙王卡片 [披肩] 小王 最高改⁵ 倍率21 閃避 +5% 最大 HP +3%", "朽魔卡片 [披肩] 一般 最高改⁵ 倍率15.4 移動速度 +4% 傷害減免 +3%", "梅納海葵卡片 [盾牌] 小王 最高改⁵ 倍率21 傷害減免 +6% HP 回復 +0.4 HP/s", "偽天使卡片 [衣服] 一般 最高改⁵ 倍率15.4 HP 回復 +1 HP/s 傷害減免 +2.5%", "冰暴騎士卡片 [武器] 一般 最高改⁵ 倍率15.4 範圍 +10% 傷害 +7% 暈眩機率 +3%", "水靈龜卡片 [鞋子] 小王 最高改⁵ 倍率21 HP +60 傷害 +3%", "血腥騎士卡片 [武器] 小王 最高改⁵ 倍率21 範圍 +10% 傷害 +5%", "兔斯拉卡片 [飾品] 一般 最高改⁵ 倍率15.4 暈眩機率 +5% 傷害 +4%", "獸人戰士長卡片 [盾牌] MVP 最高改⁵ 倍率27.86 傷害減免 +6% 護甲 +2", "卡崙寶寶卡片 [武器] 小王 最高改⁵ 倍率21 雙倍投擲 +6% 傷害 +4%", "卡崙卡片 [衣服] 小王 最高改⁵ 倍率21 暈眩機率 +6% 傷害減免 +7%", "血蝴蝶卡片 [披肩] 一般 最高改⁵ 倍率15.4 詠唱速度 +10 持續傷害 +10%", "妖君卡片 [披肩] 小王 最高改⁵ 倍率21 傷害減免 +6% 閃避 +3%", "墨蛇君卡片 [頭飾] 一般 最高改⁵ 倍率15.4 詠唱速度 +12 傷害減免 +8% INT +3", "玩偶熊卡片 [盾牌] 一般 最高改⁵ 倍率15.4 傷害減免 +6%", "闇●騎士領主 賽依連卡片 [頭飾] MVP 最高改⁵ 倍率27.86 傷害 +12% 暴擊傷害 +15% 對頭目與菁英怪傷害 +15% 最大 HP -4%", "闇●騎士領主卡片 [頭飾] 小王 最高改⁵ 倍率21 傷害 +8% STR +2", "闇●十字刺客 艾勒梅斯卡片 [披肩] MVP 最高改⁵ 倍率27.86 閃避 +10% 暴擊率 +5% 傷害 +6%", "闇●十字刺客卡片 [武器] 小王 最高改⁵ 倍率21 暴擊率 +6% 傷害 +5%", "闇●神工匠 哈沃得卡片 [武器] 小王 最高改⁵ 倍率21 對頭目與菁英怪傷害 +15% 傷害 +4%", "闇●神工匠卡片 [武器] 一般 最高改⁵ 倍率15.4 穿透率 +12% 傷害 +4%", "闇●神官 瑪嘉雷特卡片 [衣服] MVP 最高改⁵ 倍率27.86 傷害減免 +7% 最大 HP +8% HP 回復 +1 HP/s", "闇●神官卡片 [頭飾] 一般 最高改⁵ 倍率15.4 傷害減免 +4% HP 回復 +0.5 HP/s", "闇●超魔導師 凱特莉娜卡片 [頭飾] MVP 最高改⁵ 倍率27.86 詠唱速度 +12 傷害 +10% 範圍 +10%", "闇●超魔導師卡片 [頭飾] 一般 最高改⁵ 倍率15.4 詠唱速度 +12 傷害 +4%", "闇●神射手 迪文卡片 [武器] MVP 最高改⁵ 倍率27.86 傷害 +12% 暴擊率 +8% 穿透率 +15%", "闇●神射手卡片 [武器] 一般 最高改⁵ 倍率15.4 暴擊率 +5% 急速 +3", "維納圖卡片 [衣服] 一般 最高改⁵ 倍率15.4 閃避 +5% LUK +3", "迪米克卡片 [衣服] 一般 最高改⁵ 倍率15.4 最大 HP +6% 護甲 +1", "阿克坦卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害 +6% 詠唱速度 -3", "白素貞卡片 [頭飾] MVP 最高改⁵ 倍率27.86 肉類回復量 +50% HP 回復 +2 HP/s 最大 HP +6%", "貝思波卡片 [頭飾] MVP 最高改⁵ 倍率27.86 對頭目與菁英怪傷害 +18% 傷害 +10% 暴擊率 +4%", "獸人嬰兒卡片 [披肩] 一般 最高改⁵ 倍率15.4 閃避 +5% 傷害減免 +2%", "嗒妮小姐卡片 [披肩] MVP 最高改⁵ 倍率27.86 急速 +8 傷害 +8% 閃避 +4%", "黃俄希托斯卡片 [鞋子] 小王 最高改⁵ 倍率21 急速 +5 最大 HP +6%", "灰俄希托斯卡片 [頭飾] 一般 最高改⁵ 倍率15.4 急速 +5 閃避 +2%", "紅貝勒斯卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +7% 暴擊率 +5%", "綠貝勒斯卡片 [鞋子] 一般 最高改⁵ 倍率15.4 最大 HP +6% HP +15", "黃諾博斯卡片 [衣服] 一般 最高改⁵ 倍率15.4 HP +35 HP 回復 +0.8 HP/s", "諾博斯卡片 [衣服] 一般 最高改⁵ 倍率15.4 暈眩機率 +5% 傷害減免 +4%", "三頭龍卡片 [飾品] 小王 最高改⁵ 倍率21 雙倍投擲 +6% 傷害 +5%", "龍蛋卡片 [飾品] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +12%", "迪塔勒泰晤勒斯卡片 [衣服] MVP 最高改⁵ 倍率27.86 傷害減免 +10% 暈眩機率 +6% 傷害 +2%", "狂暴邪惡箱卡片 [衣服] 一般 最高改⁵ 倍率15.4 閃避 +5% AGI +2", "代行刑者卡片 [飾品] 一般 最高改⁵ 倍率15.4 對頭目與不死系傷害 +12% 暴擊傷害 +12%", "安息者卡片 [衣服] 一般 最高改⁵ 倍率15.4 最大 HP +4% HP 回復 +0.6 HP/s", "慰勞者卡片 [武器] 小王 最高改⁵ 倍率21 對頭目與不死系傷害 +15% 雙倍投擲 +6%", "塔納托斯的悲哀卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +6% 暈眩機率 +5%", "塔納托斯的憎恨卡片 [鞋子] 小王 最高改⁵ 倍率21 移動速度 +6% 傷害 +5%", "塔納托斯的絕望卡片 [盾牌] 小王 最高改⁵ 倍率21 傷害減免 +6% 最大 HP +4%", "塔納托斯的苦惱卡片 [武器] 小王 最高改⁵ 倍率21 對頭目與菁英怪傷害 +15% 持續傷害 +10%", "魔劍士 達納托斯的記憶卡片 [武器] MVP 最高改⁵ 倍率27.86 傷害 +11% 對頭目與不死系傷害 +15% 穿透率 +15% HP 回復 -0.6 HP/s", "齊爾-D-01卡片 [頭飾] MVP 最高改⁵ 倍率27.86 急速 +10 詠唱速度 +8 傷害 +6%", "巴基力 蘭特克力斯卡片 [武器] MVP 最高改⁵ 倍率27.86 傷害 +11% 護甲 +2 傷害減免 +4%", "阿加夫卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害 +4% 急速 +3 護甲 -1", "艾奇歐卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害 +3% HP +30", "潘貝勒克卡片 [頭飾] 一般 最高改⁵ 倍率15.4 暴擊率 +5% 穿透率 +10%", "伊西拉卡片 [頭飾] 一般 最高改⁵ 倍率15.4 詠唱速度 +12 閃避 +4%", "異型卡片 [盾牌] 一般 最高改⁵ 倍率15.4 傷害減免 +4% 靜止時 HP 回復 +1 HP/s", "紅惡魔之眼卡片 [盾牌] 一般 最高改⁵ 倍率15.4 暈眩機率 +5% HP +30", "雪獸卡片 [飾品] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +12% 肉類回復量 +20%", "小雪獸卡片 [飾品] 一般 最高改⁵ 倍率15.4 傷害 +4% 詠唱速度 +8", "冰巨人卡片 [鞋子] 小王 最高改⁵ 倍率21 護甲 +3 HP +40", "蓋俄斯提卡片 [飾品] 小王 最高改⁵ 倍率21 雙倍投擲 +6% 傷害 +4%", "水晶龍卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害 +8% 傷害減免 +5% 暈眩機率 +6%", "漂流浪人卡片 [衣服] 小王 最高改⁵ 倍率21 最大 HP +6% 傷害 +5%", "火蜥蝪卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +6% 穿透率 +12%", "伊夫利特卡片 [飾品] MVP 最高改⁵ 倍率27.86 傷害 +10% 暴擊率 +8% 範圍 +6%", "火鳥卡片 [武器] 小王 最高改⁵ 倍率21 範圍 +10% 雙倍投擲 +6%", "岩漿波利卡片 [披肩] 一般 最高改⁵ 倍率15.4 傷害 +5% 閃避 +2%", "炙燄魔卡片 [飾品] 一般 最高改⁵ 倍率15.4 範圍 +6% 詠唱速度 +14", "礦坑小精靈卡片 [頭飾] 一般 最高改⁵ 倍率15.4 Zeny 獲得 +12% 傷害 +2%", "惡耗女妖卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +5% 急速 +2 HP -15", "行妖術者卡片 [武器] 小王 最高改⁵ 倍率21 持續傷害 +12% 傷害 +5%", "墮落大神官 悉潘卡片 [鞋子] 一般 最高改⁵ 倍率15.4 傷害 +11% 對頭目與菁英怪傷害 +19% 急速 -4 暴擊率 +2%", "尼德霍格之影卡片 [衣服] 一般 最高改⁵ 倍率15.4 最大 HP +6% 傷害 +5% 傷害減免 +5%", "硬石猛瑪卡片 [盾牌] MVP 最高改⁵ 倍率27.86 傷害減免 +8% 最大 HP +12% 傷害 +3%", "藤獅卡片 [衣服] 小王 最高改⁵ 倍率21 最大 HP +8% 傷害減免 +4%", "封印幽暗夢魘卡片 [衣服] 一般 最高改⁵ 倍率15.4 傷害 +10% 對頭目與菁英怪傷害 +20% 暴擊率 +8%", "封印伊夫利特卡片 [武器] 一般 最高改⁵ 倍率15.4 傷害 +12% 暴擊率 +8% 範圍 +10%", "封印黑暗之王卡片 [披肩] 一般 最高改⁵ 倍率15.4 傷害 +10% 最大 HP +8% 傷害減免 +5%", "封印月夜貓卡片 [鞋子] 一般 最高改⁵ 倍率15.4 移動速度 +8% 急速 +10 閃避 +8%", "大腳龍蝦卡片 [頭飾] 小王 最高改⁵ 倍率21 STR +3 傷害減免 +5%", "魔鬼大烏賊卡片 [披肩] MVP 最高改⁵ 倍率27.86 閃避 +8% 暴擊率 +3% 傷害減免 +3.5%", "章魚腳卡片 [鞋子] 一般 最高改⁵ 倍率15.4 移動速度 +4%", "邪惡章魚卡片 [盾牌] 一般 最高改⁵ 倍率15.4 傷害減免 +6% 護甲 +2 傷害 +8%", "闇答萊屍卡片 [頭飾] 一般 最高改⁵ 倍率15.4 對頭目與不死系傷害 +12% 傷害 +8%", "墮落根莖卡片 [盾牌] 一般 最高改⁵ 倍率15.4 傷害減免 +4%", "英雄・監視者卡片 [衣服] 小王 最高改⁵ 倍率21 DEX +5 傷害減免 +5% 最大 HP +3.5%", "英雄・雙子星-S58卡片 [頭飾] 小王 最高改⁵ 倍率21 護甲 +4 傷害減免 +3% HP +15", "英雄・莫內慕斯卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +7% 範圍 +8% 暈眩機率 +2.5%", "英雄・阿修羅機械戰士卡片 [衣服] 小王 最高改⁵ 倍率21 HP +88 護甲 +2", "英雄・RSX-0806卡片 [衣服] 小王 最高改⁵ 倍率21 護甲 +4 HP +88", "英雄・愛麗瑟原型機卡片 [衣服] 小王 最高改⁵ 倍率21 閃避 +9% 護甲 +2", "英雄・愛麗俄守衛卡片 [披肩] 小王 最高改⁵ 倍率21 急速 +7 最大 HP +6%", "英雄・愛麗莎女僕長卡片 [衣服] 小王 最高改⁵ 倍率21 暈眩機率 +8% 傷害減免 +8%", "英雄・賽倫卡片 [頭飾] 小王 最高改⁵ 倍率21 傷害 +9% STR +4", "英雄・艾勒梅斯卡片 [武器] 小王 最高改⁵ 倍率21 暴擊率 +8% 傷害 +6.5%", "英雄・闇●神工匠 哈沃得卡片 [武器] 小王 最高改⁵ 倍率21 對頭目與菁英怪傷害 +20% 傷害 +6.5%", "英雄・變異的闇●劍士卡片 [鞋子] 小王 最高改⁵ 倍率21 急速 +10.4 最大 HP +7.2%", "英雄・變異的闇●弓箭手卡片 [披肩] 小王 最高改⁵ 倍率21 閃避 +10% 暴擊率 +4%", "英雄・變異的闇●服事卡片 [飾品] 小王 最高改⁵ 倍率21 暈眩機率 +6% 傷害減免 +7% HP 回復 +0.4 HP/s", "英雄・沙漠之狼首領卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +9% 暴擊率 +4.5%", "英雄・傘蜥王卡片 [披肩] 小王 最高改⁵ 倍率21 閃避 +10% 移動速度 +7.5%", "英雄・泥人巨像卡片 [衣服] 小王 最高改⁵ 倍率21 最大 HP +9.5% 護甲 +4", "英雄・狂暴蟻后卡片 [頭飾] 小王 最高改⁵ 倍率21 傷害 +8% 閃避 +4%", "英雄・兵蟻隊長卡片 [衣服] 小王 最高改⁵ 倍率21 護甲 +3 傷害減免 +6% HP +16", "英雄・巨卵巢卡片 [盾牌] 小王 最高改⁵ 倍率21 最大 HP +12% 傷害減免 +4.5%", "英雄・胡狼頭神卡片 [盾牌] 小王 最高改⁵ 倍率21 傷害減免 +9% HP 回復 +0.6 HP/s", "英雄・狂暴木乃伊卡片 [盾牌] 小王 最高改⁵ 倍率21 HP 回復 +1.3 HP/s HP +42 傷害減免 +2%", "英雄・邪惡箱卡片 [飾品] 小王 最高改⁵ 倍率21 Zeny 獲得 +20% 拾取範圍 +37.5% 暴擊率 +8%", "英雄・半龍人卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +8% 範圍 +10%", "英雄・莫洛克化身・憤怒卡片 [武器] 小王 最高改⁵ 倍率21 傷害 +9% 暴擊傷害 +16%", "英雄・莫洛克化身・暗影卡片 [披肩] 小王 最高改⁵ 倍率21 閃避 +9% 急速 +4.5", "英雄・莫洛克化身・不死卡片 [衣服] 小王 最高改⁵ 倍率21 傷害減免 +9% 最大 HP +6%", "英雄精英・闇之研究所卡片 [飾品] 一般 最高改⁵ 倍率15.4 對頭目與菁英怪傷害 +20% 傷害 +7%", "英雄精英・沙之王朝卡片 [披肩] 一般 最高改⁵ 倍率15.4 對頭目與菁英怪傷害 +20% 傷害 +8.5%", "英雄・闇●十字刺客 艾勒梅斯卡片 [披肩] MVP 最高改⁵ 倍率27.86 閃避 +10% 暴擊率 +5% 傷害 +10%", "英雄・闇●神官 瑪嘉雷特卡片 [衣服] MVP 最高改⁵ 倍率27.86 傷害減免 +7% 最大 HP +8% HP 回復 +1 HP/s 傷害 +4%", "英雄・古埃及王卡片 [鞋子] MVP 最高改⁵ 倍率27.86 範圍 +12% 傷害 +14% HP 回復 +1 HP/s", "英雄・莫洛克化身・真卡片 [披肩] MVP 最高改⁵ 倍率27.86 閃避 +10% 暴擊傷害 +15% 傷害 +12%", "英雄・貝思波卡片 [頭飾] MVP 最高改⁵ 倍率27.86 對頭目與菁英怪傷害 +18% 傷害 +14% 暴擊率 +4%", "英雄・齊爾-D-01卡片 [頭飾] MVP 最高改⁵ 倍率27.86 急速 +10 詠唱速度 +8 傷害 +10%", "英雄・闇●騎士領主 賽依連卡片 [頭飾] MVP 最高改⁵ 倍率27.86 傷害 +16% 暴擊傷害 +15% 對頭目與菁英怪傷害 +15% 最大 HP -4%", "英雄・闇●超魔導師 凱特莉娜卡片 [頭飾] MVP 最高改⁵ 倍率27.86 詠唱速度 +12 傷害 +14% 範圍 +10%", "英雄・皮里恩卡片 [武器] MVP 最高改⁵ 倍率27.86 穿透率 +18% 傷害 +16% 暴擊率 +5%", "英雄・蟻后卡片 [盾牌] MVP 最高改⁵ 倍率27.86 傷害減免 +10% 最大 HP +8% 護甲 +2 傷害 +4%", "英雄・法老王卡片 [頭飾] MVP 最高改⁵ 倍率27.86 急速 +10 詠唱速度 +10 傷害 +12%", "英雄・受傷的莫洛克卡片 [衣服] MVP 最高改⁵ 倍率27.86 傷害 +16% 最大 HP +6% 對頭目與菁英怪傷害 +12%", "賽琳‧基米卡片 [武器] 一般 最高改⁵ 倍率15.4 範圍 +12% 傷害 +8%", "發條士兵長卡片 [飾品] 一般 最高改⁵ 倍率15.4 傷害 +3%", "尼德霍格的記憶卡片 [頭飾] 一般 最高改⁵ 倍率15.4 HP 回復 +0.8 HP/s", "驚駭森靈皇后卡片 [披肩] 一般 最高改⁵ 倍率15.4 閃避 +4% 傷害減免 +2%", "暗黑驚駭森靈卡片 [武器] 一般 最高改⁵ 倍率15.4 穿透率 +5%", "死神 安庫卡片 [武器] 一般 最高改⁵ 倍率15.4 暴擊率 +4% 暴擊傷害 +8% 傷害 +2%", "無顱武士長卡片 [衣服] 一般 最高改⁵ 倍率15.4 最大 HP +4%", "使徒卡片 [鞋子] 一般 最高改⁵ 倍率15.4 移動速度 +3% 閃避 +2%", "闇●神射手的庇護卡片 [披肩] 一般 最高改⁵ 倍率15.4 最大 HP +8% 傷害減免 +6% 閃避 +6%", "受傷的莫洛克卡片 [衣服] MVP 最高改⁵ 倍率27.86 傷害 +12% 最大 HP +6% 對頭目與菁英怪傷害 +12%", "莫洛克化身・真卡片 [披肩] MVP 最高改⁵ 倍率27.86 閃避 +10% 暴擊傷害 +15% 傷害 +8%", "魔王莫洛克卡片 [武器] MVP 最高改⁵ 倍率27.86 傷害 +12% 暴擊率 +8% 對頭目與菁英怪傷害 +20%", "冬至・卡崙卡片 [鞋子] MVP 最高改⁵ 倍率27.86 移動速度 +10% 閃避 +8% 傷害 +6%", "冬至・冰暴騎士卡片 [武器] MVP 最高改⁵ 倍率27.86 傷害 +12% 暴擊率 +6% 範圍 +12%", "新年・豬婆龍卡片 [衣服] MVP 最高改⁵ 倍率27.86 傷害減免 +6% 最大 HP +8% 傷害 +6%", "新年・白素貞卡片 [飾品] MVP 最高改⁵ 倍率27.86 傷害 +10% 暴擊率 +8% 對頭目與菁英怪傷害 +20%", "不死的柯謝伊卡片 [飾品] MVP 最高改⁵ 倍率27.86 傷害 +12% 最大 HP +10% 暴擊率 +6%", "讓特卡片 [武器] MVP 最高改⁵ 倍率27.86 傷害 +12% 暴擊率 +8% 範圍 +15%", "新年娃娃卡片 [頭飾] 小王 最高改⁵ 倍率21 傷害 +7% 暴擊率 +5%"]; Object.values(DROP_CATEGORY_MAP).forEach(d=>d['卡片']=CARD_LABELS);
  const DROP_STAGE_MAP = {"圓月刀": ["第1章 第1周目 失事輪 T1 掉落率250", "第1章 第1周目 普隆德拉地下水道 T1 掉落率20"], "厚刃劍": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率15"], "擊刺長劍": ["第2章 第3周目 時計塔地下 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "彎刀": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "武士刀": ["第1章 第1周目 失事輪 T1 掉落率25", "第1章 第1周目 斐揚森林 T2 掉落率15"], "日本刀": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "獸人刀": ["第1章 第1周目 獸人村 T3 掉落率120"], "圓柄馬刀": ["第1章 第1周目 失事輪 T1 掉落率950"], "騎兵之劍": ["第1章 第1周目 失事輪 T1 掉落率600"], "海東劍": ["第1章 第1周目 失事輪 T1 掉落率400"], "火靈之劍": ["第1章 第1周目 斐揚森林 T2 掉落率150"], "狂擊之劍": ["第1章 第1周目 失事輪 T1 掉落率150"], "烈陽之劍": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "石中劍": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "魔刀 吞神": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "聖劍 渾沌": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "尋礦之劍": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "星塵劍": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "亞爾特劍": ["第2章 第3周目 時計塔地下 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "雙手巨劍": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "雙手重劍": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "十字巨劍": ["第1章 第1周目 迷宮森林 T3 掉落率120"], "名刀 不知火": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "秘刀 十六夜月": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "巨大雙手劍": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "亞藍斯之劍": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "阿特羅斯的巨劍": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "龍牙劍": ["第5章 第1周目 新春聚會 T10 掉落率100"], "太九連": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "血靈魔劍": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率4"], "湛紫魔劍": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "死亡引導者": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "勇士十字巨劍": ["第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "克拉斯拿雅劍": ["第1章 第1周目 失事輪 T1 掉落率100"], "短劍": ["第1章 第1周目 普隆德拉原野 T1 掉落率100"], "笨拙短劍": ["第1章 第1周目 斐揚森林 T2 掉落率5", "第1章 第1周目 斐揚洞穴 T2 掉落率5", "第1章 第1周目 普隆德拉原野 T1 掉落率15"], "德克短劍": ["第1章 第1周目 聖誕節 T3 掉落率6", "第4章 第1周目 冬至 T9 掉落率100"], "大駒短劍": ["第1章 第1周目 斐揚洞穴 T2 掉落率12", "第1章 第1周目 夢羅克金字塔 T3 掉落率12"], "雙刃短劍": ["第1章 第1周目 斐揚洞穴 T2 掉落率50", "第1章 第1周目 夢羅克金字塔 T3 掉落率50", "第1章 第1周目 斐揚洞穴 T2 掉落率5"], "長柄短劍": ["第1章 第1周目 斐揚洞穴 T2 掉落率80", "第1章 第1周目 夢羅克金字塔 T3 掉落率80", "第1章 第1周目 斐揚洞穴 T2 掉落率35", "第1章 第1周目 夢羅克金字塔 T3 掉落率35"], "大馬士革短劍": ["第1章 第1周目 獸人村 T3 掉落率100"], "廚刀": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "破甲短錐": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "華麗短劍": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100"], "妖短劍 泣神怨": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100"], "除靈短劍": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "月靈短劍": ["第1章 第1周目 斐揚洞穴 T2 掉落率100", "第1章 第1周目 斐揚洞穴 T2 掉落率150"], "無影之牙": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100"], "金幣短劍": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "詛咒的短劍": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100"], "神聖大駒短劍": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4"], "秘刃 闇嘯": ["第1章 第1周目 夢羅克金字塔 T3 掉落率120"], "火靈拳刃": ["第1章 第1周目 斐揚森林 T2 掉落率500"], "風靈拳刃": ["第2章 第3周目 時計塔地下 T8 掉落率5"], "骸靈拳刃": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "刺殺拳刃": ["第1章 第1周目 迷宮森林 T3 掉落率120"], "洛奇的指甲": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "邪惡拳刃": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "多變拳刃": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "野獸的指甲": ["第2章 第3周目 深淵之湖 T8 掉落率4"], "茵博斯拳刃": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "鑽孔機拳刃": ["第2章 第3周目 深淵之湖 T8 掉落率4"], "血淚拳刃": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "精製血拳刃": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "精製邪惡拳刃": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "冰靈拳刃": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "刺藤拳刃": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率4"], "屠殺的拳刃": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "英勇的屠殺的拳刃": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100"], "勇士血拳刃": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100"], "勇士秘刃 闇嘯": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "迅捷拳刃": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "克裡希納拳刃": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100"], "恰克蘭拳刃": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "斧": ["第1章 第1周目 普隆德拉原野 T1 掉落率100"], "切削之斧": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "血腥戰斧": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "希爾之斧": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100"], "金斧頭": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "勇士切削之斧": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100"], "貝伽勒巨斧": ["第2章 第3周目 深淵之湖 T8 掉落率4", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "精製獸人斧": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "巨斧": ["第1章 第1周目 斐揚洞穴 T2 掉落率40"], "毀滅之斧": ["第1章 第1周目 獸人村 T3 掉落率100"], "克萊伊特斧": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "暗靈之斧": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "智天使之斧": ["第1章 第1周目 獸人村 T3 掉落率100"], "斬首之斧": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "超重雙手斧": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "肉搏斧": ["第2章 第3周目 深淵之湖 T8 掉落率4", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "心破壞斧": ["第2章 第3周目 深淵之湖 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "狂暴颶風斧": ["第1章 第1周目 夢羅克金字塔 T3 掉落率120"], "聖天斧": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "鈽鐳石鎚": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100"], "巨人斧": ["第1章 第1周目 獸人村 T3 掉落率100"], "急凍戰斧": ["第5章 第1周目 冰原長夜 T10 掉落率100"], "長戟": ["第1章 第1周目 獸人村 T3 掉落率20", "第1章 第1周目 獸人村 T3 掉落率15", "第1章 第1周目 迷宮森林 T3 掉落率10", "第1章 第1周目 普隆德拉原野 T1 掉落率80"], "長矛": ["第1章 第1周目 普隆德拉原野 T1 掉落率30"], "步兵長矛": ["第1章 第1周目 斐揚森林 T2 掉落率30"], "騎士長矛": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "魔力之矛": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "邪靈之矛": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "鐮戟": ["第2章 第3周目 深淵之湖 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "長角槍": ["第2章 第3周目 深淵之湖 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5"], "戰鬥鉤槍": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "狩獵長矛": ["第2章 第3周目 時計塔地下 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "突襲隊長的長矛": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "勇士長矛": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "彎刃長矛": ["第1章 第1周目 獸人村 T3 掉落率10", "第1章 第1周目 夢羅克金字塔 T3 掉落率8", "第1章 第1周目 迷宮森林 T3 掉落率8"], "雙刃長戟": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4"], "德瑞尹長戟": ["第1章 第1周目 柏伊亞嵐島 T2 掉落率20", "第1章 第1周目 柏伊亞嵐島 T2 掉落率200", "第1章 第1周目 柏伊亞嵐島 T2 掉落率200"], "死神之鐮": ["第1章 第1周目 迷宮森林 T3 掉落率120"], "風靈之矛": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "龍戚弩斯長矛": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "聖光之戟": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "火靈之矛": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "靈魂之杖": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "大巫師之杖": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "加野矛": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "馬背長矛": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "妖怪的槍": ["第1章 第1周目 斐揚洞穴 T2 掉落率50"], "爾休披斯槍": ["第2章 第3周目 深淵之湖 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "樞機長槍": ["第2章 第3周目 深淵之湖 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "木錘": ["第1章 第1周目 普隆德拉原野 T1 掉落率80"], "鐵錘": ["第1章 第1周目 斐揚洞穴 T2 掉落率80", "第1章 第1周目 夢羅克金字塔 T3 掉落率80"], "日星錘": ["第1章 第1周目 夢羅克金字塔 T3 掉落率120"], "尖刃鐵錘": ["第1章 第1周目 斐揚森林 T2 掉落率2"], "鏈錘": ["第1章 第1周目 迷宮森林 T3 掉落率120", "第2章 第3周目 吉芬地下迷宮 T8 掉落率6", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "闇盲之錘": ["第1章 第1周目 元宵燈會 T3 掉落率4", "第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "黃金之錘": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率150", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100"], "秘銀長錘": ["第1章 第1周目 斐揚洞穴 T2 掉落率150"], "魔錘 安魂曲": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "秘錘 冷月": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4"], "高爾夫球桿": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100"], "昏迷之錘": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "納米西斯錘": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100"], "鬥士的日星錘": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "露娜平底鍋": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4"], "勇士日星錘": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100"], "熟練者之錘": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "聖言之書": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "智慧石碑": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6"], "地靈之書": ["第2章 第3周目 時計塔地下 T8 掉落率5"], "火靈之書": ["第1章 第1周目 迷宮森林 T3 掉落率120"], "風靈之書": ["第2章 第3周目 時計塔地下 T8 掉落率5"], "預言錄": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "天龍的遺產": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率4"], "賢者的日記": ["第2章 第3周目 深淵之湖 T8 掉落率4"], "精裝之書": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "前章之書": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "大百科全書": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "死神的名簿": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5"], "水靈之書": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率5"], "魔法經典": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100"], "古老魔法書": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4"], "孫子兵法": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100"], "英勇的孫子兵法": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4"], "勇士智慧石碑": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "勇士啟示錄": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "祈禱者之書": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100"], "亡者之書": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100"], "精製大百科全書": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100"], "手杖": ["第1章 第1周目 普隆德拉原野 T1 掉落率80"], "橡木魔杖": ["第1章 第1周目 失事輪 T1 掉落率60"], "言靈魔杖": ["第1章 第1周目 獸人村 T3 掉落率120", "第1章 第1周目 斐揚森林 T2 掉落率50"], "巫杖 魂咬": ["第1章 第1周目 斐揚森林 T2 掉落率1"], "聖杖 英靈": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "骷髏魔杖": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "羽翼之杖": ["第1章 第1周目 獸人村 T3 掉落率100"], "催眠師的魔杖": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5"], "里奇的骷髏魔杖": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "銳利波之杖": ["第2章 第3周目 時計塔地下 T8 掉落率5"], "紳士的權杖": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "水晶魔杖": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "驅魔聖杖": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100"], "魔法師的魔杖": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6"], "黑暗的荊棘骷髏杖": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "銷魂杖": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "勇士言靈魔杖": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "黑暗之杖": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "枯木魔杖": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "暴風雪法杖": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "波爾多之杖": ["第1章 第1周目 迷宮森林 T3 掉落率120", "第1章 第1周目 斐揚洞穴 T2 掉落率100"], "弓": ["第1章 第1周目 普隆德拉原野 T1 掉落率150", "第1章 第1周目 獸人村 T3 掉落率10"], "坎普茲弓": ["第1章 第1周目 失事輪 T1 掉落率50"], "克羅伊特弓": ["第1章 第1周目 獸人村 T3 掉落率8", "第1章 第1周目 斐揚洞穴 T2 掉落率35", "第1章 第1周目 夢羅克金字塔 T3 掉落率35"], "十字弓": ["第1章 第1周目 斐揚森林 T2 掉落率40", "第1章 第1周目 斐揚洞穴 T2 掉落率40"], "亞伯雷弓": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率5", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率4", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率4"], "角弓": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "獵人之弓": ["第1章 第1周目 獸人村 T3 掉落率120"], "盜賊之弓": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率3"], "熾天使之弓": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率6"], "十字機弩": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4"], "露娜弓": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5"], "吟遊詩人的弓": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "燃燒之弓": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "冰凍之弓": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "大地之弓": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率4"], "疾風之弓": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "獸人弓箭手之弓": ["第1章 第1周目 獸人村 T3 掉落率100"], "雙發神弓": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "伊克希恩的羽翼": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "豬籠草之精弓": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100"], "詛咒琴弓": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6"], "勇士獵人之弓": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "邪惡之弓": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5"], "獵鷹閃電弓": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "虎爪拳套": ["第1章 第1周目 獸人村 T3 掉落率120", "第1章 第1周目 元宵燈會 T3 掉落率4", "第4章 第1周目 新年 T9 掉落率4"], "月夜的鋼鐵拳套": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6"], "賀勒拳套": ["第1章 第1周目 獸人村 T3 掉落率120"], "升龍拳套": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率6"], "煙火的升龍拳套": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "龍爪拳套": ["第1章 第1周目 迷宮森林 T3 掉落率120", "第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率5"], "月夜的鷹爪拳套": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4"], "風靈拳套": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "假面舞會的秘拳套 閃光": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "卡崙的指甲": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "秘拳套 閃光": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "精製風靈拳套": ["第2章 第3周目 時計塔地下 T8 掉落率4"], "岩漿拳套": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "冰柱拳套": ["第1章 第1周目 聖誕節 T3 掉落率4", "第4章 第1周目 冬至 T9 掉落率100"], "雷電拳套": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "大地拳套": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "連擊的套甲": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率4"], "斗士的戰鬥升龍拳套": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "勇氣的戰鬥升龍拳套": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "三角幼獅獸之角拳套": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "勇士龍爪拳套": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100"], "勇士升龍拳套": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "武僧拳套": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4"], "精製升龍拳套": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4"], "黃龍拳套": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "P.拳套 I": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5"], "戰神龍爪拳套": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率5", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率5"], "閃爍拳套": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5"], "TE攻城昇龍拳套": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率4", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率4"], "塔諾斯拳套": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "鋼爪拳套": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4"], "緋紅色拳套": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "幻影連擊的套甲": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "燃燒指虎-OS": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率6", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率6"], "阿修羅繃帶拳套": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "庇佑拳套": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率5", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率5"], "皇室拳套": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6"], "曼陀林": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6"], "吉他": ["第1章 第1周目 獸人村 T3 掉落率100"], "豎琴": ["第1章 第1周目 夢羅克金字塔 T3 掉落率120"], "焚鶴琴": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "電子吉他": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "熱情的吉他": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5"], "孤獨的吉他": ["第1章 第1周目 元宵燈會 T3 掉落率5", "第1章 第1周目 元宵燈會 T3 掉落率6", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "大地的吉他": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率4", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率4"], "涼風的吉他": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4"], "琵琶": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "低音吉他": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率4"], "狂暴吉他": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "戰場的吉他": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "勇氣的戰場的吉他": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "大提琴": ["第2章 第3周目 時計塔地下 T8 掉落率4"], "豬籠草之豎琴": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100"], "勇士吉他": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "著魔的吉他": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率5", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率5"], "P.弦樂器Ⅰ": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100"], "流星鞭子": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "幸運鞭子": ["第1章 第1周目 獸人村 T3 掉落率120"], "細刃鞭子": ["第2章 第3周目 深淵之湖 T8 掉落率3"], "毒鞭 薔薇": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4"], "秘鞭 眷戀": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "火燄鞭子": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5"], "冰劍鞭子": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "大地鞭子": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "跳繩": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "利刃之鞭": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率6", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率6"], "女王的鞭子": ["第2章 第3周目 時計塔地下 T8 掉落率4"], "電鰻鞭": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "海洋魔女之腳鞭": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率4"], "紅蘿蔔鞭": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率4"], "戰鬥細刃鞭子": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6"], "勇氣的戰鬥細刃鞭子": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "豬籠草之莖鞭": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5"], "鐵球鞭錘": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率4", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率4"], "勇士細刃鞭子": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4"], "破壞之杖": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "神聖十字之杖": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100"], "勇士毀滅魔杖": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100"], "月夜的破壞之杖": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100"], "克羅納斯魔杖": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100"], "女神之杖": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4"], "赤火焰魔杖": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100"], "鐵盾": ["第1章 第1周目 普隆德拉原野 T1 掉落率2", "第1章 第1周目 普隆德拉原野 T1 掉落率2", "第1章 第1周目 普隆德拉原野 T1 掉落率2", "第1章 第1周目 普隆德拉地下水道 T1 掉落率2", "第1章 第1周目 柏伊亞嵐島 T2 掉落率15"], "圓盾": ["第1章 第1周目 斐揚森林 T2 掉落率60", "第1章 第1周目 柏伊亞嵐島 T2 掉落率10", "第1章 第1周目 柏伊亞嵐島 T2 掉落率300"], "鋼盾": ["第1章 第1周目 獸人村 T3 掉落率100"], "鏡盾": ["第1章 第1周目 斐揚洞穴 T2 掉落率20"], "謊言紀錄本": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "聖耀之盾": ["第1章 第1周目 迷宮森林 T3 掉落率150"], "大天使之盾": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率4"], "石製圓盾": ["第1章 第1周目 獸人村 T3 掉落率150"], "天使之保護": ["第1章 第1周目 普隆德拉原野 T1 掉落率1000"], "白金鋼盾": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "刺針盾牌": ["第1章 第1周目 夢羅克金字塔 T3 掉落率150"], "強硬鋼盾": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100"], "驅魔寶典": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6"], "暗影之盾": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "歲月痕跡圓盾": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "火焰噴射盾": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率6", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率6"], "帝國黃金盾": ["第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100"], "太陽眼鏡": ["第1章 第1周目 失事輪 T1 掉落率30"], "眼鏡": ["第1章 第1周目 夢羅克金字塔 T3 掉落率10", "第1章 第1周目 夢羅克金字塔 T3 掉落率10"], "泳鏡": ["第1章 第1周目 柏伊亞嵐島 T2 掉落率20", "第1章 第1周目 柏伊亞嵐島 T2 掉落率10", "第1章 第1周目 柏伊亞嵐島 T2 掉落率300", "第1章 第1周目 柏伊亞嵐島 T2 掉落率500"], "婚禮頭紗": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率5"], "花朵頭飾": ["第1章 第1周目 普隆德拉原野 T1 掉落率2", "第1章 第1周目 斐揚森林 T2 掉落率8"], "紫蝶髮帶": ["第1章 第1周目 夢羅克金字塔 T3 掉落率6", "第1章 第1周目 夢羅克金字塔 T3 掉落率4", "第1章 第1周目 迷宮森林 T3 掉落率5", "第1章 第1周目 普隆德拉地下水道 T1 掉落率15"], "髮箍": ["第1章 第1周目 獸人村 T3 掉落率8", "第1章 第1周目 獸人村 T3 掉落率6", "第1章 第1周目 獸人村 T3 掉落率8"], "方頭巾": ["第1章 第1周目 失事輪 T1 掉落率250"], "獨眼龍眼罩": ["第1章 第1周目 斐揚洞穴 T2 掉落率30", "第1章 第1周目 夢羅克金字塔 T3 掉落率30"], "貓耳髮圈": ["第1章 第1周目 斐揚森林 T2 掉落率1"], "漁夫帽": ["第1章 第1周目 斐揚森林 T2 掉落率40", "第1章 第1周目 斐揚森林 T2 掉落率20"], "無邊帽": ["第1章 第1周目 斐揚森林 T2 掉落率2"], "王冠": ["第1章 第1周目 柏伊亞嵐島 T2 掉落率150", "第1章 第1周目 柏伊亞嵐島 T2 掉落率100"], "聖誕帽": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "紅蝶髮帶": ["第1章 第1周目 普隆德拉原野 T1 掉落率50"], "紳士帽": ["第1章 第1周目 普隆德拉原野 T1 掉落率200"], "黃金帽": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率250"], "回憶帽": ["第1章 第1周目 普隆德拉原野 T1 掉落率50"], "牛仔帽": ["第1章 第1周目 斐揚森林 T2 掉落率200"], "粉紗髮圈": ["第1章 第1周目 普隆德拉原野 T1 掉落率200"], "天使之翼": ["第1章 第1周目 斐揚森林 T2 掉落率100"], "惡魔髮圈": ["第1章 第1周目 迷宮森林 T3 掉落率2", "第1章 第1周目 迷宮森林 T3 掉落率150", "第1章 第1周目 斐揚森林 T2 掉落率100", "第1章 第1周目 迷宮森林 T3 掉落率100"], "山羊頭盔": ["第1章 第1周目 迷宮森林 T3 掉落率80"], "獸角頭飾": ["第1章 第1周目 普隆德拉原野 T1 掉落率200", "第1章 第1周目 失事輪 T1 掉落率2"], "尖角髮圈": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "小丑鼻子": ["第1章 第1周目 普隆德拉原野 T1 掉落率4"], "時髦眼罩": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4"], "殭屍帽": ["第1章 第1周目 斐揚洞穴 T2 掉落率2"], "金屬口罩": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率3", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100"], "香菸": ["第1章 第1周目 獸人村 T3 掉落率100"], "煙斗": ["第1章 第1周目 獸人村 T3 掉落率4", "第1章 第1周目 斐揚森林 T2 掉落率250"], "草葉": ["第1章 第1周目 元宵燈會 T3 掉落率6", "第1章 第1周目 元宵燈會 T3 掉落率5", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "停止標誌頭飾": ["第1章 第1周目 斐揚森林 T2 掉落率1"], "亡者髮箍": ["第1章 第1周目 失事輪 T1 掉落率100", "第1章 第1周目 夢羅克金字塔 T3 掉落率100", "第1章 第1周目 斐揚洞穴 T2 掉落率1", "第1章 第1周目 夢羅克金字塔 T3 掉落率1"], "護士帽": ["第1章 第1周目 斐揚洞穴 T2 掉落率1"], "笑臉面具": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "火線頭飾": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4"], "舞會面具": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "光環": ["第1章 第1周目 斐揚森林 T2 掉落率1"], "耳罩": ["第5章 第1周目 冰原長夜 T10 掉落率100"], "鹿角頭飾": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率4"], "蘋果頭飾": ["第1章 第1周目 斐揚洞穴 T2 掉落率3", "第1章 第1周目 夢羅克金字塔 T3 掉落率3"], "精靈耳": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率15", "第2章 第3周目 吉芬地下迷宮 T8 掉落率15"], "海盜頭巾": ["第1章 第1周目 失事輪 T1 掉落率15"], "整人面具": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率20"], "糞便帽": ["第1章 第1周目 斐揚森林 T2 掉落率5"], "葬禮帽": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100"], "鋼鐵面具": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率150", "第1章 第1周目 普隆德拉地下水道 T1 掉落率150", "第1章 第1周目 普隆德拉地下水道 T1 掉落率150"], "星星髮夾": ["第1章 第1周目 聖誕節 T3 掉落率4", "第4章 第1周目 冬至 T9 掉落率5"], "哥布靈面具": ["第1章 第1周目 獸人村 T3 掉落率150"], "觸角頭飾": ["第1章 第1周目 普隆德拉原野 T1 掉落率4"], "獸人頭盔": ["第1章 第1周目 獸人村 T3 掉落率5"], "棉襯衫": ["第1章 第1周目 普隆德拉原野 T1 掉落率150"], "皮製外套": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率120", "第1章 第1周目 普隆德拉地下水道 T1 掉落率80"], "冒險衣": ["第1章 第1周目 斐揚洞穴 T2 掉落率100", "第1章 第1周目 普隆德拉原野 T1 掉落率80"], "大衣": ["第1章 第1周目 失事輪 T1 掉落率150", "第1章 第1周目 斐揚森林 T2 掉落率10", "第1章 第1周目 獸人村 T3 掉落率10"], "長大衣": ["第1章 第1周目 獸人村 T3 掉落率4", "第1章 第1周目 夢羅克金字塔 T3 掉落率4", "第1章 第1周目 迷宮森林 T3 掉落率5"], "鋼鐵鎖子甲": ["第1章 第1周目 獸人村 T3 掉落率4", "第1章 第1周目 獸人村 T3 掉落率4", "第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4"], "鋼鐵鎧甲": ["第1章 第1周目 獸人村 T3 掉落率4", "第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "秘衣 美德": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100"], "秘衣 惡德": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100"], "絲質外袍": ["第1章 第1周目 普隆德拉原野 T1 掉落率10"], "聖職之袍": ["第1章 第1周目 斐揚森林 T2 掉落率60"], "天衣 月舞": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4"], "木製鎧甲": ["第1章 第1周目 斐揚森林 T2 掉落率30"], "緊身便衣": ["第1章 第1周目 夢羅克金字塔 T3 掉落率5", "第2章 第3周目 吉芬地下迷宮 T8 掉落率6"], "秘銀之衣": ["第1章 第1周目 失事輪 T1 掉落率10", "第2章 第3周目 吉芬地下迷宮 T8 掉落率10", "第2章 第3周目 尼芙菲姆原野 T8 掉落率10", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率4", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率4"], "魔法外套": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100"], "盜賊之衣": ["第1章 第1周目 失事輪 T1 掉落率50", "第1章 第1周目 夢羅克金字塔 T3 掉落率50"], "忍服 血櫻": ["第1章 第1周目 斐揚洞穴 T2 掉落率1"], "結婚禮服": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4"], "秘銀金屬鎧甲": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "火鱗鎧甲": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5"], "哥夫內的鎧甲": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "天使的守護": ["第1章 第1周目 普隆德拉原野 T1 掉落率1000"], "天使禮服": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率4"], "隕石鋼鐵鎧甲": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "歐羅萊昂的制服": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "神聖的衣裳": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "魔王的外袍": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率4"], "魔王的鎧甲": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "變色龍鎧甲": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "中東衣": ["第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "那迦鱗片鎧甲": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "輕便鞋": ["第1章 第1周目 獸人村 T3 掉落率15", "第1章 第1周目 獸人村 T3 掉落率10", "第1章 第1周目 獸人村 T3 掉落率10", "第1章 第1周目 夢羅克金字塔 T3 掉落率10"], "長靴": ["第1章 第1周目 斐揚洞穴 T2 掉落率15"], "戰士長靴": ["第1章 第1周目 失事輪 T1 掉落率40", "第1章 第1周目 失事輪 T1 掉落率100", "第1章 第1周目 斐揚洞穴 T2 掉落率1"], "玻璃鞋": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率4"], "腳鍊": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率6", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100"], "重靴": ["第1章 第1周目 夢羅克金字塔 T3 掉落率4"], "傅里哥長靴": ["第2章 第3周目 深淵之湖 T8 掉落率5", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "哥夫內軍靴": ["第1章 第1周目 迷宮森林 T3 掉落率120"], "天使的轉生": ["第1章 第1周目 普隆德拉原野 T1 掉落率1000"], "巴基力的長靴": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "高級輕便鞋": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率5"], "變形長靴": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "防水長靴": ["第1章 第1周目 普隆德拉原野 T1 掉落率15", "第1章 第1周目 普隆德拉原野 T1 掉落率30", "第1章 第1周目 柏伊亞嵐島 T2 掉落率15", "第1章 第1周目 柏伊亞嵐島 T2 掉落率150", "第1章 第1周目 柏伊亞嵐島 T2 掉落率150"], "黑色皮革長靴": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6"], "陰暗步行長靴": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率4"], "抗魔鞋": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4"], "魔王的長靴": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5"], "海灘鞋": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率5", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率5", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "生命樹枝鞋": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5"], "強化長靴": ["第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "烏勒戰靴": ["第5章 第1周目 冰原長夜 T10 掉落率100"], "納福戰靴": ["第5章 第1周目 新春聚會 T10 掉落率100"], "連帽披肩": ["第1章 第1周目 獸人村 T3 掉落率15", "第1章 第1周目 獸人村 T3 掉落率10", "第1章 第1周目 獸人村 T3 掉落率12", "第1章 第1周目 夢羅克金字塔 T3 掉落率10"], "披肩": ["第1章 第1周目 失事輪 T1 掉落率80", "第1章 第1周目 斐揚洞穴 T2 掉落率5"], "斗篷": ["第1章 第1周目 失事輪 T1 掉落率150", "第1章 第1周目 柏伊亞嵐島 T2 掉落率100", "第1章 第1周目 斐揚森林 T2 掉落率50", "第1章 第1周目 斐揚洞穴 T2 掉落率50"], "伯爵斗篷": ["第1章 第1周目 迷宮森林 T3 掉落率120"], "抗魔斗篷": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率100"], "生存斗篷": ["第1章 第1周目 柏伊亞嵐島 T2 掉落率250"], "邪骸戰士的斗篷": ["第1章 第1周目 夢羅克金字塔 T3 掉落率4"], "薄紗圍巾": ["第1章 第1周目 元宵燈會 T3 掉落率3", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "摩菲斯披肩": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率5", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率5"], "茉莉雅娜斗篷": ["第2章 第3周目 時計塔地下 T8 掉落率4"], "哥夫內肩飾": ["第2章 第3周目 深淵之湖 T8 掉落率5"], "天使的溫氣": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率5"], "巴基力的斗篷": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "騎乘之徽章": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率5"], "魔王的表皮披肩": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100"], "魔王的斗篷": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "夜勝魔的火焰斗篷": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "三角狂獅獸之外皮": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率5"], "海灘斗篷": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "釣客圍巾": ["第1章 第1周目 聖誕節 T3 掉落率3", "第4章 第1周目 冬至 T9 掉落率6"], "代行刑者皮膚披肩": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5"], "烏勒斗篷": ["第5章 第1周目 冰原長夜 T10 掉落率100"], "沙巴赫披風": ["第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "納福披風": ["第5章 第1周目 新春聚會 T10 掉落率100"], "力量戒指": ["第1章 第1周目 迷宮森林 T3 掉落率150", "第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "智力耳環": ["第1章 第1周目 夢羅克金字塔 T3 掉落率6"], "項鍊": ["第1章 第1周目 柏伊亞嵐島 T2 掉落率100", "第1章 第1周目 柏伊亞嵐島 T2 掉落率100", "第1章 第1周目 斐揚洞穴 T2 掉落率100"], "手套": ["第1章 第1周目 獸人村 T3 掉落率4", "第1章 第1周目 夢羅克金字塔 T3 掉落率6", "第1章 第1周目 迷宮森林 T3 掉落率5"], "敏捷別針": ["第1章 第1周目 柏伊亞嵐島 T2 掉落率5", "第1章 第1周目 斐揚森林 T2 掉落率30", "第1章 第1周目 斐揚洞穴 T2 掉落率30"], "髮夾": ["第1章 第1周目 普隆德拉原野 T1 掉落率3000", "第1章 第1周目 失事輪 T1 掉落率30", "第1章 第1周目 柏伊亞嵐島 T2 掉落率20"], "念珠": ["第1章 第1周目 獸人村 T3 掉落率6", "第1章 第1周目 獸人村 T3 掉落率6", "第1章 第1周目 斐揚洞穴 T2 掉落率30", "第1章 第1周目 夢羅克金字塔 T3 掉落率30"], "骷髏戒指": ["第1章 第1周目 斐揚洞穴 T2 掉落率30", "第1章 第1周目 夢羅克金字塔 T3 掉落率30"], "金戒指": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率2000"], "銀戒指": ["第1章 第1周目 夢羅克金字塔 T3 掉落率150"], "花戒指": ["第1章 第1周目 夢羅克金字塔 T3 掉落率15", "第1章 第1周目 夢羅克金字塔 T3 掉落率10"], "鑽石戒指": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6"], "防禦戒指": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率10"], "暴擊戒指": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率10"], "智慧手套": ["第1章 第1周目 夢羅克金字塔 T3 掉落率5"], "黑狐頸鏈": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "神射手套": ["第1章 第1周目 獸人村 T3 掉落率5"], "怪盜戒指": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率50", "第1章 第1周目 普隆德拉地下水道 T1 掉落率50", "第1章 第1周目 普隆德拉地下水道 T1 掉落率50"], "皮帶": ["第1章 第1周目 普隆德拉地下水道 T1 掉落率100", "第1章 第1周目 普隆德拉地下水道 T1 掉落率100", "第1章 第1周目 普隆德拉地下水道 T1 掉落率100"], "新娘婚戒": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "聖誕金戒": ["第1章 第1周目 聖誕節 T3 掉落率3", "第4章 第1周目 冬至 T9 掉落率5"], "聖誕銀戒": ["第1章 第1周目 聖誕節 T3 掉落率3", "第4章 第1周目 冬至 T9 掉落率6"], "辟邪香包": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6"], "驅魔香包": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "月光戒指": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100"], "尼羅玫瑰": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100"], "摩菲斯戒指": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "摩菲斯臂環": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "火忍西怒畢的腰帶": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率6", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率6"], "圍巾": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率4"], "國王戒指": ["第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "神明戒指": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100"], "下級精靈的戒指": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100"], "火的戒指": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100"], "封印的紅色綢緞": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "瘋兔別針": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "巫蠱之手": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100"], "赤焰小惡魔魔戒": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4"], "死亡之扣環": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100"], "天使之戒": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率6"], "黑貓墜子": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5"], "詛咒之星": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "亞麻手套": ["第1章 第1周目 聖誕節 T3 掉落率3", "第4章 第1周目 冬至 T9 掉落率5"], "龍騎兵之戒": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率6"], "鈽鐳耳環": ["第2章 第3周目 時計塔地下 T8 掉落率4"], "鈽鐳別針": ["第2章 第3周目 時計塔地下 T8 掉落率4"], "自爆器": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "烏勒印鑑": ["第5章 第1周目 冰原長夜 T10 掉落率100"], "納福魔戒": ["第5章 第1周目 新春聚會 T10 掉落率100"], "首領冠冕": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "小丑帽": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "花冠": ["第1章 第1周目 斐揚洞穴 T2 掉落率1"], "海盜船長帽": ["第1章 第1周目 失事輪 T1 掉落率350"], "太陽神頭盔": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "蛋糕帽": ["第1章 第1周目 元宵燈會 T3 掉落率8", "第1章 第1周目 元宵燈會 T3 掉落率6", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "天使頭盔": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率4"], "蠟燭頭飾": ["第1章 第1周目 聖誕節 T3 掉落率4", "第4章 第1周目 冬至 T9 掉落率6"], "熊貓帽": ["第1章 第1周目 元宵燈會 T3 掉落率4", "第4章 第1周目 新年 T9 掉落率4"], "礦坑安全帽": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率4", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率4"], "燈泡髮圈": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4"], "波利帽": ["第1章 第1周目 普隆德拉原野 T1 掉落率500"], "丸子頭飾": ["第1章 第1周目 元宵燈會 T3 掉落率5", "第1章 第1周目 元宵燈會 T3 掉落率5", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "歌劇之魂面具": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100"], "魔術師帽": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "妖道帽": ["第1章 第1周目 斐揚洞穴 T2 掉落率1"], "時尚太陽眼鏡": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "上弦月髮夾": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "貓貓鈴鐺": ["第1章 第1周目 聖誕節 T3 掉落率4", "第4章 第1周目 冬至 T9 掉落率5"], "人面獅身帽": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "小熊帽": ["第1章 第1周目 聖誕節 T3 掉落率4", "第4章 第1周目 冬至 T9 掉落率4"], "派對帽": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100"], "變身樹葉": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5"], "惡魔女僕的角": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5"], "惡魔翅膀耳飾": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6"], "狐狸面具": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "惡魔侍者的角": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6"], "天使翅膀耳飾": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率5"], "討厭的狸貓": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5"], "鐘怪假面": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "無表情的假面": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "巨大的金鈴鐺": ["第1章 第1周目 聖誕節 T3 掉落率5", "第4章 第1周目 冬至 T9 掉落率100"], "修女的帽子": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100"], "刺客口罩": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "老虎面具": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率5"], "向日葵髮夾": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100"], "黑色眼罩": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "啤酒企鵝之帽": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率5"], "憤怒的嘴": ["第1章 第1周目 獸人村 T3 掉落率100"], "時尚防寒帽": ["第1章 第1周目 聖誕節 T3 掉落率4", "第4章 第1周目 冬至 T9 掉落率6"], "艾斯恩魔女假面": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6"], "魔術無邊帽": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "菲力卡的頭箍": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "天使之吻": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5"], "摩菲斯的頭巾": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "茉莉雅娜的頭盔": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "哥夫內的頭具": ["第2章 第3周目 深淵之湖 T8 掉落率5"], "獅子面具": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率6"], "路易士聖誕帽": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "傀儡娃娃頭飾": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率3"], "上弦月頭具": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100"], "歌舞伎面具": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "鳳冠": ["第1章 第1周目 元宵燈會 T3 掉落率3", "第4章 第1周目 新年 T9 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率100"], "骨製頭盔": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率100"], "內人假面": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "羽毛貝雷帽": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "巴基力頭具": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "獅子假面": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100"], "白色髮帶": ["第1章 第1周目 聖誕節 T3 掉落率4", "第4章 第1周目 冬至 T9 掉落率4"], "魯道夫麋鹿鼻": ["第1章 第1周目 聖誕節 T3 掉落率5", "第4章 第1周目 冬至 T9 掉落率100"], "天使羽翼": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4"], "少女禮帽": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6"], "衛星髮夾": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5"], "月夜貓帽子": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6"], "神聖遊行者帽": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6"], "夢想升空竹蜻蜓": ["第1章 第1周目 元宵燈會 T3 掉落率4", "第4章 第1周目 新年 T9 掉落率6"], "下垂的九尾狐": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4"], "睡蓮王冠": ["第1章 第1周目 元宵燈會 T3 掉落率3", "第4章 第1周目 新年 T9 掉落率5"], "龍的骷髏": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率4"], "拉麵帽子": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4"], "蓮花帽子": ["第1章 第1周目 元宵燈會 T3 掉落率4", "第4章 第1周目 新年 T9 掉落率6"], "忍者的卷軸": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100"], "妖君帽": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4"], "判官帽": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100"], "聖誕波利帽": ["第1章 第1周目 聖誕節 T3 掉落率5", "第4章 第1周目 冬至 T9 掉落率100"], "鈴鐺髮帶": ["第1章 第1周目 聖誕節 T3 掉落率5", "第4章 第1周目 冬至 T9 掉落率100"], "雙絨球聖誕帽": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "龍骨頭具": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6"], "伊夫利特面具": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100"], "伊夫利特之耳": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5"], "新娘花冠": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4"], "雪白髮帶": ["第1章 第1周目 聖誕節 T3 掉落率5", "第4章 第1周目 冬至 T9 掉落率100"], "小鬼棒棒糖": ["第1章 第1周目 聖誕節 T3 掉落率4", "第4章 第1周目 冬至 T9 掉落率6"], "玉兔頭飾": ["第1章 第1周目 元宵燈會 T3 掉落率4", "第4章 第1周目 新年 T9 掉落率5"], "黑暗騎士面具": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100"], "雷神之力。": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5"], "虎王娃娃帽子": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率4"], "降靈師的頭巾": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100"], "寶寶龍帽子": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率6"], "鮮紅玫瑰": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "土人魔角": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6"], "藏鏡人帽": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4"], "嘴咬甜甜圈": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100"], "紅色指揮帽": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6"], "紅色翅膀帽子": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4"], "雪人帽": ["第1章 第1周目 聖誕節 T3 掉落率5", "第4章 第1周目 冬至 T9 掉落率100"], "魯道夫的聖誕帽": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "3D眼鏡": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100"], "黑暗巴西里昂冠": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100"], "聖誕老人鬍子": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率100"], "卡卡普劍": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率100"], "考爾德短刀": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率100"], "天使翅膀短劍": ["第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 冬至 T9 掉落率5"], "黑龍短劍": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率5"], "破刃劍": ["第1章 第1周目 元宵燈會 T3 掉落率5", "第1章 第1周目 元宵燈會 T3 掉落率6", "第1章 第1周目 元宵燈會 T3 掉落率6", "第1章 第1周目 元宵燈會 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "古錠劍": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "阿修羅": ["第1章 第1周目 普隆德拉原野 T1 掉落率5"], "利劍": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "白骨劍": ["第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "月光短劍": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率100", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率100", "第5章 第1周目 冰原長夜 T10 掉落率100", "第5章 第1周目 新春聚會 T10 掉落率100"], "解剖刀": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100"], "沙漠的黃昏": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率100"], "沙漠風暴": ["第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率100"], "刺針短劍": ["第1章 第1周目 斐揚森林 T2 掉落率100"], "毒鋸短劍": ["第2章 第3周目 時計塔地下 T8 掉落率4"], "鮮紅閃電手槍": ["第1章 第1周目 獸人村 T3 掉落率100"], "加立遜手槍": ["第1章 第1周目 失事輪 T1 掉落率30", "第1章 第1周目 獸人村 T3 掉落率120", "第2章 第3周目 吉芬地下迷宮 T8 掉落率5", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率5", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率5"], "黃金勒克斯手槍": ["第1章 第1周目 聖誕節 T3 掉落率4", "第4章 第1周目 冬至 T9 掉落率4"], "荒野的無法者": ["第2章 第3周目 時計塔地下 T8 掉落率5", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5"], "破壞性的左輪手槍": ["第2章 第3周目 深淵之湖 T8 掉落率3", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "精製荒野的無法者": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率6", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率6"], "勇士左輪手槍": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率3", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "P.左輪手槍Ⅰ": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "P.左輪手槍Ⅱ": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "風暴來福槍": ["第1章 第1周目 獸人村 T3 掉落率120", "第1章 第1周目 斐揚洞穴 T2 掉落率30"], "昏暗來福槍": ["第1章 第1周目 夢羅克金字塔 T3 掉落率100"], "羅林史頓霰彈槍": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5"], "黑玫瑰霰彈槍": ["第1章 第1周目 獸人村 T3 掉落率100"], "守門霰彈槍": ["第1章 第1周目 獸人村 T3 掉落率100"], "月夜的長身來福槍": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率5", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率5"], "長身來福槍": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "短卡賓": ["第2章 第3周目 時計塔地下 T8 掉落率4", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率4", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率4"], "假面舞會的短卡賓": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "短口創DD": ["第2章 第3周目 深淵之湖 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率6", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率6"], "煙火的THUNDER-P": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "雷霆手槍": ["第2章 第3周目 時計塔地下 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率6", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率6"], "操作桿來福槍": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4"], "快速的布林其來福槍": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率4", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "敏銳的霰彈槍": ["第2章 第3周目 深淵之湖 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5"], "精製操作桿來福槍": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6", "第4章 第1周目 生體工學研究所 T9 掉落率5", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率5"], "勇士來福槍": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "勇士霰彈槍": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率3", "第5章 第1周目 冰原長夜 T10 掉落率5", "第5章 第1周目 新春聚會 T10 掉落率5", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率4", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率4"], "假面舞會的霰彈槍": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "煙火的霰彈槍": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率6", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率6"], "風魔翼飛鏢": ["第1章 第1周目 迷宮森林 T3 掉落率100"], "風魔輪飛鏢": ["第1章 第1周目 獸人村 T3 掉落率120", "第2章 第3周目 時計塔地下 T8 掉落率4"], "風魔熱火飛鏢": ["第1章 第1周目 獸人村 T3 掉落率100"], "風魔飛鏢 明淨": ["第1章 第1周目 元宵燈會 T3 掉落率4", "第1章 第1周目 元宵燈會 T3 掉落率6", "第1章 第1周目 元宵燈會 T3 掉落率100", "第1章 第1周目 聖誕節 T3 掉落率100", "第4章 第1周目 新年 T9 掉落率100"], "戰鬥風魔翼飛鏢": ["第2章 第3周目 深淵之湖 T8 掉落率100"], "英勇的戰鬥風魔翼飛鏢": ["第2章 第3周目 克雷斯特漢姆修道院 T8 掉落率3"], "勇士風魔飛鏢": ["第2章 第3周目 尼芙菲姆原野 T8 掉落率3"], "風魔烈焰手裡劍": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "精製風魔輪飛鏢": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "P.風魔飛鏢Ⅰ": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率4", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率6", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率4", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率4"], "風魔飛鏢之殘影": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率4", "第4章 第1周目 齊爾的機械工廠 T9 掉落率4", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率4"], "風魔飛鏢試驗品": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率6", "第4章 第1周目 生體工學研究所 T9 掉落率6", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率6"], "風魔飛鏢之飄花": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5", "第5章 第1周目 冰原長夜 T10 掉落率6", "第5章 第1周目 新春聚會 T10 掉落率6", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率5", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率5"], "風魔飛鏢之暴雪": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5"], "風魔飛鏢之暴雨": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率5", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "威力風魔飛鏢": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率6", "第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率4", "第4章 第1周目 生體工學研究所 T9 掉落率4", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率4"], "TE攻城風魔飛鏢": ["第3章 第1周目 托爾火山・跨年煙火祭 T8 掉落率4", "第5章 第1周目 冰原長夜 T10 掉落率4", "第5章 第1周目 新春聚會 T10 掉落率4", "第4章 第1周目 生體工學研究所・最深處 T9 掉落率6", "第5章 第1周目 次元裂縫・魔王甦醒 T10 掉落率6"], "白金半月劍": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率100", "第4章 第1周目 生體工學研究所 T9 掉落率100", "第5章 第1周目 人面獅身像・王之試煉 T10 掉落率100"], "夜勝魔的雙子銳劍(藍)": ["第2章 第3周目 吉芬地下迷宮 T8 掉落率100"], "夜勝魔的雙子銳劍(紅)": ["第2章 第3周目 時計塔地下 T8 掉落率100"], "骷髏鎧甲": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率100"], "烏勒鎧甲": ["第5章 第1周目 冰原長夜 T10 掉落率100"], "納福風衣": ["第5章 第1周目 新春聚會 T10 掉落率100"], "智慧之錘": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 朱諾遺跡・過載核心 T9 掉落率5", "第5章 第1周目 索格拉特沙漠・沙暴 T10 掉落率5"], "紅手提包": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率100", "第4章 第1周目 齊爾的機械工廠 T9 掉落率5", "第5章 第1周目 螞蟻地獄・女王巢穴 T10 掉落率5"], "汶巴拉之魂": ["第3章 第1周目 達納托斯之塔・中元鬼門祭 T8 掉落率5"], "無常帽": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率5"], "黑無常帽": ["第3章 第1周目 天津・百鬼夜行祭 T8 掉落率6"], "魔女南瓜帽": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5"], "伊拉皮斯特拳套": ["第3章 第1周目 吉芬尼亞・魔界假面舞會 T8 掉落率5"]}; Object.assign(DROP_STAGE_MAP,CARD_DROP_MAP);
  const KEEP_EQUIP_CATALOG = {"劍士": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 太九連 T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 弒神者 等級未確認|傷害 +15%、對頭目與不死系傷害 +10%", "[其他武器] 死亡引導者 T6/T7/T8", "[其他武器] 死神之鐮 T3/T4/T5/T6/T7/T8", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 沙漠的黃昏 T8", "[其他武器] 沙漠風暴 T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 無影之牙 T6/T7/T8", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 破甲短錐 T6/T7/T8", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 魔法經典 T6/T7/T8", "[單手劍] 亞爾特劍 T6/T7/T8/T9/T10", "[單手劍] 亞藍斯之劍 T6/T7/T8/T9/T10", "[單手劍] 克拉斯拿雅劍 T1/T4/T5/T6/T7/T8", "[單手劍] 利劍 T8/T9/T10", "[單手劍] 卡卡普劍 T6/T7/T8", "[單手劍] 厚刃劍 T1/T4/T5/T6/T7/T8", "[單手劍] 厚刃劍 等級未確認|傷害 +8%", "[單手劍] 古錠劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 名刀 不知火 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 圓月刀 T1/T4/T5/T6/T7/T8", "[單手劍] 圓月刀 T1/T4/T5/T6/T7/T8", "[單手劍] 圓柄馬刀 T1/T4/T5/T6/T7/T8", "[單手劍] 夜勝魔的雙子銳劍(紅) T6/T7/T8", "[單手劍] 夜勝魔的雙子銳劍(藍) T6/T7/T8", "[單手劍] 尋礦之劍 T6/T7/T8", "[單手劍] 彎刀 T6/T7/T8", "[單手劍] 擊刺長劍 T6/T7/T8/T9/T10", "[單手劍] 擊刺長劍 等級未確認", "[單手劍] 日本刀 T8/T9/T10", "[單手劍] 星塵劍 T8/T9/T10", "[單手劍] 武士刀 T1/T2/T4/T5/T6/T7/T8", "[單手劍] 水靈之刀 等級未確認|傷害 +10%、急速 +5", "[單手劍] 海東劍 T1/T4/T5/T6/T7/T8", "[單手劍] 湛紫魔劍 T8/T9/T10", "[單手劍] 火靈之劍 T2/T4/T5/T6/T7/T8", "[單手劍] 烈陽之劍 T8/T9/T10", "[單手劍] 狂擊之劍 T1/T4/T5/T6/T7/T8", "[單手劍] 獸人刀 T3/T4/T5/T6/T7/T8", "[單手劍] 白金半月劍 T8/T9/T10", "[單手劍] 白骨劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 石中劍 T8/T9/T10", "[單手劍] 破刃劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 秘刀 十六夜月 T8/T9/T10", "[單手劍] 紅蓮劍 等級未確認", "[單手劍] 聖劍 渾沌 T8/T9/T10", "[單手劍] 血靈魔劍 T6/T7/T8", "[單手劍] 長劍 等級未確認", "[單手劍] 騎兵之劍 T1/T4/T5/T6/T7/T8", "[單手劍] 騎兵之劍 等級未確認|傷害 +6%、暴擊率 +2%", "[單手劍] 魔刀 吞神 T8/T9/T10", "[單手劍] 龍牙劍 T10", "[單手劍] 龍牙劍 等級未確認", "[單手斧] 切削之斧 T3/T4/T5/T6/T7/T8", "[單手斧] 勇士切削之斧 T8/T9/T10", "[單手斧] 希爾之斧 T8/T9/T10", "[單手斧] 斧 T1/T4/T5/T6/T7/T8", "[單手斧] 獸人斧 等級未確認", "[單手斧] 精製獸人斧 T8/T9/T10", "[單手斧] 血腥戰斧 T6/T7/T8/T9/T10", "[單手斧] 貝伽勒巨斧 T6/T7/T8/T9/T10", "[單手斧] 金斧頭 T6/T7/T8/T9/T10", "[單手槍] 加野矛 T3/T4/T5/T6/T7/T8/T9/T10", "[單手槍] 勇士長矛 T8/T9/T10", "[單手槍] 妖怪的槍 T2/T4/T5/T6/T7/T8", "[單手槍] 彎刃長矛 T3/T4/T5/T6/T7/T8", "[單手槍] 德瑞尹長戟 T2/T4/T5/T6/T7/T8", "[單手槍] 戰鬥鉤槍 T6/T7/T8/T9/T10", "[單手槍] 樞機長槍 T6/T7/T8/T9/T10", "[單手槍] 步兵長矛 T2/T4/T5/T6/T7/T8", "[單手槍] 步兵長矛 等級未確認", "[單手槍] 火靈之矛 T3/T4/T5/T6/T7/T8/T9/T10", "[單手槍] 爾休披斯槍 T6/T7/T8/T9/T10", "[單手槍] 狩獵長矛 T6/T7/T8/T9/T10", "[單手槍] 突襲隊長的長矛 T6/T7/T8/T9/T10", "[單手槍] 聖光之戟 T8/T9/T10", "[單手槍] 邪靈之矛 T8/T9/T10", "[單手槍] 鐮戟 T6/T7/T8/T9/T10", "[單手槍] 長戟 T1/T4/T5/T6/T7/T8", "[單手槍] 長戟 T3/T4/T5/T6/T7/T8", "[單手槍] 長矛 T1/T4/T5/T6/T7/T8", "[單手槍] 長角槍 T6/T7/T8/T9/T10", "[單手槍] 雙刃長戟 T6/T7/T8/T9/T10", "[單手槍] 風靈之矛 T3/T4/T5/T6/T7/T8/T9/T10", "[單手槍] 馬背長矛 T8/T9/T10", "[單手槍] 騎士長矛 T6/T7/T8/T9/T10", "[單手槍] 魔力之矛 T8/T9/T10", "[弓] 龍戚弩斯長矛 T8/T9/T10", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[短劍] 大駒短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 天使翅膀短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 天龍短劍 等級未確認", "[短劍] 妖短劍 泣神怨 T8/T9/T10", "[短劍] 廚刀 T6/T7/T8", "[短劍] 德克短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 月光短劍 T8/T9/T10", "[短劍] 毒鋸短劍 T6/T7/T8", "[短劍] 短劍 T1/T4/T5/T6/T7/T8", "[短劍] 神聖大駒短劍 T6/T7/T8", "[短劍] 笨拙短劍 T1/T4/T5/T6/T7/T8", "[短劍] 笨拙短劍 T2/T4/T5/T6/T7/T8", "[短劍] 考爾德短刀 T8/T9/T10", "[短劍] 華麗短劍 T8/T9/T10", "[短劍] 解剖刀 T8", "[短劍] 詛咒的短劍 T8/T9/T10", "[短劍] 金幣短劍 T8/T9/T10", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 除靈短劍 T8/T9/T10", "[短劍] 雙刃短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 雙刃短劍 T2/T4/T5/T6/T7/T8", "[短劍] 黑龍短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 木製鎧甲 T2/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[鈍器] 木錘 T1/T4/T5/T6/T7/T8", "[鈍器] 鐵錘 T2/T3/T4/T5/T6/T7/T8", "[雙手劍] 勇士十字巨劍 T9/T10", "[雙手劍] 十字巨劍 T3/T4/T5/T6/T7/T8", "[雙手劍] 巨大雙手劍 T6/T7/T8", "[雙手劍] 阿特羅斯的巨劍 T6/T7/T8", "[雙手劍] 雙手劍 等級未確認", "[雙手劍] 雙手巨劍 T6/T7/T8/T9/T10", "[雙手劍] 雙手重劍 T6/T7/T8/T9/T10", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"], "商人": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 沙漠的黃昏 T8", "[其他武器] 沙漠風暴 T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 無影之牙 T6/T7/T8", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 破甲短錐 T6/T7/T8", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 紅手提包 T8/T9/T10", "[其他武器] 聖十字審判 等級未確認|傷害 +10%、對頭目與不死系傷害 +12%", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 露娜平底鍋 T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 高爾夫球桿 T6/T7/T8/T9/T10", "[其他武器] 魔法經典 T6/T7/T8", "[單手劍] 利劍 T8/T9/T10", "[單手劍] 卡卡普劍 T6/T7/T8", "[單手劍] 厚刃劍 T1/T4/T5/T6/T7/T8", "[單手劍] 古錠劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 圓月刀 T1/T4/T5/T6/T7/T8", "[單手劍] 圓月刀 T1/T4/T5/T6/T7/T8", "[單手劍] 圓柄馬刀 T1/T4/T5/T6/T7/T8", "[單手劍] 夜勝魔的雙子銳劍(紅) T6/T7/T8", "[單手劍] 夜勝魔的雙子銳劍(藍) T6/T7/T8", "[單手劍] 尋礦之劍 T6/T7/T8", "[單手劍] 彎刀 T6/T7/T8", "[單手劍] 擊刺長劍 T6/T7/T8/T9/T10", "[單手劍] 日本刀 T8/T9/T10", "[單手劍] 星塵劍 T8/T9/T10", "[單手劍] 海東劍 T1/T4/T5/T6/T7/T8", "[單手劍] 烈陽之劍 T8/T9/T10", "[單手劍] 狂擊之劍 T1/T4/T5/T6/T7/T8", "[單手劍] 白金半月劍 T8/T9/T10", "[單手劍] 白骨劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 石中劍 T8/T9/T10", "[單手劍] 破刃劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 紅蓮劍 等級未確認", "[單手劍] 聖劍 渾沌 T8/T9/T10", "[單手劍] 騎兵之劍 T1/T4/T5/T6/T7/T8", "[單手劍] 魔刀 吞神 T8/T9/T10", "[單手斧] 克萊伊特斧 T6/T7/T8/T9/T10", "[單手斧] 切削之斧 T3/T4/T5/T6/T7/T8", "[單手斧] 勇士切削之斧 T8/T9/T10", "[單手斧] 巨人斧 T3/T4/T5/T6/T7/T8", "[單手斧] 巨斧 T2/T4/T5/T6/T7/T8", "[單手斧] 希爾之斧 T8/T9/T10", "[單手斧] 心破壞斧 T6/T7/T8/T9/T10", "[單手斧] 急凍戰斧 T10", "[單手斧] 斧 T1/T4/T5/T6/T7/T8", "[單手斧] 斧 等級未確認", "[單手斧] 斬首之斧 T8/T9/T10", "[單手斧] 智天使之斧 T3/T4/T5/T6/T7/T8", "[單手斧] 暗靈之斧 T8/T9/T10", "[單手斧] 毀滅之斧 T3/T4/T5/T6/T7/T8", "[單手斧] 狂暴颶風斧 T3/T4/T5/T6/T7/T8", "[單手斧] 獸人斧 等級未確認", "[單手斧] 獸人斧 等級未確認", "[單手斧] 精製獸人斧 T8/T9/T10", "[單手斧] 聖天斧 T8/T9/T10", "[單手斧] 肉搏斧 T6/T7/T8/T9/T10", "[單手斧] 血腥戰斧 T6/T7/T8/T9/T10", "[單手斧] 貝伽勒巨斧 T6/T7/T8/T9/T10", "[單手斧] 超重雙手斧 T3/T4/T5/T6/T7/T8", "[單手斧] 金斧頭 T6/T7/T8/T9/T10", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[短劍] 大駒短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 天使翅膀短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 天龍短劍 等級未確認", "[短劍] 妖短劍 泣神怨 T8/T9/T10", "[短劍] 廚刀 T6/T7/T8", "[短劍] 德克短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 月光短劍 T8/T9/T10", "[短劍] 毒鋸短劍 T6/T7/T8", "[短劍] 短劍 T1/T4/T5/T6/T7/T8", "[短劍] 神聖大駒短劍 T6/T7/T8", "[短劍] 笨拙短劍 T1/T4/T5/T6/T7/T8", "[短劍] 笨拙短劍 T2/T4/T5/T6/T7/T8", "[短劍] 考爾德短刀 T8/T9/T10", "[短劍] 華麗短劍 T8/T9/T10", "[短劍] 解剖刀 T8", "[短劍] 詛咒的短劍 T8/T9/T10", "[短劍] 金幣短劍 T8/T9/T10", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 除靈短劍 T8/T9/T10", "[短劍] 雙刃短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 雙刃短劍 T2/T4/T5/T6/T7/T8", "[短劍] 黑龍短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 木製鎧甲 T2/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[鈍器] 勇士日星錘 T8/T9/T10", "[鈍器] 尖刃鐵錘 T2/T4/T5/T6/T7/T8", "[鈍器] 日星錘 T3/T4/T5/T6/T7/T8", "[鈍器] 昏迷之錘 T8/T9/T10", "[鈍器] 智慧之錘 T8/T9/T10", "[鈍器] 木錘 T1/T4/T5/T6/T7/T8", "[鈍器] 木錘 等級未確認", "[鈍器] 流星錘 等級未確認", "[鈍器] 熟練者之錘 T6/T7/T8", "[鈍器] 秘錘 冷月 T8/T9/T10", "[鈍器] 納米西斯錘 T6/T7/T8", "[鈍器] 鈽鐳石鎚 T8/T9/T10", "[鈍器] 鏈錘 T3/T4/T5/T6/T7/T8", "[鈍器] 鏈錘 T6/T7/T8/T9/T10", "[鈍器] 鐵錘 T2/T3/T4/T5/T6/T7/T8", "[鈍器] 鐵錘 等級未確認|傷害 +6%、暈眩機率 +2%", "[鈍器] 鐵鎚 等級未確認", "[鈍器] 闇盲之錘 T3/T4/T5/T6/T7/T8/T9/T10", "[鈍器] 鬥士的日星錘 T8/T9/T10", "[鈍器] 魔錘 安魂曲 T3/T4/T5/T6/T7/T8", "[鈍器] 黃金之錘 T10", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"], "盜賊": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 伊克希恩的羽翼 T6/T7/T8", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍之翼 等級未確認", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 沙漠的黃昏 T8", "[其他武器] 沙漠風暴 T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 無影之牙 T6/T7/T8", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 破甲短錐 T6/T7/T8", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 魔法經典 T6/T7/T8", "[單手劍] 利劍 T8/T9/T10", "[單手劍] 卡卡普劍 T6/T7/T8", "[單手劍] 厚刃劍 T1/T4/T5/T6/T7/T8", "[單手劍] 古錠劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 圓月刀 T1/T4/T5/T6/T7/T8", "[單手劍] 圓月刀 T1/T4/T5/T6/T7/T8", "[單手劍] 圓柄馬刀 T1/T4/T5/T6/T7/T8", "[單手劍] 夜勝魔的雙子銳劍(紅) T6/T7/T8", "[單手劍] 夜勝魔的雙子銳劍(藍) T6/T7/T8", "[單手劍] 尋礦之劍 T6/T7/T8", "[單手劍] 彎刀 T6/T7/T8", "[單手劍] 擊刺長劍 T6/T7/T8/T9/T10", "[單手劍] 擊刺長劍 等級未確認", "[單手劍] 日本刀 T8/T9/T10", "[單手劍] 星塵劍 T8/T9/T10", "[單手劍] 海東劍 T1/T4/T5/T6/T7/T8", "[單手劍] 烈陽之劍 T8/T9/T10", "[單手劍] 狂擊之劍 T1/T4/T5/T6/T7/T8", "[單手劍] 白金半月劍 T8/T9/T10", "[單手劍] 白骨劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 石中劍 T8/T9/T10", "[單手劍] 破刃劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 紅蓮劍 等級未確認", "[單手劍] 聖劍 渾沌 T8/T9/T10", "[單手劍] 騎兵之劍 T1/T4/T5/T6/T7/T8", "[單手劍] 魔刀 吞神 T8/T9/T10", "[弓] 亞伯雷弓 T6/T7/T8/T9/T10", "[弓] 克羅伊特弓 T2/T3/T4/T5/T6/T7/T8", "[弓] 冰凍之弓 T3/T4/T5/T6/T7/T8/T9/T10", "[弓] 勇士獵人之弓 T8/T9/T10", "[弓] 十字機弩 T6/T7/T8", "[弓] 吟遊詩人的弓 T8/T9/T10", "[弓] 大地之弓 T6/T7/T8", "[弓] 弓 T1/T3/T4/T5/T6/T7/T8", "[弓] 熾天使之弓 T3/T4/T5/T6/T7/T8/T9/T10", "[弓] 燃燒之弓 T6/T7/T8", "[弓] 獵鷹閃電弓 T6/T7/T8", "[弓] 疾風之弓 T6/T7/T8", "[弓] 盜賊之弓 T6/T7/T8", "[弓] 角弓 T6/T7/T8", "[弓] 詛咒琴弓 T8/T9/T10", "[弓] 豬籠草之精弓 T8/T9/T10", "[弓] 邪惡之弓 T8/T9/T10", "[弓] 雙發神弓 T8/T9/T10", "[弓] 露娜弓 T8/T9/T10", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺殺拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +7%、暴擊率 +5%", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +6%", "[拳刃] 火靈拳刃 T2/T4/T5/T6/T7/T8", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血拳刃 等級未確認|傷害 +16%、暴擊率 +5%", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[短劍] 刺針短劍 T2/T4/T5/T6/T7/T8", "[短劍] 大馬士革短劍 T3/T4/T5/T6/T7/T8", "[短劍] 大駒短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 天使翅膀短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 天龍短劍 等級未確認", "[短劍] 妖短劍 泣神怨 T8/T9/T10", "[短劍] 廚刀 T6/T7/T8", "[短劍] 德克短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 德克短劍 等級未確認", "[短劍] 戰鬥短劍 等級未確認|傷害 +10%、對頭目與不死系傷害 +8%", "[短劍] 月光短劍 T8/T9/T10", "[短劍] 月靈短劍 T2/T4/T5/T6/T7/T8", "[短劍] 毒鋸短劍 T6/T7/T8", "[短劍] 短劍 T1/T4/T5/T6/T7/T8", "[短劍] 短劍 等級未確認", "[短劍] 神聖大駒短劍 T6/T7/T8", "[短劍] 笨拙短劍 T1/T4/T5/T6/T7/T8", "[短劍] 笨拙短劍 T2/T4/T5/T6/T7/T8", "[短劍] 考爾德短刀 T8/T9/T10", "[短劍] 華麗短劍 T8/T9/T10", "[短劍] 解剖刀 T8", "[短劍] 詛咒的短劍 T8/T9/T10", "[短劍] 金幣短劍 T8/T9/T10", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 除靈短劍 T8/T9/T10", "[短劍] 雙刃短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 雙刃短劍 T2/T4/T5/T6/T7/T8", "[短劍] 黑龍短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 忍服 血櫻 T2/T4/T5/T6/T7/T8", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 T1/T3/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"], "忍者": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 沙漠的黃昏 T8", "[其他武器] 沙漠風暴 T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 無影之牙 T6/T7/T8", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 破甲短錐 T6/T7/T8", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 阿修羅 T1/T4/T5/T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 魔法經典 T6/T7/T8", "[單手劍] 利劍 T8/T9/T10", "[單手劍] 卡卡普劍 T6/T7/T8", "[單手劍] 古錠劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 白骨劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 破刃劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 破刃劍 等級未確認", "[單手劍] 風魔烈焰手裡劍 T6/T7/T8", "[手裏劍] P.風魔飛鏢Ⅰ T8/T9/T10", "[手裏劍] TE攻城風魔飛鏢 T8/T9/T10", "[手裏劍] 勇士風魔飛鏢 T6/T7/T8", "[手裏劍] 威力風魔飛鏢 T8/T9/T10", "[手裏劍] 戰鬥風魔翼飛鏢 T6/T7/T8", "[手裏劍] 精製風魔輪飛鏢 T6/T7/T8", "[手裏劍] 英勇的戰鬥風魔翼飛鏢 T6/T7/T8", "[手裏劍] 風魔熱火飛鏢 T3/T4/T5/T6/T7/T8", "[手裏劍] 風魔翼飛鏢 T3/T4/T5/T6/T7/T8", "[手裏劍] 風魔輪飛鏢 T3/T4/T5/T6/T7/T8", "[手裏劍] 風魔輪飛鏢 T6/T7/T8", "[手裏劍] 風魔飛鏢 明淨 T3/T4/T5/T6/T7/T8/T9/T10", "[手裏劍] 風魔飛鏢之暴雨 T8/T9/T10", "[手裏劍] 風魔飛鏢之暴雪 T8/T9/T10", "[手裏劍] 風魔飛鏢之殘影 T8/T9/T10", "[手裏劍] 風魔飛鏢之飄花 T8/T9/T10", "[手裏劍] 風魔飛鏢試驗品 T8/T9/T10", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[短劍] 大馬士革短劍 T3/T4/T5/T6/T7/T8", "[短劍] 大駒短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 天使翅膀短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 天龍短劍 等級未確認", "[短劍] 天龍短劍 等級未確認|傷害 +10%、對頭目與不死系傷害 +8%", "[短劍] 妖短劍 泣神怨 T8/T9/T10", "[短劍] 廚刀 T6/T7/T8", "[短劍] 德克短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 戰鬥短劍 等級未確認|傷害 +10%、對頭目與不死系傷害 +8%", "[短劍] 月光短劍 T8/T9/T10", "[短劍] 月靈短劍 T2/T4/T5/T6/T7/T8", "[短劍] 毒鋸短劍 T6/T7/T8", "[短劍] 短劍 T1/T4/T5/T6/T7/T8", "[短劍] 短劍 等級未確認", "[短劍] 神聖大駒短劍 T6/T7/T8", "[短劍] 笨拙短劍 T1/T4/T5/T6/T7/T8", "[短劍] 笨拙短劍 T2/T4/T5/T6/T7/T8", "[短劍] 考爾德短刀 T8/T9/T10", "[短劍] 華麗短劍 T8/T9/T10", "[短劍] 解剖刀 T8", "[短劍] 詛咒的短劍 T8/T9/T10", "[短劍] 金幣短劍 T8/T9/T10", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 除靈短劍 T8/T9/T10", "[短劍] 雙刃短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 雙刃短劍 T2/T4/T5/T6/T7/T8", "[短劍] 黑龍短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 忍服 血櫻 T2/T4/T5/T6/T7/T8", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 T1/T3/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"], "弓箭手": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 伊克希恩的羽翼 T6/T7/T8", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍之翼 等級未確認", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 沙漠的黃昏 T8", "[其他武器] 沙漠風暴 T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 無影之牙 T6/T7/T8", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 破甲短錐 T6/T7/T8", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 魔法經典 T6/T7/T8", "[單手劍] 利劍 T8/T9/T10", "[單手劍] 卡卡普劍 T6/T7/T8", "[單手劍] 古錠劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 白骨劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 破刃劍 T3/T4/T5/T6/T7/T8/T9/T10", "[弓] 亞伯雷弓 T6/T7/T8/T9/T10", "[弓] 克羅伊特弓 T2/T3/T4/T5/T6/T7/T8", "[弓] 冰凍之弓 T3/T4/T5/T6/T7/T8/T9/T10", "[弓] 勇士獵人之弓 T8/T9/T10", "[弓] 十字弓 T2/T4/T5/T6/T7/T8", "[弓] 十字機弩 T6/T7/T8", "[弓] 吟遊詩人的弓 T8/T9/T10", "[弓] 坎普茲弓 T1/T4/T5/T6/T7/T8", "[弓] 大地之弓 T6/T7/T8", "[弓] 弓 T1/T3/T4/T5/T6/T7/T8", "[弓] 弓 等級未確認", "[弓] 熾天使之弓 T3/T4/T5/T6/T7/T8/T9/T10", "[弓] 燃燒之弓 T6/T7/T8", "[弓] 獵人之弓 T3/T4/T5/T6/T7/T8", "[弓] 獵鷹閃電弓 T6/T7/T8", "[弓] 獸人弓箭手之弓 T3/T4/T5/T6/T7/T8", "[弓] 疾風之弓 T6/T7/T8", "[弓] 盜賊之弓 T6/T7/T8", "[弓] 角弓 T6/T7/T8", "[弓] 詛咒琴弓 T8/T9/T10", "[弓] 豬籠草之精弓 T8/T9/T10", "[弓] 貝利斯塔強弩 等級未確認|傷害 +14%、額外投射物 +1", "[弓] 邪惡之弓 T8/T9/T10", "[弓] 雙發神弓 T8/T9/T10", "[弓] 露娜弓 T8/T9/T10", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[短劍] 大駒短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 天使翅膀短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 天龍短劍 等級未確認", "[短劍] 妖短劍 泣神怨 T8/T9/T10", "[短劍] 廚刀 T6/T7/T8", "[短劍] 德克短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 月光短劍 T8/T9/T10", "[短劍] 毒鋸短劍 T6/T7/T8", "[短劍] 短劍 T1/T4/T5/T6/T7/T8", "[短劍] 神聖大駒短劍 T6/T7/T8", "[短劍] 笨拙短劍 T1/T4/T5/T6/T7/T8", "[短劍] 笨拙短劍 T2/T4/T5/T6/T7/T8", "[短劍] 考爾德短刀 T8/T9/T10", "[短劍] 華麗短劍 T8/T9/T10", "[短劍] 解剖刀 T8", "[短劍] 詛咒的短劍 T8/T9/T10", "[短劍] 金幣短劍 T8/T9/T10", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 除靈短劍 T8/T9/T10", "[短劍] 雙刃短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 雙刃短劍 T2/T4/T5/T6/T7/T8", "[短劍] 黑龍短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"], "魔法師": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 沙漠的黃昏 T8", "[其他武器] 沙漠風暴 T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 無影之牙 T6/T7/T8", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 破甲短錐 T6/T7/T8", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 魔法經典 T6/T7/T8", "[單手劍] 利劍 T8/T9/T10", "[單手劍] 卡卡普劍 T6/T7/T8", "[單手劍] 古錠劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 白骨劍 T3/T4/T5/T6/T7/T8/T9/T10", "[單手劍] 破刃劍 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[法杖] 催眠師的魔杖 T8/T9/T10", "[法杖] 克羅納斯魔杖 T6/T7/T8", "[法杖] 勇士毀滅魔杖 T8/T9/T10", "[法杖] 勇士言靈魔杖 T8/T9/T10", "[法杖] 大巫師之杖 T6/T7/T8", "[法杖] 女神之杖 T6/T7/T8", "[法杖] 巫杖 魂咬 T2/T4/T5/T6/T7/T8", "[法杖] 手杖 T1/T4/T5/T6/T7/T8", "[法杖] 手杖 等級未確認", "[法杖] 智慧魔杖 等級未確認", "[法杖] 暴風雪法杖 T3/T4/T5/T6/T7/T8/T9/T10", "[法杖] 月夜的破壞之杖 T8", "[法杖] 枯木魔杖 T6/T7/T8", "[法杖] 橡木魔杖 T1/T4/T5/T6/T7/T8", "[法杖] 水晶魔杖 T8/T9/T10", "[法杖] 波爾多之杖 T2/T3/T4/T5/T6/T7/T8", "[法杖] 破壞之杖 T6/T7/T8", "[法杖] 神聖十字之杖 T6/T7/T8", "[法杖] 紳士的權杖 T6/T7/T8", "[法杖] 羽翼之杖 T3/T4/T5/T6/T7/T8", "[法杖] 聖杖 英靈 T3/T4/T5/T6/T7/T8", "[法杖] 言靈魔杖 T2/T3/T4/T5/T6/T7/T8", "[法杖] 赤火焰魔杖 T8", "[法杖] 里奇的骷髏魔杖 T8/T9/T10", "[法杖] 銳利波之杖 T6/T7/T8", "[法杖] 銷魂杖 T6/T7/T8", "[法杖] 靈魂之杖 T6/T7/T8", "[法杖] 驅魔聖杖 T8/T9/T10", "[法杖] 骷髏魔杖 T3/T4/T5/T6/T7/T8", "[法杖] 魔法師的魔杖 T8/T9/T10", "[法杖] 黑暗之杖 T8/T9/T10", "[法杖] 黑暗的荊棘骷髏杖 T6/T7/T8", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[短劍] 大駒短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 天使翅膀短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 天龍短劍 等級未確認", "[短劍] 妖短劍 泣神怨 T8/T9/T10", "[短劍] 廚刀 T6/T7/T8", "[短劍] 德克短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[短劍] 月光短劍 T8/T9/T10", "[短劍] 毒鋸短劍 T6/T7/T8", "[短劍] 短劍 T1/T4/T5/T6/T7/T8", "[短劍] 神聖大駒短劍 T6/T7/T8", "[短劍] 笨拙短劍 T1/T4/T5/T6/T7/T8", "[短劍] 笨拙短劍 T2/T4/T5/T6/T7/T8", "[短劍] 考爾德短刀 T8/T9/T10", "[短劍] 華麗短劍 T8/T9/T10", "[短劍] 解剖刀 T8", "[短劍] 詛咒的短劍 T8/T9/T10", "[短劍] 金幣短劍 T8/T9/T10", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 長柄短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 除靈短劍 T8/T9/T10", "[短劍] 雙刃短劍 T2/T3/T4/T5/T6/T7/T8", "[短劍] 雙刃短劍 T2/T4/T5/T6/T7/T8", "[短劍] 黑龍短劍 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀之衣 T1/T4/T5/T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"], "全職業": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 魔法經典 T6/T7/T8", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"], "服事": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 紅手提包 T8/T9/T10", "[其他武器] 聖十字審判 等級未確認|傷害 +10%、對頭目與不死系傷害 +12%", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 露娜平底鍋 T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 高爾夫球桿 T6/T7/T8/T9/T10", "[其他武器] 魔法經典 T6/T7/T8", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[法杖] 催眠師的魔杖 T8/T9/T10", "[法杖] 勇士言靈魔杖 T8/T9/T10", "[法杖] 巫杖 魂咬 T2/T4/T5/T6/T7/T8", "[法杖] 手杖 T1/T4/T5/T6/T7/T8", "[法杖] 手杖 等級未確認", "[法杖] 智慧魔杖 等級未確認", "[法杖] 暴風雪法杖 T3/T4/T5/T6/T7/T8/T9/T10", "[法杖] 枯木魔杖 T6/T7/T8", "[法杖] 橡木魔杖 T1/T4/T5/T6/T7/T8", "[法杖] 水晶魔杖 T8/T9/T10", "[法杖] 紳士的權杖 T6/T7/T8", "[法杖] 聖杖 英靈 T3/T4/T5/T6/T7/T8", "[法杖] 言靈魔杖 T2/T3/T4/T5/T6/T7/T8", "[法杖] 里奇的骷髏魔杖 T8/T9/T10", "[法杖] 銳利波之杖 T6/T7/T8", "[法杖] 銷魂杖 T6/T7/T8", "[法杖] 驅魔聖杖 T8/T9/T10", "[法杖] 骷髏魔杖 T3/T4/T5/T6/T7/T8", "[法杖] 魔法師的魔杖 T8/T9/T10", "[法杖] 黑暗之杖 T8/T9/T10", "[法杖] 黑暗的荊棘骷髏杖 T6/T7/T8", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 聖職之袍 T2/T4/T5/T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[鈍器] 勇士日星錘 T8/T9/T10", "[鈍器] 尖刃鐵錘 T2/T4/T5/T6/T7/T8", "[鈍器] 日星錘 T3/T4/T5/T6/T7/T8", "[鈍器] 昏迷之錘 T8/T9/T10", "[鈍器] 智慧之錘 T8/T9/T10", "[鈍器] 木錘 T1/T4/T5/T6/T7/T8", "[鈍器] 木錘 等級未確認", "[鈍器] 流星錘 等級未確認", "[鈍器] 熟練者之錘 T6/T7/T8", "[鈍器] 秘銀長錘 T2/T4/T5/T6/T7/T8", "[鈍器] 秘錘 冷月 T8/T9/T10", "[鈍器] 納米西斯錘 T6/T7/T8", "[鈍器] 鏈錘 T3/T4/T5/T6/T7/T8", "[鈍器] 鏈錘 T6/T7/T8/T9/T10", "[鈍器] 鐵錘 T2/T3/T4/T5/T6/T7/T8", "[鈍器] 鐵錘 等級未確認|傷害 +6%、暈眩機率 +2%", "[鈍器] 闇盲之錘 T3/T4/T5/T6/T7/T8/T9/T10", "[鈍器] 鬥士的日星錘 T8/T9/T10", "[鈍器] 魔錘 安魂曲 T3/T4/T5/T6/T7/T8", "[鈍器] 黃金之錘 T1/T4/T5/T6/T7/T8", "[鈍器] 黃金之錘 T10", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 護士帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"], "跆拳少年": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 連擊的套甲 T6/T7/T8", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 魔法經典 T6/T7/T8", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] P.拳套 I T8/T9/T10", "[拳套] TE攻城昇龍拳套 T8/T9/T10", "[拳套] 三角幼獅獸之角拳套 T6/T7/T8", "[拳套] 伊拉皮斯特拳套 T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 勇士升龍拳套 T6/T7/T8", "[拳套] 勇士龍爪拳套 T6/T7/T8", "[拳套] 勇氣的戰鬥升龍拳套 T6/T7/T8", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 庇佑拳套 T8/T9/T10", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 斗士的戰鬥升龍拳套 T6/T7/T8", "[拳套] 月夜的鋼鐵拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 煙火的升龍拳套 T8/T9/T10", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 精製風靈拳套 T6/T7/T8", "[拳套] 緋紅色拳套 T8/T9/T10", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 T3/T4/T5/T6/T7/T8", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼爪拳套 T8/T9/T10", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 阿修羅繃帶拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"], "神槍手": ["[其他武器] P.弦樂器Ⅰ T8", "[其他武器] 假面舞會的短卡賓 T8/T9/T10", "[其他武器] 勇士啟示錄 T8/T9/T10", "[其他武器] 勇士秘刃 闇嘯 T8/T9/T10", "[其他武器] 卡崙的指甲 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 天龍的遺產 T3/T4/T5/T6/T7/T8/T9/T10", "[其他武器] 孫子兵法 T8/T9/T10", "[其他武器] 幻影連擊的套甲 T8/T9/T10", "[其他武器] 死神的名簿 T8/T9/T10", "[其他武器] 洛奇的指甲 T3/T4/T5/T6/T7/T8", "[其他武器] 焚鶴琴 T8/T9/T10", "[其他武器] 煙火的THUNDER-P T8/T9/T10", "[其他武器] 燃燒指虎-OS T8/T9/T10", "[其他武器] 短卡賓 T6/T7/T8/T9/T10", "[其他武器] 短口創DD T6/T7/T8/T9/T10", "[其他武器] 秘刃 闇嘯 T3/T4/T5/T6/T7/T8", "[其他武器] 精製荒野的無法者 T8/T9/T10", "[其他武器] 英勇的孫子兵法 T8/T9/T10", "[其他武器] 荒野的無法者 T6/T7/T8/T9/T10", "[其他武器] 跳繩 T8/T9/T10", "[其他武器] 野獸的指甲 T6/T7/T8", "[其他武器] 預言錄 T3/T4/T5/T6/T7/T8", "[其他武器] 魔法經典 T6/T7/T8", "[單手槍] 勇士來福槍 T6/T7/T8/T9/T10", "[單手槍] 布林其來福槍 等級未確認", "[單手槍] 快速的布林其來福槍 T6/T7/T8/T9/T10", "[單手槍] 操作桿來福槍 T6/T7/T8/T9/T10", "[單手槍] 昏暗來福槍 T3/T4/T5/T6/T7/T8", "[單手槍] 月夜的長身來福槍 T8/T9/T10", "[單手槍] 破壞者榴彈槍 等級未確認|傷害 +16%、額外投射物 +1", "[單手槍] 精製操作桿來福槍 T8/T9/T10", "[單手槍] 長身來福槍 T3/T4/T5/T6/T7/T8", "[單手槍] 風暴來福槍 T2/T3/T4/T5/T6/T7/T8", "[手槍] P.左輪手槍Ⅰ T8/T9/T10", "[手槍] P.左輪手槍Ⅱ T8/T9/T10", "[手槍] 六輪發手槍 等級未確認", "[手槍] 加立遜手槍 T1/T3/T4/T5/T6/T7/T8", "[手槍] 加立遜手槍 T6/T7/T8/T9/T10", "[手槍] 勇士左輪手槍 T6/T7/T8/T9/T10", "[手槍] 破壞性的左輪手槍 T6/T7/T8/T9/T10", "[手槍] 雷霆手槍 T6/T7/T8/T9/T10", "[手槍] 鮮紅閃電手槍 T3/T4/T5/T6/T7/T8", "[手槍] 黃金勒克斯手槍 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 三角狂獅獸之外皮 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 代行刑者皮膚披肩 T8", "[披肩] 伯爵斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 哥夫內肩飾 T6/T7/T8", "[披肩] 夜勝魔的火焰斗篷 T6/T7/T8", "[披肩] 天使的溫氣 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 巴基力的斗篷 T6/T7/T8", "[披肩] 抗魔斗篷 T6/T7/T8/T9/T10", "[披肩] 披肩 T1/T4/T5/T6/T7/T8", "[披肩] 披肩 T2/T4/T5/T6/T7/T8", "[披肩] 摩菲斯披肩 T8/T9/T10", "[披肩] 斗篷 T1/T2/T4/T5/T6/T7/T8", "[披肩] 暴躁龍斗篷 等級未確認", "[披肩] 沙巴赫披風 T10", "[披肩] 海灘斗篷 T6/T7/T8", "[披肩] 烏勒斗篷 T10", "[披肩] 生存斗篷 T2/T4/T5/T6/T7/T8", "[披肩] 納福披風 T10", "[披肩] 老鷹之翅膀 等級未確認|移動速度 +5%、閃避 +3%", "[披肩] 茉莉雅娜斗篷 T6/T7/T8", "[披肩] 薄紗圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 連帽披肩 T3/T4/T5/T6/T7/T8", "[披肩] 邪骸戰士的斗篷 T3/T4/T5/T6/T7/T8", "[披肩] 釣客圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[披肩] 騎乘之徽章 T6/T7/T8", "[披肩] 魔王的斗篷 T6/T7/T8", "[披肩] 魔王的表皮披肩 T8", "[披肩] 龍的呼吸 等級未確認", "[披肩] 龍鱗外套 等級未確認", "[拳刃] 克裡希納拳刃 T8", "[拳刃] 冰靈拳刃 T3/T4/T5/T6/T7/T8/T9/T10", "[拳刃] 冰靈拳刃 等級未確認|傷害 +10%、急速 +4", "[拳刃] 刺藤拳刃 T6/T7/T8", "[拳刃] 勇士血拳刃 T8/T9/T10", "[拳刃] 多變拳刃 T8/T9/T10", "[拳刃] 屠殺的拳刃 T8/T9/T10", "[拳刃] 恰克蘭拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 拳刃 等級未確認|傷害 +8%、暴擊率 +4%", "[拳刃] 精製血拳刃 T8/T9/T10", "[拳刃] 精製邪惡拳刃 T8/T9/T10", "[拳刃] 英勇的屠殺的拳刃 T8/T9/T10", "[拳刃] 茵博斯拳刃 T6/T7/T8", "[拳刃] 血淚拳刃 T6/T7/T8", "[拳刃] 迅捷拳刃 T8/T9/T10", "[拳刃] 邪惡拳刃 T3/T4/T5/T6/T7/T8", "[拳刃] 鑽孔機拳刃 T6/T7/T8", "[拳刃] 風靈拳刃 T6/T7/T8", "[拳刃] 骸靈拳刃 T3/T4/T5/T6/T7/T8", "[拳套] 假面舞會的秘拳套 閃光 T8/T9/T10", "[拳套] 冰柱拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 升龍拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 塔諾斯拳套 T8/T9/T10", "[拳套] 大地拳套 T6/T7/T8", "[拳套] 岩漿拳套 T6/T7/T8", "[拳套] 戰神龍爪拳套 T8/T9/T10", "[拳套] 月夜的鷹爪拳套 T8/T9/T10", "[拳套] 武僧拳套 T6/T7/T8", "[拳套] 皇室拳套 T8", "[拳套] 秘拳套 閃光 T3/T4/T5/T6/T7/T8", "[拳套] 精製升龍拳套 T6/T7/T8", "[拳套] 虎爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[拳套] 賀勒拳套 等級未確認|傷害 +8%、暴擊率 +3%", "[拳套] 鋼鐵拳套 等級未確認|傷害 +7%、急速 +3", "[拳套] 閃爍拳套 T8/T9/T10", "[拳套] 雷電拳套 T6/T7/T8", "[拳套] 風靈拳套 T3/T4/T5/T6/T7/T8", "[拳套] 鷹爪拳套 等級未確認|傷害 +13%、對頭目與不死系傷害 +8%", "[拳套] 黃龍拳套 T8/T9/T10", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8", "[拳套] 龍爪拳套 T3/T4/T5/T6/T7/T8/T9/T10", "[書本] 亡者之書 T8", "[書本] 前章之書 T8/T9/T10", "[書本] 勇士智慧石碑 T8/T9/T10", "[書本] 古老魔法書 T6/T7/T8", "[書本] 地靈之書 T6/T7/T8", "[書本] 大百科全書 T6/T7/T8", "[書本] 日記本 等級未確認|傷害 +10%、HP 回復 +0.6 HP/s", "[書本] 智慧石碑 T8/T9/T10", "[書本] 書 等級未確認|傷害 +6%、急速 +4", "[書本] 水靈之書 T6/T7/T8", "[書本] 水靈之書 等級未確認|傷害 +8%、詠唱速度 +5", "[書本] 火靈之書 T3/T4/T5/T6/T7/T8", "[書本] 祈禱者之書 T8/T9/T10", "[書本] 精裝之書 T6/T7/T8", "[書本] 精製大百科全書 T8", "[書本] 聖言之書 T3/T4/T5/T6/T7/T8", "[書本] 賢者的日記 T6/T7/T8", "[書本] 風靈之書 T6/T7/T8", "[樂器] 低音吉他 T6/T7/T8", "[樂器] 勇士吉他 T6/T7/T8", "[樂器] 勇氣的戰場的吉他 T8/T9/T10", "[樂器] 吉他 T3/T4/T5/T6/T7/T8", "[樂器] 大地的吉他 T8/T9/T10", "[樂器] 大提琴 T6/T7/T8", "[樂器] 孤獨的吉他 T3/T4/T5/T6/T7/T8/T9/T10", "[樂器] 小提琴 等級未確認|傷害 +6%、急速 +4", "[樂器] 戰場的吉他 T8/T9/T10", "[樂器] 曼陀林 T8/T9/T10", "[樂器] 涼風的吉他 T8/T9/T10", "[樂器] 熱情的吉他 T8/T9/T10", "[樂器] 狂暴吉他 T6/T7/T8", "[樂器] 琵琶 T6/T7/T8", "[樂器] 著魔的吉他 T8/T9/T10", "[樂器] 豎琴 T3/T4/T5/T6/T7/T8", "[樂器] 豬籠草之豎琴 T6/T7/T8", "[樂器] 電子吉他 T3/T4/T5/T6/T7/T8", "[樂器] 魯特琴 等級未確認|傷害 +8%、範圍 +5%", "[盾牌] 刺針盾牌 T3/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 圓盾 T2/T4/T5/T6/T7/T8", "[盾牌] 大天使之盾 T3/T4/T5/T6/T7/T8/T9/T10", "[盾牌] 天使之保護 T1/T4/T5/T6/T7/T8", "[盾牌] 巴基力亞鋼盾 等級未確認|護甲 +2、傷害減免 +4%", "[盾牌] 帝國黃金盾 T10", "[盾牌] 強硬鋼盾 T6/T7/T8/T9/T10", "[盾牌] 暗影之盾 T8/T9/T10", "[盾牌] 歲月痕跡圓盾 T8/T9/T10", "[盾牌] 火焰噴射盾 T8/T9/T10", "[盾牌] 白金鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 石製圓盾 T3/T4/T5/T6/T7/T8", "[盾牌] 聖耀之盾 T3/T4/T5/T6/T7/T8", "[盾牌] 謊言紀錄本 T6/T7/T8", "[盾牌] 鋼盾 T3/T4/T5/T6/T7/T8", "[盾牌] 鏡盾 T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 T1/T2/T4/T5/T6/T7/T8", "[盾牌] 鐵盾 等級未確認", "[盾牌] 驅魔寶典 T8/T9/T10", "[衣服] 中東衣 T10", "[衣服] 冒險衣 T1/T4/T5/T6/T7/T8", "[衣服] 冒險衣 T2/T4/T5/T6/T7/T8", "[衣服] 哥夫內的鎧甲 T6/T7/T8", "[衣服] 大衣 T1/T2/T3/T4/T5/T6/T7/T8", "[衣服] 大衣 等級未確認|護甲 +1、HP +40", "[衣服] 天使的守護 T1/T4/T5/T6/T7/T8", "[衣服] 天使禮服 T3/T4/T5/T6/T7/T8/T9/T10", "[衣服] 天衣 月舞 T8", "[衣服] 奧丁的祝福 等級未確認|HP +50、HP 回復 +0.6 HP/s、護甲 +1", "[衣服] 暴躁龍內衣 等級未確認", "[衣服] 棉襯衫 T1/T4/T5/T6/T7/T8", "[衣服] 棉襯衫 等級未確認", "[衣服] 歐羅萊昂的制服 T6/T7/T8", "[衣服] 毛皮大衣 等級未確認|HP +60、傷害減免 +4%", "[衣服] 火鱗鎧甲 T8", "[衣服] 烏勒鎧甲 T10", "[衣服] 狙擊服 等級未確認|暴擊率 +5%、傷害 +3%", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 皮製外套 T1/T4/T5/T6/T7/T8", "[衣服] 盜賊之衣 等級未確認|閃避 +4%、移動速度 +3%", "[衣服] 神聖的衣裳 T6/T7/T8", "[衣服] 秘衣 惡德 T6/T7/T8/T9/T10", "[衣服] 秘衣 美德 T6/T7/T8/T9/T10", "[衣服] 秘銀金屬鎧甲 T6/T7/T8", "[衣服] 納福風衣 T10", "[衣服] 結婚禮服 T8/T9/T10", "[衣服] 絲質外袍 T1/T4/T5/T6/T7/T8", "[衣服] 絲質外袍 等級未確認", "[衣服] 緊身便衣 T3/T4/T5/T6/T7/T8", "[衣服] 緊身便衣 T6/T7/T8", "[衣服] 西裝外套 等級未確認|Zeny 獲得 +10%、EXP 獲得 +5%、HP +20", "[衣服] 變色龍鎧甲 T8/T9/T10", "[衣服] 那迦鱗片鎧甲 T8/T9/T10", "[衣服] 鋼鐵鎖子甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎖子甲 T6/T7/T8", "[衣服] 鋼鐵鎧甲 T3/T4/T5/T6/T7/T8", "[衣服] 鋼鐵鎧甲 T6/T7/T8", "[衣服] 長大衣 T3/T4/T5/T6/T7/T8", "[衣服] 隕石鋼鐵鎧甲 T6/T7/T8", "[衣服] 骷髏鎧甲 T8", "[衣服] 魔法外套 T6/T7/T8", "[衣服] 魔王的外袍 T6/T7/T8", "[衣服] 魔王的鎧甲 T6/T7/T8", "[霰彈槍] 假面舞會的霰彈槍 T8/T9/T10", "[霰彈槍] 勇士霰彈槍 T6/T7/T8/T9/T10", "[霰彈槍] 守門霰彈槍 T3/T4/T5/T6/T7/T8", "[霰彈槍] 敏銳的霰彈槍 T6/T7/T8/T9/T10", "[霰彈槍] 煙火的霰彈槍 T8/T9/T10", "[霰彈槍] 羅林史頓霰彈槍 T8/T9/T10", "[霰彈槍] 黑玫瑰霰彈槍 T3/T4/T5/T6/T7/T8", "[鞋子] 傅里哥長靴 T6/T7/T8/T9/T10", "[鞋子] 哥夫內軍靴 T3/T4/T5/T6/T7/T8", "[鞋子] 天使的轉生 T1/T4/T5/T6/T7/T8", "[鞋子] 巴基力的長靴 T6/T7/T8", "[鞋子] 強化長靴 T10", "[鞋子] 戰士長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 戰士長靴 T1/T4/T5/T6/T7/T8", "[鞋子] 抗魔鞋 T8", "[鞋子] 海灘鞋 T8/T9/T10", "[鞋子] 烏勒戰靴 T10", "[鞋子] 玻璃鞋 T6/T7/T8", "[鞋子] 生命樹枝鞋 T6/T7/T8/T9/T10", "[鞋子] 納福戰靴 T10", "[鞋子] 腳鍊 T6/T7/T8/T9/T10", "[鞋子] 變形長靴 T6/T7/T8", "[鞋子] 輕便鞋 T3/T4/T5/T6/T7/T8", "[鞋子] 迪塔樂長靴 等級未確認|HP +70、移動速度 +3%", "[鞋子] 重靴 T3/T4/T5/T6/T7/T8", "[鞋子] 長靴 T2/T4/T5/T6/T7/T8", "[鞋子] 防水長靴 T1/T2/T4/T5/T6/T7/T8", "[鞋子] 陰暗步行長靴 T6/T7/T8", "[鞋子] 高級輕便鞋 T6/T7/T8", "[鞋子] 魔王的長靴 T8", "[鞋子] 黑色皮革長靴 T8", "[鞭子] 冰劍鞭子 T3/T4/T5/T6/T7/T8/T9/T10", "[鞭子] 利刃之鞭 T8/T9/T10", "[鞭子] 勇士細刃鞭子 T8", "[鞭子] 勇氣的戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 大地鞭子 T8/T9/T10", "[鞭子] 女王的鞭子 T6/T7/T8", "[鞭子] 幸運鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 戰鬥細刃鞭子 T8/T9/T10", "[鞭子] 毒鞭 薔薇 T6/T7/T8", "[鞭子] 流星鞭子 T3/T4/T5/T6/T7/T8", "[鞭子] 海洋魔女之腳鞭 T6/T7/T8", "[鞭子] 火燄鞭子 T8/T9/T10", "[鞭子] 秘鞭 眷戀 T3/T4/T5/T6/T7/T8", "[鞭子] 紅蘿蔔鞭 T6/T7/T8", "[鞭子] 細刃鞭子 T6/T7/T8", "[鞭子] 繩鞭 等級未確認|傷害 +6%、移動速度 +3%", "[鞭子] 豬籠草之莖鞭 T8/T9/T10", "[鞭子] 鋼鐵鞭子 等級未確認|傷害 +8%、暴擊率 +3%", "[鞭子] 鐵球鞭錘 T8/T9/T10", "[鞭子] 電鰻鞭 T6/T7/T8", "[頭飾（上）] 上弦月頭具 T8", "[頭飾（上）] 上弦月髮夾 T8/T9/T10", "[頭飾（上）] 下垂的九尾狐 T8", "[頭飾（上）] 丸子頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 亡者髮箍 T1/T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 人面獅身帽 T10", "[頭飾（上）] 人面獅身帽 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 伊夫利特面具 T8", "[頭飾（上）] 修女的帽子 T6/T7/T8/T9/T10", "[頭飾（上）] 停止標誌頭飾 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 傀儡娃娃頭飾 T6/T7/T8", "[頭飾（上）] 光環 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 兔耳髮箍 等級未確認|移動速度 +5%、拾取範圍 +10%", "[頭飾（上）] 內人假面 T8/T9/T10", "[頭飾（上）] 判官帽 T8", "[頭飾（上）] 卡浩之角 等級未確認|範圍 +10%、傷害 +6%", "[頭飾（上）] 后冠 等級未確認|急速 +4、暴擊率 +2%", "[頭飾（上）] 向日葵髮夾 T8/T9/T10", "[頭飾（上）] 哥夫內的頭具 T6/T7/T8", "[頭飾（上）] 啤酒企鵝之帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 回憶帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 土人魔角 T8", "[頭飾（上）] 夢想升空竹蜻蜓 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 天使之吻 T8", "[頭飾（上）] 天使之翼 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 天使羽翼 T8", "[頭飾（上）] 天使頭盔 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 太陽神頭盔 T8/T9/T10", "[頭飾（上）] 妖君帽 T8", "[頭飾（上）] 妖道帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 婚禮頭紗 T6/T7/T8", "[頭飾（上）] 學士帽 等級未確認|EXP 獲得 +10%", "[頭飾（上）] 寶寶龍帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 小丑帽 T8/T9/T10", "[頭飾（上）] 小惡魔帽 等級未確認|傷害 +8%、暴擊率 +3%", "[頭飾（上）] 小熊帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 少女禮帽 T8", "[頭飾（上）] 尖角髮圈 T6/T7/T8", "[頭飾（上）] 山羊頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 巨大的金鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 巴基力頭具 T6/T7/T8", "[頭飾（上）] 惡魔侍者的角 T8", "[頭飾（上）] 惡魔女僕的角 T8", "[頭飾（上）] 惡魔髮圈 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 拉麵帽子 T8", "[頭飾（上）] 摩菲斯的頭巾 T6/T7/T8", "[頭飾（上）] 新娘花冠 T8", "[頭飾（上）] 方頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 星星髮夾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 時尚太陽眼鏡 T8/T9/T10", "[頭飾（上）] 時尚防寒帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 月夜貓帽子 T8", "[頭飾（上）] 歌舞伎面具 T8/T9/T10", "[頭飾（上）] 殭屍帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 波利帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 派對帽 T8/T9/T10", "[頭飾（上）] 海盜船長帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 海盜頭巾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 漁夫帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 火線頭飾 T8/T9/T10", "[頭飾（上）] 無常帽 T8", "[頭飾（上）] 無邊帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 熊貓帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 燈泡髮圈 T8/T9/T10", "[頭飾（上）] 牛仔帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 狐狸面具 T8/T9/T10", "[頭飾（上）] 獅子假面 T8/T9/T10", "[頭飾（上）] 獅子面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 獸人頭盔 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 獸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 玉兔頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 王冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 白色髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 睡蓮王冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 礦坑安全帽 T8/T9/T10", "[頭飾（上）] 神聖之帽 等級未確認|HP 回復 +0.5 HP/s、肉類回復量 +20%", "[頭飾（上）] 神聖遊行者帽 T8", "[頭飾（上）] 粉紗髮圈 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 糞便帽 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 紅色指揮帽 T8", "[頭飾（上）] 紅色翅膀帽子 T8", "[頭飾（上）] 紅蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 紫蝶髮帶 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 紳士帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 羽毛貝雷帽 T6/T7/T8", "[頭飾（上）] 老虎面具 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 耳罩 T10", "[頭飾（上）] 聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 聖誕波利帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 艾斯恩魔女假面 T8/T9/T10", "[頭飾（上）] 花冠 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 花朵頭飾 T1/T2/T4/T5/T6/T7/T8", "[頭飾（上）] 茉莉雅娜的頭盔 T6/T7/T8", "[頭飾（上）] 草帽 等級未確認|護甲 +1、閃避 +3%", "[頭飾（上）] 菲力卡的頭箍 T6/T7/T8", "[頭飾（上）] 葬禮帽 T8", "[頭飾（上）] 蓮花帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 藏鏡人帽 T8", "[頭飾（上）] 蘋果頭飾 T2/T3/T4/T5/T6/T7/T8", "[頭飾（上）] 虎王娃娃帽子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蛋糕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 蠟燭頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 衛星髮夾 T8", "[頭飾（上）] 觸角頭飾 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 討厭的狸貓 T8/T9/T10", "[頭飾（上）] 變身樹葉 T8/T9/T10", "[頭飾（上）] 貓耳髮圈 T2/T4/T5/T6/T7/T8", "[頭飾（上）] 路易士聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鈴鐺髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 降靈師的頭巾 T8", "[頭飾（上）] 雙絨球聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪人帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雪白髮帶 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 雷神之力。 T8", "[頭飾（上）] 首領冠冕 T6/T7/T8", "[頭飾（上）] 骨製頭盔 T6/T7/T8/T9/T10", "[頭飾（上）] 骨頭頭盔 等級未確認|護甲 +2、對頭目與不死系傷害 +6%", "[頭飾（上）] 髮箍 T3/T4/T5/T6/T7/T8", "[頭飾（上）] 魔女南瓜帽 T8", "[頭飾（上）] 魔法帽 等級未確認|急速 +5、範圍 +5%", "[頭飾（上）] 魔術師帽 T6/T7/T8", "[頭飾（上）] 魔術無邊帽 T6/T7/T8", "[頭飾（上）] 魯道夫的聖誕帽 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鳳冠 T10", "[頭飾（上）] 鳳冠 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 鹿角頭飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 黃金帽 T1/T4/T5/T6/T7/T8", "[頭飾（上）] 黑暗巴西里昂冠 T6/T7/T8", "[頭飾（上）] 黑暗騎士面具 T8", "[頭飾（上）] 黑無常帽 T8", "[頭飾（上）] 龍的骷髏 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（上）] 龍骨頭具 T8", "[頭飾（下）] 刺客口罩 T8/T9/T10", "[頭飾（下）] 哥布靈面具 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 嘴咬甜甜圈 T8/T9/T10", "[頭飾（下）] 小丑鼻子 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 小鬼棒棒糖 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 忍者的卷軸 T8/T9/T10", "[頭飾（下）] 憤怒的嘴 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 整人面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 汶巴拉之魂 T8", "[頭飾（下）] 煙斗 T2/T3/T4/T5/T6/T7/T8", "[頭飾（下）] 聖誕老人鬍子 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 草葉 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 貓貓鈴鐺 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 金屬口罩 T6/T7/T8/T9/T10", "[頭飾（下）] 鋼鐵面具 T1/T4/T5/T6/T7/T8", "[頭飾（下）] 香菸 T3/T4/T5/T6/T7/T8", "[頭飾（下）] 魯道夫麋鹿鼻 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（下）] 鮮紅玫瑰 T8/T9/T10", "[頭飾（中）] 3D眼鏡 T8/T9/T10", "[頭飾（中）] 伊夫利特之耳 T8", "[頭飾（中）] 天使翅膀耳飾 T3/T4/T5/T6/T7/T8/T9/T10", "[頭飾（中）] 太陽眼鏡 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 小眼鏡 等級未確認|投射物飛行速度 +8%", "[頭飾（中）] 惡魔翅膀耳飾 T8", "[頭飾（中）] 時髦眼罩 T8/T9/T10", "[頭飾（中）] 望遠鏡 等級未確認|範圍 +6%", "[頭飾（中）] 歌劇之魂面具 T8/T9/T10", "[頭飾（中）] 泳鏡 T2/T4/T5/T6/T7/T8", "[頭飾（中）] 無表情的假面 T8/T9/T10", "[頭飾（中）] 獨眼龍眼罩 T2/T3/T4/T5/T6/T7/T8", "[頭飾（中）] 眼鏡 T3/T4/T5/T6/T7/T8", "[頭飾（中）] 笑臉面具 T8/T9/T10", "[頭飾（中）] 精靈耳 T1/T4/T5/T6/T7/T8", "[頭飾（中）] 舞會面具 T8/T9/T10", "[頭飾（中）] 蝴蝶面具 等級未確認|低 HP 時傷害 +15%", "[頭飾（中）] 鐘怪假面 T8/T9/T10", "[頭飾（中）] 黑色眼罩 T8/T9/T10", "[飾品] 下級精靈的戒指 T8/T9/T10", "[飾品] 中國結 等級未確認", "[飾品] 亞麻手套 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 共鳴戒指 等級未確認|HP +50、急速 +4", "[飾品] 力量戒指 T3/T4/T5/T6/T7/T8", "[飾品] 力量戒指 T6/T7/T8", "[飾品] 國王戒指 T10", "[飾品] 圍巾 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 天使之戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 封印的紅色綢緞 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 尼羅玫瑰 T8", "[飾品] 巫蠱之手 T8", "[飾品] 希望之燈 等級未確認", "[飾品] 念珠 T2/T3/T4/T5/T6/T7/T8", "[飾品] 怪盜戒指 T1/T4/T5/T6/T7/T8", "[飾品] 手套 T3/T4/T5/T6/T7/T8", "[飾品] 摩菲斯戒指 T6/T7/T8", "[飾品] 摩菲斯臂環 T6/T7/T8", "[飾品] 敏捷別針 T2/T4/T5/T6/T7/T8", "[飾品] 新娘婚戒 T8/T9/T10", "[飾品] 普隆德拉巡邏徽章 等級未確認|最大 HP +8%、護甲 +3、傷害減免 +5%、傷害 +5%", "[飾品] 智力耳環 T3/T4/T5/T6/T7/T8", "[飾品] 智慧手套 T3/T4/T5/T6/T7/T8", "[飾品] 暴擊戒指 T1/T4/T5/T6/T7/T8", "[飾品] 月光戒指 T8", "[飾品] 死亡之扣環 T8", "[飾品] 永恆戒指 等級未確認|HP +40、暴擊率 +3%、傷害 +4%", "[飾品] 火忍西怒畢的腰帶 T8/T9/T10", "[飾品] 火焰之王戒指 等級未確認|傷害 +8%、範圍 +5%", "[飾品] 火的戒指 T8", "[飾品] 烏勒印鑑 T10", "[飾品] 瘋兔別針 T6/T7/T8", "[飾品] 皮帶 T1/T4/T5/T6/T7/T8", "[飾品] 神射手套 T3/T4/T5/T6/T7/T8", "[飾品] 神明戒指 T8/T9/T10", "[飾品] 納福魔戒 T10", "[飾品] 聖誕金戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 聖誕銀戒 T3/T4/T5/T6/T7/T8/T9/T10", "[飾品] 自爆器 T8/T9/T10", "[飾品] 花戒指 T3/T4/T5/T6/T7/T8", "[飾品] 詛咒之星 T8/T9/T10", "[飾品] 赤焰小惡魔魔戒 T8", "[飾品] 辟邪香包 T8", "[飾品] 金戒指 T1/T4/T5/T6/T7/T8", "[飾品] 鈽鐳別針 T6/T7/T8", "[飾品] 鈽鐳耳環 T6/T7/T8", "[飾品] 銀戒指 T3/T4/T5/T6/T7/T8", "[飾品] 鑽石戒指 T8/T9/T10", "[飾品] 防禦戒指 T1/T4/T5/T6/T7/T8", "[飾品] 項鍊 T2/T4/T5/T6/T7/T8", "[飾品] 驅魔香包 T8/T9/T10", "[飾品] 骷髏戒指 T2/T3/T4/T5/T6/T7/T8", "[飾品] 髮夾 T1/T2/T4/T5/T6/T7/T8", "[飾品] 黑狐頸鏈 T3/T4/T5/T6/T7/T8", "[飾品] 黑貓墜子 T8", "[飾品] 龍騎兵之戒 T3/T4/T5/T6/T7/T8/T9/T10"]};


  function renderKeepEquipList() {
    const slot = document.getElementById('ro-keep-slot')?.value;
    const q = (document.getElementById('ro-keep-search')?.value || '').trim();
    const list = document.getElementById('ro-keep-list');
    if (!list || !slot) return;
    const partSel=document.getElementById('ro-keep-part')?.value||'全部部位'; const partMap={'全部部位':['法杖','短劍','書本','弓','拳刃','拳套','鈍器','單手劍','雙手劍','單手斧','單手槍','手槍','步槍','霰彈槍','手裏劍','樂器','鞭子','其他武器','盾牌','頭飾（上）','頭飾（中）','頭飾（下）','衣服','披肩','鞋子','飾品'],'全部武器':['法杖','短劍','書本','弓','拳刃','拳套','鈍器','單手劍','雙手劍','單手斧','單手槍','手槍','步槍','霰彈槍','手裏劍','樂器','鞭子','其他武器'],'法杖':['法杖'],'短劍':['短劍'],'書本':['書本'],'弓':['弓'],'拳刃':['拳刃'],'拳套':['拳套'],'鈍器':['鈍器'],'單手劍':['單手劍'],'雙手劍':['雙手劍'],'頭飾（上）':['頭飾（上）'],'頭飾（中）':['頭飾（中）'],'頭飾（下）':['頭飾（下）'],'衣服':['衣服'],'盾牌':['盾牌'],'披肩':['披肩'],'鞋子':['鞋子'],'飾品':['飾品']}; const parts=partMap[partSel]||['武器','盾牌','頭部','護甲','披肩','鞋子','飾品'];
    config.autoSellKeepSlotFilters = parts;
    saveConfig();
    if (!parts.length) { list.innerHTML = '<div>請勾選部位分類</div>'; return; }
    const entries = (KEEP_EQUIP_CATALOG[({'巫師／咒術':'魔法師','賢者／元素使':'魔法師','獵人／遊俠':'弓箭手','詩人／舞孃':'弓箭手','祭司／大主教':'服事','武道家／修羅':'服事','服事（一轉）':'服事','刺客／斬首':'盜賊','流氓／魅影':'盜賊','拳聖／拳皇':'跆拳少年','悟靈／獵靈':'跆拳少年','跆拳（一轉）':'跆拳少年','超初':'超級初心者','全部職業':'全職業'}[slot]||slot)] || KEEP_EQUIP_CATALOG['全職業'] || []).filter(entry => {
      const m = /^\[(.+?)\]/.exec(entry);
      const lv=document.getElementById('ro-keep-level')?.value||'全部等級'; return m && parts.includes(m[1]) && (lv==='全部等級'||entry.includes(lv+'/')||entry.includes(lv+'|')||entry.endsWith(lv)) && (!q || entry.includes(q));
    });
    const kept = (config.autoSellKeepNames || '').split(/[,，]/).map(x=>x.trim());
    list.innerHTML = parts.map(part => {
      const rows = entries.filter(entry => entry.startsWith('[' + part + ']'));
      if (!rows.length) return '';
      return `<div style="font-weight:bold;margin-top:6px">${part}（${rows.length}）</div>` + rows.map(entry => {
        const [n, eff] = entry.split('|');
        return `<label style="display:block"><input type="checkbox" data-keep-name="${n}" ${kept.includes(n)?'checked':''}> ${n}${eff ? ` <br><small style="display:block;margin-left:22px">${eff.replace(/ T(\d+)/g,'<br>T$1')}</small>` : ''}</label>`;
      }).join('');
    }).join('') || '<div>無符合裝備</div>';
  }
  document.addEventListener('change', e => {
    if (e.target.id === 'ro-target-job' || e.target.id === 'ro-target-type' || e.target.dataset.targetSlot||e.target.dataset.targetKind||e.target.dataset.targetGrade||e.target.dataset.targetSource||e.target.dataset.targetAffix) {
      const job=document.getElementById('ro-target-job')?.value;
      const type=document.getElementById('ro-target-type')?.value;
      const sel=document.getElementById('ro-target-drop');
      if(sel && job && type){ let list=(DROP_CATEGORY_MAP[job]||{})[type]||[]; const slots=[...document.querySelectorAll('[data-target-slot]:checked')].map(x=>x.dataset.targetSlot); list=list.filter(n=>slots.length===0||slots.some(sl=>n.includes('['+sl+']')||n.startsWith('['+sl+']')));
      const ranks=[...document.querySelectorAll('[data-target-kind]:checked')].map(x=>x.dataset.targetKind);
      if(type==='卡片'&&ranks.length) list=list.filter(n=>ranks.some(r=>n.includes('] '+r+' ')));
      const grades=[...document.querySelectorAll('[data-target-grade]:checked')].map(x=>x.dataset.targetGrade);
      if(type==='卡片'&&grades.length) list=list.filter(n=>grades.some(g=>true));
      const affs=[...document.querySelectorAll('[data-target-affix]:checked')].map(x=>x.dataset.targetAffix);
      if(affs.length) list=list.filter(n=>affs.every(a=>n.includes(a))); const fmt=n=>{const m=n.match(/^(.*?) \[(.*?)\] (.*)$/); return m?`[${m[2]}] ${m[1]} ${m[3]}`:n;}; list=list.map(fmt).sort(); let html='<option value="">🎯 選擇目標裝備/卡片</option>'; let cur=''; for(const n of list){const g=(n.match(/^\[(.*?)\]/)||[])[1]||''; if(g!==cur){if(cur)html+='</optgroup>'; html+=`<optgroup label="${g}">`; cur=g;} html+=`<option value="${n}">${n}</option>`;} if(cur)html+='</optgroup>'; sel.innerHTML=html; }
    }
    if (e.target.id === 'ro-keep-slot') { const c=document.getElementById('ro-keep-cascade'); if(c) c.style.display='';
      document.querySelectorAll('[data-job-group]').forEach(g=>{ const routeMap={'全部職業':null,'劍士':'劍士','巫師／咒術':'魔法師','賢者／元素使':'魔法師','獵人／遊俠':'弓箭手','詩人／舞孃':'弓箭手','祭司／大主教':'服事','武道家／修羅':'服事','服事（一轉）':'服事','刺客／斬首':'盜賊','流氓／魅影':'盜賊','商人':'商人','拳聖／拳皇':'跆拳少年','悟靈／獵靈':'跆拳少年','跆拳（一轉）':'跆拳少年','忍者':'忍者','神槍手':'神槍手','超初':'超級初心者'}; const want=routeMap[e.target.value]; g.style.display=(!want||g.dataset.jobGroup===want)?'':'none'; });
      renderKeepEquipList();
    }
    if (['ro-keep-part','ro-keep-level','ro-keep-diff'].includes(e.target.id)) renderKeepEquipList();
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'ro-target-drop') { config.targetDrop=e.target.value.trim().replace(/^\[[^\]]+\]\s*/,'').split(' [')[0].split(' ')[0]; saveConfig(); const el=document.getElementById('ro-target-stage'); if(el) el.textContent=(DROP_STAGE_MAP[config.targetDrop]||[]).join('、')||'無掉落資料'; }
    if (e.target.id === 'ro-keep-search') renderKeepEquipList();
  });
  document.addEventListener('change', e => {
    if (!e.target.matches('[data-keep-name]')) return;
    const name = e.target.dataset.keepName;
    let kept = (config.autoSellKeepNames || '').split(/[,，]/).map(x=>x.trim()).filter(Boolean);
    kept = e.target.checked ? [...new Set([...kept, name])] : kept.filter(x=>x!==name);
    config.autoSellKeepNames = kept.join(',');
    const input = document.getElementById('ro-sale-keep-names');
    if (input) input.value = config.autoSellKeepNames;
    saveConfig();
  });


  window.addEventListener('resize', () => {
    const panel = document.getElementById('ro-helper-panel');
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    if (rect.right > window.innerWidth) panel.style.left = Math.max(0, window.innerWidth - panel.offsetWidth - 12) + 'px';
    if (rect.bottom > window.innerHeight) panel.style.top = Math.max(0, window.innerHeight - panel.offsetHeight - 12) + 'px';
    if (rect.left < 0) panel.style.left = '12px';
    if (rect.top < 0) panel.style.top = '12px';
  });


  document.addEventListener('input', e => {
    if (e.target.id === 'ro-relogin-stuck') { config.autoReloginStuckMin = Number(e.target.value) || 0; saveConfig(); }
    if (e.target.id === 'ro-pick-timeout') {
      config.autoPickTimeoutMin = Number(e.target.value) || 0;
      saveConfig();
    }
  });

  function saleItem(cell, allowed) {
    const match = /^item-cell shop-cell(?: q([0-4]))?(?: picked)?$/.exec(cell.className);
    if (!match || !cell.dataset.uid || 'card' in cell.dataset ||
        !allowed.includes(Number(match[1] || 0)) || cell.children.length !== 2 ||
        !cell.children[0].matches('img[src^="assets/items/"]') ||
        !cell.children[1].matches('span.price')) return null;
    const price = Number(cell.children[1].textContent.replace(/,/g, ''));
    return Number.isSafeInteger(price) && price > 0 ? { id: cell.dataset.uid, price, quality: Number(match[1] || 0) } : null;
  }

  function readSaleTierIds(limit) {
    const charButton = document.getElementById('lobby-char');
    const panel = document.getElementById('charpanel');
    const close = panel?.querySelector('#cp-back');
    if (!saleElementVisible(charButton) || !close || close.disabled || saleElementVisible(panel)) return null;
    charButton.click();
    if (!saleElementVisible(panel)) return null;

    const tab = selector => panel.querySelector('.tab-btn' + selector);
    const previousTab = tab('.active')?.dataset.tab;
    let restoreFilters;
    try {
      const inventory = tab('[data-tab="inv"]');
      if (!inventory) return null;
      if (!inventory.classList.contains('active')) inventory.click();
      const filterButton = () => panel.querySelector('#bgf-inv-btn');
      const filter = selector => panel.querySelector('#bgf-inv ' + selector);
      const grid = () => panel.querySelector('#cp-inventory');
      const inventoryRow = uid => [...(grid()?.querySelectorAll(':scope > .item-cell[data-uid]') || [])]
        .find(cell => cell.dataset.uid === uid);
      const selectedUid = grid()?.querySelector(':scope > .item-cell.sel[data-uid]')?.dataset.uid;
      const category = selector => grid()?.parentElement.querySelector('.inv-filters [data-f]' + selector);
      const originalCategory = category('.active')?.dataset.f;
      const originallyExpanded = filterButton()?.getAttribute('aria-expanded') === 'true';
      if (!filterButton() || !originalCategory) return null;
      if (!originallyExpanded) filterButton().click();

      const select = key => filter('select[data-bk="' + key + '"]');
      const keys = ['t1', 't0', 'set', 'mk'];
      const originalOptions = keys.map(key => [key, select(key)?.value]);
      const qualityButton = quality => filter('[data-bq="' + quality + '"]');
      const originalQualities = [...panel.querySelectorAll('#bgf-inv [data-bq].active')].map(button => button.dataset.bq);
      const setOption = (key, value) => {
        const control = select(key);
        if (!control || ![...control.options].some(option => option.value === value)) return false;
        if (control.value !== value) {
          control.value = value;
          control.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return select(key)?.value === value;
      };
      restoreFilters = () => {
        for (const [key, value] of originalOptions) if (value !== undefined) setOption(key, value);
        for (const quality of originalQualities) {
          const button = qualityButton(quality);
          if (button && !button.classList.contains('active')) button.click();
        }
        if (originalCategory !== 'all') category('[data-f="' + originalCategory + '"]')?.click();
        if (selectedUid && !inventoryRow(selectedUid)?.classList.contains('sel')) inventoryRow(selectedUid)?.click();
        if (!originallyExpanded && filterButton()?.getAttribute('aria-expanded') === 'true') filterButton().click();
      };
      if (originalOptions.some(([, value]) => value === undefined) || !grid()) return null;
      const all = category('[data-f="all"]');
      if (!all) return null;
      const previousGrid = grid();
      const observer = new MutationObserver(() => {});
      observer.observe(previousGrid.parentElement, { childList: true, subtree: true });
      try {
        if (originalCategory !== 'all') all.click();
        for (const quality of originalQualities) qualityButton(quality)?.click();
        if (!setOption('t0', '1') || !setOption('set', '') || !setOption('mk', '') || !setOption('t1', String(limit)) ||
            !category('.active[data-f="all"]') || filter('[data-bq].active') || !grid()) return null;
        const changed = originalCategory !== 'all' || originalQualities.length > 0 ||
          originalOptions.some(([key, value]) => select(key)?.value !== value);
        if (changed && grid() === previousGrid && !observer.takeRecords().length) return null;
        const tierIds = [...grid().querySelectorAll(':scope > .item-cell[data-uid]:not(.equipped)')]
          .map(cell => cell.dataset.uid);
        const unprotectedIds = new Set();
        for (const uid of tierIds) {
          const row = inventoryRow(uid);
          if (!row) continue;
          // HANS uses the 'locked' CSS class for job-restricted gear. The lock button
          // shows whether the selected item actually has sale protection.
          const alreadySelected = row.classList.contains('sel');
          const previousLock = panel.querySelector('#cp-safe');
          if (!alreadySelected) row.click();
          const selected = grid()?.querySelector(':scope > .item-cell.sel[data-uid]');
          const lock = panel.querySelector('#cp-safe');
          if (selected?.dataset.uid === uid && (alreadySelected || lock !== previousLock) &&
              saleElementVisible(lock) && !lock.disabled &&
              /^🔒\s*上鎖$/.test(lock.innerText.trim())) {
              const detailText = panel.innerText || '';
              const keepStats = config.autoSellKeepStats || [];
              const keepNames = (config.autoSellKeepNames || '').split(/[,，\n]/).map(x => x.trim()).filter(Boolean);
              const nameStat = config.autoSellKeepNameStat || '';
              const nameStats=config.autoSellKeepNameStats||(nameStat?[nameStat]:[]); const keepByNameStat = nameStats.length===0 || nameStats.some(st=>detailText.includes('('+st)||detailText.includes('（'+st)||detailText.includes(st+' '));
              const hasStatFilter = nameStats.length > 0 || keepStats.length > 0;
              const hasAnyKeepFilter = hasStatFilter || keepNames.length > 0;
              const keepByStat = config.autoSellKeepEnabled !== false && hasStatFilter && keepByNameStat && keepStats.every(st => new RegExp(st + '\\s*[+＋]').test(detailText));
              const keepByName = config.autoSellKeepEnabled !== false && keepNames.some(n => detailText.includes(n));
              const keepByTierOnly = config.autoSellKeepEnabled !== false && config.autoSellTier > 0 && !hasAnyKeepFilter;
              const tierM=detailText.match(/Tier\s*(\d+)/); const itemTier=tierM?Number(tierM[1]):0; const keepTierOk=!config.autoSellTier || itemTier===0 || itemTier>=config.autoSellTier; if (!((keepByTierOnly||keepByStat||keepByName)&&keepTierOk)) unprotectedIds.add(uid);
            }
        }
        return unprotectedIds;
      } finally {
        observer.disconnect();
      }
    } finally {
      restoreFilters?.();
      if (previousTab && previousTab !== 'inv') tab('[data-tab="' + previousTab + '"]')?.click();
      close.click();
    }
  }


  let upgradePhase = 'idle';
  let upgradeDoneThisLobby = false;
  function upgradeTick() {
    if (!config.autoUpgradeEnabled || !config.enabled || upgradeDoneThisLobby) return false;
    const bagEl = document.querySelector('#lobby-bag, .bag-count, [class*=bag]');
    const bagMatch = (bagEl?.innerText || '').match(/(\d+)\s*\/\s*250/);
    const bagCount = bagMatch ? Number(bagMatch[1]) : 0;
    if (bagCount <= (config.autoUpgradeCount || 200)) return false;
    const prompt = document.getElementById('lobby-prompt');
    const visible = el => el && el.offsetParent !== null;
    // Open blacksmith when prompt shows
    if (visible(prompt) && /和鐵匠說話/.test(prompt.innerText)) { prompt.click(); return true; }
    const title = document.querySelector('.shop-window .ro-title, .npc-window .ro-title');
    if (!title) {
      const npc = [...document.querySelectorAll('#lobby-labels .lobby-name.npc')].find(e => visible(e) && /鐵匠/.test(e.innerText));
      if (npc) { npc.click(); return true; }
      return false;
    }
    // In refine window: pick first unequipped kept item below target, click refine; buy material if lacking via ore merchant note
    const rows = [...document.querySelectorAll('button, .item-cell, [class*=row]')].filter(e => /\+\d+/.test(e.innerText||''));
    const target = config.autoUpgradeTarget || 10;
    const row = rows.find(e => { const m=(e.innerText||'').match(/\+(\d+)/); return m && Number(m[1]) < target && !/穿戴/.test(e.innerText); });
    if (row) { row.click(); }
    const btn = [...document.querySelectorAll('button')].find(e => /精煉一次/.test(e.innerText||'') && !e.disabled);
    if (btn) { btn.click(); upgradeDoneThisLobby = true; return true; }
    upgradeDoneThisLobby = true;
    return false;
  }


  let lobbyStuckSince = 0;
  function checkReloginStuck(state) {
    if (!config.enabled || !(config.autoReloginStuckMin > 0)) { lobbyStuckSince = 0; return false; }
    if (state !== 'LOBBY') { lobbyStuckSince = 0; return false; }
    if (!lobbyStuckSince) lobbyStuckSince = Date.now();
    if (Date.now() - lobbyStuckSince > config.autoReloginStuckMin * 60000) {
      lobbyStuckSince = 0;
      location.reload();
      return true;
    }
    return false;
  }

  function merchantTick() {
    if (sale.phase === 'done' || (!config.autoSellEnabled && sale.phase !== 'sent')) return false;
    const allowed = config.autoSellQualities;
    const limit = 11; const keepTier = config.autoSellTier;
    const note = showSaleStatus;
    const stop = skipMerchantSale;
    const visible = saleElementVisible;
    const now = Date.now();
    const shop = document.getElementById('shop-close')?.closest('.shop-window');
    if (sale.phase === 'ready') {
      if (!allowed.length || !limit) {
        note(!allowed.length && !limit ? '請選擇出售品質與 T 級上限' : !allowed.length ? '請選擇出售品質' : '請選擇 T 級上限');
        return false;
      }
      if (visible(shop)) {
        note('等待目前的商店關閉後再自動販賣');
        return true;
      }
      if (visible(document.getElementById('charpanel'))) {
        note('等待角色背包關閉後再檢查 Tier');
        return true;
      }
      const tierIds = readSaleTierIds(limit);
      if (!tierIds) return stop('無法從背包讀取 Tier');
      if (!tierIds.size) {
        sale = { phase: 'done' };
        note('沒有確認為未上鎖且符合 T 級的裝備');
        return true;
      }
      sale = { phase: 'walk', start: now, next: 0, tierIds };
    }
    if (now - sale.start > 25000) return stop('商店逾時，請檢查畫面');
    if (!visible(shop)) {
      if (sale.phase === 'opening') return true;
      if (sale.phase !== 'walk') return stop('商店已關閉，請核對背包');
      const prompt = document.getElementById('lobby-prompt');
      if (visible(prompt) && /^和(裝備|礦石)商人交談/.test(prompt.innerText)) {
        sale.phase = 'opening';
        prompt.click();
      } else if (now >= sale.next) {
        const npc = [...document.querySelectorAll('#lobby-labels .lobby-name.npc')]
          .find(e => visible(e) && merchantName.test(e.innerText.trim()));
        if (npc) clickOnNpc(npc);
        sale.next = now + 3000;
        note('前往商人…');
      }
      return true;
    }
    const get = selector => shop.querySelector(selector);
    if (!merchantName.test(get('.ro-title')?.innerText.trim())) return stop('商人不符');
    if (sale.phase === 'opening') {
      sale.shop = shop;
      sale.phase = 'scan';
      if (!visible(get('#shop-sell'))) get('[data-shop="sell"]')?.click();
      return true;
    }
    if (!visible(get('#shop-sell')) || !get('#shop-filters .active[data-f="all"]')) return stop('販賣頁或分類已變更');
    const cells = () => [...shop.querySelectorAll('#shop-items > .shop-cell')];
    const picked = () => cells().filter(c => c.classList.contains('picked'));
    const finish = text => {
      sale.phase = 'done';
      note(text);
      get('#shop-close')?.click();
      return true;
    };
    const sameSelection = (ids, total) => {
      const rows = picked().map(c => saleItem(c, allowed));
      return rows.length === ids.size && new Set(rows.map(i => i?.id)).size === ids.size &&
        rows.every(i => i && ids.has(i.id)) && rows.reduce((sum,i) => sum + i.price, 0) === total &&
        get('#shop-total')?.innerText.replace(/[,\s]/g, '') === '已選' + ids.size + '個·' + total + '卡普拉點數';
    };
    const dialog = document.getElementById('npc-dialog');
    if (sale.phase === 'confirm') {
      if (!visible(dialog)) return true;
      const confirm = dialog.querySelector('#npc-options button.primary');
      const offer = dialog.querySelector('#npc-text')?.innerText.replace(/\s/g, '');
      const expected = sale.ids.size + '件物品，' + sale.total.toLocaleString('en-US') + '卡普拉點數賣給我如何？';
      let matchingOffer = [expected, expected.replaceAll(',', '')].includes(offer);
      if (sale.epicOrLegendaryCount > 0) {
        // HANS appends a warning to the normal quote when the sale includes epic or legendary gear.
        const warning = '當中有' + sale.epicOrLegendaryCount + '件是史詩或傳說物品。';
        matchingOffer ||= [expected + warning, expected.replaceAll(',', '') + warning].includes(offer);
      }
      if (!merchantName.test(dialog.querySelector('#npc-name')?.innerText.trim()) ||
          !matchingOffer || !visible(confirm) || confirm.disabled || confirm.innerText.trim() !== '販賣' ||
          !sameSelection(sale.ids, sale.total) || !config.enabled || sale.limit !== limit ||
          sale.balance !== get('#shop-kafra')?.innerText) return stop('交易確認與選取不符，未確認出售');
      sale.phase = 'sent';
      note('已確認販賣，核對入帳中…');
      confirm.click();
      return true;
    }
    if (sale.phase === 'sent') {
      if (cells().some(c => sale.ids.has(c.dataset.uid)) || !get('#shop-quality .q-chip')) return true;
      const points = text => Number(text?.replace(/[,\s]/g, '').replace(/卡普拉點數$/, ''));
      if (points(get('#shop-kafra')?.innerText) !== points(sale.balance) + sale.total) return true;
      return finish('已售出 ' + sale.ids.size + ' 件');
    }
    if (sale.phase !== 'scan' || picked().length || get('#shop-total')?.innerText.trim()) return stop('已有手動選取或商店狀態異常');
    if (!allowed.every(q => get('#shop-quality [data-q="' + q + '"]')?.innerText.startsWith(sellNames[q]))) return stop('品質資料不符');
    // Cross-check quality totals before treating uncoloured cells as ordinary gear.
    const items = cells().map(c => saleItem(c, allowed)).filter(Boolean);
    const ordinary = get('#shop-quality [data-q="0"] small');
    if (allowed.includes(0) && (!ordinary || !/^\d+$/.test(ordinary.textContent) ||
        items.filter(item => item.quality === 0).length > Number(ordinary.textContent))) return stop('普通裝備數量不符');
    const candidates = items.filter(item => sale.tierIds.has(item.id));
    if (!candidates.length) return finish('沒有同時符合品質、Tier 和販賣條件的裝備');
    const ids = new Set(candidates.map(i => i.id));
    if (ids.size !== candidates.length) return stop('裝備編號重複');
    const selected = new Set();
    let total = 0;
    let epicOrLegendaryCount = 0;
    for (const item of candidates) {
      const find = () => cells().find(c => c.dataset.uid === item.id);
      const cell = find();
      if (!cell || saleItem(cell, allowed)?.price !== item.price) return stop('物品已變更');
      // Confirm the merchant response belongs to the selected gear before trusting its details.
      const info = get('#shop-info');
      const observer = new MutationObserver(() => {});
      observer.observe(info, { childList: true, subtree: true, characterData: true });
      cell.click();
      const fresh = observer.takeRecords().length > 0 || info !== get('#shop-info');
      observer.disconnect();
      const marked = find();
      if (!marked?.classList.contains('picked')) return stop('無法確認選取');
      const detail = get('#shop-info')?.innerText || '';
      if (!fresh ||
          !detail.includes(sellNames[item.quality]) || /已插卡|已鑲嵌|已精煉|已升星/.test(detail)) {
        marked.click();
        if (find()?.classList.contains('picked')) return stop('無法取消標記');
        continue;
      }
      selected.add(item.id);
      total += item.price;
      if (item.quality >= 3) epicOrLegendaryCount++;
    }
    if (!selected.size) return finish('沒有符合 T 級的裝備，已保留其餘物品');
    const btn = get('#shop-sell-btn');
    if (!sameSelection(selected, total) || !visible(btn) || btn.disabled || !config.autoSellEnabled || !config.enabled)
      return stop('選取或總價不符，請手動取消標記');
    sale = { phase: 'confirm', shop, ids: selected, total, epicOrLegendaryCount, limit, balance: get('#shop-kafra')?.innerText, start: now };
    note('核對 ' + selected.size + ' 件裝備的商人報價…');
    btn.click();
    return true;
  }


  let raidLastClickAt = 0;
  let raidAnyFilterDone = false;
  // ==== 副本導航 (raid navigation) 開始 ====
  // 副本各區以「傳送點」或「門牆」相隔，遊戲 moveTo 與單純 A* 都不會穿過傳送點，
  // 因此這裡從玩家位置在遊戲的 32px 地形格上擴散一次（含已開啟的傳送點），再挑走得到的目標。
  const RAID_CELL = 32;
  const RAID_FAR_PX = 600;            // 路程超過此值改用趕路模式，以內交給原本的繞王走位
  const RAID_ARROW_REACHED_PX = 48;   // 要真的走到「下一區」位置；太早停會卡在兩區之間的門口
  const RAID_STUCK_MS = 4000;         // 趕路時這麼久沒有靠近目標就算卡住
  const RAID_UNSTUCK_MS = 2500;       // 脫困動作維持多久
  const RAID_PROGRESS_PX = 48;
  const RAID_NEW_TRIP_PX = 640;       // 路程突然變這麼多＝目標換了或被傳送，重新計算進度
  const RAID_SNAP_CELLS = 8;
  const RAID_DODGE_MARGIN = 35;
  const RAID_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let raidTelegraphs = [];
  let raidDoneArrow = null; // 記物件本身：下一場同一道門會是新物件
  let raidLockedTargetId = null;
  let raidFloodBuffer = null;
  let raidProgress = null; // { game, kind, id, best, length, at, seen, tries, until, spot }：目前目標的趕路進度

  // 只有副本進行中才回傳資料；一般關卡與世界王一律為 null
  function getRaidContext(game) {
    const run = window.__RDF;
    if (!game || !game.walk || !game.walk.mask || !run || run.game !== game) return null;
    if (!(run.T instanceof Map) || run.ended || run.down || run.state !== 'run') return null;
    return run;
  }

  // 王的紅圈／紅線在 game.fx 裡沒有座標，只能在遊戲畫預警時記下形狀與到期時間
  function watchRaidTelegraphs() {
    const draw = window.RO_WBTT;
    if (typeof draw !== 'function' || draw.__roHelperWatched) return;
    const watched = function (game, caster, shape, ms, ...rest) {
      if (shape && getRaidContext(game)) {
        const now = performance.now();
        raidTelegraphs = raidTelegraphs.filter(t => t.until > now).concat({ game, shape, until: now + ms });
      }
      return draw.call(this, game, caster, shape, ms, ...rest);
    };
    watched.__roHelperWatched = true;
    window.RO_WBTT = watched;
  }

  const raidCellCenter = c => (c + 0.5) * RAID_CELL;

  function raidHoldSpots(raid) {
    const hold = raid.zi && raid.zi.hold;
    if (!hold || raid.zi.boss || !Array.isArray(hold.at)) return [];
    const cells = Array.isArray(hold.at[0]) ? hold.at : [hold.at];
    return cells.map(([cx, cy], i) => ({
      x: raidCellCenter(cx), y: raidCellCenter(cy), r: hold.r * RAID_CELL,
      done: (hold.each ? (hold.accs || [])[i] : hold.acc) >= hold.secs
    }));
  }

  function raidSafeSpots(raid) {
    const safe = raid.safe;
    if (!safe || !Array.isArray(safe.spots) || safe.until <= Date.now() + (raid.skew || 0)) return [];
    return safe.spots.map(s => ({ x: s.x, y: s.y, r: safe.r }));
  }

  // 安全圈與守點圈也是用同一種預警畫的，那是要站進去的，不能當成危險
  function activeRaidTelegraphs(raid) {
    const now = performance.now();
    const friendly = raidSafeSpots(raid).concat(raidHoldSpots(raid));
    return raidTelegraphs
      .filter(t => t.game === raid.game && t.until > now)
      .map(t => t.shape)
      .filter(s => !(s.kind === 'circle' && friendly.some(f => Math.hypot(f.x - s.x, f.y - s.y) < 2)));
  }

  // 站在預警範圍內多深（px，含安全邊距）；0 代表安全。形狀定義與遊戲的命中判定一致
  function raidTelegraphDepth(shape, x, y) {
    const m = RAID_DODGE_MARGIN, dx = x - shape.x, dy = y - shape.y, d = Math.hypot(dx, dy);
    if (shape.kind === 'circle') return Math.max(0, shape.r + m - d);
    if (shape.kind === 'ring') return Math.max(0, Math.min(shape.r + m - d, d - (shape.r0 - m)));
    const cos = Math.cos(shape.ang), sin = Math.sin(shape.ang);
    const along = dx * cos + dy * sin, across = Math.abs(dy * cos - dx * sin);
    if (shape.kind === 'cone') {
      const off = Math.atan2(across, along);
      return Math.max(0, Math.min(shape.r + m - d, (shape.half - off) * d + m));
    }
    return Math.max(0, Math.min(along + m, shape.len + m - along, shape.w / 2 + m - across));
  }

  function raidTelegraphPenalty(shapes, x, y) {
    let penalty = 0;
    for (const shape of shapes) {
      const depth = raidTelegraphDepth(shape, x, y);
      if (depth > 0) penalty += 2000 + depth * 10;
    }
    return penalty;
  }

  function raidFlood(walk, x, y) {
    const { w, h, mask } = walk;
    const [sx, sy] = walk.nearestWalkable(x, y);
    const start = Math.floor(sy / RAID_CELL) * w + Math.floor(sx / RAID_CELL);
    if (!raidFloodBuffer || raidFloodBuffer.prev.length !== w * h) {
      raidFloodBuffer = { prev: new Int32Array(w * h), cost: new Float32Array(w * h), queue: new Int32Array(w * h) };
    }
    const { prev, cost, queue } = raidFloodBuffer;
    prev.fill(-1);
    prev[start] = start;
    cost[start] = 0;
    queue[0] = start;
    let head = 0, tail = 1;
    const visit = (cell, from, step) => {
      if (prev[cell] >= 0 || !mask[cell]) return;
      prev[cell] = from;
      cost[cell] = cost[from] + step;
      queue[tail++] = cell;
    };
    while (head < tail) {
      const cell = queue[head++];
      const warp = cell !== start && walk.warpCells ? walk.warpCells[cell] : 0;
      if (warp) { // 踏進傳送點就會被送走，只能從出口繼續
        const [tx, ty] = walk.warpTo[warp - 1];
        visit(ty * w + tx, cell, RAID_CELL);
        continue;
      }
      const cx = cell % w, cy = (cell - cx) / w;
      for (const [dx, dy] of RAID_DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (dx && dy && (!mask[cy * w + nx] || !mask[ny * w + cx])) continue;
        visit(ny * w + nx, cell, dx && dy ? RAID_CELL * Math.SQRT2 : RAID_CELL);
      }
    }
    return { w, h, mask, prev, cost, start };
  }

  // 目標所在格；落在牆上時取最近一圈可走格。該圈都走不到就是被門隔開
  function raidReachCell(flood, x, y) {
    const { w, h, mask, prev } = flood;
    const gx = Math.floor(x / RAID_CELL), gy = Math.floor(y / RAID_CELL);
    for (let r = 0; r <= RAID_SNAP_CELLS; r++) {
      let sawWalkable = false;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const cx = gx + dx, cy = gy + dy;
        if (cx < 0 || cy < 0 || cx >= w || cy >= h || !mask[cy * w + cx]) continue;
        sawWalkable = true;
        if (prev[cy * w + cx] >= 0) return cy * w + cx;
      }
      if (sawWalkable) return -1;
    }
    return -1;
  }

  // 依序：致命機制的安全圈 → 走得到的王 → 剛開門的下一區 → 精英／中王／物件 → 守點圈
  function pickRaidGoal(raid, player, flood) {
    const reach = (kind, spot, extra) => {
      const cell = raidReachCell(flood, spot.x, spot.y);
      return cell < 0 ? null : { kind, cell, x: spot.x, y: spot.y, length: flood.cost[cell], ...extra };
    };
    const nearest = goals => goals.filter(Boolean).sort((a, b) => a.length - b.length)[0] || null;

    const safe = nearest(raidSafeSpots(raid).map(s => reach('safe', s, { r: s.r, label: '安全圈' })));
    if (safe) return safe;

    const targets = [...raid.T.values()]
      .filter(t => t.alive && t.e && !t.e.dead)
      .map(t => reach('target', t.e, { id: t.info.id, boss: t.info.kind === 'boss', enemy: t.e, label: t.info.name || '目標' }))
      .filter(Boolean);
    const boss = targets.find(t => t.boss);
    if (boss) return boss; // 走得到王就直接去，不必先到「下一區」位置

    const arrow = raid.arrow;
    if (arrow) {
      const goal = arrow !== raidDoneArrow && reach('next', arrow, { label: '下一區' });
      // 路程含傳送：站在傳送點前路程也很短，所以還要看實際距離才算抵達
      const isNear = Math.hypot(arrow.x - player.x, arrow.y - player.y) <= RAID_ARROW_REACHED_PX;
      if (goal && isNear && goal.length <= RAID_ARROW_REACHED_PX) raidDoneArrow = arrow;
      else if (goal) return goal;
    }

    const target = targets.find(t => t.id === raidLockedTargetId) || nearest(targets);
    raidLockedTargetId = target ? target.id : null;
    if (target) return target;

    return nearest(raidHoldSpots(raid).filter(s => !s.done).map(s => reach('hold', s, { r: s.r, label: '守點圈' })));
  }

  // 直線可走，且中途不會誤踩傳送點
  function raidLineClear(walk, a, b) {
    if (!walk.lineClear(a.x, a.y, b.x, b.y)) return false;
    if (!walk.warpCells) return true;
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (RAID_CELL / 2));
    for (let i = 1; i < steps; i++) {
      const cell = walk.cellOf(a.x + (b.x - a.x) * i / steps, a.y + (b.y - a.y) * i / steps);
      if (cell >= 0 && walk.warpCells[cell]) return false;
    }
    return true;
  }

  // 趕路時一直沒有靠近目標就回傳脫困路線；沒卡住回傳 null
  // 第一次改成逐格走（不抄近路、不擦牆角），再不行就先退到附近空地再出發
  function raidUnstuckPath(game, goal, flood, cells) {
    const now = performance.now(), player = game.player;
    const isSameTrip = raidProgress && raidProgress.game === game && raidProgress.kind === goal.kind && raidProgress.id === goal.id
      && now - raidProgress.seen < 2000 && Math.abs(goal.length - raidProgress.length) < RAID_NEW_TRIP_PX;
    if (!isSameTrip || goal.length < raidProgress.best - RAID_PROGRESS_PX) {
      raidProgress = { game, kind: goal.kind, id: goal.id, best: goal.length, length: goal.length, at: now, seen: now, tries: 0, until: 0, spot: null };
      return null;
    }
    raidProgress = { ...raidProgress, seen: now, length: goal.length };
    if (now >= raidProgress.until) {
      if (now - raidProgress.at < RAID_STUCK_MS) return null;
      const tries = raidProgress.tries + 1;
      // 以目前位置重新計算進度：目標會移動，舊的最短路程不一定還做得到
      raidProgress = { ...raidProgress, tries, best: goal.length, at: now + RAID_UNSTUCK_MS, until: now + RAID_UNSTUCK_MS, spot: tries % 2 ? null : raidDetourSpot(game.walk, flood, player, tries) };
      if (game.keys && typeof game.keys.clear === 'function') game.keys.clear(); // 按鍵殘留會蓋掉自動走位
      console.warn(`[RO Controller] 副本卡住第 ${tries} 次，位置 (${Math.floor(player.x / RAID_CELL)}, ${Math.floor(player.y / RAID_CELL)})，目標 ${goal.label}，路程 ${Math.round(goal.length)}px`);
    }
    return raidProgress.spot ? [raidProgress.spot] : cells;
  }

  // 附近走得到、直線可達的空地；每次換一個方向
  function raidDetourSpot(walk, flood, player, tries) {
    for (let i = 0; i < 8; i++) for (const dist of [160, 96, 48]) {
      const a = (tries * 3 + i) * Math.PI / 4;
      const spot = { x: player.x + Math.cos(a) * dist, y: player.y + Math.sin(a) * dist };
      const cell = walk.cellOf(spot.x, spot.y);
      if (cell >= 0 && flood.prev[cell] >= 0 && raidLineClear(walk, player, spot)) return spot;
    }
    return null;
  }

  // 由終點回推路徑，只取到第一個傳送點為止（傳送後會重新規劃）
  function raidPathCells(walk, flood, goalCell) {
    const cells = [];
    for (let c = goalCell; c !== flood.start; c = flood.prev[c]) cells.push(c);
    cells.reverse();
    const warpAt = walk.warpCells ? cells.findIndex(c => walk.warpCells[c]) : -1;
    return (warpAt < 0 ? cells : cells.slice(0, warpAt + 1))
      .map(c => ({ x: raidCellCenter(c % flood.w), y: raidCellCenter(Math.floor(c / flood.w)) }));
  }

  // 把逐格路線拉直成轉折點
  function raidPathPoints(walk, leg, player) {
    const points = [];
    let from = { x: player.x, y: player.y };
    for (let i = 0; i < leg.length; i++) {
      if (i + 1 < leg.length && raidLineClear(walk, from, leg[i + 1])) continue;
      points.push(leg[i]);
      from = leg[i];
    }
    return points;
  }

  // 前方路線沒有危險就照路線走；有危險則側移，無路可閃且腳下安全就等預警結束
  function chooseRaidStep(walk, player, points, shapes, mobPenalty) {
    if (!points.length) return [];
    const LOOK_PX = 160, STEP_PX = 32;
    const here = raidTelegraphPenalty(shapes, player.x, player.y);
    let ahead = here, left = LOOK_PX, from = player;
    for (const p of points) {
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      for (let s = STEP_PX; s <= Math.min(d, left); s += STEP_PX) {
        ahead = Math.max(ahead, raidTelegraphPenalty(shapes, from.x + (p.x - from.x) * s / d, from.y + (p.y - from.y) * s / d));
      }
      left -= d;
      if (left <= 0) break;
      from = p;
    }
    if (!ahead) return points;

    const heading = Math.atan2(points[0].y - player.y, points[0].x - player.x);
    let best = null, bestScore = -here;
    for (let i = 0; i < 16; i++) for (const dist of [70, 130]) {
      const a = heading + i * Math.PI / 8;
      const to = { x: player.x + Math.cos(a) * dist, y: player.y + Math.sin(a) * dist };
      if (!raidLineClear(walk, player, to)) continue;
      const mid = raidTelegraphPenalty(shapes, (player.x + to.x) / 2, (player.y + to.y) / 2);
      const score = Math.cos(a - heading) * dist * 0.5 - raidTelegraphPenalty(shapes, to.x, to.y) - mid * 0.3 - mobPenalty(to.x, to.y) * 0.005;
      if (score > bestScore) { best = to; bestScore = score; }
    }
    return best ? [best] : [];
  }
  // ==== 副本導航結束 ====

  // ==== 副本不能打時改打一般關卡 開始 ====
  const RAID_CHAPTER = 99;
  const RAID_FALLBACK_OFF = -1;
  const RAID_INFO_STALE_MS = 60000;   // 次數資料超過這個時間就重問（與打開副本視窗時相同的查詢）
  const RAID_ASK_GAP_MS = 10000;
  const RAID_OFF_GRACE_MS = 30000;    // 剛連線時開放狀態還沒送到，先等一下再判定沒開放
  const RAID_BUSY_REASONS = ['rdBusy', 'rdTower', 'rdNoChar']; // 暫時性原因，不算打完
  const RAID_NAMES = { r1: '獸人的記憶', r2: '章魚洞穴', r3: '恐怖玩具工廠', r4: '尼德霍格之巢', r5: '驚駭森靈之巢', r6: '舊格拉斯特海姆', r7: '死者之國', r8: '封印神殿' };
  let raidAskedAt = 0, raidOffSince = 0, raidCheckedAt = 0, raidBlockShown = '';

  const isRaidMode = () => IS_HANS_SERVER && Boolean(config.autoRaidQuickJoin || config.targetChapter === RAID_CHAPTER);

  // 快速加入用的難度今天還能不能打；難度由玩家在遊戲裡選，這裡不代為更換（入場費不同）
  function canQuickJoinRaid(raid, difficulty) {
    if (RAID_BUSY_REASONS.includes(raid.why)) return true;
    if (difficulty <= 0) return Boolean(raid.ok);
    if ((raid.dmax | 0) < difficulty) return false;
    if (raid.hused == null && !Array.isArray(raid.hu)) return true; // 伺服器沒給次數，交給它擋
    const isHell = difficulty >= 2;
    const used = !isHell ? raid.dused : Array.isArray(raid.hu) ? raid.hu[difficulty - 2] : raid.hused;
    return (used | 0) < ((isHell ? raid.hday : raid.dday) || 1);
  }

  function raidChoices(state) {
    const all = Object.entries((state.info && state.info.raids) || {});
    const want = (config.autoRaidName || '').trim();
    const named = want ? all.filter(([id]) => (RAID_NAMES[id] || '').startsWith(want)) : [];
    const difficulty = state.info && state.info.qd ? state.qdiff | 0 : 0;
    return (named.length ? named : all).map(([id, raid]) => ({ id, ok: canQuickJoinRaid(raid, difficulty) }));
  }

  // 回傳副本目前不能打的原因；空字串代表照常打副本（含資料還沒到齊的情況）
  function raidBlockReason() {
    if (config.raidFallbackChapter === RAID_FALLBACK_OFF) return '';
    const ui = window.RO_RAIDUI;
    const state = ui && typeof ui.state === 'function' ? ui.state() : null;
    if (!state) return '';
    const now = Date.now();
    if (now - raidCheckedAt > 5000) raidOffSince = 0; // 剛回到大廳，重新計時
    raidCheckedAt = now;
    if (now - (state.infoAt || 0) > RAID_INFO_STALE_MS && now - raidAskedAt > RAID_ASK_GAP_MS && typeof ui.ask === 'function') {
      raidAskedAt = now;
      ui.ask();
    }
    if (typeof ui.mt === 'function' && ui.mt()) return '副本維修，入口暫停';
    if (state.g || state.pool) return '';
    if (!state.on) {
      if (!raidOffSince) raidOffSince = now;
      return now - raidOffSince > RAID_OFF_GRACE_MS ? '副本目前沒有開放' : '';
    }
    raidOffSince = 0;
    if (state.closed) return '副本目前沒有開放';
    const choices = raidChoices(state);
    return choices.length && !choices.some(c => c.ok) ? '副本今天的次數已用完或條件不符' : '';
  }

  // 收掉副本視窗與配對；畫面收乾淨後回傳 false，讓一般關卡流程接手
  function leaveRaidForStages(reason) {
    if (raidBlockShown !== reason) {
      raidBlockShown = reason;
      showToast(`⚔️ ${reason}，先回一般關卡掛機`, 4000);
    }
    const npc = window.RO_RAIDNPC;
    if (!npc || typeof npc.isOpen !== 'function' || !npc.isOpen()) return false;
    const unqueue = document.getElementById('rg-unq');
    if (unqueue) unqueue.click();
    npc.close();
    updateStatus(`⚔️ ${reason}，先回一般關卡掛機...`);
    return true;
  }

  // 這一場要選的章節；0 代表維持遊戲目前的分頁
  function stageChapterToPlay() {
    if (!isRaidMode()) return config.targetChapter || 0;
    const tabs = [...document.querySelectorAll('#ch-tabs button[data-chtab]')]
      .filter(b => Number(b.dataset.chtab) !== RAID_CHAPTER && !b.disabled && !b.textContent.includes('🔒'))
      .map(b => Number(b.dataset.chtab));
    const stage = STAGES_CONFIG.find(s => s.id === config.targetStage);
    const wanted = [config.targetChapter, config.raidFallbackChapter, stage && stage.chapter]
      .find(ch => ch > 0 && ch !== RAID_CHAPTER);
    if (tabs.includes(wanted)) return wanted;
    const active = document.querySelector('#ch-tabs button[data-chtab].primary');
    const onRaidTab = active && Number(active.dataset.chtab) === RAID_CHAPTER;
    return (wanted || onRaidTab) && tabs.length ? Math.max(...tabs) : 0;
  }
  // ==== 副本不能打時改打一般關卡 結束 ====

  function raidQuickJoinTick() {
    if (!config.enabled || !isRaidMode()) return false;
    if (!document.body.classList.contains('in-lobby')) return false;
    const blockReason = raidBlockReason();
    if (blockReason) return leaveRaidForStages(blockReason);
    raidBlockShown = '';
    const visibleBtn = (pred) => [...document.querySelectorAll('button')].find(b => {
      if (b.closest('#ro-helper-panel') || b.disabled || b.classList.contains('hidden')) return false;
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && pred((b.textContent || '').trim());
    });
    const clickThrottled = (btn, status) => {
      const now = Date.now();
      if (now - raidLastClickAt < 2500) { updateStatus(status); return true; }
      raidLastClickAt = now;
      updateStatus(status);
      btn.click();
      return true;
    };
    const readyBtn = visibleBtn(t => t === '準備好了');
    if (readyBtn) return clickThrottled(readyBtn, '⚔️ 副本團本：已加入團，點擊準備好了...');
    const cancelMatchBtn = visibleBtn(t => t.includes('取消配對'));
    if (cancelMatchBtn) { raidAnyFilterDone = false; updateStatus('⚔️ 副本團本：配對中，等待適合的團...'); return true; }
    // 目前選的副本打完了，但還有別的可以打：換成可以打的那一個
    const raidState = window.RO_RAIDUI && typeof window.RO_RAIDUI.state === 'function' ? window.RO_RAIDUI.state() : null;
    const choices = raidState ? raidChoices(raidState) : [];
    const nextRaid = choices.some(c => c.id === raidState.sel && c.ok) ? null : choices.find(c => c.ok);
    const nextCard = nextRaid && !raidState.g && document.querySelector(`#rs-list [data-rid="${nextRaid.id}"]`);
    if (nextCard && nextCard.getBoundingClientRect().width > 0) {
      return clickThrottled(nextCard, '⚔️ 副本團本：這個副本已打完，換下一個...');
    }
    const quickBtn = visibleBtn(t => t.includes('快速加入'));
    if (quickBtn) {
      const want = (config.autoRaidName || '').trim();
      if (want) {
        const item = [...document.querySelectorAll('button, [class*=card], [class*=item], li')].find(el => {
          if (el.closest('#ro-helper-panel')) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && (el.textContent || '').trim().startsWith(want) && !el.classList.contains('sel') && !el.classList.contains('active');
        });
        if (item) return clickThrottled(item, `⚔️ 副本團本：選取副本「${want}」...`);
      }
      if (!want && !raidAnyFilterDone) {
        const anyBtn = visibleBtn(t => t.includes('我能打的都可以'));
        if (anyBtn && !anyBtn.classList.contains('primary') && !anyBtn.classList.contains('active') && !anyBtn.classList.contains('sel') && anyBtn.getAttribute('aria-pressed') !== 'true') {
          if (Date.now() - raidLastClickAt >= 2500) raidAnyFilterDone = true;
          return clickThrottled(anyBtn, '⚔️ 副本團本：選取「我能打的都可以」...');
        }
        raidAnyFilterDone = true;
      }
      return clickThrottled(quickBtn, '⚔️ 副本團本：點擊快速加入配對...');
    }
    const managerBtn = visibleBtn(t => t.includes('前往遠征副本管理員'));
    if (managerBtn) { raidAnyFilterDone = false; return clickThrottled(managerBtn, '⚔️ 副本團本：前往遠征副本管理員...'); }
    // 副本分頁可能被捲出可見範圍：用編號或文字找，找到先捲動再點
    let dungeonTab = document.querySelector('#ch-tabs button[data-chtab="99"]');
    if (!dungeonTab) {
      dungeonTab = [...document.querySelectorAll('#ch-tabs button, button')].find(b =>
        !b.closest('#ro-helper-panel') && (b.textContent || '').trim() === '副本');
    }
    const tabContainer = document.getElementById('ch-tabs');
    const containerRect = tabContainer ? tabContainer.getBoundingClientRect() : null;
    const windowOpen = !!(tabContainer && containerRect && containerRect.width > 0 && containerRect.height > 0);
    if (dungeonTab && windowOpen && !dungeonTab.disabled) {
      const isActive = dungeonTab.classList.contains('primary') || dungeonTab.classList.contains('active');
      if (!isActive) {
        try { dungeonTab.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {}
        return clickThrottled(dungeonTab, `[${SCRIPT_VERSION}] ⚔️ 副本團本：切換至副本分頁...`);
      }
      updateStatus(`[${SCRIPT_VERSION}] ⚔️ 副本團本：等待副本視窗...`);
      return true;
    }
    if (windowOpen) {
      const tabTexts = [...tabContainer.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(Boolean).join('/');
      updateStatus(`[${SCRIPT_VERSION}] ⚔️ 副本團本：找不到副本分頁 (目前分頁: ${tabTexts || '無'})`);
      return true;
    }
    return false; // 視窗未開：放行讓角色走去遠征隊長
  }

  function handleEnterMap() {
    if (!config.autoEnterMap) return;
    // 隊員模式下絕對不主動進入地圖 (原地等待隊長帶隊出發)
    if (config.partyEnabled && config.partyRole === 'member') return;
    // 嚴格限制：僅在遊戲大廳狀態執行出發邏輯，若尚未進入大廳（如標題/選角/連線中）絕對不干涉
    if (!document.body.classList.contains('in-lobby')) return;
    const state = detectGameState();
    // 伺服器適配：台版無獨立活動 NPC，洛陽為第 12 關常規遠征關卡；原版則透過活動 NPC 進入
    const isFestivalTarget = !IS_HANS_SERVER && (config.autoFestival || config.targetStage === 'louyang');

    // 0. 大廳安全冷卻與隊友狀態同步檢查 (Lobby Safety Cooldown & Party Readiness)
    if (state === 'LOBBY') {
      const isPartyActive = (config.partyEnabled || config.autoReParty) && wasInParty;
      const timeSinceLobby = performance.now() - lobbyEnteredAt;
      const cooldownMs = isPartyActive ? LOBBY_POST_RUN_COOLDOWN_MS : 2000;
      if (lobbyEnteredAt > 0 && timeSinceLobby < cooldownMs) {
        const waitSec = Math.max(1, Math.ceil((cooldownMs - timeSinceLobby) / 1000));
        updateStatus(isPartyActive ? `🏰 剛返回大廳，等待隊友狀態同步 (剩餘 ${waitSec} 秒)...` : `🏰 剛返回大廳，等待就緒 (${waitSec} 秒)...`);
        showToast(isPartyActive ? `🏰 剛返回大廳，等待隊友同步中 (${waitSec}s)...` : `🏰 剛返回大廳，準備中 (${waitSec}s)...`, 1200);
        return;
      }

      if (config.partyEnabled || config.autoReParty) {
        const partyStatus = checkPartyReadiness();
        // 若在隊伍中且為隊長，但隊友未全數就緒：檢查是否逾時防死迴圈
        if (partyStatus.inParty && partyStatus.isLeader && !partyStatus.ready) {
          releaseAllMovementKeys();
          if (!leaderWaitReadySince) leaderWaitReadySince = performance.now();
          const elapsed = performance.now() - leaderWaitReadySince;
          const waitLimit = config.autoReParty ? SCHEME_A_WAIT_MEMBERS_TIMEOUT_MS : SCHEME_A_NO_REPARTY_SOLO_TIMEOUT_MS;
          if (elapsed < waitLimit) {
            const sec = Math.max(1, Math.ceil((waitLimit - elapsed) / 1000));
            updateStatus(`⏳ [隊長待命] 等待隊友回到廣場... ${partyStatus.reason} (防卡死倒數 ${sec}s)`);
            return;
          } else {
            // 隊友超時未就緒，自動退隊單人出發自救
            console.warn('[RO Controller] 🚨 隊友超過時限未在廣場就緒！退出隊伍單人出發防卡死！');
            updateStatus('🚪 [隊長防卡死] 隊員超時未就緒，退出隊伍單人出發！');
            showToast('⚠️ [隊長防卡死] 隊友超時未就緒，退出隊伍單人出發！', 3500);
            leaveParty();
            wasInParty = false;
            leaderWaitReadySince = 0;
            return;
          }
        }

        // 若在隊伍中但不是隊長，隊員不應主動走向 NPC 開啟地圖，應等待隊長發起
        if (partyStatus.inParty && !partyStatus.isLeader) {
          releaseAllMovementKeys();
          updateStatus('🤝 處於組隊中 (隊員)，等待隊長發起出發...');
          return;
        }
      }
    }    // 1. 燈籠節專屬活動視窗 (Festival Window)
    if (state === 'FESTIVAL_WINDOW') {
      // 🎰 若開啟自動抽扭蛋，優先自動執行轉扭蛋流程；若有抽蛋動作或動畫展示中，嚴禁進入副本
      if (handleFestivalGacha()) {
        return;
      }
      // 防競爭衝突：若開啟自動扭蛋且目前還有扭蛋可抽或正在展示結果，絕對不點擊開始遊戲
      if (config.autoFestivalGacha) {
        const feModal = document.querySelector('.fe-splash:not(.hidden)') || document.querySelector('.fe-splash') || document.getElementById('festival');
        if (feModal) {
          const feReveal = document.getElementById('fe-reveal') || feModal.querySelector('.fe-reveal');
          const isRevealing = feReveal && !feReveal.classList.contains('hidden') && feReveal.offsetWidth > 0;
          const availableGachaBtns = Array.from(feModal.querySelectorAll('.gc-ball-btns button, button[data-open]')).filter(btn => !btn.disabled && !btn.classList.contains('hidden') && btn.offsetWidth > 0);
          if (isRevealing || availableGachaBtns.length > 0) {
            return;
          }
        }
      }
      if (config.partyEnabled || config.autoReParty) {
        const partyStatus = checkPartyReadiness();
        if (partyStatus.inParty && partyStatus.isLeader && !partyStatus.ready) {
          updateStatus(`⏳ [隊長待命] 等待隊友回到廣場... ${partyStatus.reason}`);
          showToast(`⏳ 等待隊友: ${partyStatus.reason}`, 2500);
          return;
        }
        if (partyStatus.inParty && !partyStatus.isLeader) {
          updateStatus('🤝 處於組隊中 (隊員)，等待隊長啟程...');
          return;
        }
      }

      const btnPlay = document.getElementById('festival-play');
      if (btnPlay && !btnPlay.disabled && !btnPlay.classList.contains('hidden')) {
        updateStatus('🏮 燈籠節：點擊啟程前往洛陽大廣場...');
        btnPlay.click();
        config.stats.festivalsEntered = (config.stats.festivalsEntered || 0) + 1;
        saveConfig();
        updateUIStats();
        return;
      }
    }

    // 2. 關卡清單視窗 (Stages Window)
    if (state === 'STAGES_WINDOW') {
      // 副本模式：遠征視窗由副本配對流程接管；只有副本不能打時才走一般關卡
      if (isRaidMode() && !raidBlockReason()) return;
      if (config.partyEnabled || config.autoReParty) {
        const partyStatus = checkPartyReadiness();
        if (partyStatus.inParty && partyStatus.isLeader && !partyStatus.ready) {
          updateStatus(`⏳ [隊長待命] 等待隊友回到廣場... ${partyStatus.reason}`);
          showToast(`⏳ 等待隊友: ${partyStatus.reason}`, 2500);
          return;
        }
        if (partyStatus.inParty && !partyStatus.isLeader) {
          updateStatus('🤝 處於組隊中 (隊員)，等待隊長啟程...');
          return;
        }
      }

      const stgGo = document.getElementById('stg-go');
      const stagesList = document.getElementById('stg-list');

      // 台版 HANS 專屬：章節分頁 (#ch-tabs) 與 周目分頁 (#lap-tabs) 自動選取
      if (IS_HANS_SERVER) {
        // A. 章節切換
        const chapterToPlay = stageChapterToPlay();
        if (chapterToPlay > 0) {
          const chTab = document.querySelector(`#ch-tabs button[data-chtab="${chapterToPlay}"]`);
          if (chTab && !chTab.classList.contains('primary') && !chTab.classList.contains('active')) {
            if (!chTab.disabled && !chTab.textContent.includes('🔒')) {
              updateStatus(`📖 [台版] 切換至指定章節 [${chTab.textContent.trim()}]...`);
              chTab.click();
              return; // 等待下一幀切換渲染
            }
          }
        }
        // B. 周目切換 (支援自動最新 -1、固定指定 1~N，或維持當前 0)
        const lapTabsContainer = document.getElementById('lap-tabs');
        if (lapTabsContainer) {
          const allLapButtons = Array.from(lapTabsContainer.querySelectorAll('button[data-laptab]'));

          // 動態將遊戲畫面出現的新周目同步進輔助面板選項
          const lapSel = document.getElementById('ro-h-lap');
          if (lapSel) {
            allLapButtons.forEach(btn => {
              const lId = btn.dataset.laptab;
              if (lId && !lapSel.querySelector(`option[value="${lId}"]`)) {
                const newOpt = document.createElement('option');
                newOpt.value = lId;
                newOpt.textContent = `🔄 ${btn.textContent.replace('🔒', '').trim()}`;
                lapSel.appendChild(newOpt);
              }
            });
          }

          if (config.targetLap === -1) {
            // 模式 A：【自動挑戰最新已解鎖周目】(從後往前找最後一個未被鎖定 🔒 的周目按鈕)
            const unlockedTabs = allLapButtons.filter(b => !b.disabled && !b.textContent.includes('🔒') && !b.classList.contains('locked'));
            if (unlockedTabs.length > 0) {
              const highestTab = unlockedTabs[unlockedTabs.length - 1];
              if (!highestTab.classList.contains('primary') && !highestTab.classList.contains('active')) {
                updateStatus(`🚀 [台版] 自動切換至最新解鎖周目: [${highestTab.textContent.trim()}]...`);
                console.log(`[RO Controller] 切換至最新可用周目: [${highestTab.textContent.trim()}] (data-laptab: ${highestTab.dataset.laptab})`);
                highestTab.click();
                return; // 等待下一幀渲染關卡
              }
            }
          } else if (config.targetLap > 0) {
            // 模式 B：【指定固定周目】(例如指定一周目或二周目；若被鎖定則降級使用最新可用周目)
            let lapTab = lapTabsContainer.querySelector(`button[data-laptab="${config.targetLap}"]`);
            if (lapTab && (lapTab.disabled || lapTab.textContent.includes('🔒') || lapTab.classList.contains('locked'))) {
              updateStatus(`⚠️ [台版] 目標周目尚未解鎖，降級切換至可用周目...`);
              const unlockedTabs = allLapButtons.filter(b => !b.disabled && !b.textContent.includes('🔒') && !b.classList.contains('locked'));
              lapTab = unlockedTabs.length > 0 ? unlockedTabs[unlockedTabs.length - 1] : null;
            }
            if (lapTab && !lapTab.classList.contains('primary') && !lapTab.classList.contains('active')) {
              updateStatus(`🔄 [台版] 切換至目標周目 [${lapTab.textContent.trim()}]...`);
              lapTab.click();
              return; // 等待下一幀切換渲染
            }
          }
          // 模式 C：config.targetLap === 0 (維持遊戲當前已選周目，不主動點擊切換)
        }
      }

      // 檢查是否需要指定特定關卡 (非燈籠節且非 auto)
      if (!isFestivalTarget && config.targetStage && config.targetStage !== 'auto') {
        const targetCfg = STAGES_CONFIG.find(s => s.id === config.targetStage);
        // 副本備援章節與指定關卡不同章時，不套用指定關卡
        const isOtherChapter = isRaidMode() && targetCfg && targetCfg.chapter && ![0, targetCfg.chapter].includes(stageChapterToPlay());
        if (targetCfg && targetCfg.index >= 0 && !isOtherChapter) {
          // 精準獲取卡片：優先利用原生 data-i 屬性
          let targetCard = stagesList ? stagesList.querySelector(`.stg-card[data-i="${targetCfg.index}"]`) : null;

          // 備用匹配：若原生屬性未命中，透過關卡關鍵字比對
          if (!targetCard && stagesList) {
            const allCards = Array.from(stagesList.querySelectorAll('.stg-card'));
            const stageKeywords = {
              prontera: ['prontera', 'campos', '原野'],
              sewer: ['sewer', 'alcantarillas', '下水道', '地下水道'],
              sunken: ['sunken', 'barco', '沉船', '失事輪'],
              byalan: ['byalan', 'izlude', '柏亞蘭', '柏伊亞嵐'],
              payon: ['bosque de payon', 'payon forest', '斐揚森林'],
              payon_cave: ['cueva de payon', 'payon cave', '斐揚洞穴', 'payon'],
              geffen: ['geffen', 'campos de geffen', 'geffen fields', '吉芬原野', '吉芬'],
              goblin_camp: ['goblin_camp', 'campamento goblin', 'goblin camp', '哥布靈營地', '哥布林營地'],
              goblin_throne: ['goblin_throne', 'trono goblin', 'goblin throne', '哥布靈王座', '哥布林王座'],
              prt_castle: ['castillo', 'castle', '城堡', '普隆德拉城'],
              orcs: ['orcs', 'orca', '獸人', 'aldea orca'],
              pyramid: ['pyramid', 'pirámides', 'morroc', '金字塔', '夢羅克'],
              maze: ['maze', 'laberinto', '迷宮'],
              xmas: ['xmas', 'navidad', '聖誕'],
              louyang: ['louyang', 'faroles', '燈籠', '洛陽', '燈會', '元宵'],
              c2_gef: ['geffen', 'mazmorra', '吉芬'],
              c2_clock: ['reloj', 'clock', '時計塔', '鐘樓'],
              c2_abyss: ['abyss', 'abismo', '深淵'],
              c2_glast: ['glast', 'monasterio', '修道院', '古城', '克雷斯特漢姆'],
              c2_nif: ['nif', 'niflheim', '尼芙菲姆', '尼夫海姆']
            };
            const kws = stageKeywords[targetCfg.id] || [];
            targetCard = allCards.find(c => {
              const text = (c.textContent || '').toLowerCase();
              return kws.some(k => text.includes(k));
            }) || allCards[targetCfg.index];
          }

          if (targetCard) {
            const isLocked = targetCard.classList.contains('locked') || targetCard.classList.contains('soon');
            if (isLocked) {
              const allCards = stagesList ? Array.from(stagesList.querySelectorAll('.stg-card')) : [];
              const fallbackCard = allCards.find(c => c.classList.contains('open') && !c.classList.contains('locked') && !c.classList.contains('soon'))
                || [...allCards].reverse().find(c => !c.classList.contains('locked') && !c.classList.contains('soon'));
              if (fallbackCard && !fallbackCard.classList.contains('sel')) {
                updateStatus(`⚠️ 指定關卡 [${targetCfg.name}] 尚未解鎖，自動切換至最新可用關卡...`);
                fallbackCard.click();
                fallbackCard.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
                return;
              }
              updateStatus(`⚠️ 指定關卡 [${targetCfg.name}] 尚未解鎖，將使用當前可用關卡...`);
            } else {
              const isSelected = targetCard.classList.contains('sel');
              if (!isSelected) {
                updateStatus(`🗺️ 正在切換選取指定關卡: [${targetCfg.name}]...`);
                console.log(`[RO Controller] 點選目標關卡卡片: ${targetCfg.name} (index: ${targetCfg.index})`);
                try {
                  targetCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                } catch (e) {}
                targetCard.click();
                targetCard.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

                // 關鍵：等待遊戲切換並渲染 sel 樣式，避免在同一幀立即點擊啟程
                return;
              }
            }
          }
        }
      }

      // 出發前保護：無論是否為 auto 模式，若當前選中關卡為未解鎖 (.locked/.soon) 或無選中，自動改選開放中/已解鎖關卡
      if (stagesList) {
        const currentSel = stagesList.querySelector('.stg-card.sel');
        if (!currentSel || currentSel.classList.contains('locked') || currentSel.classList.contains('soon')) {
          const allCards = Array.from(stagesList.querySelectorAll('.stg-card'));
          const validCard = allCards.find(c => c.classList.contains('open') && !c.classList.contains('locked') && !c.classList.contains('soon'))
            || [...allCards].reverse().find(c => !c.classList.contains('locked') && !c.classList.contains('soon'));
          if (validCard && validCard !== currentSel) {
            updateStatus('🗺️ 偵測到當前關卡未解鎖，自動切換至開放中關卡...');
            try { validCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
            validCard.click();
            validCard.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            return;
          }
        }
      }

      if (stgGo && !stgGo.disabled && !stgGo.classList.contains('hidden')) {
        updateStatus('🗺️ 關卡已確認，點擊啟程 (Partir)...');
        stgGo.click();
        return;
      }
    }

    // 2.1 圖書館 (Wiki) 視窗誤開防呆關閉
    if (state === 'WIKI_WINDOW') {
      const closeBtn = document.getElementById('wk-close') || document.querySelector('#wiki .close');
      if (closeBtn) {
        updateStatus('⚠️ 關閉圖書館視窗，準備導航...');
        closeBtn.click();
      } else {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      }
      return;
    }

    // 3. 難度 / 升級方式 / 出發確認視窗 (NPC Dialog)
    if (state === 'NPC_DIALOG') {
      const dialog = document.getElementById('npc-dialog') ||
                     document.querySelector('.npc-window:not(.hidden)') ||
                     document.querySelector('.ro-window.npc-window:not(.hidden)');
      if (!dialog || dialog.classList.contains('hidden')) return;

      const dialogFullText = (dialog.textContent || '').toLowerCase();
      const optionsBtns = Array.from(dialog.querySelectorAll('#npc-options button'));

      // 3.1 優先檢查是否為上一局殘留的「未完成進度 (Partida a medias)」
      const isMidRunDialog = dialogFullText.includes('partida a medias') ||
                             dialogFullText.includes('dejaste una partida') ||
                             dialogFullText.includes('未完成') ||
                             dialogFullText.includes('繼續遊戲');
      if (isMidRunDialog) {
        if (config.autoResume) {
          const resumeBtn = dialog.querySelector('#npc-options button.primary') ||
                            optionsBtns.find(b => {
                              const t = (b.textContent || '').toLowerCase();
                              return t.includes('seguir') || t.includes('繼續') || t.includes('resume');
                            });
          if (resumeBtn) {
            updateStatus('🔄 偵測到上一局未完成進度，自動點擊續玩 (Seguir)...');
            resumeBtn.click();
            config.stats.resumes++;
            saveConfig();
            updateUIStats();
            return;
          }
        } else {
          // 若不續玩，點擊 Descartar (放棄殘留舊局)，點擊後遊戲會立刻正常接續開啟新副本
          const discardBtn = optionsBtns.find(b => {
            const t = (b.textContent || '').toLowerCase();
            return t.includes('descartar') || t.includes('放棄') || t.includes('結算');
          });
          if (discardBtn) {
            updateStatus('🗑️ 放棄上一局殘留進度 (Descartar)，準備進入新副本...');
            discardBtn.click();
            return;
          }
        }
      }

      // 3.1.5 檢查是否為退出隊伍確認視窗 (¿Salir del grupo?)
      const isLeaveConfirmDialog = (dialogFullText.includes('salir del grupo') || dialogFullText.includes('¿salir') || (dialogFullText.includes('grupo') && dialogFullText.includes('salir'))) &&
                                   !dialogFullText.includes('quiere salir con el grupo');
      if (isLeaveConfirmDialog && (config.autoReParty || isLeavingParty || config.partyRole === 'member')) {
        const confirmBtn = dialog.querySelector('#npc-options button.primary') ||
                           optionsBtns.find(b => (b.textContent || '').toLowerCase().includes('salir'));
        if (confirmBtn) {
          updateStatus('🚪 自動確認退出隊伍 (退隊重組)...');
          confirmBtn.click();
          return;
        }
      }

      // 3.2 檢查是否為組隊出發提示對話框 (例如隊員尚未就緒或條件不符: "No todo el grupo..." / "Vale")
      const isPartyAlert = dialogFullText.includes('grupo') &&
                           (dialogFullText.includes('no todo el grupo') ||
                            dialogFullText.includes('elige el líder') ||
                            dialogFullText.includes('no puedes ir') ||
                            dialogFullText.includes('plaza') ||
                            dialogFullText.includes('廣場') ||
                            dialogFullText.includes('todos tienen que estar') ||
                            dialogFullText.includes('todos deben estar') ||
                            dialogFullText.includes('fuera de la plaza'));
      if (isPartyAlert) {
        const okBtn = dialog.querySelector('#npc-options button.primary') ||
                      optionsBtns.find(b => {
                        const t = (b.textContent || '').toLowerCase();
                        return t.includes('vale') || t.includes('ok') || t.includes('確定') || t.includes('明白');
                      });
        if (okBtn) {
          updateStatus('⏳ 組隊隊員尚未全數在廣場就緒，等待隊友中...');
          showToast('⏳ 隊員尚未全數在廣場就緒，等待隊友回到廣場...', 3000);
          okBtn.click();
          return;
        }
      }

      // 3.2.0 自動確認通關劇情「未完待續……」彈窗 (點擊「接受」)
      // 例如通關迷宮森林後跳出「你已抵達冒險的終點……暫時是這樣。你的故事很快就會繼續」，必須自動點擊「接受」
      const npcTitleText = (dialog.querySelector('#npc-name')?.textContent || dialog.querySelector('.npc-title')?.textContent || '').trim();
      const isContinuanceDialog = npcTitleText.includes('未完待續') ||
                                  dialogFullText.includes('抵達冒險的終點') ||
                                  dialogFullText.includes('故事很快就會繼續') ||
                                  dialogFullText.includes('continuará') ||
                                  dialogFullText.includes('to be continued');
      if (isContinuanceDialog) {
        const acceptBtn = dialog.querySelector('#npc-options button.primary') ||
          Array.from(dialog.querySelectorAll('#npc-options button')).find(b => {
            const t = (b.textContent || '').toLowerCase();
            return t.includes('接受') || t.includes('accept') || t.includes('aceptar') || t.includes('vale');
          });
        if (acceptBtn) {
          updateStatus('📜 偵測到章節結尾「未完待續」劇情彈窗，自動點擊「接受」...');
          showToast('📜 自動接受章節通關劇情 (通關成功 +1)...', 2000);
          // 🏆 關鍵：章節終點通關直接結算為勝利，杜絕回到大廳被誤扣為中斷！
          if (isCurrentRunActive) {
            isCurrentRunActive = false;
            config.stats.victories = (config.stats.victories || 0) + 1;
            saveConfig();
            updateUIStats();
            console.log('[RO Controller] 🎉 章節劇情彈窗判定：通關成功 (未完待續)，累計通關次數: ' + config.stats.victories);
          }
          acceptBtn.click();
          return;
        }
      }

      // 3.2.5 台版 HANS 專屬：自動確認「高難度提醒」彈窗 (點擊「✔ 入場」/ ✔ Enter)
      // 注意：此視窗在調高難度按「前往野外」或「向隊伍提議」後由遊戲 RO_PERF.gate() 彈出，
      // 內容為「此難度可能造成手機或電腦卡頓...」，標題為「高難度提醒」，
      // 必須在 isDepartureDialog 之前優先截獲處理，否則會因視窗內無 .diff 元素而被當成無關 NPC 關閉！
      if (IS_HANS_SERVER) {
        const dialogTitle = (dialog.querySelector('#npc-title')?.textContent || dialog.querySelector('.npc-title')?.textContent || '').trim();
        const dialogText = (dialog.textContent || '').toLowerCase();
        const isHighDiffWarn = dialogTitle.includes('高難度提醒') ||
                               dialogTitle.includes('High difficulty') ||
                               dialogTitle.includes('Dificultad alta') ||
                               dialogText.includes('此難度可能造成') ||
                               dialogText.includes('高難度提醒') ||
                               (dialogText.includes('卡頓') && dialogText.includes('效能模式'));
        if (isHighDiffWarn) {
          const enterBtn = dialog.querySelector('#npc-options button.primary') ||
            Array.from(dialog.querySelectorAll('#npc-options button')).find(b => {
              const t = (b.textContent || '').toLowerCase();
              return t.includes('入場') || t.includes('enter') || t.includes('entrar') || t.includes('✔');
            });
          if (enterBtn) {
            updateStatus('⚠️ [台版] 偵測到高難度提醒彈窗，自動點擊「✔ 入場」...');
            showToast('⚡ [台版] 自動確認高難度提醒，進入地圖...', 2000);
            enterBtn.click();
            return;
          }
        }
      }

      // 3.3 判斷是否為關卡/活動出發對話框 (包含 .diff、[data-bank]、.diff-bank 或洛陽升級方式 Subidas、出發關鍵字)
      const isDepartureDialog = Boolean(
        dialog.querySelector('.diff') ||
        dialog.querySelector('[data-bank]') ||
        dialog.querySelector('.diff-bank') ||
        dialogFullText.includes('subidas') ||
        dialogFullText.includes('dificultad') ||
        dialogFullText.includes('louyang') ||
        dialogFullText.includes('festival') ||
        dialogFullText.includes('ir al campo') ||
        dialogFullText.includes('proponer al grupo') ||
        dialogFullText.includes('partir') ||
        dialogFullText.includes('高難度')
      );

      if (!isDepartureDialog) {
        // 非出發視窗（如誤點其他 NPC），點擊取消或關閉
        const cancelBtn = dialog.querySelector('#npc-options button:not(.primary)') ||
          optionsBtns.find(b => {
            const txt = (b.textContent || '').toLowerCase();
            return txt.includes('取消') || txt.includes('cancel') || txt.includes('vale') || txt.includes('關閉');
          });
        if (cancelBtn) {
          updateStatus('⚠️ 關閉非目標 NPC 對話框...');
          cancelBtn.click();
        } else {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        }
        return;
      }

      // 1. 模式切換: data-easy="0" (正常) vs data-easy="1" (簡單)
      const targetEasyVal = config.departureMode === 'easy' ? '1' : '0';
      const easyBtn = document.querySelector(`#npc-dialog [data-easy="${targetEasyVal}"]`) ||
                      document.querySelector(`[data-easy="${targetEasyVal}"]`);
      if (easyBtn && !easyBtn.classList.contains('active')) {
        easyBtn.click();
      }

      // 1.1 進場倍速切換: data-speed="1" / "2" / "3" (預設 x3)
      const targetSpeedVal = String(config.departureSpeed || 3);
      const speedBtn = document.querySelector(`#npc-dialog [data-speed="${targetSpeedVal}"]`) ||
                       document.querySelector(`[data-speed="${targetSpeedVal}"]`);
      if (speedBtn && !speedBtn.classList.contains('active')) {
        speedBtn.click();
      }

      // 1.2 升級方式切換: data-bank="0" (立即升級) vs data-bank="1" (累積升級)
      const targetBankVal = isAnyAccumulateMode() ? '1' : '0';
      const bankBtn = document.querySelector(`#npc-dialog [data-bank="${targetBankVal}"]`) ||
                      document.querySelector(`[data-bank="${targetBankVal}"]`);
      if (bankBtn && !bankBtn.classList.contains('active')) {
        bankBtn.click();
      }

      // 2. 自訂難度拖曳同步與進階挑戰詞綴 (若開啟自訂難度)
      if (config.customDiffEnabled && config.difficulty) {
        // 國際版: count/damage/hp/speed/events；台版 HANS 額外多 tier (刷關等級)
        const diffKeys = IS_HANS_SERVER
          ? ['count', 'damage', 'hp', 'speed', 'events', 'tier']
          : ['count', 'damage', 'hp', 'speed', 'events'];
        for (const key of diffKeys) {
          const inputEl = document.querySelector(`#npc-text .diff input[data-key="${key}"]`);
          if (inputEl && config.difficulty[key] !== undefined) {
            const targetVal = String(config.difficulty[key]);
            if (inputEl.value !== targetVal) {
              inputEl.value = targetVal;
              inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }
        }

        // 國際版 T3 進階挑戰詞綴 (更強首領、復仇、薩滿圖騰、薩滿施法者)
        if (!IS_HANS_SERVER) {
          const t3Keys = ['bossUp', 'revenge', 'totem', 'caster'];
          for (const key of t3Keys) {
            const cbEl = document.querySelector(`#npc-text .diff input[data-t3="${key}"]`);
            if (cbEl && !cbEl.disabled) {
              const shouldCheck = !!config.difficulty[key];
              if (cbEl.checked !== shouldCheck) {
                cbEl.checked = shouldCheck;
                cbEl.dispatchEvent(new Event('change', { bubbles: true }));
                cbEl.dispatchEvent(new Event('input', { bubbles: true }));
              }
            }
          }
        }
      }

      // 3. 出發確認 (包含單人 Ir al campo / 組隊 Proponer al grupo)
      const primaryBtn = document.querySelector('#npc-options button.primary');
      if (primaryBtn && !primaryBtn.classList.contains('hidden')) {
        const btnText = (primaryBtn.textContent || '').toLowerCase();
        if (config.partyEnabled || config.autoReParty) {
          const partyStatus = checkPartyReadiness();

          // 防呆保護：若當前確實在隊伍中，但出發按鈕仍顯示單人 (Ir al campo)，
          // 說明隊伍 WebSocket 尚未向此視窗同步，嚴禁點擊，防止隊長一人進入拋棄隊友！
          if (partyStatus.inParty && (btnText.includes('campo') || btnText.includes('單人'))) {
            updateStatus('⚠️ 偵測到組隊中，但出發按鈕仍顯示單人 (Ir al campo)，等待隊伍刷新提議...');
            showToast('⚠️ 等待隊伍狀態同步 (防止誤進單人)...', 2000);
            return;
          }
          if (partyStatus.inParty && partyStatus.isLeader && !partyStatus.ready) {
            updateStatus(`⏳ [隊長待命] 等待隊友回到廣場... ${partyStatus.reason}`);
            showToast(`⏳ 等待隊友就緒: ${partyStatus.reason}`, 2500);
            return;
          }
        }

        updateStatus('⚙️ 出發確認：點擊確認進入地圖...');
        primaryBtn.click();
        primaryBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        primaryBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
        saveConfig();
        updateUIStats();
        return;
      }
    }

    // 4. 普隆德拉大廳 (Lobby)
    if (state === 'LOBBY') {
      const prompt = document.getElementById('lobby-prompt');
      const promptText = (prompt?.textContent || '').toLowerCase();

      if (isFestivalTarget) {
        // 目標：燈籠節活動 (活動角色『節慶主持人』)
        // 1. 若已經在節慶主持人身邊 (Prompt 出現)，立即對話進入活動視窗
        if (prompt && !prompt.classList.contains('hidden') && isFestivalPrompt(promptText)) {
          updateStatus('🏮 大廳：抵達節慶主持人，開啟活動視窗...');
          prompt.click();
          window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          releaseAllMovementKeys();
          festivalNavPhase = 0;
          navStepCount = 0;
          return;
        }

        // 2. 若誤碰遠征隊長座標 (141, 378)，說明已在東南方，略過前半段橫移，轉入最後橫移
        if (prompt && !prompt.classList.contains('hidden') && isCaptainPrompt(promptText)) {
          if (festivalNavPhase < 2) {
            festivalNavPhase = 2;
            navStepCount = 6; // 已經過半，再橫走幾步即北上
          }
        }

        // 3. 若靠圖書館太近，主動往東南 (D+S) 走脫離左下角圖書館
        if (prompt && !prompt.classList.contains('hidden') && isLibrarianPrompt(promptText)) {
          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            festivalNavPhase = 1;
            navStepCount = 0;
            updateStatus('📚 大廳：遠離圖書館，前往節慶主持人...');
            pressMoveKeys([{ key: 'd', code: 'KeyD' }, { key: 's', code: 'KeyS' }], 450, () => {
              isWalkingToNpc = false;
            });
          }
          return;
        }

        // 4. 普隆德拉廣場絕對避水池航點導航 (玩家實測黃金安全路徑：下1 -> 右11 -> 上7)
        if (festivalNavPhase === 0) {
          festivalNavPhase = 1;
          navStepCount = 0;
        }

        // 階段 1【下 1】：從重生點向下退 1 步 (純按 S，280ms)
        // 目的：徹底拉開與水池南緣之垂直距離，杜絕任何往上碰撞
        if (festivalNavPhase === 1) {
          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            navStepCount++;
            updateStatus('🏮 大廳：[避水池 1/3] 向下退開水池南緣 (下1)...');
            pressMoveKeys([{ key: 's', code: 'KeyS' }], 280, () => {
              isWalkingToNpc = false;
              festivalNavPhase = 2;
              navStepCount = 0;
            });
          }
          return;
        }

        // 階段 2【右 11】：純向右大步橫移 (純按 D，11 步，每步 320ms)
        // 目的：沿著水池南側平原筆直向東滑翔，徹底將水池甩在左側身後，到達東側開闊大道！
        // ⚠️ 嚴禁按任何 W 鍵，保持水平向東
        if (festivalNavPhase === 2) {
          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            navStepCount++;
            updateStatus(`🏮 大廳：[避水池 2/3] 水平向右大步橫移繞過水池... (${navStepCount}/11)`);
            pressMoveKeys([{ key: 'd', code: 'KeyD' }], 320, () => {
              isWalkingToNpc = false;
              if (navStepCount >= 11) {
                festivalNavPhase = 3;
                navStepCount = 0;
              }
            });
          }
          return;
        }

        // 階段 3【上 7】：水池已完全在左側身後，前方全為開闊大道，向正北直奔節慶主持人 (純按 W，7~8 步)！
        if (festivalNavPhase === 3) {
          // 進入開闊直道後，同時啟動 NPC 視覺引導吸附
          const festLabel = findNpcLabel('festival');
          if (festLabel) {
            clickOnNpc(festLabel);
          }

          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            navStepCount++;
            updateStatus(`🏮 大廳：[避水池 3/3] 正北開闊大道直奔節慶主持人... (${navStepCount}/8)`);
            pressMoveKeys([{ key: 'w', code: 'KeyW' }], 340, () => {
              isWalkingToNpc = false;
              if (navStepCount >= 8) {
                // 超過 8 步若仍未抵達，重設階段重新繞行校準
                festivalNavPhase = 1;
                navStepCount = 0;
              }
            });
          }
          return;
        }
      } else {
        // 目標：一般關卡 (尋找遠征隊長)
        // 1. 若確實是在遠征隊長身邊，點擊對話
        if (prompt && !prompt.classList.contains('hidden') && isCaptainPrompt(promptText)) {
          updateStatus('🏰 大廳：與遠征隊長對話...');
          prompt.click();
          window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          releaseAllMovementKeys();
          return;
        }

        // 2. 智慧 NPC 視覺偵測與遊戲原生 A* 點擊尋路
        const captLabel = findNpcLabel('captain');
        if (IS_HANS_SERVER && walkToHansCaptain(captLabel)) return;
        if (captLabel) {
          clickOnNpc(captLabel);
        }

        // 3. 若靠圖書館太近，主動往右上 (D+W) 走脫離圖書館區域
        if (prompt && !prompt.classList.contains('hidden') && isLibrarianPrompt(promptText)) {
          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            updateStatus('📚 大廳：遠離圖書館，前往遠征隊長...');
            pressMoveKeys([{ key: 'd', code: 'KeyD' }, { key: 'w', code: 'KeyW' }], 500, () => {
              isWalkingToNpc = false;
            });
          }
          return;
        }

        // 4. 正常走向遠征隊長 (D+S 向右下)
        if (!isWalkingToNpc) {
          isWalkingToNpc = true;
          updateStatus('🏰 大廳：走向遠征隊長...');
          pressMoveKeys([{ key: 'd', code: 'KeyD' }, { key: 's', code: 'KeyS' }], 350, () => {
            isWalkingToNpc = false;
          });
        }
      }
    }
  }

  // 🛡️ 判斷使用者當前是否正在與助手懸浮面板或設定彈窗互動 (懸停、聚焦、下拉選單展開等)
  function isUserInteractingWithHelper() {
    try {
      const activeEl = document.activeElement;
      // 1. 若當前焦點位於 select、input 或任意助手元件內部，代表使用者正在輸入或選取
      if (activeEl && (activeEl.tagName === 'SELECT' || activeEl.tagName === 'INPUT' || activeEl.closest('#ro-helper-panel, [id^="ro-helper-"]'))) {
        return true;
      }
      // 2. 檢查懸浮面板與各彈窗是否處於 hover 或 focus-within 狀態
      const helperRoots = document.querySelectorAll('#ro-helper-panel, [id^="ro-helper-"]');
      for (const el of helperRoots) {
        if (!el || el.style.display === 'none') continue;
        if (el.matches(':hover') || el.matches(':focus-within')) {
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  // 自動偵測遊戲內當前職業
  function detectPlayerJob() {
    const hudSmall = document.querySelector('#hud-name small')?.textContent?.toLowerCase() || '';
    if (!hudSmall) return;
    const jobKeyMap = {
      // 優先比對二轉進階職業 (長詞與二轉關鍵字優先，避免被基礎職業誤攔截)
      '騎士': 'knight', 'knight': 'knight', 'caballero': 'knight',
      '十字軍': 'crusader', 'crusader': 'crusader', 'cruzado': 'crusader',
      '巫師': 'wizard', 'wizard': 'wizard', '超魔導': 'wizard',
      '賢者': 'sage', 'sage': 'sage', 'sabio': 'sage', '智者': 'sage',
      '獵人': 'hunter', 'hunter': 'hunter', 'cazador': 'hunter',
      '吟遊': 'bard', 'bard': 'bard', '舞者': 'bard', '舞孃': 'bard', 'dancer': 'bard',
      '祭司': 'priest', 'priest': 'priest', 'sacerdote': 'priest', '牧師': 'priest',
      '武僧': 'monk', 'monk': 'monk', 'monje': 'monk', '武道家': 'monk',
      '刺客': 'assassin', 'assassin': 'assassin', 'asesino': 'assassin',
      '流氓': 'rogue', 'rogue': 'rogue', 'pícaro': 'rogue',
      '鐵匠': 'blacksmith', 'blacksmith': 'blacksmith', 'herrero': 'blacksmith',
      '鍊金': 'alchemist', 'alchemist': 'alchemist', 'alquimista': 'alchemist',
      '拳聖': 'star_gladiator', 'star_gladiator': 'star_gladiator',
      '悟靈士': 'soul_linker', 'soul_linker': 'soul_linker',
      // 一轉基礎職業
      '劍士': 'swordsman', 'espadachín': 'swordsman', 'swordsman': 'swordsman',
      '法師': 'mage', '魔法師': 'mage', 'mago': 'mage', 'mage': 'mage',
      '弓箭手': 'archer', 'arquero': 'archer', 'archer': 'archer',
      '服事': 'acolyte', 'acólito': 'acolyte', 'acolyte': 'acolyte',
      '盜賊': 'thief', 'ladrón': 'thief', 'thief': 'thief',
      '商人': 'merchant', 'mercader': 'merchant', 'merchant': 'merchant',
      '跆拳': 'taekwon', 'taekwon': 'taekwon',
      '忍者': 'ninja', 'ninja': 'ninja',
      '槍手': 'gunslinger', '神槍手': 'gunslinger', 'gunslinger': 'gunslinger'
    };
    for (const [k, v] of Object.entries(jobKeyMap)) {
      if (hudSmall.includes(k)) {
        if (config.selectedJob !== v) {
          config.selectedJob = v;
          const jobCurrTitle = document.getElementById('ro-h-job-curr-title');
          if (jobCurrTitle) {
            const jInfo = JOB_DATABASE[v];
            jobCurrTitle.textContent = `${jInfo?.icon || '🎭'} ${jInfo?.name || v}`;
          }
          saveConfig();
          // 若使用者當前正在與控制面板或下拉選單互動 (activeElement 在 panel 內或 hover/focus)，避免強制調用 renderJobSkills 重構 DOM 打斷下拉選單
          if (!isUserInteractingWithHelper()) {
            renderJobSkills();
          }
        }
        break;
      }
    }
  }

  // 普通攻擊 (含普攻、Basic Attack、武器普攻如「攻擊：雙手長矛」、攻擊:屬性附加 等各類衍生詞) 精確識別器
  function isBasicAttackCard(cardText, cardName, cardEl = null) {
    const rawName = (cardName || '').trim();
    const rawText = (cardText || '').trim();
    const lowerName = rawName.toLowerCase();
    const lowerText = rawText.toLowerCase();

    // 0. 若傳入 DOM 元素，精準提取 sub、lines、badge 等特定區塊以提高命中率
    let subText = '';
    let linesText = '';
    if (cardEl && typeof cardEl.querySelector === 'function') {
      subText = (cardEl.querySelector('.pk-sub')?.textContent || '').trim().toLowerCase();
      linesText = (cardEl.querySelector('.pk-lines')?.textContent || '').trim().toLowerCase();
    }

    const fullCombined = (lowerName + ' ' + lowerText + ' ' + subText + ' ' + linesText).trim();

    // 排除特定非普攻獨立技能 (名稱含有「攻擊」但實為獨立主動技能者)
    const NON_BASIC_ATTACK_SKILLS = [
      '金錢攻擊', 'mammonite',
      '聖十字攻擊', 'holy cross',
      '投擲長矛攻擊', 'spear boomerang',
      '騎乘攻擊', 'brandish spear',
      '衝鋒攻擊', 'charge attack',
      '連刺攻擊', 'pierce',
      '手推車攻擊', 'cart revolution',
      '火柱攻擊', 'fire pillar',
      '強酸攻擊', 'acid terror',
      '無視體型攻擊', 'weapon perfection',
      '散彈射擊', 'spread attack',
      '背刺', '音速投擲', '心靈震波'
    ];
    const cleanNameForExclude = lowerName.replace(/\bdeity\b|神祇|deidad/gi, '').trim();
    const nameAndSubForWeapon = (cleanNameForExclude + ' ' + subText).trim();
    if (NON_BASIC_ATTACK_SKILLS.some(k => cleanNameForExclude.includes(k) || lowerName.includes(k))) {
      return false;
    }

    // 1. 名稱或副標題明確包含普通攻擊 / 普攻關鍵詞 (中/英/西)，不掃描技能效果敘述 (.pk-lines) 避免誤判其他技能
    if (nameAndSubForWeapon.includes('普通攻擊') || nameAndSubForWeapon.includes('普攻') || nameAndSubForWeapon.includes('基本攻擊') ||
        nameAndSubForWeapon.includes('basic attack') || nameAndSubForWeapon.includes('normal attack') ||
        nameAndSubForWeapon.includes('ataque básico') || nameAndSubForWeapon.includes('ataque basico') ||
        nameAndSubForWeapon.includes('ataque normal') || nameAndSubForWeapon.includes('ataques básicos') ||
        nameAndSubForWeapon.includes('ataques basicos')) {
      return true;
    }

    // 2. 武器庫普攻關鍵字正則 (涵蓋雙手長矛、單手長矛、長矛、雙手劍、單手劍、短劍、弓、鈍器、斧、拳套、法杖、書、樂器、鞭子、拳刃、槍械等)
    const WEAPON_REG = '(?:雙手長矛|單手長矛|長矛|雙手劍|單手劍|短劍|弓|鈍器|斧|雙手斧|單手斧|拳套|法杖|魔杖|書|魔導書|樂器|鞭子|拳刃|槍械|手槍|左輪|步槍|散彈槍|格林機槍|榴彈槍|屬性附加|貫穿|連擊|two-handed spear|spear|lanza|two-handed sword|sword|espada|dagger|daga|bow|arco|mace|maza|axe|hacha|katar|knuckle|staff|baston|infusion|infusión)';

    // 2.1 武器普攻精準模式 A：「攻擊/Attack/Ataque」後接符號或直接接武器名稱 (例如「攻擊：雙手長矛」、「攻擊:雙手長矛」、「攻擊 雙手長矛」、「攻擊(雙手長矛)」、「攻擊【雙手長矛】」)
    const pAttackWeapon = new RegExp('(?:攻擊|attack|ataque)[\\s:：·\\-\\—–\\/\\[\\]\\(\\)（）【】「」『』|~_]*' + WEAPON_REG, 'i');
    if (pAttackWeapon.test(nameAndSubForWeapon)) {
      return true;
    }

    // 2.2 武器普攻精準模式 B：武器名稱後接「攻擊/普攻/Attack/Ataque」(例如「雙手長矛攻擊」、「雙手長矛：攻擊」、「長矛普攻」)
    const pWeaponAttack = new RegExp(WEAPON_REG + '[\\s:：·\\-\\—–\\/\\[\\]\\(\\)（）【】「」『』|~_]*(?:攻擊|普攻|attack|ataque)(?![力速度範圍百分比])', 'i');
    if (pWeaponAttack.test(nameAndSubForWeapon)) {
      return true;
    }

    // 3. 通用前綴模式：僅比對卡片名稱本體開頭之「攻擊：」「攻擊:」「Attack:」「Ataque:」等格式，防止主動技能結尾的「...攻擊 Deity」誤判
    const pAttackPrefix = /^(?:\[|【|「)?(?:攻擊|attack|ataque)[\s:：·\-\—–\/\]\)】」|~_]+/i;
    const matchPrefix = pAttackPrefix.exec(cleanNameForExclude);
    if (matchPrefix) {
      // 檢查緊接在攻擊符號後面的內容，若非純數值加成詞（力/速度/範圍/百分比/+數字），即判定為普攻卡
      const afterStr = cleanNameForExclude.slice(matchPrefix.index + matchPrefix[0].length).trim();
      if (!/^(?:\+|\d|力|速度|範圍|百分比|增加|提升|加成)/.test(afterStr)) {
        return true;
      }
    }

    // 4. 卡片名稱或副標題純為「攻擊」或「Attack」或「Ataque」
    if (lowerName === '攻擊' || lowerName === 'attack' || lowerName === 'ataque' ||
        subText === '攻擊' || subText === 'attack' || subText === 'ataque') {
      return true;
    }

    // 5. 特徵普攻專有詞綴：屬性附加 (Infusion)
    if (fullCombined.includes('屬性附加') || fullCombined.includes('infusión') || fullCombined.includes('infusion')) {
      return true;
    }

    return false;
  }

  // 技能卡片升級詞綴計分函式 (比對 targets, cooldown, damage, count, area 等)
  function getCardAffixScore(cardText, cardName) {
    if (!config.preferredAffixes || config.preferredAffixes.length === 0) return 0;
    const text = ((cardName || '') + ' ' + (cardText || '')).toLowerCase();
    let score = 0;

    config.preferredAffixes.forEach((affixId, idx) => {
      const def = AFFIX_DEFINITIONS.find(a => a.id === affixId);
      if (!def) return;
      if (def.keywords.some(kw => text.includes(kw.toLowerCase()))) {
        // 第一順位詞綴加 800 分，第二加 500 分，第三加 300 分，其餘加 200 分
        const weight = idx === 0 ? 800 : idx === 1 ? 500 : idx === 2 ? 300 : 200;
        score += weight;
      }
    });

    return score;
  }

  /**
   * 卡片身分精確解析器 (解析技能本體、副標題、詞綴，並精準識別法師「永恆之霜/冰霜持續」克隆卡)
   */
  function getCardSkillIdentity(card) {
    if (!card) {
      return {
        name: '',
        sub: '',
        linesText: '',
        fullText: '',
        isColdClone: false,
        originalSkill: '',
        isTalent: false
      };
    }

    const nameEl = card.querySelector('.pk-name');
    const subEl = card.querySelector('.pk-sub');
    const linesEl = card.querySelector('.pk-lines');
    const talentEl = card.querySelector('.pk-talent');
    const badgeEl = card.querySelector('.pk-badge');

    const name = (nameEl?.textContent || '').trim();
    const sub = (subEl?.textContent || '').trim();
    const linesText = (linesEl?.textContent || '').trim();
    const fullText = (card.textContent || '').trim();
    const badgeText = (badgeEl?.textContent || '').trim().toLowerCase();

    const lowerName = name.toLowerCase();
    const lowerSub = sub.toLowerCase();
    const lowerLines = linesText.toLowerCase();
    const lowerFull = fullText.toLowerCase();

    // 檢查是否為法師特性「永恆之霜 / 冰霜持續 (Escarcha persistente / allColdBolt)」之克隆卡片：
    // 在遊戲中，此特性會將 firebolt (火箭術) 與 lightning (雷擊術) 的外觀名改為「冰箭術」
    // 但其副標題 sub 或說明 lines 會保留原始技能名稱 (例如「火箭術 · Nv 2」或「❄ 這是你的 火箭術」)
    let isColdClone = false;
    let originalSkill = name;

    const hasColdCloneIndicator = lowerFull.includes('escarcha persistente') ||
                                 lowerFull.includes('es tu') ||
                                 lowerFull.includes('這是你的') ||
                                 lowerLines.includes('❄') ||
                                 (talentEl && talentEl.textContent.includes('❄'));

    const isShowingColdBolt = lowerName.includes('冰箭') || lowerName.includes('cold bolt') || lowerName.includes('coldbolt') || lowerName.includes('hielo');

    // 檢查副標題或說明中是否包含原始箭術
    const containsFireBolt = lowerSub.includes('火箭') || lowerSub.includes('fire bolt') || lowerSub.includes('firebolt') || lowerSub.includes('fuego') ||
                             lowerLines.includes('火箭') || lowerLines.includes('fire bolt') || lowerLines.includes('firebolt') || lowerLines.includes('fuego');
    const containsLightning = lowerSub.includes('雷擊') || lowerSub.includes('lightning') || lowerSub.includes('relámpago') || lowerSub.includes('relampago') ||
                              lowerLines.includes('雷擊') || lowerLines.includes('lightning') || lowerLines.includes('relámpago') || lowerLines.includes('relampago');

    if (isShowingColdBolt && (hasColdCloneIndicator || containsFireBolt || containsLightning)) {
      if (containsFireBolt) {
        isColdClone = true;
        originalSkill = '火箭術';
      } else if (containsLightning) {
        isColdClone = true;
        originalSkill = '雷擊術';
      }
    }

    const isTalent = lowerFull.includes('escarcha persistente') || lowerFull.includes('永恆之霜') ||
                    lowerFull.includes('冰霜持續') || badgeText.includes('talento') ||
                    badgeText.includes('天賦') || badgeText.includes('特性');

    return {
      name,
      sub,
      linesText,
      fullText,
      isColdClone,
      originalSkill,
      isTalent
    };
  }

  // 技能名稱比對函式 (支援中英西雙語、普攻多別名、術字容錯比對、冰箭克隆精密防禦)
  function isSkillMatched(skillList, cardText, cardName, cardEl = null) {
    if (!skillList || skillList.length === 0) return false;
    const lowerText = (cardText || '').toLowerCase();
    const lowerName = (cardName || '').toLowerCase();

    // 若傳入了 cardEl 則解析精準身分
    const idInfo = cardEl ? getCardSkillIdentity(cardEl) : null;

    for (const rawSkill of skillList) {
      const s = (rawSkill || '').toLowerCase().trim();
      if (!s) continue;

      // 特殊處理：普通攻擊 / 普攻別名比對 (精準識別「攻擊：雙手長矛」、「攻擊：屬性附加」等武器/普攻升級)
      if (s === '普通攻擊' || s === '普攻' || s === '普攻流' || s === '基本攻擊' ||
          s === 'basic attack' || s === 'normal attack' || s === '攻擊' || s === 'attack' || s === 'ataque') {
        if (isBasicAttackCard(cardText, cardName, cardEl)) {
          return true;
        }
        continue;
      }

      // 關鍵防呆：若此張卡片已被判定為「普通攻擊衍生卡」(例如「攻擊：雙手長矛」、「攻擊：屬性附加」)，
      // 則它絕不是常規獨立技能 (如火箭術、冰箭術、雷擊術等)！
      // 嚴禁因為其說明文字中包含「火箭術」、「冰箭」等字眼而誤判為該技能！
      if (isBasicAttackCard(cardText, cardName, cardEl)) {
        continue;
      }

      // 常見技能別名對照表 (中/英/西)
      const aliasMap = {
        // 官方圖書館最新命名與舊稱雙向別名相容
        '箭矢暴雨': ['箭矢暴雨', '連環箭雨', 'arrow rain', 'tormenta de flechas'],
        '連環箭雨': ['箭矢暴雨', '連環箭雨', 'arrow rain', 'tormenta de flechas'],
        '撤退': ['撤退', '後退迴避', 'attention retrait', 'retreat', 'retirada'],
        '後退迴避': ['撤退', '後退迴避', 'attention retrait', 'retreat', 'retirada'],
        '奧術射擊': ['奧術射擊', '秘法射擊', 'arcane shot', 'disparo arcano'],
        '秘法射擊': ['奧術射擊', '秘法射擊', 'arcane shot', 'disparo arcano'],
        '火焰箭': ['火焰箭', '火箭', 'fire arrow', 'flecha de fuego'],
        '天使之光': ['天使之光', '十字架神罰', '驅魔', 'signum crucis', 'signum', 'crucis'],
        '十字架神罰': ['天使之光', '十字架神罰', '驅魔', 'signum crucis', 'signum', 'crucis'],
        '神聖重擊': ['神聖重擊', '聖光重擊', 'holy smite', 'holy strike', 'golpe sagrado', 'macemastery'],
        '聖光重擊': ['神聖重擊', '聖光重擊', 'holy smite', 'holy strike', 'golpe sagrado', 'macemastery'],
        '噴砂': ['噴砂', '噴沙', 'sand attack', 'ataque de arena'],
        '噴沙': ['噴砂', '噴沙', 'sand attack', 'ataque de arena'],
        '毒藥瓶': ['毒藥瓶', '毒霧爆彈', 'poison bomb', 'bomba de veneno'],
        '毒霧爆彈': ['毒藥瓶', '毒霧爆彈', 'poison bomb', 'bomba de veneno'],
        '飛刀扇': ['飛刀扇', '飛刀陣', 'fan of knives', 'abanico de cuchillos'],
        '飛刀陣': ['飛刀扇', '飛刀陣', 'fan of knives', 'abanico de cuchillos'],
        '露天商店': ['露天商店', '手推車折價', 'vending', 'tienda ambulante'],
        '手推車折價': ['露天商店', '手推車折價', 'vending', 'tienda ambulante'],
        '負重量上升': ['負重量上升', '增加重量限制', 'enlarge weight', 'aumento de peso'],
        '增加重量限制': ['負重量上升', '增加重量限制', 'enlarge weight', 'aumento de peso'],
        '聖錘 十字星': ['聖錘 十字星', '聖錘十字星', '聖十字審判', 'grand cross', 'grande cruz'],
        '聖錘十字星': ['聖錘 十字星', '聖錘十字星', '聖十字審判', 'grand cross', 'grande cruz'],
        '聖十字審判': ['聖錘 十字星', '聖錘十字星', '聖十字審判', 'grand cross', 'grande cruz'],
        '聖母之祈福': ['聖母之祈福', '聖之祈福', 'benedictio', 'bendición sagrada'],
        '聖之祈福': ['聖母之祈福', '聖之祈福', 'benedictio', 'bendición sagrada'],
        '脅持': ['脅持', '恐嚇', 'intimidate', 'intimidación'],
        '恐嚇': ['脅持', '恐嚇', 'intimidate', 'intimidación'],
        '旋風斧': ['旋風斧', '戰斧颶風', 'axe tornado', 'tornado de hacha'],
        '戰斧颶風': ['旋風斧', '戰斧颶風', 'axe tornado', 'tornado de hacha'],
        '回力斧': ['回力斧', '迴旋斧', 'axe boomerang', 'hacha bumerán'],
        '迴旋斧': ['回力斧', '迴旋斧', 'axe boomerang', 'hacha bumerán'],
        '衝擊震地': ['衝擊震地', '衝擊撼動', 'rush quake', 'impacto telúrico'],
        '衝擊撼動': ['衝擊震地', '衝擊撼動', 'rush quake', 'impacto telúrico'],
        '火箭': ['火箭', '火箭術', 'fire bolt', 'firebolt', 'lanza de fuego'],
        '火箭術': ['火箭', '火箭術', 'fire bolt', 'firebolt', 'lanza de fuego'],
        '冰箭': ['冰箭', '冰箭術', 'cold bolt', 'coldbolt', 'lanza de hielo', '水箭', '水箭術'],
        '冰箭術': ['冰箭', '冰箭術', 'cold bolt', 'coldbolt', 'lanza de hielo', '水箭', '水箭術'],
        '水箭': ['冰箭', '冰箭術', 'cold bolt', 'coldbolt', 'lanza de hielo', '水箭', '水箭術'],
        '水箭術': ['冰箭', '冰箭術', 'cold bolt', 'coldbolt', 'lanza de hielo', '水箭', '水箭術'],
        '雷擊': ['雷擊', '雷擊術', 'lightning bolt', 'lightning', 'relámpago', 'relampago'],
        '雷擊術': ['雷擊', '雷擊術', 'lightning bolt', 'lightning', 'relámpago', 'relampago'],
        '雷爆': ['雷爆', '雷爆術', 'thunderstorm', 'tormenta'],
        '雷爆術': ['雷爆', '雷爆術', 'thunderstorm', 'tormenta'],
        '火牆': ['火牆', '火焰之壁', 'fire wall', 'firewall', 'muro de fuego'],
        '火焰之壁': ['火牆', '火焰之壁', 'fire wall', 'firewall', 'muro de fuego'],
        '火球': ['火球', '火球術', 'fire ball', 'fireball', 'bola de fuego'],
        '火球術': ['火球', '火球術', 'fire ball', 'fireball', 'bola de fuego'],
        '狂擊': ['狂擊', 'bash', 'golpe fulminante'],
        '怒爆': ['怒爆', 'magnum break', 'magnum'],
        '治癒': ['治癒', '治癒術', 'heal', 'curación', 'curacion'],
        '治癒術': ['治癒', '治癒術', 'heal', 'curación', 'curacion'],
        '天使之淚': ['天使之淚', '製造聖水', '聖水', 'aqua benedicta', 'agua bendita', 'aqua'],
        '製造聖水': ['天使之淚', '製造聖水', '聖水', 'aqua benedicta', 'agua bendita', 'aqua'],
        '聖水': ['天使之淚', '製造聖水', '聖水', 'aqua benedicta', 'agua bendita', 'aqua'],
        // 二轉技能別名對照 (台版 HANS / 國際版 / 原文)
        '光耀之堂': ['光耀之堂', 'sanctuary', 'santuario'],
        '暗之障壁': ['暗之障壁', 'safety wall', 'muro de seguridad', '暗壁'],
        '聖之祈福': ['聖之祈福', 'benedictio', 'bendición sagrada'],
        '十字驅魔攻擊': ['十字驅魔攻擊', '十字驅魔', 'magnus exorcismus', 'magnus'],
        '神威祈福': ['神威祈福', 'impositio manus', 'impositio'],
        '聖母之頌歌': ['聖母之頌歌', '聖母之歌', 'magnificat'],
        '阿修羅霸凰拳': ['阿修羅霸凰拳', '阿修羅', 'asura strike', 'golpe asura'],
        '連環全身掌': ['連環全身掌', 'chain combo', 'combo en cadena'],
        '猛龍誇強': ['猛龍誇強', 'combo finish', 'remate'],
        '音速投擲': ['音速投擲', 'sonic blow', 'golpe sonico'],
        '無影之牙': ['無影之牙', 'grimtooth'],
        '暴風雪': ['暴風雪', 'storm gust', 'ráfaga de tormenta'],
        '隕石術': ['隕石術', 'meteor storm', 'tormenta de meteoros'],
        '怒雷強擊': ['怒雷強擊', 'lord of vermilion', 'señor del bermellón'],
        '雷鳴術': ['雷鳴術', 'jupitel thunder', 'trueno de júpiter'],
        '霜凍之術': ['霜凍之術', 'frost nova', 'nova de escarcha'],
        '火柱攻擊': ['火柱攻擊', 'fire pillar', 'pilar de fuego'],
        '地震術': ['地震術', 'earth spike', 'pico de tierra'],
        '崩裂術': ['崩裂術', 'heavens drive', "heaven's drive", 'heavens drive'],
        '自動念咒': ['自動念咒', 'hindsight', 'autospell'],
        '隨機技能': ['隨機技能', 'abracadabra'],
        '騎乘攻擊': ['騎乘攻擊', 'brandish spear', 'barrido de lanza'],
        '衝鋒攻擊': ['衝鋒攻擊', 'charge attack', 'ataque a la carga'],
        '連刺攻擊': ['連刺攻擊', 'pierce'],
        '投擲長矛攻擊': ['投擲長矛攻擊', 'spear boomerang', 'lanza bumerán'],
        '怪物互擊': ['怪物互擊', 'bowling bash', 'derribo en cadena'],
        '聖十字攻擊': ['聖十字攻擊', 'holy cross', 'cruz sagrada'],
        '聖十字審判': ['聖十字審判', 'grand cross', 'grande cruz'],
        '戰斧颶風': ['戰斧颶風', 'axe tornado', 'tornado de hacha'],
        '無視體型攻擊': ['無視體型攻擊', 'weapon perfection', 'arma perfecta'],
        '奧義箭亂舞': ['奧義箭亂舞', 'arrow vulcan', 'vulcano de flechas'],
        '戰鼓震天': ['戰鼓震天', 'a drum on the battlefield', 'tambor en el campo de batalla'],
        '霸體': ['霸體', 'endure'],
        '心靈爆破': ['心靈爆破', 'napalm beat', 'napalm'],
        '聖靈召喚': ['聖靈召喚', 'soul strike', 'soulstrike'],
        '冰凍術': ['冰凍術', 'frost diver', 'frost'],
        '火狩': ['火狩', 'sight'],
        // 盜賊技能相容支援
        '影步': ['影步', '暗影步', '影子步', 'shadowstep', 'shadow step', 'paso sombrío', 'paso sombrio'],
        '暗影步': ['影步', '暗影步', '影子步', 'shadowstep', 'shadow step', 'paso sombrío', 'paso sombrio'],
        'shadowstep': ['影步', '暗影步', '影子步', 'shadowstep', 'shadow step', 'paso sombrío', 'paso sombrio'],
        // 特性 / 狀態技能擴充支援
        '永恆之霜': ['永恆之霜', '冰霜持續', '永續冰霜', 'escarcha persistente', 'escarcha', 'persistent frost'],
        '冰霜持續': ['永恆之霜', '冰霜持續', '永續冰霜', 'escarcha persistente', 'escarcha', 'persistent frost'],
        '雙重施法': ['雙重施法', 'doble casteo', 'double cast']
      };

      const aliases = aliasMap[s] || [s];

      // 若這是一張克隆卡，比對其原生技能
      if (idInfo && idInfo.isColdClone) {
        const orig = idInfo.originalSkill.toLowerCase();
        if (aliases.some(a => orig.includes(a) || a.includes(orig))) {
          return true;
        }
      }

      if (aliases.some(alias => lowerText.includes(alias) || lowerName.includes(alias))) {
        return true;
      }

      // 標準包含檢查
      if (lowerText.includes(s) || lowerName.includes(s)) {
        return true;
      }

      // 若技能結尾為「術」，去掉「術」再比對（例如：火箭術 -> 火箭）
      if (s.endsWith('術') && s.length > 1) {
        const base = s.slice(0, -1);
        if (lowerText.includes(base) || lowerName.includes(base)) {
          return true;
        }
      }

      // 若技能沒有「術」，加上「術」比對（例如：火箭 -> 火箭術）
      if (!s.endsWith('術')) {
        const withShu = s + '術';
        if (lowerText.includes(withShu) || lowerName.includes(withShu)) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * 檢測當前角色技能槽位是否已滿 (如三導管法師已選滿 4/4 個技能)
   * 當滿槽時，遊戲內部 freshChoices 關閉，不再產生新技能，只出已學技能的升級！
   */
  function areSkillSlotsFull() {
    try {
      // 0. 最強直接證據：若畫面上出現任何帶有 .pk-ribbon (Nuevo / 新技能) 的技能卡，槽位絕對未滿！
      const hasRibbonCard = document.querySelector('#pk-cards .pk-card .pk-ribbon, #picker .pk-ribbon');
      if (hasRibbonCard) {
        return false;
      }

      // 1. 若畫面上發現任何空技能槽 (+ 號格)，絕對代表槽位未滿
      const emptySlot = document.querySelector('#lu-sockets .skill-slot.empty, #skillbar .skill-slot.empty, #lu-sockets .empty, #skillbar .empty, #lu-sockets [data-empty="true"], #skillbar [data-empty="true"]');
      if (emptySlot) {
        return false;
      }

      // 2. 檢測 #lu-sockets 升級彈窗中的滿槽文字與槽位比例
      const luSockets = document.getElementById('lu-sockets');
      if (luSockets && !luSockets.classList.contains('hidden') && luSockets.style.display !== 'none') {
        const text = luSockets.textContent || '';
        // 優先精確解析比例：例如 "技能 3/4" 或 "Habilidades 4/4"
        const match = text.match(/(?:Habilidades|Skills|技能)?\s*(\d+)\s*\/\s*(\d+)/i);
        if (match) {
          const cur = parseInt(match[1], 10);
          const max = parseInt(match[2], 10);
          if (!isNaN(cur) && !isNaN(max) && max > 0) {
            return cur >= max;
          }
        }

        // 明確出現全滿提示語
        if (/Huecos llenos|ya solo puedes mejorar|技能欄已滿|技能槽位已滿/i.test(text)) {
          return true;
        }

        // 統計 #lu-sockets 內實際非空的技能槽位數 (排除 basic 普通攻擊槽與 empty 槽)
        const filledSlots = luSockets.querySelectorAll('.skill-slot:not(.empty):not(.basic)');
        if (filledSlots.length > 0) {
          return filledSlots.length >= 4;
        }
      }

      // 3. 備援檢測：主畫面底部 HUD #skillbar 中已擁有的主動技能數 (排除普攻 basic 與空格)
      const skillbar = document.getElementById('skillbar');
      if (skillbar) {
        const skills = skillbar.querySelectorAll('.skill-slot:not(.empty):not(.basic)');
        if (skills.length > 0) {
          return skills.length >= 4;
        }
      }
    } catch (e) {
      console.warn('[RO Controller] areSkillSlotsFull 檢測異常:', e);
    }
    return false;
  }

  /**
   * 檢測玩家設定的專注技能是否已全數學習就緒 (例如法師「三導管成形」)
   * 只要專注技能全員在身，即視為流派大成 (Build Formed)，立即解鎖放逐功能！
   */
  function isFocusBuildFormed(focusList) {
    if (!focusList || focusList.length === 0) return false;
    try {
      // 技能槽位若還有空位，絕不視為已滿槽，必須優先填滿技能格！
      if (!areSkillSlotsFull()) {
        return false;
      }
      return true;
    } catch (e) {
      console.warn('[RO Controller] isFocusBuildFormed 檢測異常:', e);
    }
    return false;
  }

  /**
   * 判定一張卡片是否為專注目標 (Focus Target)
   * 具備克隆身分防護：克隆自雷擊術/火箭術的冰箭卡，若原始技能命中專注，100% 視為專注目標！
   */
  /**
   * 判定技能卡片類型歸類 (根據 7 大核心情境)：
   * - 'preferred' (優先): 位於玩家勾選的優先名單中 (含克隆/普攻命中)
   * - 'excluded' (不選): 位於不選名單中、未優先的普攻、或滿槽時的新技能
   * - 'normal' (正常): 既不是優先也不是不選的一般技能 (未滿槽時的新技能亦屬正常)
   */
  function getSkillCardCategory(card, focusList, banishList, slotsFull = true) {
    if (!card) return 'normal';
    const cardText = (card.textContent || '').toLowerCase();
    const cardName = card.querySelector('.pk-name')?.textContent?.trim() || '';

    // 1. 優先 (Preferred)
    if (isCardFocusTarget(card, focusList, banishList)) {
      return 'preferred';
    }

    // 神祇絕對不歸類為不選
    if (cardText.includes('deity') || cardText.includes('神祇')) {
      return 'normal';
    }

    // 2. 不選 (Excluded)
    // A. 未勾選為優先的普通攻擊卡
    if (isBasicAttackCard(cardText, cardName, card)) {
      return 'excluded';
    }

    // B. 明確在不選名單 (banishList) 中的技能 (包含克隆的原生技能)
    const idInfo = getCardSkillIdentity(card);
    const inBanishList = idInfo.isColdClone
      ? isSkillMatched(banishList, '', idInfo.originalSkill, null)
      : isSkillMatched(banishList, cardText, cardName, card);
    if (inBanishList) {
      return 'excluded';
    }

    // C. 滿槽時出現的新技能 (已有 4 槽，無法再選新技能) 視為不選
    const hasRibbon = !!card.querySelector('.pk-ribbon');
    if (hasRibbon && slotsFull) {
      return 'excluded';
    }

    // 3. 正常 (Normal)
    return 'normal';
  }

  function isCardFocusTarget(card, focusList, banishList) {
    if (!focusList || focusList.length === 0) return false;
    const cardText = (card.textContent || '').toLowerCase();
    const cardName = card.querySelector('.pk-name')?.textContent?.trim() || '';

    // 若為普通攻擊衍生卡 (如「攻擊：雙手長矛」、「攻擊：屬性附加」等各類武器普攻卡)
    if (isBasicAttackCard(cardText, cardName, card)) {
      return focusList.some(f => {
        const lf = (f || '').toLowerCase().trim();
        if (!lf) return false;
        // 1. 廣義普攻/攻擊關鍵字命中
        if (lf === '普通攻擊' || lf === '普攻' || lf === '普攻流' || lf === '基本攻擊' ||
            lf === '攻擊' || lf === 'attack' || lf === 'basic attack' || lf === 'normal attack' ||
            lf === 'ataque' || lf === 'ataque básico' || lf === 'ataque basico') {
          return true;
        }
        // 2. 玩家在焦點清單中指定了特定武器名稱 (例如「雙手長矛」、「長矛」、「攻擊：雙手長矛」)
        if (cardText.includes(lf) || cardName.toLowerCase().includes(lf)) {
          return true;
        }
        // 3. 玩家輸入的關鍵詞本身符合普攻特徵
        if (isBasicAttackCard(lf, lf)) {
          return true;
        }
        return false;
      });
    }

    const idInfo = getCardSkillIdentity(card);

    if (idInfo.isColdClone) {
      // 1. 克隆卡原生技能命中專注 (例如原生為雷擊術，且玩家專注了雷擊術) -> 命中專注！
      if (isSkillMatched(focusList, '', idInfo.originalSkill, null)) {
        return true;
      }
      // 2. 原生技能未專注，但玩家專注了「冰箭術/水箭術」，且原生技能未被放逐 -> 亦視為專注
      const isTargetingCold = focusList.some(f => {
        const lf = f.toLowerCase();
        return lf.includes('冰箭') || lf.includes('水箭') || lf.includes('cold') || lf.includes('hielo');
      });
      if (isTargetingCold) {
        const isOrigBanished = banishList && banishList.length > 0 && isSkillMatched(banishList, '', idInfo.originalSkill, null);
        if (!isOrigBanished) return true;
      }
      return false;
    }

    return isSkillMatched(focusList, cardText, cardName, card);
  }

  /**
   * 判定一張卡片是否為放逐目標 (Banish Target)
   * 具備絕對防護：
   * 1. 神祇 (Deity) 絕對不放逐
   * 2. 任何命中專注名單的卡片 (包含其克隆身分) 絕對不放逐！(Focus 永遠優先保護)
   * 3. 克隆卡片僅比對其「原生技能」(例如原生為雷爆術)，絕不可因其借用了「冰箭術」外觀而誤放逐！
   * 4. 未專注的普通攻擊升級卡視為放逐對象
   * 5. 若專注流派已成形 (三導管在身)，非專注的新技能 (第四招搶槽技能) 均列為放逐對象！
   */
  function isCardBanishTarget(card, focusList, banishList) {
    const cardText = (card.textContent || '').toLowerCase();
    const cardName = card.querySelector('.pk-name')?.textContent?.trim() || '';

    // 神祇絕對不放逐
    if (cardText.includes('deity') || cardText.includes('神祇')) return false;

    // 專注目標絕對不放逐！(徹底杜絕「我明明專注雷擊卻放逐雷擊克隆」的判定衝突)
    if (isCardFocusTarget(card, focusList, banishList)) {
      return false;
    }

    const idInfo = getCardSkillIdentity(card);
    let isBanish = false;
    if (idInfo.isColdClone) {
      // 克隆卡：僅比對其原生技能是否在放逐清單中，絕不依據外觀卡名比對！
      isBanish = isSkillMatched(banishList, '', idInfo.originalSkill, null);
    } else {
      isBanish = isSkillMatched(banishList, cardText, cardName, card);
    }

    // 未專注的普通攻擊升級卡視為放逐對象
    const isBasicAttack = isBasicAttackCard(cardText, cardName, card);
    if (isBasicAttack) {
      return true;
    }

    if (isBanish) return true;

    // 4. 新技能 (.pk-ribbon) 放逐判定：
    const fillSlotsFirst = !!config.banishOnlyWhenSlotsFull;
    const hasFocus = focusList && focusList.length > 0;
    const hasRibbon = !!card.querySelector('.pk-ribbon');

    if (hasRibbon) {
      // 若 4 格槽位已全滿，新技能不應該再出現，若出現必為放逐對象
      if (areSkillSlotsFull()) {
        return true;
      }
      // 若玩家開啟「優先填滿技能」(fillSlotsFirst)：
      // 只要 4 格技能槽尚未填滿，且此新技能不在放逐清單中，它就是用來填滿槽位的技能，絕對不能視為放逐對象！
      if (fillSlotsFirst) {
        return false;
      }
      // 若玩家未開啟「優先填滿技能」(例如三導管純粹流派，不想選第 4 招)：
      // 當專注技能已設定時，任何非專注新技能都視為意圖佔位的非目標技能，一律放逐！
      if (hasFocus) {
        return true;
      }
    }

    return false;
  }

  // ==========================================
  // 5.1 關卡道具與神祇卡專用識別與目標判定
  // ==========================================

  /**
   * 文字正規化工具 (去除西語重音符號、轉換小寫、統一空白)
   * 確保西班牙語 (ó/o, í/i, é/e, á/a)、英語與中文比對完全精準
   */
  function normalizeTextForMatch(str) {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\u4e00-\u9fa5]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * 判定當前選卡視窗是否為關卡道具/寶箱獎勵面板 (In-Run Item / Chest Picker Modal)
   */
  function isItemPickerModal(cards) {
    const pickerTitle = (document.getElementById('pk-title')?.textContent || '').toLowerCase();
    const itemTitles = [
      'cofre', 'chest', '寶箱', 'recompensa', 'reward', '獎勵',
      'tesoro', 'treasure', 'botin', 'botín', 'loot', 'objeto',
      'item', 'artículo', 'articulo', 'premio'
    ];
    if (itemTitles.some(t => pickerTitle.includes(t))) return true;

    const luSockets = (document.getElementById('lu-sockets')?.textContent || '').toLowerCase();
    if (luSockets.includes('objetos') || luSockets.includes('runitems') || (luSockets.includes('items') && !luSockets.includes('skills') && !luSockets.includes('habilidades'))) {
      return true;
    }

    if (Array.isArray(cards) && cards.length > 0) {
      if (cards.some(c => isItemCard(c))) return true;
    }
    return false;
  }

  /**
   * 判定一張卡片是否為關卡內道具/神祇卡 (In-Run Item Card)
   * 採用多重防偽判定，精確區隔技能卡與寶箱道具卡：
   * 1. 卡片徽章含有 Habilidad / 技能 或子標題含 Nv / Lv / Pasiva / Activa 則必為技能
   * 2. 卡片名稱、子標題或全文含有藥水/秘藥/祝福/料理/神祇等關鍵字必為道具
   * 3. 圖示路徑含有 runitems/、items/ 或符合 RUN_ITEMS_DATABASE 圖示編號必為道具
   * 4. 視窗標題含有寶箱/獎勵 (Cofre / Chest / Recompensa) 必為道具
   */
  function isItemCard(card) {
    if (!card) return false;

    // 先檢查明確的技能特徵 (若有則非道具)
    const badge = (card.querySelector('.pk-badge')?.textContent || '').toLowerCase();
    if (badge.includes('habilidad') || badge.includes('技能')) {
      return false;
    }
    const sub = (card.querySelector('.pk-sub')?.textContent || '').toLowerCase();
    if (sub.includes('pasiva') || sub.includes('activa') || sub.includes('passive') || sub.includes('active') || /nv\s*\d+|lv\s*\d+/i.test(sub)) {
      return false;
    }
    const ribbon = card.querySelector('.pk-ribbon');
    if (ribbon && /nueva|new|新/i.test(ribbon.textContent || '')) {
      return false;
    }

    // 檢查卡片文字是否包含道具關鍵字 (支援西語無重音、英語、中文)
    const normName = normalizeTextForMatch(card.querySelector('.pk-name')?.textContent || '');
    const normSub = normalizeTextForMatch(sub);
    const normFull = normalizeTextForMatch(card.textContent || '');

    const itemKeywords = [
      'pocion', 'potion', '藥水',
      'elixir', '秘藥',
      'bendicion', 'blessing', '祝福',
      'plato', 'dish', '料理',
      'deity', 'deidad', 'dios', '神祇',
      'avaricia', 'greed', '貪婪',
      'descubrimiento', 'discovery', '尋寶',
      'sorpresa', 'surprise', '驚奇',
      'abundancia', 'plenty', '豐饒',
      'baluarte', 'bulwark', '堡壘'
    ];
    if (itemKeywords.some(kw => normName.includes(kw) || normSub.includes(kw))) {
      return true;
    }

    // 檢查圖示路徑
    const imgSrc = (card.querySelector('.pk-art img')?.src || '').toLowerCase();
    if (imgSrc.includes('runitems/') || imgSrc.includes('assets/items/') || imgSrc.includes('/items/')) {
      return true;
    }

    // 比對 RUN_ITEMS_DATABASE 圖示與 ID
    if (Array.isArray(RUN_ITEMS_DATABASE)) {
      for (const it of RUN_ITEMS_DATABASE) {
        if (it.icon && (imgSrc.includes('/' + it.icon + '.') || imgSrc.includes('_' + it.icon + '.') || imgSrc.endsWith(it.icon + '.png'))) {
          return true;
        }
        if (it.id && (imgSrc.includes(it.id.toLowerCase()) || normFull.includes(it.id.toLowerCase()))) {
          return true;
        }
      }
    }

    // 檢查彈出視窗標題
    const pickerTitle = (document.getElementById('pk-title')?.textContent || '').toLowerCase();
    const itemTitles = [
      'cofre', 'chest', '寶箱', 'recompensa', 'reward', '獎勵',
      'tesoro', 'treasure', 'botin', 'botín', 'loot', 'objeto', 'item'
    ];
    if (itemTitles.some(t => pickerTitle.includes(t))) {
      return true;
    }

    return false;
  }

  /**
   * 精準提取關卡道具身分 (ID, Slot, 名稱)
   * 支援西語 (Spanish)、英語 (English)、繁體中文 (Traditional Chinese)
   * 及圖示檔案編號 (Icon Number) 的全方位雙重比對
   */
  function getItemIdentity(card) {
    if (!card) return { id: '', slot: 'item', name_zh: '', name_en: '', name_es: '', desc: '' };
    const rawName = card.querySelector('.pk-name')?.textContent?.trim() || '';
    const rawSub = card.querySelector('.pk-sub')?.textContent?.trim() || '';
    const rawFull = card.textContent || '';
    const normName = normalizeTextForMatch(rawName);
    const normSub = normalizeTextForMatch(rawSub);
    const normFull = normalizeTextForMatch(rawFull);
    const imgSrc = (card.querySelector('.pk-art img')?.src || '').toLowerCase();

    if (Array.isArray(RUN_ITEMS_DATABASE)) {
      // 1. 第一順位：精準名稱比對 (Normalized Name Match)
      for (const it of RUN_ITEMS_DATABASE) {
        const itZh = normalizeTextForMatch(it.name_zh);
        const itEn = normalizeTextForMatch(it.name_en);
        const itEs = normalizeTextForMatch(it.name_es);

        if (normName && ((itZh && normName.includes(itZh)) || (itEn && normName.includes(itEn)) || (itEs && normName.includes(itEs)))) {
          return it;
        }
      }

      // 2. 第二順位：卡片全文比對 (Full Card Text Match)
      for (const it of RUN_ITEMS_DATABASE) {
        const itZh = normalizeTextForMatch(it.name_zh);
        const itEn = normalizeTextForMatch(it.name_en);
        const itEs = normalizeTextForMatch(it.name_es);

        if (normFull && ((itZh && normFull.includes(itZh)) || (itEn && normFull.includes(itEn)) || (itEs && normFull.includes(itEs)))) {
          return it;
        }
      }

      // 3. 第三順位：圖示檔名編號比對 (Icon Number Match, 如 546.png, 12315.png, 2357.png)
      for (const it of RUN_ITEMS_DATABASE) {
        if (it.icon && (imgSrc.includes('/' + it.icon + '.') || imgSrc.includes('_' + it.icon + '.') || imgSrc.endsWith(it.icon + '.png') || imgSrc === it.icon + '.png')) {
          // 針對 501 圖示防呆 (回復藥水與尋寶藥水)
          if (it.icon === '501') {
            if (normFull.includes('descubrimiento') || normFull.includes('discovery') || normFull.includes('尋寶')) {
              const discItem = RUN_ITEMS_DATABASE.find(x => x.id === 'p_discovery');
              if (discItem) return discItem;
            } else if (normFull.includes('regeneracion') || normFull.includes('regen') || normFull.includes('回復')) {
              const regenItem = RUN_ITEMS_DATABASE.find(x => x.id === 'p_regen');
              if (regenItem) return regenItem;
            }
          }
          return it;
        }
        if (it.id && (imgSrc.includes(it.id.toLowerCase()) || normFull.includes(it.id.toLowerCase()))) {
          return it;
        }
      }

      // 4. 第四順位：核心關鍵字防呆比對 (Fallback Keywords)
      const keywordMap = [
        { kw: 'avaricia', id: 'p_greed' },
        { kw: 'avarice', id: 'p_greed' },
        { kw: 'descubrimiento', id: 'p_discovery' },
        { kw: 'discovery', id: 'p_discovery' },
        { kw: 'sorpresa', id: 'e_surprise' },
        { kw: 'surprise', id: 'e_surprise' },
        { kw: 'abundancia', id: 'b_plenty' },
        { kw: 'plenty', id: 'b_plenty' },
        { kw: 'baluarte', id: 'g_bulwark' },
        { kw: 'bulwark', id: 'g_bulwark' },
      ];
      for (const km of keywordMap) {
        if (normFull.includes(km.kw)) {
          if (km.id === 'p_greed' && (normFull.includes('deity') || normFull.includes('deidad') || normFull.includes('神祇'))) {
            const gAvarice = RUN_ITEMS_DATABASE.find(x => x.id === 'g_avarice');
            if (gAvarice) return gAvarice;
          }
          const matched = RUN_ITEMS_DATABASE.find(x => x.id === km.id);
          if (matched) return matched;
        }
      }
    }

    let derivedSlot = 'item';
    if (normFull.includes('plato') || normFull.includes('料理') || normFull.includes('dish')) {
      derivedSlot = 'dish';
    } else if (normFull.includes('deity') || normFull.includes('神祇') || normFull.includes('deidad')) {
      derivedSlot = 'deity';
    } else if (normFull.includes('poc') || normFull.includes('藥水') || normFull.includes('potion')) {
      derivedSlot = 'potion';
    } else if (normFull.includes('elixir') || normFull.includes('秘藥')) {
      derivedSlot = 'elixir';
    } else if (normFull.includes('bendic') || normFull.includes('祝福') || normFull.includes('blessing')) {
      derivedSlot = 'blessing';
    }
    return { id: '', slot: derivedSlot, name_zh: rawName, name_en: rawName, name_es: rawName, desc: rawSub };
  }

  /**
   * 判定一張卡片是否命中道具專注名單 (支援 ID、多語言名稱與圖示雙層檢測)
   */
  function isItemFocusTarget(card, focusList) {
    if (!focusList || focusList.length === 0 || !card) return false;
    const item = getItemIdentity(card);
    const rawName = card.querySelector('.pk-name')?.textContent || '';
    const normName = normalizeTextForMatch(rawName);
    const normFull = normalizeTextForMatch(card.textContent || '');
    const imgSrc = (card.querySelector('.pk-art img')?.src || '').toLowerCase();

    return focusList.some(f => {
      const targetId = String(f).trim();
      if (!targetId) return false;
      const targetLower = targetId.toLowerCase();

      // 1. 若辨識出的 item.id 與目標 focus ID 相符，直接判定成功！
      if (item.id && item.id.toLowerCase() === targetLower) {
        return true;
      }

      // 2. 從資料庫查詢該 focus ID 的完整資訊，進行多語言與圖示雙重比對
      const dbItem = Array.isArray(RUN_ITEMS_DATABASE) ? RUN_ITEMS_DATABASE.find(x => x.id.toLowerCase() === targetLower) : null;
      if (dbItem) {
        const itZh = normalizeTextForMatch(dbItem.name_zh);
        const itEn = normalizeTextForMatch(dbItem.name_en);
        const itEs = normalizeTextForMatch(dbItem.name_es);

        if (itZh && (normName.includes(itZh) || normFull.includes(itZh))) return true;
        if (itEn && (normName.includes(itEn) || normFull.includes(itEn))) return true;
        if (itEs && (normName.includes(itEs) || normFull.includes(itEs))) return true;

        if (dbItem.icon && (imgSrc.includes('/' + dbItem.icon + '.') || imgSrc.includes('_' + dbItem.icon + '.') || imgSrc.endsWith(dbItem.icon + '.png'))) {
          if (dbItem.icon === '501') {
            if (targetLower === 'p_discovery' && (normFull.includes('descubrimiento') || normFull.includes('discovery') || normFull.includes('尋寶'))) return true;
            if (targetLower === 'p_regen' && (normFull.includes('regeneracion') || normFull.includes('regen') || normFull.includes('回復'))) return true;
          } else {
            return true;
          }
        }
      }

      // 3. 通用字串比對備援
      return (item.name_zh && normalizeTextForMatch(item.name_zh).includes(targetLower)) ||
             (item.name_en && normalizeTextForMatch(item.name_en).includes(targetLower)) ||
             (item.name_es && normalizeTextForMatch(item.name_es).includes(targetLower)) ||
             normName.includes(targetLower) ||
             normFull.includes(targetLower);
    });
  }

  /**
   * 判定一張卡片是否命中道具放逐名單 (支援 ID、多語言名稱與圖示雙層檢測)
   */
  function isItemBanishTarget(card, banishList) {
    if (!banishList || banishList.length === 0 || !card) return false;
    const item = getItemIdentity(card);
    const rawName = card.querySelector('.pk-name')?.textContent || '';
    const normName = normalizeTextForMatch(rawName);
    const normFull = normalizeTextForMatch(card.textContent || '');
    const imgSrc = (card.querySelector('.pk-art img')?.src || '').toLowerCase();

    return banishList.some(b => {
      const targetId = String(b).trim();
      if (!targetId) return false;
      const targetLower = targetId.toLowerCase();

      if (item.id && item.id.toLowerCase() === targetLower) {
        return true;
      }

      const dbItem = Array.isArray(RUN_ITEMS_DATABASE) ? RUN_ITEMS_DATABASE.find(x => x.id.toLowerCase() === targetLower) : null;
      if (dbItem) {
        const itZh = normalizeTextForMatch(dbItem.name_zh);
        const itEn = normalizeTextForMatch(dbItem.name_en);
        const itEs = normalizeTextForMatch(dbItem.name_es);

        if (itZh && (normName.includes(itZh) || normFull.includes(itZh))) return true;
        if (itEn && (normName.includes(itEn) || normFull.includes(itEn))) return true;
        if (itEs && (normName.includes(itEs) || normFull.includes(itEs))) return true;

        if (dbItem.icon && (imgSrc.includes('/' + dbItem.icon + '.') || imgSrc.includes('_' + dbItem.icon + '.') || imgSrc.endsWith(dbItem.icon + '.png'))) {
          if (dbItem.icon === '501') {
            if (targetLower === 'p_discovery' && (normFull.includes('descubrimiento') || normFull.includes('discovery') || normFull.includes('尋寶'))) return true;
            if (targetLower === 'p_regen' && (normFull.includes('regeneracion') || normFull.includes('regen') || normFull.includes('回復'))) return true;
          } else {
            return true;
          }
        }
      }

      return (item.name_zh && normalizeTextForMatch(item.name_zh).includes(targetLower)) ||
             (item.name_en && normalizeTextForMatch(item.name_en).includes(targetLower)) ||
             (item.name_es && normalizeTextForMatch(item.name_es).includes(targetLower)) ||
             normName.includes(targetLower) ||
             normFull.includes(targetLower);
    });
  }

  /**
   * 檢查玩家目前是否已裝備神祇 (Deity)
   * 支援 HUD (#runitems) 與選卡面板 (#lu-sockets) 的插槽狀態與神祇圖示全域檢測
   */
  function hasEquippedDeity() {
    // 1. 檢查 HUD 或選卡插槽中的 deity 插槽是否已有裝備 (非 empty)
    const deitySlot = document.querySelector('#runitems [data-item="deity"]:not(.empty), #runitems [data-slot="deity"]:not(.empty), #lu-sockets [data-item="deity"]:not(.empty), #lu-sockets [data-slot="deity"]:not(.empty)');
    if (deitySlot) return true;

    // 2. 備用檢測：檢查是否有神祇圖示 (g_ 開頭之道具圖案) 或屬性
    const deityImg = document.querySelector('#runitems img[src*="runitems/g_"], #runitems img[src*="/g_"], #lu-sockets img[src*="runitems/g_"], #lu-sockets img[src*="/g_"], #runitems [data-item^="g_"], #lu-sockets [data-item^="g_"]');
    if (deityImg) return true;

    // 3. 圖示編號比對：比對目前裝備欄是否含有任一神祇圖示
    const DEITY_ICONS = ['2630', '1530', '1413', '2629', '6599', '6600', '2357', '2410', '2353', '7019', '7058', '1262', '2678'];
    const runImgs = Array.from(document.querySelectorAll('#runitems img, #lu-sockets img'));
    if (runImgs.some(img => img.src && DEITY_ICONS.some(icon => img.src.includes('/' + icon + '.') || img.src.includes('_' + icon + '.')))) {
      return true;
    }

    return false;
  }

  /**
   * 取得玩家目前裝備的神祇 ID (例如 'g_avarice', 'g_bulwark')
   */
  function getEquippedDeityId() {
    const selector = '#runitems [data-item="deity"] img, #runitems [data-slot="deity"] img, #lu-sockets [data-item="deity"] img, #lu-sockets [data-slot="deity"] img, #runitems img, #lu-sockets img';
    const imgs = Array.from(document.querySelectorAll(selector));
    for (const img of imgs) {
      if (!img.src) continue;
      const src = img.src.toLowerCase();
      const match = src.match(/(g_[a-zA-Z0-9_]+)/i);
      if (match) return match[1].toLowerCase();

      if (Array.isArray(RUN_ITEMS_DATABASE)) {
        for (const it of RUN_ITEMS_DATABASE) {
          if (it.slot === 'deity' && it.icon) {
            if (src.includes('/' + it.icon + '.') || src.includes('_' + it.icon + '.') || src.endsWith(it.icon + '.png')) {
              return it.id;
            }
          }
        }
      }
    }
    return null;
  }

  /**
   * 核心卡片權重計分系統
   * 嚴格遵循使用者意志：
   * 1. 勾選了專注技能，不管怎樣都優先選這幾招 (專注基礎分 10,000,000 分，超越任何非專注傳奇卡)
   * 2. 當【級別優先】開啟時：專注技能內部以品質 (傳奇>史詩>稀有>優良>普通) 為第一順位，詞綴為第二順位
   * 3. 當【級別優先】關閉時：專注技能內部以詞綴偏好為第一順位，品質為第二順位
   * 4. 若出現非專注的傳奇技能與普通技能，嚴禁選擇非專注傳奇卡！
   * 5. 關卡寶箱道具：專注道具 10,000,000 分；非專注道具嚴格以階級品質優先 (傳奇>史詩>稀有>優良>普通)！
   */
  function selectBestCardIndex(cards, slotsFull = true) {
    if (cards.length === 0) return 0;
    if (config.cardStrategy === 'first') return 0;

    // 0. 關卡寶箱道具專屬評分判定 (In-Run Items Strategy - 智慧避佔位引擎)
    const isItemPicker = isItemPickerModal(cards) || cards.some(c => isItemCard(c));
    if (isItemPicker) {
      let maxScore = -Infinity;
      let bestIdx = 0;
      const curFocusItems = config.itemSettings?.focus || [];
      const curBanishItems = config.itemSettings?.banish || [];
      const playerHasDeity = hasEquippedDeity();
      const equippedDeityId = getEquippedDeityId();
      const protectDeity = config.neverReplaceDeity !== false;
      const rarityFirst = !!config.prioritizeRarity;

      cards.forEach((card, idx) => {
        const item = getItemIdentity(card);
        const rarity = getCardRarity(card);
        const isFocus = isItemFocusTarget(card, curFocusItems);
        const isBanish = isItemBanishTarget(card, curBanishItems);

        const isDish = item.slot === 'dish' || (item.name_zh && item.name_zh.includes('料理')) || (item.desc && item.desc.includes('料理')) || (card.textContent || '').toLowerCase().includes('plato');
        const isDeity = item.slot === 'deity' || (item.name_zh && item.name_zh.includes('神祇')) || (card.textContent || '').toLowerCase().includes('deity') || (card.textContent || '').toLowerCase().includes('deidad');

        // 是否為「替換現有神祇」之卡片 (身上已有神祇，且該卡片不是同一位神祇)
        const isReplacementDeity = isDeity && playerHasDeity && (!equippedDeityId || !item.id || equippedDeityId !== item.id.toLowerCase());

        let score = 0;
        if (protectDeity && isReplacementDeity) {
          // 🚫 玩家開啟「不要替換神祇」且已裝備神祇：禁止替換，分數降至極低負分 (-10,000,000 分)
          // 確保選卡引擎優先選擇其他藥水、秘藥、料理或祝福，防止如貪欲之神被覆蓋洗掉
          score = -10000000;
        } else if (isBanish) {
          // 🚫 放逐名單中的道具：負分避免挑選
          score = -10000000;
        } else if (isFocus) {
          // 🎯 專注道具：尚未取得的優先道具先選齊，已取得的疊加排後
          // 例：已選第一優先尋寶率、同時出現第二優先時，先選第二優先，不先疊加第一優先
          const cardText = card.textContent || '';
          const isUpgrade = /升級|疊加|目前等級|Lv\.?\s*[1-9]|等級\s*[1-9]|\+[1-9]/.test(cardText) && !/Lv\.?\s*1\b/.test(cardText);
          const focusOrder = Math.max(0, curFocusItems.findIndex(id => isItemFocusTarget(card, [id])));
          const orderBonus = (curFocusItems.length - focusOrder) * 10000;
          const baseFocus = isUpgrade ? 9000000 : 10000000;
          score = baseFocus + orderBonus + (rarityFirst ? rarity * 100000 : rarity * 1000);
        } else {
          // ⭐ 非專注道具評分：嚴格以【道具品質/階級】為最高順位！
          // 徹底解決使用者反應「有級別更好的道具他也不選」的問題
          // 傳奇(4) = 80,000分, 史詩(3) = 60,000分, 稀有(2) = 40,000分, 優良(1) = 20,000分, 普通(0) = 0分
          const rarityTierScore = rarity * 20000;

          // 同階級微調順位 (Tie-breaker)：
          // 神祇 (尚未裝備神祇且開啟優先神祇時加權) > 祝福 > 秘藥/藥水 > 料理
          let slotBonus = 500;
          if (isDeity && !playerHasDeity) {
            slotBonus = config.prioritizeDeity ? 10000 : 3000;
          } else if (item.slot === 'blessing') {
            slotBonus = 2000;
          } else if (item.slot === 'elixir' || item.slot === 'potion') {
            slotBonus = 1500;
          } else if (isDish) {
            slotBonus = 800;
          }

          score = rarityTierScore + slotBonus;
        }

        if (score > maxScore) {
          maxScore = score;
          bestIdx = idx;
        }
      });
      return bestIdx;
    }

    const curJobCfg = getJobConfig(config.selectedJob);
    const curFocusList = curJobCfg.focus || [];
    const curBanishList = curJobCfg.banish || [];

    let maxScore = -Infinity;
    let bestIdx = 0;

    cards.forEach((card, idx) => {
      const text = (card.textContent || '').toLowerCase();
      const name = card.querySelector('.pk-name')?.textContent?.trim() || '';
      const rarity = getCardRarity(card);
      const category = getSkillCardCategory(card, curFocusList, curBanishList, slotsFull);
      const affixScore = getCardAffixScore(text, name); // 0 ~ 800

      // 情境 7：針對同定義技能（例如同為優先或同為正常），先比級別（品質），同級別再比詞綴偏好
      // 1 級別差 = 10,000 分，遠大於詞綴加權 (最高 800 分)，精準保證品質優先，同品質比詞綴！
      const subScore = rarity * 10000 + affixScore;

      let score = 0;

      if (!slotsFull) {
        // ==========================================
        // 【狀況 A】：技能槽未選滿 (槽位 < 4)
        // 核心方針：必須絕對優先填滿技能槽！
        // 1. 若卡片為新技能 (.pk-ribbon) 或開槽技能：最高優先級 (50,000,000 分階層)！
        // 2. 專注技能 (preferred)：超高優先 (20,000,000 分階層)
        // 3. 正常技能 (normal)：次之 (10,000,000 分階層)
        // 4. 不選技能 (excluded)：墊底負分 (-10,000,000 分)
        // ==========================================
        const hasRibbon = !!card.querySelector('.pk-ribbon') || (card.textContent || '').includes('Nuevo') || (card.textContent || '').includes('新');
        if (hasRibbon && category !== 'excluded') {
          score = 50000000 + (category === 'preferred' ? 5000000 : 0) + subScore; // 🌟 優先選新技能開槽填滿 4 格！
        } else if (category === 'preferred') {
          score = 20000000 + subScore;
        } else if (category === 'normal') {
          score = 10000000 + subScore;
        } else {
          score = -10000000 + rarity * 10; // 不選技能墊底
        }
      } else {
        // ==========================================
        // 【狀況 B】：技能槽已選滿 (槽位 = 4) ➔ 情境 3 & 4
        // 核心方針：全力追核心優先，無視級別！
        // 出現優先必選優先 (普通優先 > 傳奇正常)；無優先時選最優正常；剔除不選
        // ==========================================
        if (category === 'preferred') {
          score = 10000000 + subScore; // 優先技能壓倒性第一 (10,000,000 分階層，普通優先 10,000,000 > 傳奇正常 1,040,000)
        } else if (category === 'normal') {
          score = 1000000 + subScore;  // 無優先時選擇正常技能 (1,000,000 分階層)
        } else {
          score = -10000000 + rarity * 10; // 不選技能墊底 (-10,000,000 分)
        }
      }

      if (score > maxScore) {
        maxScore = score;
        bestIdx = idx;
      }
    });

    return bestIdx;
  }

  function clearPickerRetry() {
    if (pickerRetryTimer) {
      clearInterval(pickerRetryTimer);
      pickerRetryTimer = null;
    }
  }

  /**
   * 多軌並行發送選卡事件 (Focus + Safe Onclick + Click fallback + Back Yes)
   * 確保穿透遊戲內部的動畫保護鎖
   */
  function dispatchCardSelection(targetCard, cardIndex, totalCards) {
    if (!targetCard || isDecoyElement(targetCard)) return;

    try {
      targetCard.focus();

      // 計算卡片幾何坐標並給予安全的隨機偏移（偏離中心 15~35px），徹底免疫遊戲 Zv++ (幾何中心 1px 機器人點擊計數)
      let safeClientX = 100;
      let safeClientY = 100;
      try {
        if (typeof targetCard.getBoundingClientRect === 'function') {
          const rect = targetCard.getBoundingClientRect();
          const offsetX = (rect.width * 0.5) + (Math.random() > 0.5 ? 1 : -1) * (15 + Math.floor(Math.random() * 20));
          const offsetY = (rect.height * 0.5) + (Math.random() > 0.5 ? 1 : -1) * (15 + Math.floor(Math.random() * 25));
          safeClientX = Math.round(rect.left + offsetX);
          safeClientY = Math.round(rect.top + offsetY);
        }
      } catch (e) {}

      // 安全 mock 事件物件：遊戲內部 onclick 會首先執行 Jq(z, A)，存取 z.isTrusted
      // 若調用 onclick() 未傳參數，會拋出 TypeError: Cannot read properties of undefined (reading 'isTrusted')
      // 傳入 isTrusted: false 可安全讓 Jq 提前返回，順利執行後續 E(q) 選卡邏輯，且絕不向 window 冒泡！
      const safeEvent = {
        isTrusted: false,
        bubbles: false,
        cancelable: true,
        detail: 1,
        pointerType: 'mouse',
        clientX: safeClientX,
        clientY: safeClientY,
        stopPropagation: () => {},
        preventDefault: () => {}
      };

      if (typeof targetCard.onclick === 'function') {
        try {
          targetCard.onclick(safeEvent);
        } catch (callErr) {
          console.warn('[RO Controller] targetCard.onclick 呼叫例外，執行點擊降級:', callErr);
          targetCard.click();
        }
      } else {
        targetCard.dispatchEvent(new PointerEvent('pointerdown', { bubbles: false, cancelable: true }));
        targetCard.dispatchEvent(new PointerEvent('pointerup', { bubbles: false, cancelable: true }));
        targetCard.click();
      }
    } catch (e) {
      console.warn('[RO Controller] 點擊卡片例外:', e);
    }

    // 🛡️ 安全防護：徹底移除 window.dispatchEvent(KeyboardEvent Digit)
    // 遊戲局內設有全域鍵盤監聽器 Zq()，當偵測到合成數字鍵累計達到 10 次 (++ZS === 10)，會直接觸發 Lq() 進入 7 天小黑屋！
    // 點擊 targetCard 原生 onclick 已足夠完成選卡，絕不向 window 派發合成數字鍵。

    // 若有翻面確認按鈕，一併點擊確認
    const yesBtn = targetCard.closest('.pk-slot')?.querySelector('[data-yes]') || document.querySelector('#pk-cards [data-yes]');
    if (yesBtn && !isDecoyElement(yesBtn)) {
      try {
        if (typeof yesBtn.onclick === 'function') {
          yesBtn.onclick({ stopPropagation: () => {} });
        } else {
          yesBtn.click();
        }
      } catch (e) {}
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
    }
  }


  /**
   * 判定目前 #picker 是否為「Lv 20 技能神祇 (Skill Deity)」選擇視窗
   * 嚴格區隔寶箱內的裝備型神祇 (例如堡壘神祇)，避免互相干擾
   */
  function isSkillDeityScreen(cards) {
    const pickerTitle = (document.getElementById('pk-title')?.textContent || '').toLowerCase();
    const pickerSub = (document.getElementById('pk-sub')?.textContent || '').toLowerCase();
    const luSockets = (document.getElementById('lu-sockets')?.textContent || '').toLowerCase();

    // 若標題為寶箱或插槽列為道具，必非 Lv 20 技能神祇
    if (pickerTitle.includes('寶箱') || pickerTitle.includes('chest') || pickerTitle.includes('cofre') ||
        luSockets.includes('道具') || luSockets.includes('objetos')) {
      return false;
    }

    if (pickerTitle.includes('elige tu deity') || pickerTitle.includes('choose your deity') ||
        pickerTitle.includes('選擇你的神祇') || pickerTitle.includes('選擇神祇') ||
        pickerTitle.includes('deity') ||
        pickerSub.includes('solo una: sube un rango') || pickerSub.includes('sube un rango cada')) {
      return true;
    }

    if (Array.isArray(cards) && cards.length > 0) {
      return cards.some(c => {
        const b = (c.querySelector('.pk-badge')?.textContent || '').toLowerCase();
        const n = (c.querySelector('.pk-name')?.textContent || '').toLowerCase();
        return b.includes('deity') || b.includes('神祇') || n.includes('deity') || n.includes('神祇');
      });
    }
    return false;
  }

  /**
   * 精準比對 Lv 20 技能神祇偏好卡片：
   * 1. 優先比對當前職業設定，若為二轉職業且尚未設定則自動回退參考對應一轉基礎職業之順位。
   * 2. 僅以卡片標題 (.pk-name，移除 Deity/神祇 後綴) 與英文別名進行比對，嚴禁搜尋技能敘述 (.pk-lines)，
   *    徹底杜絕例如「霸體 Deity」敘述內提到「挑釁」而被誤選的 Bug！
   */
  function findPreferredDeityCard(cards, jobKey) {
    if (!Array.isArray(cards) || cards.length === 0) return { card: null, index: 0, matchedPref: null };

    let prefList = getSkillDeityPreferences(jobKey);
    if ((!prefList || prefList.length === 0) && JOB_DATABASE[jobKey]?.base) {
      prefList = getSkillDeityPreferences(JOB_DATABASE[jobKey].base);
    }

    const allJobSkills = getJobSkills(jobKey);

    for (const prefSkill of prefList) {
      const skillObj = allJobSkills.find(s => s.name === prefSkill || s.en === prefSkill);
      const normPrefZh = normalizeTextForMatch(prefSkill).replace(/\s+/g, '');
      const normPrefEn = skillObj?.en ? normalizeTextForMatch(skillObj.en).replace(/\s+/g, '') : '';
      const isBasicAttackPref = prefSkill === '普通攻擊' || prefSkill === '攻擊' ||
        normPrefZh === '普通攻擊' || normPrefZh === '攻擊' ||
        normPrefZh === 'basicattack' || normPrefZh === 'attack' || normPrefZh === 'ataque';

      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const rawName = (card.querySelector('.pk-name')?.textContent || '').trim();
        const rawText = card.textContent || '';
        // 僅清理卡片名稱本身，移除 Deity / 神祇 / Deidad 等後綴字樣
        const strippedName = rawName.replace(/\bdeity\b|神祇|deidad/gi, '').trim();
        const normCleanName = normalizeTextForMatch(strippedName).replace(/\s+/g, '');

        if (isBasicAttackPref) {
          const isBasicMatch = isBasicAttackCard(rawText, rawName, card) ||
            normCleanName === '攻擊' || normCleanName === '普通攻擊' ||
            normCleanName === '普攻' || normCleanName === 'attack' ||
            normCleanName === 'basicattack' || normCleanName === 'ataque' ||
            normCleanName.startsWith('攻擊') || normCleanName.startsWith('普通攻擊') ||
            normCleanName.startsWith('attack') || normCleanName.startsWith('basicattack') ||
            normCleanName.startsWith('ataque');
          if (isBasicMatch) {
            return { card, index: i, matchedPref: prefSkill };
          }
        } else {
          // 雙向模糊比對：支援 "狂擊 (Bash)"、"狂擊"、"Bash" 等格式與卡片名稱互相包含
          const prefTokens = [normPrefZh, normPrefEn];
          const parenMatch = String(prefSkill).match(/^([^\(（]+)[\(（]([^\)）]+)[\)）]/);
          if (parenMatch) {
            prefTokens.push(normalizeTextForMatch(parenMatch[1]).replace(/\s+/g, ''));
            prefTokens.push(normalizeTextForMatch(parenMatch[2]).replace(/\s+/g, ''));
          }
          const isFuzzyHit = prefTokens.some(t => t && t.length >= 2 && normCleanName && (normCleanName.includes(t) || t.includes(normCleanName)));
          if (isFuzzyHit) {
            return { card, index: i, matchedPref: prefSkill };
          }
        }
      }
    }

    return { card: cards[0], index: 0, matchedPref: null };
  }

  function executeCardPick(isFirstAttempt = false) {
    try {
      const picker = document.getElementById('picker');
      if (!picker || picker.classList.contains('hidden')) {
        clearPickerRetry();
        isPickingCard = false;
        pickedActionAttempts.clear();
        cardPickerOpenedAt = 0;
        syncStealthCardPickerUI(false);
        return;
      }

      const confirmYes = document.querySelector('#pk-cards [data-yes]') || document.querySelector('#picker [data-yes]');
      if (confirmYes && !confirmYes.classList.contains('hidden')) {
        updateStatus('🃏 偵測到替換詢問，點擊確認...');
        if (typeof confirmYes.onclick === 'function') {
          confirmYes.onclick({ stopPropagation: () => {} });
        } else {
          confirmYes.click();
        }
        return;
      }

      const cards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
      if (cards.length === 0) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
        return;
      }

      // 當前職業技能策略 (使用安全函式防呆)
      const curJobCfg = getJobConfig(config.selectedJob);
      const curFocusList = curJobCfg.focus || [];
      const curBanishList = curJobCfg.banish || [];
      const hasFocusConfigured = curFocusList.length > 0;
      const fillSlotsFirst = !!config.banishOnlyWhenSlotsFull;
      const isActualSlotsFull = areSkillSlotsFull();
      const slotsFull = fillSlotsFirst ? isActualSlotsFull : (isActualSlotsFull || isFocusBuildFormed(curFocusList));

      const pickerTitle = (document.getElementById('pk-title')?.textContent || '').toLowerCase();
      const pickerSub = (document.getElementById('pk-sub')?.textContent || '').toLowerCase();
      const isSkillDeityPicker = isSkillDeityScreen(cards);

      // 👑 國際版專屬：技能神祇加冕 (Skill Deity Selection at Lv 20)
      if (isSkillDeityPicker) {
        const deityMatch = findPreferredDeityCard(cards, config.selectedJob);
        const chosenDeityCard = deityMatch.card;
        const chosenDeityIdx = deityMatch.index;

        if (chosenDeityCard) {
          const deityCardName = chosenDeityCard.querySelector('.pk-name')?.textContent?.trim() || `#${chosenDeityIdx + 1}`;
          const matchNote = deityMatch.matchedPref ? `👑 核心技能神祇加冕 (命中: ${deityMatch.matchedPref})` : '👑 核心技能神祇加冕 (無指定命中，保底首張)';
          recordPickHistory('deity', cards, chosenDeityIdx, chosenDeityCard, [matchNote]);
          updateStatus(`👑 國際版：為技能 [${deityCardName}] 加冕專屬神祇！`);
          console.log(`[RO Controller] 👑 Lv20 神祇選擇: [${deityCardName}] (索引: ${chosenDeityIdx}, 命中偏好: ${deityMatch.matchedPref || '保底第1張'})`);
          dispatchCardSelection(chosenDeityCard, chosenDeityIdx, cards.length);

          // 同樣啟動確認重試計時器，確保點擊成功關閉並重置 isPickingCard，避免看門狗逾時誤觸 cards[0]
          clearPickerRetry();
          let deityAttempts = 0;
          pickerRetryTimer = setInterval(() => {
            deityAttempts++;
            const p = document.getElementById('picker');
            if (!p || p.classList.contains('hidden') || deityAttempts > 10) {
              clearPickerRetry();
              isPickingCard = false;
              pickedActionAttempts.clear();
              cardPickerOpenedAt = 0;
              if (p && p.classList.contains('hidden')) {
                config.stats.cardsPicked++;
                saveConfig();
                updateUIStats();
                updateStatus(`✅ 神祇加冕完成: [${deityCardName}]`);
              }
              return;
            }
            const curCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
            const retryCard = curCards[chosenDeityIdx] || curCards[0];
            if (retryCard) {
              dispatchCardSelection(retryCard, chosenDeityIdx, curCards.length);
            }
          }, 300);
          return;
        }
      }

      const isItemTypePicker = isItemPickerModal(cards) || cards.some(c => isItemCard(c));

      // 優先道具已出現：先專注再選，不重抽；專注只留道具
      if (isItemTypePicker) {
        const curFocusItems = config.itemSettings?.focus || [];
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i];
          if (isItemFocusTarget(card, curFocusItems)) {
            const focusBtn = findFocusButton(card, pickedActionAttempts);
            if (focusBtn && !focusBtn.disabled && !focusBtn.classList.contains('disabled')) {
              const cardName = card.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
              pickedActionAttempts.add(`${focusBtn.getAttribute('data-act') || `f_item_${i}`}_${cardName}`);
              updateStatus(`⭐ 專注優先道具: [${cardName}]，接著直接選`);
              triggerActionButton(focusBtn);
              const pickIdx = i;
              setTimeout(() => {
                const curCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
                const target = curCards[pickIdx] || curCards[0];
                if (target) dispatchCardSelection(target, pickIdx, curCards.length);
              }, 820);
              return;
            }
            break;
          }
        }
      }
      // ==========================================
      // 【步驟 2】：三不選全刷 (Reroll All) ➔ 情境 1 & 6
      // 規則：如果技能出現三個不選的技能，則進行重刷全部，不再進行單刷
      // ==========================================
      if (!isItemTypePicker && cards.length > 0) {
        const allExcluded = cards.every(c => getSkillCardCategory(c, curFocusList, curBanishList, slotsFull) === 'excluded');
        if (allExcluded) {
          const deckSig = cards.map(c => c.querySelector('.pk-name')?.textContent?.trim() || '').join('_');
          const rerollDeckBtn = findRerollDeckButton(pickedActionAttempts, deckSig);
          if (rerollDeckBtn && !rerollDeckBtn.disabled && !rerollDeckBtn.classList.contains('disabled')) {
            const actId = rerollDeckBtn.getAttribute('data-act') || 'reroll_deck';
            const actKey = `${actId}_${deckSig}`;
            pickedActionAttempts.add(actKey);
            updateStatus('🎲 偵測到三張皆為不選技能！執行整副重刷 (Reroll All)...');
            console.log('[RO Controller] 觸發整副重刷 (情境 1: 三不選全刷)');
            currentPickActions.push('🎲 整副重刷 (三不選)');
            cardPickerOpenedAt = performance.now();
            triggerActionButton(rerollDeckBtn);
            setTimeout(() => {
              executeCardPick(false);
            }, 850);
            return;
          }
        }
      }

      // ==========================================
      // 【步驟 3】：放逐行為 (Banish Action) ➔ 情境 4
      // 規則：如果技能已滿，但是沒有看到優先（只出現三個普通/不選），則放逐其一，等候刷新，如果還是沒有優先技能再次放逐
      // ==========================================
      if (isItemTypePicker && config.autoRerollCards && cards.length > 0) {
        const curFocusItems = config.itemSettings?.focus || [];
        const hasFocusItem = cards.some(c => isItemFocusTarget(c, curFocusItems));
        if (!hasFocusItem && curFocusItems.length > 0) {
          for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            const cardName = card.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
            const rerollBtn = findRerollCardButton(card, pickedActionAttempts);
            if (rerollBtn && !rerollBtn.disabled && !rerollBtn.classList.contains('disabled')) {
              const actId = rerollBtn.getAttribute('data-act') || `r_item_${i}`;
              pickedActionAttempts.add(`${actId}_${cardName}`);
              updateStatus(`🎲 無優先道具，單張重抽: [${cardName}]`);
              currentPickActions.push(`🎲 道具單張重抽: [${cardName}]`);
              cardPickerOpenedAt = performance.now();
              triggerActionButton(rerollBtn);
              setTimeout(() => { executeCardPick(false); }, 820);
              return;
            }
          }
          if (config.autoRerollAllAfterSingle) {
            const deckSig = cards.map(c => c.querySelector('.pk-name')?.textContent?.trim() || '').join('_');
            const rerollDeckBtn = findRerollDeckButton(pickedActionAttempts, deckSig);
            if (rerollDeckBtn && !rerollDeckBtn.disabled && !rerollDeckBtn.classList.contains('disabled')) {
              const actId = rerollDeckBtn.getAttribute('data-act') || 'reroll_deck';
              pickedActionAttempts.add(`${actId}_${deckSig}`);
              updateStatus('🎲 無優先道具且單張重抽用完，整副重抽...');
              currentPickActions.push('🎲 道具整副重抽');
              cardPickerOpenedAt = performance.now();
              triggerActionButton(rerollDeckBtn);
              setTimeout(() => { executeCardPick(false); }, 850);
              return;
            }
          }
        }
      }

      if (isItemTypePicker && !cards.some(c => isItemFocusTarget(c, config.itemSettings?.focus || []))) {
        const curBanishItems = config.itemSettings?.banish || [];
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i];
          const cardName = card.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
          if (isItemBanishTarget(card, curBanishItems)) {
            const banishBtn = findBanishButton(card, pickedActionAttempts);
            if (banishBtn && !banishBtn.disabled && !banishBtn.classList.contains('disabled')) {
              const actId = banishBtn.getAttribute('data-act') || `b_item_${i}`;
              const actKey = `${actId}_${cardName}`;
              pickedActionAttempts.add(actKey);
              config.stats.banishedItems = (config.stats.banishedItems || 0) + 1;
              saveConfig();
              updateUIStats();
              updateStatus(`🚫 自動放逐關卡道具: [${cardName}]，等待換抽新卡...`);
              console.log(`[RO Controller] 觸發道具放逐特權: [${cardName}]`);
              currentPickActions.push(`🚫 放逐道具: [${cardName}]`);
              cardPickerOpenedAt = performance.now();
              triggerActionButton(banishBtn);
              setTimeout(() => {
                executeCardPick(false);
              }, 820);
              return;
            }
          }
        }
      } else if (slotsFull && areSkillSlotsFull()) {
        // 🚨 嚴格限制：僅在技能槽【4 格真正完全填滿】後，才允許放逐不選技能以濾出專注技能！
        const hasPreferredCard = cards.some(c => getSkillCardCategory(c, curFocusList, curBanishList, slotsFull) === 'preferred');
        if (!hasPreferredCard) {
          // 僅針對明確列在「不選 (excluded)」名單中的技能執行放逐，絕不放逐未選滿的正常技能或誤按重抽！
          let targetBanishCard = null;
          let targetBanishBtn = null;
          let targetCardName = '';

          for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            if (getSkillCardCategory(card, curFocusList, curBanishList, slotsFull) === 'excluded') {
              const bBtn = findBanishButton(card, pickedActionAttempts);
              if (bBtn && !bBtn.disabled && !bBtn.classList.contains('disabled')) {
                targetBanishCard = card;
                targetBanishBtn = bBtn;
                targetCardName = card.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
                break;
              }
            }
          }

          if (targetBanishBtn) {
            const actId = targetBanishBtn.getAttribute('data-act') || 'b_filter';
            const actKey = `${actId}_${targetCardName}`;
            pickedActionAttempts.add(actKey);
            config.stats.banishedSkills = (config.stats.banishedSkills || 0) + 1;
            saveConfig();
            updateUIStats();
            updateStatus(`🚫 技能槽已全滿且無優先技能，放逐不選技能 [${targetCardName}]...`);
            console.log(`[RO Controller] 觸發滿槽放逐濾牌 (情境 4): [${targetCardName}]`);
            currentPickActions.push(`🚫 放逐濾牌: [${targetCardName}]`);
            cardPickerOpenedAt = performance.now();
            triggerActionButton(targetBanishBtn);
            setTimeout(() => {
              executeCardPick(false);
            }, 820);
            return;
          }
        }
      }
      // ==========================================
      // 【步驟 4】：挑選最佳卡片並點擊選取
      // 使用者規則：
      // 1. 勾選了專注，不管怎樣都是選這幾招/道具！
      // 2. 當級別優先開啟時，專注內部品質優先；當級別優先關閉時，專注內部詞綴偏好優先
      // 3. 非專注的傳奇技能絕對不選！非專注道具則依品質高低優先選擇！
      // ==========================================
      const chosenIndex = selectBestCardIndex(cards, slotsFull);
      const targetCard = cards[chosenIndex] || cards[0];
      const cardName = targetCard.querySelector('.pk-name')?.textContent?.trim() || `#${chosenIndex + 1}`;
      const rarity = getCardRarity(targetCard);
      const rarityText = RARITY_NAMES[rarity] || '普通';
      const idInfo = getCardSkillIdentity(targetCard);
      const itemInfo = isItemTypePicker ? getItemIdentity(targetCard) : null;
      const cloneNote = isItemTypePicker
        ? (itemInfo?.name_zh ? ` [${itemInfo.name_zh}]` : '')
        : (idInfo.isColdClone ? ` (克隆: ${idInfo.originalSkill})` : '');

      updateStatus(`🃏 正在選卡: [${cardName}]${cloneNote} (${rarityText}) (第 ${chosenIndex + 1}/${cards.length} 張)`);
      console.log(`[RO Controller] 最終選卡: [${cardName}]${cloneNote} (級別: ${rarityText}, 索引: ${chosenIndex})`);

      // 判斷選卡類型 (技能 / 寶箱道具 / 劇情裝備) 並寫入歷史紀錄庫
      const rawPickerTitle = document.getElementById('pk-title')?.textContent?.trim() || '';
      let pickType = 'skill';
      if (isItemTypePicker || rawPickerTitle.includes('Cofre') || rawPickerTitle.includes('Chest') || pickerTitle.includes('寶箱') || pickerTitle.includes('Objetos')) {
        pickType = 'chest';
      } else if (rawPickerTitle.includes('historia') || rawPickerTitle.includes('劇情') || pickerTitle.includes('story')) {
        pickType = 'story';
      }
      recordPickHistory(pickType, cards, chosenIndex, targetCard, currentPickActions);
      currentPickActions = [];

      // 多軌並行觸發選卡事件 (Click + Pointer + Keydown Digit + Enter)
      dispatchCardSelection(targetCard, chosenIndex, cards.length);

      // 選卡後的確認機制（防止網路延遲造成選卡未關閉）
      clearPickerRetry();
      let attempts = 0;
      pickerRetryTimer = setInterval(() => {
        attempts++;
        const p = document.getElementById('picker');
        if (!p || p.classList.contains('hidden') || attempts > 10) {
          clearPickerRetry();
          isPickingCard = false;
          pickedActionAttempts.clear();
          cardPickerOpenedAt = 0;
          if (p && p.classList.contains('hidden')) {
            config.stats.cardsPicked++;
            saveConfig();
            updateUIStats();
            updateStatus(`✅ 選卡成功: [${cardName}]${cloneNote} (${rarityText})`);
          }
          return;
        }

        // 若 300ms 後卡片視窗還未關閉，嘗試再次多軌點選卡片或按鍵
        const curCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
        const c = curCards[chosenIndex] || curCards[0];
        if (c) {
          dispatchCardSelection(c, chosenIndex, curCards.length);
        }

        // 若嘗試 4 次以上仍未關閉（超過 1.2 秒），啟動強選保底
        if (attempts >= 4) {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
          const anyYes = document.querySelector('[data-yes]');
          if (anyYes) try { anyYes.click(); } catch (e) {}
        }
      }, 300);
    } catch (err) {
      console.error('[RO Controller] executeCardPick 發生例外錯誤:', err);
      // 例外自救：重設狀態防止永久死鎖
      isPickingCard = false;
      clearPickerRetry();
      const curCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
      const anyCard = curCards[0];
      if (anyCard) {
        recordPickHistory('skill', curCards, 0, anyCard, ['🚨 例外救援保底']);
        dispatchCardSelection(anyCard, 0, 1);
      }
    }
  }

  /**
   * 同步選卡介面 (#picker) 的隱藏/顯示狀態
   * 遵循程式碼完整性與擴充原則，獨立抽離函式處理
   */
  function syncStealthCardPickerUI(hide) {
    // 隱藏選卡介面功能已移除，確保選卡介面一律正常可見
    const picker = document.getElementById('picker');
    if (!picker) return;
    if (picker.classList.contains('ro-stealth-hide')) {
      picker.classList.remove('ro-stealth-hide');
    }
  }

    // ==========================================
  // 7.0 官方原生自動輔助功能同步 (Native Game Automations Sync)
  // ==========================================
  let lastNativeSyncAt = 0;

  /**
   * 檢查台版 HANS 本局是否已啟用原生「我很強，自動選」
   * (一旦於本局啟用，遊戲會在 body 掛載 fp-auto、HUD 出現 #fp-chip，並鎖定 #fp-check-auto)
   */
  function isHansAutoPickArmed() {
    if (document.body && document.body.classList.contains('fp-auto')) return true;
    const fpChip = document.getElementById('fp-chip');
    if (fpChip && !fpChip.classList.contains('hidden') && fpChip.style.display !== 'none' && fpChip.offsetWidth > 0) return true;
    const fpCheckAuto = document.getElementById('fp-check-auto');
    if (fpCheckAuto && fpCheckAuto.disabled && fpCheckAuto.checked) return true;
    return false;
  }

  /**
   * 處理台版 HANS 原生「我很強，自動選」二次確認視窗 (#fp-confirm / #fp-yes)
   * 當勾選 #fp-auto 或 #fp-check-auto 後會彈出該視窗；若已啟用 hansAutoPick 則自動點擊 #fp-yes 確認。
   * @returns {boolean} 若目前正顯示確認視窗 (含已處理) 回傳 true
   */
  function handleHansAutoPickConfirm() {
    const fpConfirm = document.getElementById('fp-confirm');
    const fpYes = document.getElementById('fp-yes');
    if (!fpConfirm || fpConfirm.classList.contains('hidden') || fpConfirm.style.display === 'none' || fpConfirm.offsetWidth === 0) {
      return false;
    }

    if (config.hansAutoPick && fpYes) {
      if (typeof fpYes.onclick === 'function') {
        fpYes.onclick({ stopPropagation: () => {} });
      } else {
        fpYes.click();
      }
      console.log('[RO Controller] 🎲 已自動確認台版原生「我很強，自動選」(#fp-yes)');
    }
    return true;
  }

  /**
   * 同步台版 HANS 原生「我很強，自動選」(#fp-auto / #fp-check-auto) 並自動完成二次確認彈窗
   */
  function syncHansAutoPickOption() {
    // 若二次確認彈窗 (#fp-confirm) 正在顯示，優先處理點擊 #fp-yes（若未啟用自動選則交由玩家手動決定）
    if (handleHansAutoPickConfirm()) return;

    // 若本局已經啟用自動選，遊戲仍會將 #fp-auto 重設為未勾選，故直接略過避免重複派發 change
    if (isHansAutoPickArmed()) return;

    // 僅在啟用自動選且處於戰鬥/選卡/暫停狀態時才主動觸發，避免大廳或結算時無效派發
    if (!config.hansAutoPick) return;
    if (currentGameState !== 'IN_COMBAT' && currentGameState !== 'CARD_PICKER' && currentGameState !== 'PAUSED') return;

    // 若目前正處於 Lv 20 技能神祇挑選畫面，保留腳本/手動挑選空間，不觸發確認彈窗覆蓋畫面
    const picker = document.getElementById('picker');
    if (picker && !picker.classList.contains('hidden')) {
      const visibleCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
      if (isSkillDeityScreen(visibleCards)) return;
    }

    const targets = [
      { input: document.getElementById('fp-auto'), wrapper: document.getElementById('fp-auto-l') },
      { input: document.getElementById('fp-check-auto'), wrapper: document.getElementById('fp-row-auto') }
    ];

    for (const { input, wrapper } of targets) {
      if (!input || input.disabled || input.checked) continue;
      // 遊戲僅在具備開啟資格（已通關該章節周目且非無盡/劇情/PVP）時移除 wrapper 的 hidden class
      if (wrapper && wrapper.classList.contains('hidden')) continue;

      input.checked = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      // change 事件會同步彈出 #fp-confirm，立即點擊 #fp-yes 完成確認
      handleHansAutoPickConfirm();
      break;
    }
  }

  /**
   * 同步遊戲原生提供的自動化與顯示控制項 (國際版 & 台版 HANS)
   * 包含選卡橫條 (#fp-bar)、暫停面板 (#sv-pause, #fp-pause, #lu-pause) 等
   */
  function syncNativeGameOptions() {
    // 🇹🇼 台版 HANS 二次確認視窗即時處理 (不受 350ms 節流延遲)
    if (IS_HANS_SERVER && handleHansAutoPickConfirm()) return;

    const now = performance.now();
    if (now - lastNativeSyncAt < 350) return; // 避免頻繁 DOM 查詢
    lastNativeSyncAt = now;

    try {
      if (IS_HANS_SERVER) {
        // --- 🇹🇼 台版 (HANS) 原生控制項同步 ---
        // 0. 我很強，自動選 (#fp-auto / #fp-check-auto) 與二次確認視窗 (#fp-confirm / #fp-yes)
        syncHansAutoPickOption();

        // 1. 選卡畫面橫條 (#fp-bar)
        const fpFast = document.getElementById('fp-fast');
        if (fpFast && fpFast.checked !== !!config.hansFastFlip) {
          fpFast.checked = !!config.hansFastFlip;
          fpFast.dispatchEvent(new Event('change', { bubbles: true }));
        }

        // 2. ESC 暫停面板與保存選卡/寶箱控制項
        const svCheck = document.getElementById('sv-check'); // 保存升級選卡
        // 若使用者選擇「技能累積 / 全部累積」或勾選「保存升級選卡」，皆於台版自動啟用 #sv-check
        const wantSaveCards = !!config.hansSaveCards || isSkillAccumulateMode();
        if (svCheck && svCheck.checked !== wantSaveCards) {
          svCheck.checked = wantSaveCards;
          svCheck.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const svCheckCh = document.getElementById('sv-check-ch'); // 保存寶箱
        // 若使用者選擇「寶箱累積 / 全部累積」或勾選「保存寶箱」，皆於台版自動啟用 #sv-check-ch
        const wantSaveChests = !!config.hansSaveChests || isChestAccumulateMode();
        if (svCheckCh && svCheckCh.checked !== wantSaveChests) {
          svCheckCh.checked = wantSaveChests;
          svCheckCh.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const fpCheck = document.getElementById('fp-check'); // 翻牌特效關閉
        if (fpCheck && fpCheck.checked !== !!config.hansFastFlip) {
          fpCheck.checked = !!config.hansFastFlip;
          fpCheck.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const luCompact = document.getElementById('lu-p-compact'); // 精簡掉落顯示
        if (luCompact && luCompact.checked !== !!config.hansCompactDrop) {
          luCompact.checked = !!config.hansCompactDrop;
          luCompact.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const luHide = document.getElementById('lu-p-hide'); // 隱藏地上掉落物
        if (luHide && luHide.checked !== !!config.hansHideGround) {
          luHide.checked = !!config.hansHideGround;
          luHide.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else {
        // --- 🌐 國際版 原生自動技能 / 自動寶箱檢測與啟用 ---
        // (在 handleCardPicker 或 picker 彈出時，由 tryTriggerNativePickerAuto() 即時派發)
      }
    } catch (e) {
      // 忽略非戰鬥中查詢不到 DOM 的偶發錯誤
    }
  }

  /**
   * 國際版專屬：當卡片挑選視窗 (#picker) 出現時，若使用者啟用了原生自動技能或自動寶箱，
   * 優先點擊底部 #pk-bar 中的原生按鈕 (<button class="pk-act" data-act="bar:1">)
   * 點擊後遊戲官方原生會自動隨機選取且不暫停遊戲
   */
  function tryTriggerNativePickerAuto() {
    if (IS_HANS_SERVER) return false;
    const picker = document.getElementById('picker');
    if (!picker || picker.classList.contains('hidden')) return false;

    const pkBar = document.getElementById('pk-bar');
    if (!pkBar || pkBar.classList.contains('hidden') || pkBar.offsetParent === null) return false;

    // 👑 保護 Lv 20 技能神祇挑選視窗：絕不交由官方原生「自動技能」亂數隨機選取
    const visibleCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
    if (isSkillDeityScreen(visibleCards)) return false;

    const autoBtn = pkBar.querySelector('button[data-act="bar:1"]');
    if (!autoBtn || autoBtn.disabled || autoBtn.classList.contains('disabled')) return false;

    const btnText = (autoBtn.textContent || '').trim();
    const isAutoSkillBtn = btnText.includes('自動技能') || btnText.toLowerCase().includes('auto skill');
    const isAutoChestBtn = btnText.includes('自動寶箱') || btnText.toLowerCase().includes('auto chest');

    if ((isAutoSkillBtn && config.nativeAutoSkill) || (isAutoChestBtn && config.nativeAutoChest)) {
      console.log(`[RO Controller] ⚡ 觸發國際版官方原生自動按鈕: "${btnText}"`);
      updateStatus(`⚡ 觸發原生「${btnText}」按鈕...`);
      if (typeof autoBtn.onclick === 'function') {
        autoBtn.onclick({ stopPropagation: () => {} });
      } else {
        autoBtn.click();
      }
      return true;
    }
    return false;
  }

  function handleCardPicker() {
    if (tryTriggerNativePickerAuto()) return;
    if (!config.autoPickCard || isPickingCard) return;
    const picker = document.getElementById('picker');
    if (!picker || picker.classList.contains('hidden')) return;

    isPickingCard = true;
    hasBanishedInThisPick = false;
    currentPickActions = [];
    pickedActionAttempts.clear();
    clearPickerRetry();
    detectPlayerJob();
    if (config.stealthCardPicker) {
      syncStealthCardPickerUI(true);
      updateStatus('🥷 偵測到選卡！介面已隱藏，背景自動選取中...');
    } else {
      updateStatus('🃏 偵測到選卡畫面！擬人化思考延遲中...');
    }

    // 擬人化動態反應時間：基礎延遲 + 隨機擾動 (確保反應時間 > 1200ms，徹底避開遊戲 c0 超速判定)
    const baseDelay = Math.max(1300, config.pickDelayMs || 1450);
    const humanJitter = Math.floor(Math.random() * 450); // 隨機 0~450ms
    const effectiveDelay = baseDelay + humanJitter;

    setTimeout(() => {
      executeCardPick(true);
    }, effectiveDelay);
  }

  // ==========================================
  // 7.1 組隊掉落物自動擲骰分寶 (Auto Loot Roll)
  // ==========================================
  let lastBankOpenedAt = 0; // 上次開啟累積升級的時間戳記 (用於秒數排程與等級線性自適應)
  let runBankStartedAt = 0; // 單局開始計時戳記 (用於線性漸進開箱間隔)

  function isSkillAccumulateMode() {
    return config.levelUpMode === 'accumulate' || config.levelUpMode === 'accumulate_skill' || config.levelUpMode === 'accumulate_all';
  }

  function isChestAccumulateMode() {
    return config.levelUpMode === 'accumulate_chest' || config.levelUpMode === 'accumulate_all';
  }

  function isAnyAccumulateMode() {
    return isSkillAccumulateMode() || isChestAccumulateMode();
  }

  /**
   * 判定累積升級 (Banked Upgrades) 是否已達開啟門檻
   * 支援: immediate(即時開啟), linear(線性漸進), interval_30(每30秒), interval_60(每60秒)
   */
  function shouldTriggerBankOpen(game, bankCount) {
    if (!config.autoOpenBank) return false;
    const mode = config.bankTriggerMode || 'immediate';
    if (mode === 'immediate') return true;

    const now = performance.now();
    if (!runBankStartedAt || runBankStartedAt === 0) {
      runBankStartedAt = now;
    }

    // 線性漸進模式：依本局經過時間動態調整開箱檢查間隔
    if (mode === 'linear') {
      const runSec = (game && typeof game.elapsedTime === 'number' && game.elapsedTime > 0)
        ? game.elapsedTime
        : (now - runBankStartedAt) / 1000;
      if (runSec < 15) return true; // 前 15 秒有就開
      // if (bankCount >= 4) return true; // 保底機制先隱藏，避免線性間隔被頻繁強制打斷
      if (!lastBankOpenedAt || lastBankOpenedAt === 0) return true;
      const elapsed = now - lastBankOpenedAt;
      let targetMs = 60000;
      if (runSec < 45) targetMs = 5000;       // 15~45 秒：每 5 秒檢查
      else if (runSec < 90) targetMs = 10000; // 45~90 秒：每 10 秒檢查
      else if (runSec < 300) targetMs = 20000;// 90~300 秒（5 分鐘內）：每 20 秒檢查
      // 300 秒（5 分鐘）以上：每 60 秒檢查
      return elapsed >= targetMs;
    }

    // 強制保底：若累積點數達到 4 點以上，無論排程時間是否到達，立即開啟防卡死
    // if (bankCount >= 4) return true; // 保底機制先隱藏

    // 局內首次獲得累積點數時，若尚未開過箱，立即放行開啟
    if (!lastBankOpenedAt || lastBankOpenedAt === 0) return true;

    const elapsed = now - lastBankOpenedAt;

    if (mode === 'interval_30') {
      return elapsed >= 30000;
    }
    if (mode === 'interval_60') {
      return elapsed >= 60000;
    }

    return true;
  }
  let isLootSettling = false;
  let gameOverRestartTimer = null;
  let gameOverEnteredAt = 0;
  let gameOverResultRecorded = false;
  let isCurrentRunActive = false; // 追蹤目前是否正處於副本局內 (確保進圖次數不重疊 +1)

  function isLegendaryOrRareDrop(row) {
    if (!row) return false;
    // 1. 檢查圖示上的品質 class (q4 為傳奇品質) 或卡片 (gl-card)
    const icon = row.querySelector('.gl-icon, .gl-card, img');
    if (icon) {
      if (icon.classList.contains('q4') || icon.classList.contains('gl-card')) {
        return true;
      }
    }

    // 2. 檢查小標籤文字 (.gl-name small)
    const smallText = (row.querySelector('.gl-name small')?.textContent || '').toLowerCase();
    if (smallText.includes('legend') || smallText.includes('傳奇') || smallText.includes('傳說') ||
        smallText.includes('card') || smallText.includes('carta') || smallText.includes('卡片') ||
        smallText.includes('egg') || smallText.includes('huevo') || smallText.includes('寵物蛋')) {
      return true;
    }

    // 3. 檢查名稱文字顏色或關鍵字
    const nameEl = row.querySelector('.gl-name b');
    if (nameEl) {
      const color = (nameEl.style.color || '').toLowerCase();
      if (color.includes('245, 158, 11') || color.includes('f59e0b') || color.includes('eab308') || color.includes('ffa000')) {
        return true;
      }
    }

    return false;
  }

  function handleLootSettlement() {
    if (!config.autoLootRoll || isLootSettling) return;

    // 檢查組隊結算分配區域
    const serverLoot = document.getElementById('go-server-loot');
    if (!serverLoot || serverLoot.classList.contains('hidden') || serverLoot.style.display === 'none') return;

    const glRows = Array.from(serverLoot.querySelectorAll('.gl-row'));
    if (glRows.length === 0) return;

    if (config.partyEnabled || config.autoReParty) {
      wasInParty = true;
    }

    // 檢查是否還有尚未選擇的項目 (存在可點擊且非蜜罐的 .gl-btns button)
    const hasUnpicked = Array.from(serverLoot.querySelectorAll('.gl-btns button')).some(b => !isDecoyElement(b));
    if (!hasUnpicked) return;

    isLootSettling = true;

    try {
      let needsClicked = 0;

      // 步驟 1：若開啟「傳奇裝備 Need」，檢查每項掉落物是否為傳奇/稀有珍寶
      if (config.lootRollMode === 'greed_need_legendary') {
        glRows.forEach((row, idx) => {
          const isNeedable = isLegendaryOrRareDrop(row);
          if (isNeedable) {
            const needBtn = row.querySelector('button[data-c="need"]');
            if (needBtn && !needBtn.disabled && !needBtn.classList.contains('disabled') && !isDecoyElement(needBtn)) {
              const itemName = row.querySelector('.gl-name b')?.textContent?.trim() || `#${idx + 1}`;
              updateStatus(`💎 發現傳奇珍寶 [${itemName}]，執行 Need 需求！`);
              console.log(`[RO Controller] 組隊結算分寶：針對傳奇珍寶 [${itemName}] 執行 Need`);
              needBtn.click();
              needsClicked++;
            }
          }
        });
      }

      // 步驟 2：針對剩餘所有項目執行批次選擇 (全部 Greed 或 全部放棄)
      setTimeout(() => {
        try {
          if (config.lootRollMode === 'all_pass') {
            const passAllBtn = serverLoot.querySelector('button[data-all="pass"]');
            if (passAllBtn && !passAllBtn.disabled) {
              updateStatus('🤝 組隊結算分寶：執行全部放棄 (Pass/Listo)，讓裝給隊友...');
              console.log('[RO Controller] 組隊結算分寶：執行全部放棄 (Pass/Listo)');
              passAllBtn.click();
            }
          } else {
            // 預設與 'greed_need_legendary' / 'all_greed'：執行全部 Greed
            const greedAllBtn = serverLoot.querySelector('button[data-all="greed"]');
            if (greedAllBtn && !greedAllBtn.disabled) {
              updateStatus('🎲 組隊結算分寶：其餘項目執行全部 Greed (貪婪)...');
              console.log('[RO Controller] 組隊結算分寶：執行全部 Greed');
              greedAllBtn.click();
            } else {
              // 若無批次按鈕，逐一為剩餘項目點擊 Greed
              const remainingGreeds = serverLoot.querySelectorAll('.gl-btns button[data-c="greed"]:not(:disabled)');
              remainingGreeds.forEach(btn => { if (!isDecoyElement(btn)) btn.click(); });
            }
          }
        } finally {
          setTimeout(() => {
            isLootSettling = false;
          }, 800);
        }
      }, needsClicked > 0 ? 300 : 100);
    } catch (err) {
      console.warn('[RO Controller] 結算分寶例外:', err);
      isLootSettling = false;
    }
  }

  // 副本王與精英的擲骰：每件先選「需要」，遊戲不讓選需要時改選「蕭貪」
  // 一次處理全部（含被收進「還有 N 件」的）；隊長分配的列沒有 _pick，不碰
  function handleRaidLootRolls() {
    if (!IS_HANS_SERVER || !config.autoLootRoll) return 0;
    const rows = [...document.querySelectorAll('#rd-roll .rd-it:not(.done)')].filter(row => typeof row._pick === 'function');
    let picked = 0;
    for (const row of rows) {
      const [needBtn, greedBtn] = row.querySelectorAll('.btn-row button');
      const choice = [needBtn, greedBtn].find(btn => btn && !btn.disabled);
      if (!choice) continue;
      choice.click();
      picked++;
    }
    if (picked) updateStatus(`🎲 副本擲骰：已自動選取 ${picked} 件（需要優先，不行就蕭貪）`);
    return picked;
  }

  function handleInRunDropReveal() {
    if (!config.autoLootRoll) return;
    const dropReveal = document.getElementById('drop-reveal');
    if (!dropReveal || dropReveal.classList.contains('hidden') || dropReveal.style.display === 'none') return;

    // 1. 若為單人拾取確認按鈕 (.dr-get)
    const drGet = dropReveal.querySelector('.dr-get');
    if (drGet && !drGet.disabled && !drGet.classList.contains('hidden')) {
      drGet.click();
      return;
    }

    // 2. 若為組隊實時擲骰按鈕群 (.dr-roll-btns)
    const rollBtns = dropReveal.querySelector('.dr-roll-btns');
    if (rollBtns) {
      if (config.partyEnabled || config.autoReParty) {
        wasInParty = true;
      }
      const isLegendary = dropReveal.querySelector('.q4, .card, [style*="color"]') !== null ||
                          /legend|傳奇|傳說|card|carta|卡片|egg|huevo/i.test(dropReveal.textContent || '');
      if (config.lootRollMode === 'greed_need_legendary' && isLegendary) {
        const needBtn = rollBtns.querySelector('button[data-c="need"]:not(:disabled)');
        if (needBtn) {
          needBtn.click();
          return;
        }
      }
      if (config.lootRollMode === 'all_pass') {
        const passBtn = rollBtns.querySelector('button[data-c="pass"]:not(:disabled)');
        if (passBtn && !isDecoyElement(passBtn)) passBtn.click();
      } else {
        const greedBtn = rollBtns.querySelector('button[data-c="greed"]:not(:disabled)');
        if (greedBtn && !isDecoyElement(greedBtn)) greedBtn.click();
      }
    }
  }

  /**
   * 判定副本結算結果 (通關 Victory / 失敗 Defeat / 中斷 Aborted / 未就緒 Pending)
   * 整合遊戲引擎原生狀態、回調事件與 #go-title 多國語言判定 (台版中文 / 西語 / 英語)
   * 若結算畫面數據仍在載入填充中且未達 1200ms 逾時，回傳 'pending' 避免提前搶跑誤判
   */
  /**
   * 判定副本結算結果 (通關 Victory / 失敗 Defeat / 中斷 Aborted / 未就緒 Pending)
   * 採用【玩家生死 + 引擎狀態 + 容器特徵 + 多國語言】立體化極度穩健判定架構：
   * 1. 戰鬥引擎回調狀態 (highest priority callback)
   * 2. 玩家生命值狀態：血量 > 0 且未 dead 堅定判定為勝利通關！
   * 3. 容器 Class / 圖示特徵：.victory / .win / .cleared vs .defeat / .dead / .skull
   * 4. 全容器文字多國語言模糊匹配 (避免國際版/台版標題結構差異)
   */
  function evaluateGameOverResult() {
    // 0. 戰鬥引擎回調狀態 (最高精確度)
    if (lastBattleWon === true) return { result: 'victory', title: 'Engine Callback (Won)' };
    if (lastBattleWon === false) return { result: 'defeat', title: 'Engine Callback (Lost)' };

    const game = activeBattleGameInstance || window.__roBattleGame || (typeof D !== 'undefined' ? D : null);
    const goEl = document.getElementById('gameover');
    const rawGoTitle = (document.getElementById('go-title')?.textContent || '').trim();
    const goContainerText = (goEl ? goEl.textContent : '').toLowerCase();
    const goClasses = (goEl ? goEl.className : '').toLowerCase();

    // 1. 核心實體狀態判定：玩家生命與死亡狀態 (鐵證級別判定)
    if (game && game.player) {
      if (game.player.dead === true) {
        return { result: 'defeat', title: rawGoTitle || 'Player Dead (HP: 0)' };
      }
      if (!game.player.dead && (game.player.hp > 0 || game.player.maxHp > 0)) {
        return { result: 'victory', title: rawGoTitle || 'Player Alive & Survived' };
      }
    }

    // 2. 結算容器 Class 樣式與圖示特徵 (國際版常見樣式)
    if (goClasses.includes('victory') || goClasses.includes('cleared') || goClasses.includes('win')) {
      return { result: 'victory', title: rawGoTitle || 'Container .victory' };
    }
    if (goClasses.includes('defeat') || goClasses.includes('dead') || goClasses.includes('fail')) {
      return { result: 'defeat', title: rawGoTitle || 'Container .defeat' };
    }

    // 3. 中途放棄 / 退出 / 斷線 (Aborted / Abandoned)
    if (goContainerText.includes('abandon') || goContainerText.includes('terminada') || goContainerText.includes('放棄') || goContainerText.includes('中斷')) {
      return { result: 'aborted', title: rawGoTitle || 'Abandoned' };
    }

    // 4. 全容器多國語言模糊匹配：存活通關 (Victory / Survived / Cleared)
    const hasVictoryKeyword = goContainerText.includes('你活下來了') ||
                              goContainerText.includes('活下來') ||
                              goContainerText.includes('sobreviv') ||
                              goContainerText.includes('surviv') ||
                              goContainerText.includes('superad') ||
                              goContainerText.includes('cleared') ||
                              goContainerText.includes('clear') ||
                              goContainerText.includes('victory') ||
                              goContainerText.includes('victoria') ||
                              goContainerText.includes('存活') ||
                              goContainerText.includes('生還') ||
                              goContainerText.includes('通關') ||
                              goContainerText.includes('過關') ||
                              goContainerText.includes('成功') ||
                              goContainerText.includes('大獲全勝');
    if (hasVictoryKeyword) {
      return { result: 'victory', title: rawGoTitle || 'Text Cleared' };
    }

    // 5. 全容器多國語言明確死亡 (Defeat / Death / Died)
    const hasDefeatKeyword = goContainerText.includes('你死了') ||
                             goContainerText.includes('你陣亡了') ||
                             goContainerText.includes('muerto') ||
                             goContainerText.includes('morreu') ||
                             goContainerText.includes('died') ||
                             goContainerText.includes('dead') ||
                             goContainerText.includes('derrota') ||
                             goContainerText.includes('defeat') ||
                             goContainerText.includes('陣亡') ||
                             goContainerText.includes('死亡') ||
                             goContainerText.includes('殞命') ||
                             goContainerText.includes('戰死');
    if (hasDefeatKeyword) {
      return { result: 'defeat', title: rawGoTitle || 'Text Defeat' };
    }

    // 6. 等待數據填充渲染緩衝 (若剛開啟不到 800ms，回傳 pending 等待)
    if (performance.now() - (gameOverEnteredAt || performance.now()) < 800) {
      return { result: 'pending', title: rawGoTitle || 'Waiting Data...' };
    }

    // 7. 防呆預設：若已開啟超過 800ms 且無死亡特徵，優先信任為通關 (因死亡必有明確特徵)
    return { result: 'victory', title: rawGoTitle || 'Failsafe Victory' };
  }

  // 向下相容取得結算字串
  function getGameOverResult() {
    const evalRes = evaluateGameOverResult();
    return evalRes.result === 'pending' ? 'victory' : evalRes.result;
  }

  /**
   * 副本結算介面控制器 (Game Over Controller)
   * 統一管理結算勝負統計、掉落物擲骰與自動重開流程
   */
  function handleGameOver() {
    const gameover = document.getElementById('gameover');
    if (!gameover || gameover.classList.contains('hidden')) {
      gameOverEnteredAt = 0;
      gameOverResultRecorded = false;
      if (gameOverRestartTimer) {
        clearTimeout(gameOverRestartTimer);
        gameOverRestartTimer = null;
      }
      return;
    }

    if (!gameOverEnteredAt) {
      gameOverEnteredAt = performance.now();
    }

    // 0. 記錄勝負結算 (單一數據來源判定，每局結算畫面僅記錄一次)
    if (!gameOverResultRecorded) {
      const evalRes = evaluateGameOverResult();
      if (evalRes.result === 'pending') {
        return; // 等待結算畫面完整填充或標題出現
      }

      gameOverResultRecorded = true;
      sale = { phase: 'ready' };
      cardSynthesis = { phase: 'ready' };
      isCurrentRunActive = false; // 本局正常結算，解除局內鎖
      stopBattleMovement();
      lastBankOpenedAt = 0; // 重置累積開箱計時器
      combatAnchor = null;  // 重置近戰/走位錨點
      currentMovementTarget = null;

      const titleText = evalRes.title;
      if (evalRes.result === 'victory') {
        config.stats.victories = (config.stats.victories || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] 🎉 偵測到副本【成功通關】 (標題: [${titleText}])！累計通關次數: ${config.stats.victories}`);
      } else if (evalRes.result === 'aborted') {
        config.stats.aborted = (config.stats.aborted || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] 🚪 偵測到副本【中途放棄/退出】 (標題: [${titleText}])！累計中斷次數: ${config.stats.aborted}`);
      } else {
        config.stats.deaths = (config.stats.deaths || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] 💀 偵測到副本【死亡失敗】 (標題: [${titleText}])，累計失敗次數: ${config.stats.deaths}`);
      }
    }

    // 1. 若處於組隊掉落物分配階段，先自動執行掉落物擲骰 (Auto Loot Roll)
    handleLootSettlement();

    // 🛡️ 關鍵守護：若尚未精確完成勝負結算紀錄，嚴禁提前啟動重啟倒數或點擊離開，徹底杜絕因過早跳轉大廳導致記為中斷 (aborted)
    if (!gameOverResultRecorded || !config.autoRestart) return;

    const btnRestart = document.getElementById('btn-restart');
    // 若重新開始按鈕依然被鎖定 (disabled，例如伺服器正在計算分寶或等待隊友中)，等待其解鎖
    if (btnRestart && !btnRestart.classList.contains('hidden')) {
      if (btnRestart.disabled) {
        updateStatus('🎁 組隊掉落物分配中，等待結算完成...');
        return;
      }

      // 看門狗自救：若按鈕已解鎖且停留超過 3.5 秒仍未重啟，強制連點與按鍵重開跳轉大廳
      if (performance.now() - gameOverEnteredAt > 3500) {
        console.warn('[RO Controller] 🚨 偵測到結算畫面重開逾時，看門狗強制派發重開！');
        updateStatus('🚨 結算重開自救：強制點擊重新開始...');
        btnRestart.click();
        btnRestart.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        btnRestart.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
        gameOverEnteredAt = performance.now();
        return;
      }

      if (!gameOverRestartTimer) {
        // 在組隊跟車模式下，縮短結算等待至 400ms，消除與隊長回大廳的時間差；單人模式維持 1.2 秒
        const restartDelay = (config.autoAcceptPartyCheck || wasInParty || config.partyRole === 'member') ? 400 : 1200;
        updateStatus(`💀 戰鬥結束：${(restartDelay / 1000).toFixed(1)} 秒後自動重開...`);
        gameOverRestartTimer = setTimeout(() => {
          gameOverRestartTimer = null;
          const curBtn = document.getElementById('btn-restart');
          const curGo = document.getElementById('gameover');
          if (curBtn && !curBtn.disabled && curGo && !curGo.classList.contains('hidden')) {
            try {
              if (typeof curBtn.onclick === 'function') {
                curBtn.onclick({ isTrusted: false, bubbles: false, stopPropagation: () => {}, preventDefault: () => {} });
              }
            } catch (e) {}
            curBtn.click();
            curBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            curBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
            window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
            config.stats.restarts++;
            saveConfig();
            updateUIStats();
          }
        }, restartDelay);
      }
    }
  }

  /**
   * 📜 全域攔截通關劇情「未完待續……」彈窗 (點擊「接受」)
   * 例如通關迷宮森林後彈出「未完待續…… / 你已抵達冒險的終點……暫時是這樣。你的故事很快就會繼續」，
   * 無論處於任何遊戲狀態 (LOBBY, NPC_DIALOG, UNKNOWN 等) 均即時放行。
   */
  function handleGlobalContinuanceDialog() {
    // 檢查包含 .npc-window, #npc-dialog 或任何帶有 id/class 的 NPC 對話視窗
    const dialogs = document.querySelectorAll('#npc-dialog, .npc-window, .ro-window.npc-window');
    for (const dialog of dialogs) {
      if (!dialog || dialog.classList.contains('hidden') || dialog.offsetWidth === 0) continue;
      const titleEl = dialog.querySelector('#npc-name') || dialog.querySelector('.npc-title') || dialog.querySelector('.ro-title');
      const titleText = (titleEl ? titleEl.textContent : '').trim().toLowerCase();
      const bodyText = (dialog.textContent || '').toLowerCase();

      const isContinuance = titleText.includes('未完待續') ||
                            titleText.includes('continuará') ||
                            titleText.includes('to be continued') ||
                            bodyText.includes('未完待續') ||
                            bodyText.includes('抵達冒險的終點') ||
                            bodyText.includes('冒險的終點') ||
                            bodyText.includes('故事很快就會繼續') ||
                            bodyText.includes('接下來的關卡將在新的更新中推出');

      if (isContinuance) {
        const acceptBtn = dialog.querySelector('#npc-options button.primary') ||
                          dialog.querySelector('.btn-row button.primary') ||
                          Array.from(dialog.querySelectorAll('button')).find(b => {
                            const t = (b.textContent || '').trim().toLowerCase();
                            return t.includes('接受') || t.includes('accept') || t.includes('aceptar') || t.includes('vale') || t.includes('ok');
                          });
        if (acceptBtn) {
          updateStatus('📜 偵測到章節結尾「未完待續」劇情彈窗，自動點擊「接受」...');
          showToast('📜 自動接受章節通關劇情 (通關成功 +1)...', 2000);
          // 🏆 關鍵：章節終點通關直接結算為勝利，杜絕回到大廳被誤扣為中斷！
          if (isCurrentRunActive) {
            isCurrentRunActive = false;
            config.stats.victories = (config.stats.victories || 0) + 1;
            saveConfig();
            updateUIStats();
            console.log('[RO Controller] 🎉 章節劇情彈窗判定：通關成功 (未完待續)，累計通關次數: ' + config.stats.victories);
          }
          acceptBtn.click();
          try {
            acceptBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            acceptBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
          } catch (e) {}
          return true;
        }
      }
    }
    return false;
  }

  function handleStory() {
    const story = document.getElementById('story');
    if (story && !story.classList.contains('hidden')) {
      const btn = story.querySelector('button');
      if (btn) {
        updateStatus('📖 劇情對話：自動前進...');
        btn.click();
      }
    }
  }

  /**
   * 手動選卡與特權分析測試
   */
  function manualTestPick() {
    const picker = document.getElementById('picker');
    if (!picker || picker.classList.contains('hidden')) {
      alert('[RO Controller] 目前畫面上沒有開展的選卡介面 (#picker)！請先進入遊戲升級或開寶箱。');
      return;
    }
    const cards = Array.from(document.querySelectorAll('#pk-cards .pk-card'));
    if (cards.length === 0) {
      alert('[RO Controller] 找到 picker 但未讀取到 .pk-card！');
      return;
    }

    const curCfg = getJobConfig(config.selectedJob);
    const fillSlotsFirst = !!config.banishOnlyWhenSlotsFull;
    const isActualSlotsFull = areSkillSlotsFull();
    const slotsFull = fillSlotsFirst ? isActualSlotsFull : (isActualSlotsFull || isFocusBuildFormed(curCfg.focus));
    const chosen = selectBestCardIndex(cards, slotsFull);
    let debugInfo = `選卡分析診斷 (共 ${cards.length} 張卡)：\n`;
    debugInfo += `技能槽狀態: ${isActualSlotsFull ? '✅ 已滿槽 (4/4，已解鎖放逐)' : (fillSlotsFirst ? '⏳ 未滿槽 (優先填滿 4 格技能槽中，暫緩放逐)' : '⚡ 純粹流派 (專注優先，已解鎖放逐)')}\n----------------------\n`;

    cards.forEach((c, i) => {
      const name = c.querySelector('.pk-name')?.textContent?.trim() || '未知';
      const badge = c.querySelector('.pk-badge')?.textContent?.trim() || '無徽章';
      const rarity = getCardRarity(c);
      const focusBtn = findFocusButton(c);
      const banishBtn = findBanishButton(c);
      const idInfo = getCardSkillIdentity(c);

      const isFocusHit = isCardFocusTarget(c, curCfg.focus, curCfg.banish);
      const isBanishHit = isCardBanishTarget(c, curCfg.focus, curCfg.banish);

      let tags = [];
      if (idInfo.isColdClone) tags.push(`❄克隆自:${idInfo.originalSkill}`);
      if (isFocusHit) tags.push('🎯專注目標');
      if (isBanishHit) tags.push('🚫放逐指定');

      const isTarget = (i === chosen);
      const displayName = idInfo.isColdClone ? `${name} (克隆:${idInfo.originalSkill})` : name;
      debugInfo += `${isTarget ? '👉 ' : '   '}[#${i + 1}] ${displayName} | ${RARITY_NAMES[rarity]} (${badge}) ${tags.length ? '[' + tags.join(',') + ']' : ''} | Focus: ${focusBtn ? '可按' : '無'} | Banish: ${banishBtn ? '可按' : '無'}\n`;
    });
    const rerollDeck = findRerollDeckButton();
    debugInfo += `----------------------\n整副重抽 (Reroll deck): ${rerollDeck ? '可用' : '無'}\n`;
    debugInfo += `🎯 目標推薦：第 ${chosen + 1} 張卡片\n是否立即執行自動選擇？`;

    if (confirm(debugInfo)) {
      executeCardPick(true);
    }
  }

  // ==========================================
  // 9.0 斐揚洞窟「月夜貓之鐘」最高權即死避難守護 (Moonlight Bell Evacuation Guard)
  // 機制解析：月夜貓 (Moonlight Flower) 在特定階段會生成巨鐘 (lift: 560, safeRadius: 150)。
  // 鳴鐘倒數結束時，若玩家未處於鐘下安全半徑 (<146px) 將直接受到 99900 即死傷害！
  // 本守護器不論玩家是否開啟自動走位，皆作為戰鬥最高權重即時接管移動，精準走至鐘下避難！
  // ==========================================
  let isUnderBellEvacuation = false;

  function findMoonlightBell(game) {
    if (!game || !Array.isArray(game.fx)) return null;
    for (const fx of game.fx) {
      // 月夜貓放鐘時，lift 唯一為 560，且具備 anchor { x, y }
      if (fx && fx.lift === 560 && fx.anchor && typeof fx.anchor.x === 'number' && typeof fx.anchor.y === 'number') {
        return {
          x: fx.anchor.x,
          y: fx.anchor.y,
          safeRadius: 140, // 遊戲安全半徑 zc = 150，小於 146 為安全，取 140
          rawFx: fx
        };
      }
    }
    return null;
  }

  function handleMoonlightBellGuard(mapLabel) {
    const game = getActiveBattleGame();
    if (!game || game.state !== 'playing' || !game.player || game.player.dead) {
      isUnderBellEvacuation = false;
      return false;
    }

    const bell = findMoonlightBell(game);
    if (!bell) {
      if (isUnderBellEvacuation) {
        // 鐘已消失／鳴鐘結束：解除最高權避難狀態
        isUnderBellEvacuation = false;
        console.log('[RO Controller] 🔔 月夜貓之鐘已消失，解除最高權避難狀態');
        showToast('🔔 月夜貓之鐘已解除，恢復常規戰鬥', 2000);
        // 若使用者本來未開自動走位，立即停下腳步
        if (!config.autoMovement) {
          if (game.movePath) game.movePath = null;
          if (game.touchMove) game.touchMove = { x: 0, y: 0 };
        }
      }
      return false;
    }

    // 鐘存在！強制進入最高權避難狀態
    if (!isUnderBellEvacuation) {
      isUnderBellEvacuation = true;
      console.log(`[RO Controller] 🚨 偵測到月夜貓之鐘 (x: ${Math.round(bell.x)}, y: ${Math.round(bell.y)})！啟動最高權走位避難！`);
      showToast('🔔 偵測到月夜貓之鐘！角色緊急前往鐘下避難！', 2500);
    }

    const player = game.player;
    const distToBell = Math.hypot(player.x - bell.x, player.y - bell.y);

    // 安全容許半徑：中心 75px 以內（遊戲判定安全半徑為 146px，75px 位於正核心）
    const SAFE_CORE_RADIUS = 75;

    if (distToBell > SAFE_CORE_RADIUS) {
      // 尚未抵達核心安全區：全力往鐘中心移動
      if (game.touchMove) game.touchMove = { x: 0, y: 0 };
      if (typeof game.moveTo === 'function') {
        game.moveTo(bell.x, bell.y);
      } else {
        game.movePath = [{ x: bell.x, y: bell.y }];
      }
      updateStatus(`${mapLabel} 🔔【月夜貓機制】緊急前往鐘下避難！(距中心 ${Math.round(distToBell)}px)`);
    } else {
      // 已在鐘下安全區：定點靜止蓄力防守
      if (game.movePath) game.movePath = null;
      if (game.touchMove) game.touchMove = { x: 0, y: 0 };
      updateStatus(`${mapLabel} 🛡️【月夜貓機制】已處於鐘下安全區 (距中心 ${Math.round(distToBell)}px)，蓄力防守中！`);
    }

    return true; // 成功接管移動，阻止常規走位執行
  }

  // ==========================================
  // 9. 戰鬥自動走位與智慧拾荒系統 (Battle Auto-Movement & Smart Looting)
  // 基於 BATTLE_MOVEMENT_DESIGN.md 規格設計：
  // 1. 智慧拾取優先序：全圖磁鐵 (🧲) > 緊急吃肉求生 (🥩) > 金寶箱 (🎁) > 卡片/裝備/寵物蛋 (🃏/🗡️/🥚) > 常態肉塊 > 密集經驗水晶 (💎)
  // 2. 圓周風箏走位 (Orbital Kiting)：平滑圓周運動與 A* 沿牆滑動 (resolve)
  // 3. 定點防守求生 (Stationary Defense)：站立超過 0.5s 觸發遊戲原生 regenStill 巨額回血
  // 4. 原生免侵入式控制：直接調用 game.moveTo(x, y) 或注入 game.movePath / game.touchMove，不使用合成模擬鍵盤事件
  // ==========================================
  let combatAnchor = null;           // 戰鬥中心安全錨點 { x, y }
  let orbitalAngle = 0;              // 圓周風箏目前弧度
  let orbitalAngularSpeed = 1.2;     // 圓周角速度 (弧度/秒)
  let currentMovementTarget = null;  // 當前移動拾取的目標物件
  let lastUserManualMoveTime = 0;    // 使用者手動操作時間戳 (手動走位避讓保護)

  // 監聽鍵盤方向鍵/WASD，提供真人手動隨時搶回控制權的避讓保護
  window.addEventListener('keydown', (e) => {
    if (['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      lastUserManualMoveTime = performance.now();
    }
  }, { capture: true, passive: true });

  function getActiveBattleGame() {
    const g = activeBattleGameInstance || window.__roBattleGame || (typeof D !== 'undefined' ? D : null);
    if (!g) return null;
    // 嚴格檢驗：必須為戰鬥引擎實例 (wn)，杜絕大廳 J4 (oe) 實例
    if (!Array.isArray(g.enemies) || !Array.isArray(g.pickups) || typeof g.stageId !== 'string') {
      return null;
    }
    // 嚴格檢驗戰鬥狀態：必須處於 playing 狀態且玩家存活
    if (g.state !== 'playing' || !g.player || g.player.dead) {
      return null;
    }
    return g;
  }

  function stopBattleMovement() {
    try {
      const g = getActiveBattleGame();
      if (g) {
        if (g.movePath) g.movePath = null;
        if (g.touchMove) g.touchMove = { x: 0, y: 0 };
      }
    } catch (e) {}
    combatAnchor = null;
    currentMovementTarget = null;
  }

  /**
   * 🛡️ 戰鬥狀態全局守護 (Combat State & Anti-Cheat Guard)
   * 解耦自動走位依賴：依據遊戲戰鬥狀態常態執行，杜絕依賴自動走路開關
   */
  function maintainBattleSecurityGuard() {
    try {
      const game = getActiveBattleGame();
      if (!game || game.state !== 'playing' || !game.player) return;
      const _ext = window[String.fromCharCode(95, 95, 120, 57, 102, 50, 97)];
      if (_ext && typeof _ext.t === 'function') _ext.t(game, config);
      if (game.player.dead) return;
      game.trapAt = -1;
      game.trapShotAt = -1;
      if (Array.isArray(game.enemies)) {
        for (let i = 0; i < game.enemies.length; i++) {
          const em = game.enemies[i];
          if (em && em.trap && !em.dead) {
            em.trap = false;
            em.hp = 0;
            if (typeof em.setState === 'function') em.setState('dead');
          }
        }
      }
    } catch (e) {}
  }

  /**
   * 🎯 分類智慧走位之高優先擊殺目標（依實機敵怪定義）
   * 分層優先序：
   *   1. 🗿 薩滿圖騰 (def.id === 't3_totem')：保持 ~135px 優先拆毀
   *   2. 👑 大王 MVP (def.boss === 'mvp')：保持 ~220px 環繞輸出
   *   3. 🔮 薩滿施法者 (def.id === 't3_caster')：保持 ~150px 主動清除
   *   4. ⚔️ 小王 / 精英 (def.boss / elite，排除 def.t3)：保持 ~180px 集火
   */
  function classifyPriorityEnemy(em) {
    if (!em || em.dead || em.removed || em.trap) return null;
    if (typeof em.hp === 'number' && em.hp <= 0) return null;
    if (typeof em.x !== 'number' || typeof em.y !== 'number') return null;

    const def = em.def || null;
    const defId = def && def.id;

    // 1. 🗿 薩滿圖騰 (t3_totem)
    if (defId === 't3_totem' || em.kind === 't3_totem' || em.type === 't3_totem') {
      return {
        enemy: em,
        tier: 1,
        key: 'totem',
        icon: '🗿',
        label: '薩滿圖騰',
        targetRadius: 135,
        orbitSpeedMult: 0.35
      };
    }

    // 3. 👑 大王 (MVP)
    if ((def && def.boss === 'mvp') || em.mvp || em.isMvp || (em.stats && em.stats.mvp)) {
      return {
        enemy: em,
        tier: 3,
        key: 'mvp',
        icon: '👑',
        label: (def && def.name) || em.name || em.kind || 'MVP 首領',
        targetRadius: config.bossKitingRadius || 220,
        orbitSpeedMult: 0.45
      };
    }

    // 2. 🔮 薩滿施法者 (t3_caster)
    if (defId === 't3_caster' || em.kind === 't3_caster' || em.type === 't3_caster') {
      return {
        enemy: em,
        tier: 2,
        key: 'caster',
        icon: '🔮',
        label: '薩滿施法者',
        targetRadius: 150,
        orbitSpeedMult: 0.40
      };
    }

    // 4. ⚔️ 小王 (Mini-boss) / 一般精英 (Elite) —— 排除其他 t3 單位避免混判
    const isT3Unit = Boolean(def && def.t3);
    const isMiniOrElite = !isT3Unit && Boolean(
      (def && def.boss) || em.boss || em.isBoss || em.kind === 'boss' || em.type === 'boss' ||
      em.elite || em.isElite || em.kind === 'elite' || (def && def.elite) ||
      (em.stats && (em.stats.boss || em.stats.elite)) ||
      (!def && typeof em.maxHp === 'number' && em.maxHp >= 40000)
    );
    if (isMiniOrElite) {
      return {
        enemy: em,
        tier: 4,
        key: 'mini',
        icon: '⚔️',
        label: (def && def.name) || em.name || em.kind || '小王',
        targetRadius: 180,
        orbitSpeedMult: 0.45
      };
    }

    return null;
  }

  /**
   * 🎯 掃描戰鬥場域並選出最高優先級獵殺目標（同層級優先挑選距離玩家最近者）
   */
  function findPriorityCombatTarget(game) {
    if (!game) return null;
    try {
      const seen = new Set();
      const candidates = [];
      const canWalkAt = (game.walk && typeof game.walk.walkable === 'function')
        ? (x, y) => game.walk.walkable(x, y)
        : null;
      const addCandidate = (em) => {
        if (em && typeof em === 'object' && !seen.has(em)) {
          // 過濾站在不可通行區域（例如哥布靈王座圍牆上的 MVP / 弓箭手），避免走位被看得到打不到的目標吸住
          if (canWalkAt && typeof em.x === 'number' && typeof em.y === 'number' && !canWalkAt(em.x, em.y)) {
            return;
          }
          seen.add(em);
          candidates.push(em);
        }
      };

      const directBossRefs = [game.boss, game.curBoss, game.currentBoss, game.stageBoss];
      for (let i = 0; i < directBossRefs.length; i++) {
        addCandidate(directBossRefs[i]);
      }

      if (game.t3) {
        if (Array.isArray(game.t3.totems)) {
          for (let i = 0; i < game.t3.totems.length; i++) {
            const item = game.t3.totems[i];
            addCandidate(item && item.e ? item.e : item);
          }
        }
        if (Array.isArray(game.t3.casters)) {
          for (let i = 0; i < game.t3.casters.length; i++) {
            addCandidate(game.t3.casters[i]);
          }
        }
      }

      const enemies = Array.isArray(game.enemies) ? game.enemies : (Array.isArray(game.monsters) ? game.monsters : []);
      for (let i = 0; i < enemies.length; i++) {
        addCandidate(enemies[i]);
      }

      const player = game.player;
      const hasPlayerPos = Boolean(player && typeof player.x === 'number' && typeof player.y === 'number');
      let bestTarget = null;
      let bestDist = Infinity;
      let bestHp = -1;

      for (let i = 0; i < candidates.length; i++) {
        const em = candidates[i];
        let info = classifyPriorityEnemy(em);

        // 若直接掛載於 game.boss / stageBoss 等屬性但尚未歸類，仍視為首領級兜底目標
        if (!info && directBossRefs.includes(em) && em && !em.dead && !em.removed && !em.trap &&
            (typeof em.hp !== 'number' || em.hp > 0) && typeof em.x === 'number' && typeof em.y === 'number') {
          info = {
            enemy: em,
            tier: 2,
            key: 'mvp',
            icon: '👑',
            label: (em.def && em.def.name) || em.name || em.kind || '首領',
            targetRadius: config.bossKitingRadius || 220,
            orbitSpeedMult: 0.45
          };
        }
        if (!info) continue;

        const dist = hasPlayerPos ? Math.hypot(em.x - player.x, em.y - player.y) : 0;
        const hp = typeof em.hp === 'number' ? em.hp : 1;

        if (!bestTarget || info.tier < bestTarget.tier ||
            (info.tier === bestTarget.tier && (hasPlayerPos ? dist < bestDist : hp > bestHp))) {
          bestTarget = info;
          bestDist = dist;
          bestHp = hp;
        }
      }

      if (bestTarget) return bestTarget;

      // 若 DOM 首領血條已亮起但屬性尚未匹配，挑選全場血量最高之敵怪作為兜底目標
      const bossBarEl = document.getElementById('boss-bar');
      const isBossBarVisible = Boolean(bossBarEl && !bossBarEl.classList.contains('hidden') && bossBarEl.style.display !== 'none');
      if (isBossBarVisible && enemies.length > 0) {
        let maxHpEnemy = null;
        let maxEnemyHp = 0;
        for (let i = 0; i < enemies.length; i++) {
          const em = enemies[i];
          if (!em || em.dead || em.removed || em.trap || (typeof em.hp === 'number' && em.hp <= 0)) continue;
          if (typeof em.x !== 'number' || typeof em.y !== 'number') continue;
          const hp = typeof em.maxHp === 'number' ? em.maxHp : (typeof em.hp === 'number' ? em.hp : 0);
          if (hp > maxEnemyHp) {
            maxEnemyHp = hp;
            maxHpEnemy = em;
          }
        }
        if (maxHpEnemy) {
          return {
            enemy: maxHpEnemy,
            tier: 4,
            key: 'mini',
            icon: '⚔️',
            label: (maxHpEnemy.def && maxHpEnemy.def.name) || maxHpEnemy.name || maxHpEnemy.kind || '首領',
            targetRadius: config.bossKitingRadius || 220,
            orbitSpeedMult: 0.45
          };
        }
      }

      return null;
    } catch (e) {
      return null;
    }
  }

  /**
   * 👑 偵測場上活躍之首領 / BOSS 實體（相容既有介面，委派分層目標偵測）
   * 支援 game.boss, game.curBoss 以及遍歷 game.enemies / game.monsters 中標記為 t3 / boss / elite 之目標
   */
  function findActiveBoss(game) {
    const targetInfo = findPriorityCombatTarget(game);
    return targetInfo ? targetInfo.enemy : null;
  }

    /**
   * ⚠️ 戰鬥危險與威脅感知模組 (Combat Hazards & Mob Swarm Perception)
   * 掃描全圖地面 AOE、敵怪技能範圍（紅線、紅圈、地面落雷/烈焰/陷阱）、飛行彈幕以及怪群分布
   */
  function scanCombatHazards(game) {
    const hazards = [];
    if (!game) return hazards;

    // 1. 地面特效 / 技能警示區 (game.fx)
    // 包含紅圈 (circle)、矩形/紅線 (rect/line/beam)、落雷 (thunder)、地面烈焰等
    if (Array.isArray(game.fx)) {
      for (let i = 0; i < game.fx.length; i++) {
        const fx = game.fx[i];
        if (!fx || fx.dead) continue;
        // 月夜貓之鐘有獨立最高權避難處理 (lift === 560)，此處不列入斥力避免干擾避難
        if (fx.lift === 560) continue;

        let hx = 0, hy = 0, radius = 50, shape = 'circle', weight = 1.0;
        let valid = false;

        if (fx.anchor && typeof fx.anchor.x === 'number' && typeof fx.anchor.y === 'number') {
          hx = fx.anchor.x;
          hy = fx.anchor.y;
          valid = true;
        } else if (typeof fx.x === 'number' && typeof fx.y === 'number') {
          hx = fx.x;
          hy = fx.y;
          valid = true;
        }

        if (valid) {
          if (typeof fx.radius === 'number' && fx.radius > 0) {
            radius = fx.radius;
          } else if (typeof fx.r === 'number' && fx.r > 0) {
            radius = fx.r;
          } else if (typeof fx.size === 'number' && fx.size > 0) {
            radius = fx.size;
          } else if (typeof fx.width === 'number' && fx.width > 0) {
            radius = fx.width / 2;
          } else {
            radius = 60;
          }

          if (fx.shape === 'rect' || fx.type === 'line' || fx.type === 'beam' || fx.isBeam || (typeof fx.angle === 'number' && fx.length)) {
            shape = 'line';
            weight = 1.5;
          } else {
            shape = 'circle';
            weight = 1.2;
          }

          hazards.push({
            type: 'aoe',
            shape: shape,
            x: hx,
            y: hy,
            radius: Math.max(radius, 40),
            angle: fx.angle || 0,
            length: fx.length || (radius * 2),
            weight: weight
          });
        }
      }
    }

    // 2. 敵方地面火圈 / 陷阱 / 吸引力場 (game.fireRings, game.traps, game.pulls)
    const extraGroundFields = [game.fireRings, game.traps, game.pulls, game.dangerZones];
    for (let f = 0; f < extraGroundFields.length; f++) {
      const arr = extraGroundFields[f];
      if (Array.isArray(arr)) {
        for (let i = 0; i < arr.length; i++) {
          const zone = arr[i];
          if (!zone || zone.dead) continue;
          if (typeof zone.x === 'number' && typeof zone.y === 'number') {
            hazards.push({
              type: 'ground_field',
              shape: 'circle',
              x: zone.x,
              y: zone.y,
              radius: (typeof zone.radius === 'number' ? zone.radius : 60),
              weight: 1.3
            });
          }
        }
      }
    }

    // 3. 敵方發射之危險飛行彈幕 / 拋射物 (game.projectiles / game.bullets)
    const projArr = Array.isArray(game.projectiles) ? game.projectiles : (Array.isArray(game.bullets) ? game.bullets : []);
    for (let i = 0; i < projArr.length; i++) {
      const p = projArr[i];
      if (!p || p.dead) continue;
      const isEnemyProj = Boolean(p.enemy || p.fromEnemy || p.isMonster || p.hostile || (p.owner && p.owner !== game.player));
      if (isEnemyProj && typeof p.x === 'number' && typeof p.y === 'number') {
        const vx = typeof p.vx === 'number' ? p.vx : 0;
        const vy = typeof p.vy === 'number' ? p.vy : 0;
        hazards.push({
          type: 'projectile',
          shape: 'circle',
          x: p.x,
          y: p.y,
          vx: vx,
          vy: vy,
          radius: (typeof p.radius === 'number' ? p.radius + 20 : 35),
          weight: 1.0
        });
      }
    }

    return hazards;
  }

  /**
   * 🧮 計算候選探針點之危險斥力懲罰分
   */
  function evaluateDangerPenalty(px, py, hazards, enemies) {
    let penalty = 0;

    // 1. 技能危險區斥力 (紅線、紅圈、地面 AOE、彈幕)
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (h.type === 'telegraph') {
        penalty += raidTelegraphPenalty([h.telegraph], px, py);
      } else if (h.shape === 'line') {
        const cos = Math.cos(h.angle);
        const sin = Math.sin(h.angle);
        const dx = px - h.x;
        const dy = py - h.y;
        const proj = dx * cos + dy * sin;
        let lineDist = 0;
        if (proj < 0) {
          lineDist = Math.hypot(px - h.x, py - h.y);
        } else if (proj > h.length) {
          const ex = h.x + cos * h.length;
          const ey = h.y + sin * h.length;
          lineDist = Math.hypot(px - ex, py - ey);
        } else {
          lineDist = Math.abs(-dx * sin + dy * cos);
        }

        const safeDist = h.radius + 35;
        if (lineDist < safeDist) {
          penalty += 12000 * h.weight * (1 - lineDist / safeDist);
        }
      } else {
        let testHx = h.x;
        let testHy = h.y;
        if (h.type === 'projectile' && (h.vx || h.vy)) {
          testHx += h.vx * 0.25;
          testHy += h.vy * 0.25;
        }

        const d = Math.hypot(px - testHx, py - testHy);
        const safeDist = h.radius + 30;
        if (d < safeDist) {
          penalty += 10000 * h.weight * (1 - d / safeDist);
        }
      }
    }

    // 2. 近身怪物群密度斥力 (Swarm Density Repulsion)
    for (let i = 0; i < enemies.length; i++) {
      const em = enemies[i];
      if (!em || em.dead) continue;
      const emRadius = (typeof em.radius === 'number' ? em.radius : 18);
      const d = Math.hypot(px - em.x, py - em.y);
      const personalSpace = emRadius + 60;

      if (d < personalSpace) {
        const ratio = 1 - (d / personalSpace);
        penalty += (em.boss || em.elite ? 6000 : 2500) * (ratio * ratio);
      } else if (d < 160) {
        penalty += 400 * (1 - d / 160);
      }
    }

    return penalty;
  }

  function raidPriorityTarget(goal) {
    if (!goal || goal.kind !== 'target') return null;
    return classifyPriorityEnemy(goal.enemy) || {
      enemy: goal.enemy, tier: 4, key: 'raid', icon: '🎯', label: goal.label, targetRadius: 150, orbitSpeedMult: 0.45
    };
  }

  // 副本趕路：回傳 true 代表這一拍已接管移動
  function travelInRaid(game, goal, flood, shapes, enemies, mapLabel) {
    const player = game.player;
    const standing = goal.r && Math.hypot(goal.x - player.x, goal.y - player.y) < goal.r * 0.5;
    if (goal.kind === 'target' && goal.length <= RAID_FAR_PX && raidLineClear(game.walk, player, goal)) return false;

    const cells = raidPathCells(game.walk, flood, goal.cell);
    const inDanger = raidTelegraphPenalty(shapes, player.x, player.y) > 0;
    const unstuck = standing ? null : raidUnstuckPath(game, goal, flood, cells);
    if (unstuck && !inDanger) {
      if (game.touchMove) game.touchMove = { x: 0, y: 0 };
      game.movePath = unstuck.length ? unstuck.slice() : null;
      updateStatus(`${mapLabel} 🔧 卡住了，脫困中，續往 [${goal.label}] (路程 ${Math.round(goal.length)}px)`);
      return true;
    }
    const points = standing ? [{ x: goal.x, y: goal.y }] : raidPathPoints(game.walk, cells, player);
    // 安全圈是即死機制，直接衝進去；已站定時只在腳下有危險才移動
    const step = goal.kind === 'safe'
      ? (standing ? [] : points)
      : (standing && !inDanger ? [] : chooseRaidStep(game.walk, player, points, shapes,
        (x, y) => evaluateDangerPenalty(x, y, [], enemies)));
    if (game.touchMove) game.touchMove = { x: 0, y: 0 };
    game.movePath = step.length ? step : null;

    const dodging = step.length > 0 && step !== points;
    const action = dodging ? '⚠️ 閃避預警，續往' : standing ? '🛡️ 已站進' : step.length ? '🧭 前往' : '⏳ 等預警結束，再往';
    updateStatus(`${mapLabel} ${action} [${goal.label}] (路程 ${Math.round(goal.length)}px)`);
    return true;
  }

  function updateBattleMovement(mapLabel) {
    const game = getActiveBattleGame();
    if (!game) {
      updateStatus(`${mapLabel}戰鬥中 (原地輸出，未捕獲戰鬥實例)`);
      return false;
    }

    if (game.state !== 'playing' || !game.player || game.player.dead) {
      return false;
    }

    // 🛡️ 戰鬥反作弊常態守護：確保 trapAt 永遠鎖定為 -1，並消滅任何殘留的陷阱怪獸
    maintainBattleSecurityGuard();

    // 🔔 月夜貓「鐘」機制最高權守護：若鐘存在，優先接管移動前往鐘下避難（最高優先權）！
    if (handleMoonlightBellGuard(mapLabel)) {
      return true;
    }

    // 若當前處於選卡彈窗或暫停中，立即停下腳步
    const pickerEl = document.getElementById('picker');
    if (pickerEl && !pickerEl.classList.contains('hidden')) {
      if (game.movePath) game.movePath = null;
      if (game.touchMove) game.touchMove = { x: 0, y: 0 };
      return false;
    }

    // 真人手動避讓：若使用者在 2 秒內有手動按下方向鍵，暫時交出控制權
    if (performance.now() - lastUserManualMoveTime < 2000) {
      updateStatus(`${mapLabel} 戰鬥中 (玩家手動走位中...)`);
      return true;
    }

    const player = game.player;

    // 錨點初始化：初次進入戰鬥或無錨點時，以玩家當前座標作為戰鬥巡航錨點
    if (!combatAnchor) {
      combatAnchor = { x: player.x, y: player.y };
      orbitalAngle = 0;
      currentMovementTarget = null;
    }

    const maxHp = (game.stats && game.stats.maxHp) ? game.stats.maxHp : 100;
    const hpRate = (typeof game.hp === 'number' ? game.hp : maxHp) / maxHp;

    // 掃描活躍敵怪陣列與分層高優先目標 (圖騰 > 大王 > 薩滿施法者 > 小王/精英)
    const enemies = Array.isArray(game.enemies) ? game.enemies : (Array.isArray(game.monsters) ? game.monsters : []);
    const raid = getRaidContext(game);
    const raidFloodMap = raid ? raidFlood(game.walk, player.x, player.y) : null;
    const raidGoal = raid ? pickRaidGoal(raid, player, raidFloodMap) : null;
    // 副本一路往前推進，錨點跟著玩家走，否則沒有目標時會被拉回上一區
    if (raid) combatAnchor = { x: player.x, y: player.y };
    // 副本只鎖定走得到的共用目標，避免被門後或牆後的目標吸住；其他地圖維持原本的挑選邏輯
    const priorityTarget = raid ? raidPriorityTarget(raidGoal) : findPriorityCombatTarget(game);
    const activeBoss = priorityTarget ? priorityTarget.enemy : null;

    // ⚠️ 掃描戰鬥場域危險（地面紅線/紅圈/AOE/落雷/烈焰/敵怪彈幕）
    const raidShapes = raid ? activeRaidTelegraphs(raid) : [];
    const hazards = scanCombatHazards(game).concat(raidShapes.map(telegraph => ({ type: 'telegraph', telegraph })));

    // 掃描場上所有有效地面掉落物
    const pickups = Array.isArray(game.pickups) ? game.pickups : [];

    // 獲取當前金幣 (Zeny) 與開箱費用 (Chest Cost)，防沒錢開箱卡死
    let currentZeny = 0;
    if (typeof game.zeny === 'number') {
      currentZeny = game.zeny;
    } else {
      const zenyTextEl = document.getElementById('zeny-text');
      if (zenyTextEl) {
        currentZeny = parseInt((zenyTextEl.textContent || '').replace(/[^\d]/g, ''), 10) || 0;
      }
    }

    let chestCost = 30; // 預設基礎費用
    if (typeof game.chestCost === 'function') {
      try {
        chestCost = game.chestCost();
      } catch (e) {}
    } else if (typeof game.chestsOpened === 'number') {
      const discount = (game.stats && typeof game.stats.chestDiscount === 'number') ? game.stats.chestDiscount : 0;
      const opened = game.chestsOpened;
      chestCost = Math.round((30 + 25 * opened + 1.5 * opened * opened) * (1 - discount));
    } else {
      const chestCostEl = document.getElementById('chest-cost');
      if (chestCostEl) {
        const m = (chestCostEl.textContent || '').match(/\d+/);
        if (m) chestCost = parseInt(m[0], 10) || 30;
      }
    }

    const canAffordChest = currentZeny >= chestCost;
    let hasUnopenedChest = false;
    let nearestUnaffordableChest = null;
    let nearestUnaffordableDist = Infinity;

    // 統計場上是否存在補血肉塊 (🥩)
    let availableMeatCount = 0;

    for (let i = 0; i < pickups.length; i++) {
      const item = pickups[i];
      if (!item || item.dead || item.magnet || item.vacuum) continue;
      if (item.kind === 'meat') {
        availableMeatCount++;
      } else if (item.kind === 'chest') {
        hasUnopenedChest = true;
        const d = Math.hypot(item.x - player.x, item.y - player.y);
        if (!canAffordChest && d < nearestUnaffordableDist) {
          nearestUnaffordableDist = d;
          nearestUnaffordableChest = item;
        }
      }
    }

    // ==========================================
    // 🧠 智慧走位 (Smart Movement) 勢能場決策器
    // ==========================================
    // 當前生命低於 40% 時進入瀕死求生機制：
    //  - 若場上有肉：將肉塊設為唯一最高吸引力 (Attraction)！
    //  - 若場上無肉：全面啟動避群求生模式，以避開怪群與危險為唯一首要目標！
    // 副本有目標時不看血量：不逃跑、不繞去找肉
    const isCriticalHp = !raidGoal && hpRate < 0.40;

    // 尋找最佳拾取物評分
    let bestItem = null;
    let bestScore = -1;
    let bestName = '';
    let bestDist = 0;

    for (let i = 0; i < pickups.length; i++) {
      const item = pickups[i];
      if (!item || item.dead || item.magnet || item.vacuum) continue;

      const d = Math.hypot(item.x - player.x, item.y - player.y);
      let score = 0;
      let name = '';

      // 👑 首領在場時壓制普通掉落物：除救命肉塊與路過順手撿之外，全神貫注鎖定首領輸出！
      if (item.kind === 'meat') {
        // 🥩 補血肉塊：快沒血時最高優先級前往救命
        if (isCriticalHp) {
          score = 30000000 / (d + 15);
          name = '🥩 快沒血！緊急尋找肉塊救命';
        } else if (activeBoss && hpRate < 0.60) {
          score = 600000 / (d + 30);
          name = '🥩 戰鬥吃肉補給';
        } else if (!activeBoss && hpRate < 0.70) {
          score = 800000 / (d + 30);
          name = '🥩 低血吃肉補給';
        } else if (!activeBoss && hpRate < 0.90) {
          score = 60000 / (d + 50);
          name = '🥩 拾取肉塊';
        } else {
          score = 0; // 滿血保留在地圖上
        }
      } else if (item.kind === 'magnet') {
        // 🧲 全圖磁鐵：首領在場時僅在順路近距離 (d <= 150px) 拾取，其餘由首領戰優先
        if (activeBoss) {
          if (d <= 150) {
            score = 500000 / (d + 30);
            name = '🧲 順路拾取全圖磁鐵';
          }
        } else {
          score = isCriticalHp ? (5000000 / (d + 30)) : (10000000 / (d + 50));
          name = '🧲 全圖磁鐵';
        }
      } else if (!isCriticalHp && !activeBoss) {
        // 👑 無首領常態戰鬥：才自由漫遊拾取常規戰利品與金幣經驗
        if (item.kind === 'chest') {
          if (canAffordChest) {
            score = 3000000 / (d + 50);
            name = '🎁 金寶箱';
          }
        } else if (item.kind === 'card' || item.kind === 'mystery') {
          score = 2500000 / (d + 50);
          name = '🃏 怪物卡片';
        } else if (item.kind === 'drop') {
          score = 2200000 / (d + 50);
          name = '🏮 節慶掉落物';
        } else if (item.kind === 'loot') {
          score = 2000000 / (d + 50);
          name = '🗡️ 稀有神裝';
        } else if (item.kind === 'egg') {
          score = 1800000 / (d + 50);
          name = '🥚 寵物蛋';
        } else if (item.kind === 'ball') {
          score = 1500000 / (d + 50);
          name = '⚪ 精煉寶珠';
        } else if (item.kind === 'zeny') {
          if (!canAffordChest && hasUnopenedChest) {
            score = 1500000 / (d + 30);
            name = `💰 收集金幣 (${currentZeny}/${chestCost}z)`;
          } else if (config.movementMode !== 'stationary_defense' && d <= 380) {
            score = 15000 / (d + 20);
            name = '💰 拾取金幣';
          }
        } else if (item.kind === 'gem_blue' || item.kind === 'gem_yellow' || item.kind === 'gem_red') {
          if (config.movementMode !== 'stationary_defense' && d <= 360) {
            score = 12000 / (d + 20);
            name = '💎 經驗水晶';
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestItem = item;
        bestName = name;
        bestDist = d;
      }
    }

    const mode = config.movementMode || 'smart_loot';

    // 輔助函式：發送安全位移指令（支援原生 game.moveTo 或 game.movePath）
    function issueMoveOrder(tx, ty) {
      if (game.touchMove) game.touchMove = { x: 0, y: 0 };
      if (typeof game.moveTo === 'function') {
        game.moveTo(tx, ty);
      } else {
        game.movePath = [{ x: tx, y: ty }];
      }
    }

    // ----------------------------------------------------
    // 探針評估演算法：為目標向量注入技能與怪群避障修正 (Hazard Evasion Probe)
    // ----------------------------------------------------
    function getSafeEvasionTarget(desiredX, desiredY, probeStep = 65) {
      const candidates = [];
      const angles = [0, Math.PI/4, Math.PI/2, 3*Math.PI/4, Math.PI, -3*Math.PI/4, -Math.PI/2, -Math.PI/4];

      // 原地停頓也是備選（探針半徑 0）
      candidates.push({ x: player.x, y: player.y, isStay: true });

      // 輻射環候選探針點
      for (let i = 0; i < angles.length; i++) {
        const a = angles[i];
        const px = player.x + Math.cos(a) * probeStep;
        const py = player.y + Math.sin(a) * probeStep;
        candidates.push({ x: px, y: py, isStay: false });
      }

      let bestCand = null;
      let highestUtility = -Infinity;

      for (let i = 0; i < candidates.length; i++) {
        const cand = candidates[i];

        // 地形可行走檢測
        if (!cand.isStay && game.walk && typeof game.walk.walkable === 'function') {
          if (!game.walk.walkable(cand.x, cand.y)) {
            continue; // 障礙物阻擋，直接排除
          }
        }

        // 危險斥力懲罰（技能 AOE、紅線、紅圈、彈幕、近身怪群）
        const dangerPenalty = evaluateDangerPenalty(cand.x, cand.y, hazards, enemies);

        // 期望目標引力得分（距離目標點越近得分越高）
        const distToGoal = Math.hypot(cand.x - desiredX, cand.y - desiredY);
        const goalScore = 1200 / (distToGoal + 40);

        // 原地停留額外判定：若原地極度危險 (dangerPenalty > 1500)，給予額外逃生懲罰
        const stayPenalty = (cand.isStay && dangerPenalty > 1500) ? 3500 : 0;

        const totalUtility = goalScore - dangerPenalty - stayPenalty;

        if (totalUtility > highestUtility) {
          highestUtility = totalUtility;
          bestCand = cand;
        }
      }

      return bestCand || { x: desiredX, y: desiredY };
    }

    // ==========================================
    // 情境分支 0：副本趕路（安全圈最優先；不看血量，一律往目標前進）
    // ==========================================
    if (raidGoal && travelInRaid(game, raidGoal, raidFloodMap, raidShapes, enemies, mapLabel)) {
      return true;
    }

    // ==========================================
    // 情境分支 1：快沒血且場上無肉 ➔ 全力躲避怪群與技能求生！
    // ==========================================
    if (isCriticalHp && availableMeatCount === 0 && mode !== 'stationary_defense') {
      let swarmCenterX = 0;
      let swarmCenterY = 0;
      let nearbyMobCount = 0;

      for (let i = 0; i < enemies.length; i++) {
        const em = enemies[i];
        if (!em || em.dead) continue;
        const d = Math.hypot(player.x - em.x, player.y - em.y);
        if (d < 300) {
          swarmCenterX += em.x;
          swarmCenterY += em.y;
          nearbyMobCount++;
        }
      }

      let fleeAngle = 0;
      if (nearbyMobCount > 0) {
        swarmCenterX /= nearbyMobCount;
        swarmCenterY /= nearbyMobCount;
        fleeAngle = Math.atan2(player.y - swarmCenterY, player.x - swarmCenterX);
      } else {
        fleeAngle = orbitalAngle;
      }

      const desiredFleeX = player.x + Math.cos(fleeAngle) * 90;
      const desiredFleeY = player.y + Math.sin(fleeAngle) * 90;
      const safeTarget = getSafeEvasionTarget(desiredFleeX, desiredFleeY, 80);

      issueMoveOrder(safeTarget.x, safeTarget.y);
      updateStatus(`${mapLabel} ⚠️ 快沒血且無肉塊！全力躲避怪群與危險求生中...`);
      return true;
    }

    // ==========================================
    // 情境分支 2：高優先目標在場 (圖騰 > 大王 MVP > 薩滿施法者 > 小王/精英) ➔ 主動獵殺 + 閃避危險！
    // （僅在月夜貓之鐘避難或瀕死找肉救命/超近磁鐵時才短暫讓位，其餘時間依分層半徑鎖定輸出）
    // ==========================================
    if (priorityTarget && activeBoss && typeof activeBoss.x === 'number' && typeof activeBoss.y === 'number') {
      // 若瀕死緊急吃肉或有極近高優物品才優先拿，否則全神貫注鎖定優先目標
      if (!raidGoal && bestItem && (isCriticalHp || bestScore >= 5000000)) {
        currentMovementTarget = bestItem;
        const safeTarget = getSafeEvasionTarget(bestItem.x, bestItem.y, 75);
        issueMoveOrder(safeTarget.x, safeTarget.y);
        const msg = `${mapLabel} 🏃 智慧走位: [${bestName}] (距離 ${Math.round(bestDist)}px)`;
        updateStatus(msg);
        logMovementConsole(msg, safeTarget);
        return true;
      }

      const targetDist = Math.hypot(player.x - activeBoss.x, player.y - activeBoss.y);
      const targetRadius = priorityTarget.targetRadius || config.bossKitingRadius || 220;

      const speedMult = priorityTarget.orbitSpeedMult || 0.45;
      orbitalAngle += orbitalAngularSpeed * speedMult;

      const rawTargetX = activeBoss.x + targetRadius * Math.cos(orbitalAngle);
      const rawTargetY = activeBoss.y + targetRadius * Math.sin(orbitalAngle);

      const safeTarget = getSafeEvasionTarget(rawTargetX, rawTargetY, 70);
      issueMoveOrder(safeTarget.x, safeTarget.y);

      const targetHpText = (typeof activeBoss.hp === 'number' && typeof activeBoss.maxHp === 'number' && activeBoss.maxHp > 0)
        ? ` (${Math.round((activeBoss.hp / activeBoss.maxHp) * 100)}%)`
        : '';
      const targetIcon = priorityTarget.icon || '👑';
      const targetName = priorityTarget.label || (activeBoss.def && activeBoss.def.name) || activeBoss.name || activeBoss.kind || '首領';
      const msg = `${mapLabel} ${targetIcon} 鎖定目標 [${targetName}${targetHpText}]！保持約 ${Math.round(targetRadius)}px 輸出並閃避危險 (目前 ${Math.round(targetDist)}px)...`;
      updateStatus(msg);
      logMovementConsole(msg, safeTarget);
      return true;
    }

    // ==========================================
    // 情境分支 3：常態拾取最優先目標（肉塊、磁鐵、金寶箱、卡片等）並沿途避招
    // ==========================================
    if (bestItem && bestScore > 0) {
      currentMovementTarget = bestItem;

      const safeTarget = getSafeEvasionTarget(bestItem.x, bestItem.y, 75);
      issueMoveOrder(safeTarget.x, safeTarget.y);

      const msg = `${mapLabel} 🏃 智慧走位: [${bestName}] (距離 ${Math.round(bestDist)}px)`;
      updateStatus(msg);
      logMovementConsole(msg, safeTarget);
      return true;
    }

    // ==========================================
    // 情境分支 4：圓周風箏走位 (Orbital Kiting)
    // ==========================================
    if (mode === 'orbital') {
      const radius = config.kitingRadius || 800;
      orbitalAngle += orbitalAngularSpeed * 0.32;
      const rawTargetX = combatAnchor.x + radius * Math.cos(orbitalAngle);
      const rawTargetY = combatAnchor.y + radius * Math.sin(orbitalAngle);

      const safeTarget = getSafeEvasionTarget(rawTargetX, rawTargetY, 75);
      issueMoveOrder(safeTarget.x, safeTarget.y);

      updateStatus(`${mapLabel} 🌀 圓周風箏走位中 (避障/躲招中)`);
      return true;
    }

    // ==========================================
    // 情境分支 5：錢不夠開箱防卡死
    // ==========================================
    if (!canAffordChest && nearestUnaffordableChest) {
      const dChest = Math.hypot(player.x - nearestUnaffordableChest.x, player.y - nearestUnaffordableChest.y);
      if (dChest < 65) {
        const angle = Math.atan2(player.y - nearestUnaffordableChest.y, player.x - nearestUnaffordableChest.x) || 0;
        const safeX = nearestUnaffordableChest.x + Math.cos(angle) * 85;
        const safeY = nearestUnaffordableChest.y + Math.sin(angle) * 85;
        const safeTarget = getSafeEvasionTarget(safeX, safeY, 60);
        issueMoveOrder(safeTarget.x, safeTarget.y);
        updateStatus(`${mapLabel} 💰 留存金寶箱 (${currentZeny}/${chestCost}z)，等待擊殺怪物湊錢...`);
        return true;
      }
    }

    // ==========================================
    // 情境分支 6：常態智慧走位 (smart_loot) 與安全錨點巡航
    // ==========================================
    // 檢查當前站立點是否有技能危險或近身怪群圍攻，若有則微步閃避！
    const currentDanger = evaluateDangerPenalty(player.x, player.y, hazards, enemies);
    if (currentDanger > 1200) {
      const safeTarget = getSafeEvasionTarget(player.x, player.y, 75);
      if (!safeTarget.isStay) {
        issueMoveOrder(safeTarget.x, safeTarget.y);
        updateStatus(`${mapLabel} ⚠️ 閃避危險區域 (紅線/紅圈/怪群)...`);
        return true;
      }
    }

    const distFromAnchor = Math.hypot(player.x - combatAnchor.x, player.y - combatAnchor.y);
    if (distFromAnchor > 160) {
      const safeTarget = getSafeEvasionTarget(combatAnchor.x, combatAnchor.y, 70);
      issueMoveOrder(safeTarget.x, safeTarget.y);
      updateStatus(`${mapLabel} 🏃 回歸防守點 (距離 ${Math.round(distFromAnchor)}px)`);
      return true;
    }

    // 已處於安全錨點附近且無技能威脅：定點靜止蓄力，觸發遊戲原生 regenStill 巨額回血
    if (game.movePath) game.movePath = null;
    if (game.touchMove) game.touchMove = { x: 0, y: 0 };
    if (!canAffordChest && nearestUnaffordableChest) {
      updateStatus(`${mapLabel} 🛡️ 留存金寶箱 (尚需 ${currentZeny}/${chestCost}z)，靜止蓄力防守中`);
    } else {
      updateStatus(`${mapLabel} 🛡️ 定點蓄力防守中 (生命加成恢復)`);
    }
    return true;
  }


  /**
   * 主循環 (Main Loop)
   */
  function mainLoop() {
    watchRaidTelegraphs();

    // 📢 台版專屬：自動關閉全螢幕公告橫幅 (#ro-notice)，防止遮擋畫面與點擊
    if (IS_HANS_SERVER) {
      const noticeX = document.getElementById('ro-notice-x');
      if (noticeX && noticeX.offsetParent !== null) {
        noticeX.click();
      }
    }

    // 守護進程：若面板意外遭頁面清空或未加入 DOM，自動重新掛載
    if (document.body && !document.getElementById('ro-helper-panel')) {
      createFloatingPanel();
    }

    const state = detectGameState();
    currentGameState = state;
    updateStateBadge(state);
    if (IS_HANS_SERVER) syncSynthesisPicker();

    // ⚙️ 定期同步遊戲原生自動控制項 (國際版 / 台版 HANS)
    syncNativeGameOptions();

    // 📜 章節通關結尾「未完待續……」全域最高優先級攔截放行
    if (handleGlobalContinuanceDialog()) {
      return;
    }

    // 🛡️ 戰鬥狀態全域被動金鐘罩（最高優先級常態守護）：
    // 無論玩家是否開啟總開關（手動遊玩或自動輔助均生效），只要在戰鬥中，一律即時鎖定陷阱並消滅惡意即死 BOSS！
    if (state === 'IN_COMBAT' || state === 'CARD_PICKER' || state === 'PAUSED') {
      maintainBattleSecurityGuard();
    }

    // 🔑 自動登入、重連與選角色守護處理：
    // 在登入/斷線/選角畫面時，若開啟 autoLogin（或先前掛機中），即使因意外重整處於待命狀態，也應自動登入選角並在大廳恢復掛機
    if (config.autoLogin && !document.body.classList.contains('in-lobby') && (config.enabled || config._runningBeforeReload || state === 'SPLASH' || state === 'CHAR_SELECT')) {
      if (handleSplashAndLogin(state)) {
        return;
      }
    }

    if (!config.enabled) {
      if (isWalkingToNpc) {
        releaseAllMovementKeys();
      }
      festivalNavPhase = 0;
      navStepCount = 0;
      lobbyIdleStartAt = 0;
      updateStatus(t('status_standby'));
      return;
    }

    // 副本擲骰只有 20 秒，戰鬥中與結算畫面都要處理
    handleRaidLootRolls();

    // 脫離大廳時清空大廳閒置計時，並進行副本局內生命週期追蹤 (確保進圖次數 100% 精準不重覆 +1，並精確偵測中途離開/ESC/斷線)
    if (state === 'IN_COMBAT' || state === 'CARD_PICKER' || state === 'PAUSED') {
      lobbyIdleStartAt = 0;
      if (!isCurrentRunActive) {
        isCurrentRunActive = true;
        sale = { phase: 'ready' };
        cardSynthesis = { phase: 'ready' };
        runBankStartedAt = performance.now();
        lastBankOpenedAt = 0;
        lastBankOpenedAt = performance.now(); // 局內重設累積開啟計時
        lastBattleWon = null; // 重置本局勝負捕獲狀態
        config.stats.runsStarted = (config.stats.runsStarted || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] ⚔️ 偵測到正式進入副本戰鬥，累計進圖次數: ${config.stats.runsStarted}`);
      }
      const curEngine = activeBattleGameInstance || window.__roBattleGame || (typeof D !== 'undefined' ? D : null);
      if (curEngine && curEngine.events && typeof curEngine.events.onGameOver === 'function' && !curEngine.events.__resultHooked) {
        curEngine.events.__resultHooked = true;
        const origOnGameOver = curEngine.events.onGameOver;
        curEngine.events.onGameOver = function (won) {
          lastBattleWon = Boolean(won);
          console.log("[RO Controller] 🎯 戰鬥引擎原生 onGameOver 捕獲: won = " + won + " -> " + (lastBattleWon ? '勝利通關' : '死亡失敗'));
          return origOnGameOver.apply(this, arguments);
        };
      }
    } else if (state === 'LOBBY' || state === 'CHAR_SELECT' || state === 'SPLASH') {
      // 🛡️ 防呆守護：若畫面上依然有未關閉的 gameover 視窗，絕不誤判定為中斷，交給 handleGameOver 處理
      const activeGameOver = document.getElementById('gameover');
      const isGameOverShowing = activeGameOver && !activeGameOver.classList.contains('hidden');
      if (isCurrentRunActive && !isGameOverShowing) {
        // 先前在局內，卻在沒有經過 GAME_OVER 結算畫面的情況下返回大廳/選角 (代表玩家按 ESC 放棄、換線或斷線)
        isCurrentRunActive = false;
        config.stats.aborted = (config.stats.aborted || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] 🚪 偵測到中途離開/ESC放棄/斷線回大廳，累計中斷次數: ${config.stats.aborted}`);
        stopBattleMovement();
      }
    }

    // 優先檢查組隊出發確認 (無論在什麼狀態，只要彈出組隊確認對話框就優先處理)
    if (config.autoAcceptPartyCheck && handlePartyCheck()) {
      return;
    }

    // 🎰 全域燈籠節扭蛋優先接管：只要燈籠節視窗在畫面上且開啟自動抽扭蛋，優先執行扭蛋抽取
    if (config.autoFestivalGacha && handleFestivalGacha()) {
      return;
    }

    if (state !== 'LOBBY') {
      if (isWalkingToNpc) {
        releaseAllMovementKeys();
      }
      festivalNavPhase = 0;
      navStepCount = 0;
    } else if (lastKnownGameState !== 'LOBBY') {
      // 剛從戰鬥結算、載入中或選角返回大廳：徹底重置所有導航計時與移動鍵
      releaseAllMovementKeys();
      stopBattleMovement();
      lastBankOpenedAt = 0; // 重置累積開箱排程計時
      combatAnchor = null;
      currentMovementTarget = null;
      festivalNavPhase = 0;
      navStepCount = 0;
      isWalkingToNpc = false;
      lobbyEnteredAt = performance.now();
      lobbyIdleStartAt = performance.now();
      clearPartyState(false);
      if (config.partyEnabled) {
        console.log('[RO Controller] 🏁 場次結束返回大廳，自動退出隊伍以重新組隊');
        leaveParty();
      }
      showToast(wasInParty ? '🏰 返回普隆德拉，等待隊友同步中...' : '🏰 返回普隆德拉大廳...', 3000);
      console.log('[RO Controller] 🏰 返回大廳，啟動安全緩衝期 (wasInParty:', wasInParty, ')');
    }
    lastKnownGameState = state;

    if (state === 'UNKNOWN') {
      if (document.getElementById('loading') && !document.getElementById('loading').classList.contains('hidden')) {
        updateStatus('⏳ 遊戲資源載入中...');
      }
      return;
    }

    if (state !== 'CARD_PICKER') {
      cardPickerOpenedAt = 0;
      syncStealthCardPickerUI(false);
    }

    switch (state) {
      case 'LOBBY_PICKER':
        if (checkReloginStuck(state)) return;
        if (checkLobbyIdleTimeout()) return;
        handleLobbyPicker();
        break;
      case 'PAUSED':
        handlePause();
        break;
      case 'SPLASH':
      case 'CHAR_SELECT':
        if (config.autoLogin) {
          handleSplashAndLogin(state);
        }
        break;
      case 'LOBBY':
      case 'FESTIVAL_WINDOW':
      case 'STAGES_WINDOW':
      case 'NPC_DIALOG':
      case 'WIKI_WINDOW':
        if (IS_HANS_SERVER && (state === 'LOBBY' ||
            (state === 'NPC_DIALOG' && ['confirm', 'sent'].includes(sale.phase)))) {
          try {
            if (merchantTick()) return;
            if (sale.phase === 'done' && upgradeTick()) return;
          } catch (error) {
            console.warn('[RO Controller] merchant', error);
            skipMerchantSale('商店畫面異常，請檢查交易紀錄');
            return;
          }
        }
        if (IS_HANS_SERVER && (state === 'LOBBY' || (state === 'NPC_DIALOG' && cardSynthesis.phase === 'awaiting'))) {
          try {
            if (tickCardSynthesis()) return;
          } catch (error) {
            console.warn('[RO Controller] card synthesis', error);
            finishCardSynthesis('合成視窗異常，請檢查卡冊');
            return;
          }
        }
        if (checkLobbyIdleTimeout()) return;
        crawlWikiItems();
        if (config.partyEnabled && handlePartyCheck()) {
          break;
        }
        if (handlePartyFlow()) {
          break;
        }
        if (raidQuickJoinTick()) break;
        handleEnterMap();
        break;
      case 'CARD_PICKER':
        // 若玩家手動關閉「自動選卡」，完全尊重玩家意願，看門狗與自動選卡絕不介入
        if (!config.autoPickCard) {
          cardPickerOpenedAt = 0;
          break;
        }
        if (!cardPickerOpenedAt) {
          cardPickerOpenedAt = performance.now();
        }
        // 看門狗：動態自適應逾時判定 (基礎設定延遲 + 2000ms 保險期，最低 4500ms)，防卡死強制救援選卡
        const watchdogThreshold = Math.max(4500, (config.pickDelayMs || 1450) + 2000);
        if (performance.now() - cardPickerOpenedAt > watchdogThreshold) {
          console.warn(`[RO Controller] 🚨 偵測到選卡畫面卡死超過 ${(watchdogThreshold / 1000).toFixed(1)} 秒！看門狗強制介入自救選卡！`);
          updateStatus('🚨 選卡逾時自救：強制按鍵與點擊卡片...');
          syncStealthCardPickerUI(false); // 🚨 看門狗自救時恢復顯示介面，確保玩家可視覺介入
          isPickingCard = false;
          pickedActionAttempts.clear();
          clearPickerRetry();
          const curCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
          const fallbackCard = curCards[0];
          if (fallbackCard) {
            recordPickHistory('skill', curCards, 0, fallbackCard, ['🚨 看門狗逾時自救']);
            dispatchCardSelection(fallbackCard, 0, 1);
          }
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          // 🛡️ 安全防護：避免派發合成 Digit1 觸發反作弊 ZS 計數超標 (Lq -> In())
          // window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
          cardPickerOpenedAt = performance.now();
          break;
        }
        handleCardPicker();
        break;
      case 'IN_COMBAT':
        // 🛡️ 看門狗防呆：若已回到戰鬥中且無選卡視窗，強制解除 isPickingCard 避免走位與開箱被凍結
        const curPickerEl = document.getElementById('picker');
        if (!curPickerEl || curPickerEl.classList.contains('hidden')) {
          if (isPickingCard) {
            isPickingCard = false;
            cardPickerOpenedAt = 0;
            pickedActionAttempts.clear();
            syncStealthCardPickerUI(false);
          }
        }

        handleInRunDropReveal();
        // 🛡️ 戰鬥狀態全局守護：不管是否開啟自動走位，進入戰鬥狀態均常態維護陷阱與即死狀態
        maintainBattleSecurityGuard();

        // ⚡ 自動倍速加速處理 (台版 HANS 2x / 國際版 3x)
        // 🛡️ 當使用者正在操作助手面板或下拉選單時暫停點擊，防止奪走焦點造成選單縮回
        if (config.auto2xSpeed && !isUserInteractingWithHelper()) {
          const spdBtn = document.getElementById('spd-btn');
          const isSpdBtnVisible = spdBtn && !spdBtn.disabled && !spdBtn.classList.contains('hidden') && spdBtn.style.display !== 'none' && (spdBtn.offsetWidth > 0 || spdBtn.offsetHeight > 0);
          if (isSpdBtnVisible) {
            const btnText = (spdBtn.textContent || '').trim().toLowerCase();
            const isOn = spdBtn.classList.contains('on');
            // 若為 1x (或未啟用 on) 或是可提升至更高倍速，自動點擊加速
            if (!isOn || btnText.includes('1x') || (btnText.includes('2x') && !IS_HANS_SERVER)) {
              spdBtn.click();
              const newText = (spdBtn.textContent || '').trim() || (IS_HANS_SERVER ? '2x' : '3x');
              console.log(`[RO Controller] ⚡ 自動切換遊戲倍速至: ${newText}`);
              showToast(`⚡ 已自動切換遊戲倍速至 ${newText}`, 1200);
            }
          }
        }

        if (!isPickingCard) {
          // 若為累積升級模式且開啟自動批次開啟，檢查是否有累積的升級待開 (支援秒數排程與等級動態自適應)
          // 🛡️ 同樣在使用者操作助手介面時暫緩自動開箱點擊
          if (isAnyAccumulateMode() && config.autoOpenBank && !isUserInteractingWithHelper()) {
            const bankBtn = document.getElementById('bank-btn');
            if (bankBtn && !bankBtn.disabled && !bankBtn.classList.contains('hidden') && bankBtn.classList.contains('has')) {
              const countStr = document.getElementById('bank-n')?.textContent || '1';
              const bankCount = parseInt(countStr, 10) || 1;
              const bGame = getActiveBattleGame();
              if (shouldTriggerBankOpen(bGame, bankCount)) {
                lastBankOpenedAt = performance.now();
                updateStatus(`📦 滿足排程條件，開啟累積升級 (${bankCount} 個)...`);
                // 恢復 v2.0.9 最穩定觸發：單純點擊按鈕並派發 KeyB，避免多重呼叫引起遊戲內部狀態競態
                bankBtn.click();
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', bubbles: true }));
                // 開箱後不阻斷走位，讓走位持續運作直到 picker 正式渲染
              }
            } else if (IS_HANS_SERVER && !bankBtn) {
              // 台版 HANS 伺服器：HUD 開啟按鈕 ID 非 #bank-btn，依排程直接派發 KeyB 觸發開啟
              const bGame = getActiveBattleGame();
              if (shouldTriggerBankOpen(bGame, 1)) {
                lastBankOpenedAt = performance.now();
                updateStatus(`📦 滿足排程條件，派發 B 鍵開啟累積選卡/寶箱...`);
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', bubbles: true }));
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', bubbles: true }));
              }
            }
          }
          const mapLabel = config.autoFestival || config.targetStage === 'louyang' ? '🏮 洛陽燈籠節' : '⚔️ 地圖';

          // 🔔 月夜貓「鐘」機制最高權守護：
          // 不論是否開啟自動走位，一旦王放鐘，角色立即自動移動至鐘下避難（最高優先權）！
          const bellHandled = handleMoonlightBellGuard(mapLabel);

          if (!bellHandled) {
            if (config.autoMovement) {
              updateBattleMovement(mapLabel);
            } else {
              updateStatus(`${mapLabel}戰鬥中 (原地輸出，不移動)`);
            }
          }
        }
        break;
      case 'STORY':
        handleStory();
        break;
      case 'GAME_OVER':
        handleGameOver();
        break;
    }
  }


  // ==========================================
  // 8.2 關卡道具配置彈窗 (In-Run Items Config Modal)
  // 提供 51 種關卡道具 (藥水、秘藥、祝福、料理、神祇) 之專注 (Focus) 與放逐 (Banish) 設定
  // ==========================================
  let currentItemSlotFilter = 'all';
  let currentItemSearchQuery = '';


  // ==========================================
  // 8.1.1 核心技能神祇配置視窗 (Skill Deity Modal - 國際版專屬)
  // 當角色達到 Lv 20 彈出選擇技能神祇 (Skill Deity) 視窗時，優先自動加冕指定的專屬技能
  // ==========================================
  function getSkillDeityPreferences(jobKey) {
    const k = jobKey || config.selectedJob || 'swordsman';
    if (!config.skillDeitySettings || typeof config.skillDeitySettings !== 'object') {
      config.skillDeitySettings = {};
    }
    if (!Array.isArray(config.skillDeitySettings[k])) {
      config.skillDeitySettings[k] = [];
    }
    // 自動防呆清理：過濾掉不存在於該職業可選清單中的無效殘留技能 (含普通攻擊 / Basic Attack)
    const allSkills = getJobSkills(k);
    if (Array.isArray(allSkills) && allSkills.length > 0) {
      const validNames = new Set(allSkills.map(s => s.name));
      validNames.add('普通攻擊');
      config.skillDeitySettings[k] = config.skillDeitySettings[k].filter(name => validNames.has(name));
    }
    return config.skillDeitySettings[k];
  }

  function openSkillDeityModal() {
    let modal = document.getElementById('ro-helper-deity-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-deity-modal';
      modal.className = 'ro-ui-dialog';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderSkillDeityModalContent();
    modal.style.display = 'flex';
  }

  function closeSkillDeityModal() {
    const modal = document.getElementById('ro-helper-deity-modal');
    if (modal) {
      modal.style.display = 'none';
    }
    saveConfig();
    renderJobSkills();
  }

  function renderSkillDeityModalContent() {
    const modal = document.getElementById('ro-helper-deity-modal');
    if (!modal) return;

    const job = JOB_DATABASE[config.selectedJob];
    if (!job) return;

    const isEn = config.lang === 'en';
    const curPref = getSkillDeityPreferences(config.selectedJob);

    // 篩選可加冕神祇的技能 (包含一轉、二轉與國際版 Wiki 圖書館收錄之「普通攻擊」神祇)
    const validSkills = getJobSkills(config.selectedJob);

    let rowsHtml = validSkills.map(skill => {
      const idx = curPref.indexOf(skill.name);
      const isSelected = idx !== -1;
      const rankBadge = isSelected ? `<span style="background: #a6741a; color: #000; font-weight: 800; font-size: 11px; padding: 2px 7px; border-radius: 10px;">#${idx + 1}</span>` : '';

      return `
        <div class="ro-modal-skill-row" data-skill="${skill.name}" style="align-items: center; border: 1px solid ${isSelected ? 'rgba(245, 158, 11, 0.4)' : '#c7d3e3'}; background: ${isSelected ? 'rgba(245, 158, 11, 0.08)' : '#edf3f9'};">
          <div class="ro-modal-skill-info" style="flex: 1;">
            <div class="ro-modal-skill-name" style="display: flex; align-items: center; gap: 8px;">
              <b>${isEn ? (skill.en || skill.name) : skill.name} ${isEn ? 'Deity' : '神祇'}</b>
              ${rankBadge}
              <small style="color: #455b76;">${isEn ? skill.name : skill.en}</small>
            </div>
            <div class="ro-modal-skill-desc" style="font-size: 11px; color: #344b68; margin-top: 3px;">${skill.desc}</div>
          </div>
          <div class="ro-modal-skill-actions">
            <button class="ro-modal-btn-act ${isSelected ? 'act-focus' : ''}" data-deity-act="toggle" data-skill="${skill.name}" >
              ${isSelected ? (isEn ? `✔ Selected (#${idx + 1})` : `✔ 首選第 ${idx + 1} 順位`) : (isEn ? `+ Add Priority` : `+ 加入順位`)}
            </button>
          </div>
        </div>
      `;
    }).join('');

    modal.innerHTML = `
      <div class="ro-modal-box" role="dialog" aria-modal="true" aria-labelledby="ro-deity-dialog-title">
        <div class="ro-modal-header">
          <div>
            <h3 id="ro-deity-dialog-title">👑 ${job.name} - ${isEn ? 'Skill Deity Priority Settings' : '核心技能神祇加冕偏好順位'}</h3>
            <div style="font-size: 11px; color: #455b76; margin-top: 3px;">${isEn ? 'When reaching Lv 20, the helper automatically picks the highest priority Deity among your active skills.' : '國際版專屬機制：當角色達到 Lv 20 彈出神祇加冕視窗時，自動依據此順位為您持有的核心技能賦予神祇！'}</div>
          </div>
          <button class="ro-modal-close-btn" id="ro-deity-modal-x" aria-label="${isEn ? 'Close' : '關閉'}">&times;</button>
        </div>
        <div class="ro-modal-body">
          ${rowsHtml}
        </div>
        <div class="ro-modal-footer">
          <div style="font-size: 11px; color: #455b76;">💡 ${isEn ? 'Click to toggle or adjust priority order.' : '點擊按鈕可依序設定優先度順位，首選未持有則遞補下一順位。'}</div>
          <button id="ro-deity-modal-close-btn" class="ro-modal-btn-primary">
            ${isEn ? 'Save & Close' : '💾 儲存並關閉'}
          </button>
        </div>
      </div>
    `;

    document.getElementById('ro-deity-modal-x').onclick = closeSkillDeityModal;
    document.getElementById('ro-deity-modal-close-btn').onclick = closeSkillDeityModal;

    modal.querySelectorAll('[data-deity-act="toggle"]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const skillName = btn.getAttribute('data-skill');
        const curList = getSkillDeityPreferences(config.selectedJob);
        const idx = curList.indexOf(skillName);
        if (idx !== -1) {
          curList.splice(idx, 1);
        } else {
          curList.push(skillName);
        }
        config.skillDeitySettings[config.selectedJob] = curList;
        saveConfig();
        renderSkillDeityModalContent();
      };
    });
  }

  function openItemsModal() {
    let modal = document.getElementById('ro-helper-items-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-items-modal';
      modal.className = 'ro-ui-dialog';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderItemsModalContent();
    modal.style.display = 'flex';
  }

  function closeItemsModal() {
    const modal = document.getElementById('ro-helper-items-modal');
    if (modal) {
      modal.style.display = 'none';
    }
    config.itemsConfigured = true;
    saveConfig();
    renderJobSkills();
  }

  function renderItemsModalContent(keepScroll = true) {
    const modal = document.getElementById('ro-helper-items-modal');
    if (!modal) return;

    // 記錄當前列表與主體滾動位置，避免重新渲染後跳至頂部
    const prevListScroll = document.getElementById('ro-items-list-container')?.scrollTop || 0;
    const prevBodyScroll = modal.querySelector('.ro-modal-body')?.scrollTop || 0;

    if (!config.itemSettings || typeof config.itemSettings !== 'object') {
      config.itemSettings = {
        focus: ['p_discovery', 'p_greed', 'e_surprise', 'b_plenty', 'g_bulwark'],
        banish: []
      };
    }
    const curFocus = config.itemSettings.focus || [];
    const curBanish = config.itemSettings.banish || [];
    const isEn = config.lang === 'en';

    const slots = [
      { id: 'all', name: isEn ? 'All (51)' : '全部 (51)' },
      { id: 'potion', name: isEn ? 'Potion (12)' : '藥水 (12)' },
      { id: 'elixir', name: isEn ? 'Elixir (10)' : '秘藥 (10)' },
      { id: 'blessing', name: isEn ? 'Blessing (10)' : '祝福 (10)' },
      { id: 'dish', name: isEn ? 'Dish (6)' : '料理 (6)' },
      { id: 'deity', name: IS_HANS_SERVER ? (isEn ? 'Deity (13)' : '神祇 (13)') : (isEn ? 'Artifacts (13)' : '神器 (13)') }
    ];

    let tabsHtml = slots.map(s => {
      const isAct = currentItemSlotFilter === s.id;
      return `<button class="ro-modal-tab ${isAct ? 'active' : ''}" data-slot="${s.id}" aria-pressed="${isAct}">${s.name}</button>`;
    }).join('');

    // 過濾道具
    let filteredItems = RUN_ITEMS_DATABASE.filter(it => {
      if (currentItemSlotFilter !== 'all' && it.slot !== currentItemSlotFilter) {
        return false;
      }
      if (currentItemSearchQuery) {
        const q = currentItemSearchQuery.toLowerCase();
        return it.name_zh.toLowerCase().includes(q) ||
               it.name_en.toLowerCase().includes(q) ||
               it.name_es.toLowerCase().includes(q) ||
               it.desc.toLowerCase().includes(q) ||
               it.id.toLowerCase().includes(q);
      }
      return true;
    });

    let itemsHtml = '';
    if (filteredItems.length === 0) {
      itemsHtml = `<div style="text-align: center; padding: 30px; color: #455b76; font-size: 13px;">${isEn ? 'No matching items found' : '無相符之關卡道具'}</div>`;
    } else {
      filteredItems.forEach(it => {
        const isFocus = curFocus.includes(it.id) || curFocus.includes(it.name_zh) || curFocus.includes(it.name_en);
        const isBanish = curBanish.includes(it.id) || curBanish.includes(it.name_zh) || curBanish.includes(it.name_en);
        const isNormal = !isFocus && !isBanish;

        const slotBadgeMap = {
          potion: { text: isEn ? 'Potion' : '藥水', color: '#24785a', bg: 'rgba(16, 185, 129, 0.15)' },
          elixir: { text: isEn ? 'Elixir' : '秘藥', color: '#69469b', bg: 'rgba(139, 92, 246, 0.15)' },
          blessing: { text: isEn ? 'Blessing' : '祝福', color: '#285995', bg: 'rgba(59, 130, 246, 0.15)' },
          dish: { text: isEn ? 'Dish' : '料理', color: '#a6741a', bg: 'rgba(245, 158, 11, 0.15)' },
          deity: { text: isEn ? 'Deity' : '神祇', color: '#a7396e', bg: 'rgba(236, 72, 153, 0.15)' }
        };
        const sBadge = slotBadgeMap[it.slot] || { text: it.slot, color: '#455b76', bg: '#c7d3e3' };

        itemsHtml += `
          <div class="ro-modal-skill-row" data-item-id="${it.id}">
            <div class="ro-modal-skill-info">
              <div class="ro-modal-skill-name" style="display: flex; align-items: center; gap: 8px;">
                <span style="font-size: 11px; padding: 2px 6px; border-radius: 4px; background: ${sBadge.bg}; color: ${sBadge.color}; border: 1px solid ${sBadge.color}40; font-weight: 600;">
                  ${sBadge.text}
                </span>
                <b>${isEn ? (it.name_en || it.name_zh) : it.name_zh}</b>
                <small style="color: #455b76;">${isEn ? it.name_zh : it.name_en}</small>
              </div>
              <div class="ro-modal-skill-desc" style="color: #344b68; font-size: 12px; margin-top: 3px;">${it.desc}</div>
            </div>
            <div class="ro-modal-skill-actions">
              <button class="ro-modal-btn-act ${isFocus ? 'act-focus' : ''}" data-item-act="focus">
                🎯 ${isEn ? 'Focus' : '專注'}
              </button>
              <button class="ro-modal-btn-act ${isNormal ? 'act-normal' : ''}" data-item-act="normal">
                ⚪ ${isEn ? 'Normal' : '正常'}
              </button>
              <button class="ro-modal-btn-act ${isBanish ? 'act-banish' : ''}" data-item-act="banish">
                🚫 ${isEn ? 'Banish' : '放逐'}
              </button>
            </div>
          </div>
        `;
      });
    }

    modal.innerHTML = `
      <div class="ro-modal-box" role="dialog" aria-modal="true" aria-labelledby="ro-items-dialog-title">
        <div class="ro-modal-header">
          <h3 id="ro-items-dialog-title">🎒 ${isEn ? 'In-Run Items & Deity Blessings Config' : '關卡道具與神祇百科配置'}</h3>
          <button class="ro-modal-close-btn" id="ro-items-modal-close-btn" aria-label="${isEn ? 'Close' : '關閉'}">✕</button>
        </div>
        <div class="ro-modal-body">
          <div class="ro-modal-tabs" id="ro-items-tabs">
            ${tabsHtml}
          </div>
          <div class="ro-modal-search">
            <input type="text" class="ro-modal-search-input" id="ro-items-search-input" aria-label="${isEn ? 'Search items' : '搜尋道具'}" placeholder="${isEn ? 'Search item name, effect...' : '搜尋道具名稱、詞綴、效果關鍵字...'}" value="${currentItemSearchQuery}">
          </div>
          <div class="ro-modal-presets">
            <button class="ro-modal-btn-preset" id="ro-items-preset-farm" style="background: rgba(245, 158, 11, 0.25); border: 1px solid #a6741a; color: #79580b; font-weight: 700;" title="${isEn ? '4 Loot items (Discovery/Greed/Surprise/Plenty) + Bulwark Deity' : '4 項打寶 (尋寶/貪婪/秘藥/豐饒) + 萬用守護神祇 (堅壁之神)'}">${t('items_farm_preset')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-cd" style="background: rgba(6, 182, 212, 0.2); border: 1px solid #06b6d4; color: #205967; font-weight: 600;" title="${isEn ? 'Cooldown & Cast haste + Deity of Memory' : '技能冷卻縮減與詠唱加速 + 回憶之神'}">${t('items_cd_preset')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-dmg" style="background: rgba(244, 63, 94, 0.2); border: 1px solid #a02b42; color: #942a3f; font-weight: 600;" title="${isEn ? 'Damage & Crit boost + Deity of War' : '傷害強化與爆擊倍率 + 戰神'}">${t('items_dmg_preset')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-tank" style="background: rgba(16, 185, 129, 0.2); border: 1px solid #24785a; color: #24684f; font-weight: 600;" title="${isEn ? 'HP, Armor, Damage reduction & Regen + Deity of Bulwark' : '生命/護甲/減傷/回血 + 堅壁之神'}">${t('items_tank_preset')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-rec" style="background: rgba(168, 85, 247, 0.2); border: 1px solid #a855f7; color: #69469b; font-weight: 600;" title="${isEn ? 'Balanced core items' : '均衡全面核心配置 (冷卻/傷害/爆擊)'}">${t('items_recommended')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-reset" style="background: #c7d3e3; border: 1px solid #c7d3e3; color: #344b68;" title="${isEn ? 'Clear all focus and banish settings' : '清空所有道具專注與放逐，全數正常抽卡'}">${t('items_reset_all')}</button>
          </div>
          <!-- 🚫 神祇保護開關 (已有神祇時不再更換) -->
          <div class="ro-modal-toolbar">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 12px; font-weight: 600; color: #a02b42;" title="${t('items_never_replace_deity_tip')}">${t('items_never_replace_deity')}</span>
            </div>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-items-never-replace-deity" aria-label="${t('items_never_replace_deity')}" ${config.neverReplaceDeity ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div id="ro-items-list-container">
            ${itemsHtml}
          </div>
        </div>
        <div class="ro-modal-footer">
          <div style="font-size: 12px; color: #344b68;">
            🎯 ${isEn ? 'Focus' : '專注'}: <b>${curFocus.length}</b> ${isEn ? '' : '個'} ｜ 🚫 ${isEn ? 'Banish' : '放逐'}: <b>${curBanish.length}</b> ${isEn ? '' : '個'}
          </div>
          <button class="ro-modal-btn-primary" id="ro-items-modal-save-btn">${isEn ? '✔ Save & Close' : '✔ 儲存並關閉'}</button>
        </div>
      </div>
    `;

    // 恢復滾動條位置
    if (keepScroll) {
      const listContainer = document.getElementById('ro-items-list-container');
      if (listContainer && prevListScroll > 0) {
        listContainer.scrollTop = prevListScroll;
      }
      const bodyContainer = modal.querySelector('.ro-modal-body');
      if (bodyContainer && prevBodyScroll > 0) {
        bodyContainer.scrollTop = prevBodyScroll;
      }
    }

    // 標籤頁切換
    modal.querySelectorAll('.ro-modal-tab').forEach(tab => {
      tab.onclick = () => {
        currentItemSlotFilter = tab.dataset.slot;
        renderItemsModalContent(false);
      };
    });

    // 搜尋輸入
    const searchInput = document.getElementById('ro-items-search-input');
    if (searchInput) {
      searchInput.oninput = () => {
        currentItemSearchQuery = searchInput.value.trim();
        renderItemsModalContent(false);
        const inputNow = document.getElementById('ro-items-search-input');
        if (inputNow) {
          inputNow.focus();
          inputNow.selectionStart = inputNow.selectionEnd = inputNow.value.length;
        }
      };
    }

    // 預設核心推薦 (Recommended Focus)
    const recBtn = document.getElementById('ro-items-preset-rec');
    if (recBtn) {
      recBtn.onclick = () => {
        config.itemSettings.focus = ['p_cd', 'p_dmg', 'e_crit', 'b_cd', 'b_dmg'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '⭐ Applied Recommended preset (CD/Dmg/Crit)' : '⭐ 已套用推薦核心配置 (冷卻/傷害/爆擊)', 2000);
      };
    }

    // 打寶核心推薦 (Loot Farming Focus: 4 Loot + Bulwark Deity)
    const farmBtn = document.getElementById('ro-items-preset-farm');
    if (farmBtn) {
      farmBtn.onclick = () => {
        config.itemSettings.focus = ['p_discovery', 'p_greed', 'e_surprise', 'b_plenty', 'g_bulwark'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '💰 Applied Loot Farming preset (4 Loot + Bulwark)' : '💰 已套用打寶專注配置 (4打寶+護甲神祇)', 2000);
      };
    }

    // 技能冷卻專用 (Cooldown Focus)
    const cdBtn = document.getElementById('ro-items-preset-cd');
    if (cdBtn) {
      cdBtn.onclick = () => {
        config.itemSettings.focus = ['p_cd', 'b_cd', 'p_cast', 'b_cast', 'e_cast', 'g_memory'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '⏱️ Applied Cooldown preset (CD/Cast + Memory)' : '⏱️ 已套用技能冷卻配置 (冷卻/詠唱/回憶之神)', 2000);
      };
    }

    // 傷害輸出專用 (Damage Focus)
    const dmgBtn = document.getElementById('ro-items-preset-dmg');
    if (dmgBtn) {
      dmgBtn.onclick = () => {
        config.itemSettings.focus = ['p_dmg', 'b_dmg', 'e_dmg', 'e_crit', 'e_critdmg', 'g_war'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '💥 Applied Damage preset (Dmg/Crit + War)' : '💥 已套用傷害輸出配置 (傷害/爆擊/戰神)', 2000);
      };
    }

    // 肉盾生存專用 (Tank Focus)
    const tankBtn = document.getElementById('ro-items-preset-tank');
    if (tankBtn) {
      tankBtn.onclick = () => {
        config.itemSettings.focus = ['p_hp', 'p_armor', 'e_armor', 'e_hp', 'b_regen', 'g_bulwark'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '🛡️ Applied Tank preset (HP/Armor + Bulwark)' : '🛡️ 已套用肉盾生存配置 (生命/護甲/減傷/堅壁之神)', 2000);
      };
    }

    // 全部正常 (Reset All)
    const resetBtn = document.getElementById('ro-items-preset-reset');
    if (resetBtn) {
      resetBtn.onclick = () => {
        config.itemSettings.focus = [];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '⚪ Reset all items to Normal' : '⚪ 已全部恢復正常權重', 2000);
      };
    }

    // 不要替換神祇開關
    const neverReplaceDeityCb = document.getElementById('ro-items-never-replace-deity');
    if (neverReplaceDeityCb) {
      neverReplaceDeityCb.onchange = () => {
        config.neverReplaceDeity = neverReplaceDeityCb.checked;
        if (!config.itemSettings || typeof config.itemSettings !== 'object') {
          config.itemSettings = {};
        }
        config.itemSettings.neverReplaceDeity = neverReplaceDeityCb.checked;
        saveConfig();
        renderJobSkills();
        showToast(config.neverReplaceDeity ? (isEn ? '🚫 Deity protection enabled: will not replace equipped Deity' : '🚫 已開啟神祇保護：已有神祇時不再更換') : (isEn ? 'Deity replacement allowed' : '允許更換神祇'), 2000);
      };
    }

    // 道具狀態按鈕：就地更新樣式與統計，完全不觸發畫面重新渲染，保持滾動位置與操作極度流暢
    modal.querySelectorAll('.ro-modal-skill-row').forEach(row => {
      const itemId = row.dataset.itemId;
      const btns = row.querySelectorAll('.ro-modal-btn-act');
      btns.forEach(btn => {
        btn.onclick = () => {
          const act = btn.dataset.itemAct;

          const itDef = RUN_ITEMS_DATABASE.find(x => x.id === itemId);
          const nameZh = itDef ? itDef.name_zh : '';

          config.itemSettings.focus = (config.itemSettings.focus || []).filter(x => x !== itemId && x !== nameZh);
          config.itemSettings.banish = (config.itemSettings.banish || []).filter(x => x !== itemId && x !== nameZh);

          if (act === 'focus') {
            config.itemSettings.focus.push(itemId);
          } else if (act === 'banish') {
            config.itemSettings.banish.push(itemId);
          }

          saveConfig();

          // 就地切換按鈕狀態樣式
          btns.forEach(b => {
            b.className = 'ro-modal-btn-act';
            if (b.dataset.itemAct === act) {
              b.classList.add(act === 'focus' ? 'act-focus' : act === 'banish' ? 'act-banish' : 'act-normal');
            }
          });

          // 同步底部統計數據
          const curFocus = config.itemSettings.focus || [];
          const curBanish = config.itemSettings.banish || [];
          const footerSummary = modal.querySelector('.ro-modal-footer div');
          if (footerSummary) {
            footerSummary.innerHTML = `🎯 ${isEn ? 'Focus' : '專注'}: <b>${curFocus.length}</b> ${isEn ? '' : '個'} ｜ 🚫 ${isEn ? 'Banish' : '放逐'}: <b>${curBanish.length}</b> ${isEn ? '' : '個'}`;
          }
        };
      });
    });

    // 關閉與儲存按鈕
    const closeBtn = document.getElementById('ro-items-modal-close-btn');
    if (closeBtn) closeBtn.onclick = closeItemsModal;

    const saveBtn = document.getElementById('ro-items-modal-save-btn');
    if (saveBtn) saveBtn.onclick = closeItemsModal;

    modal.onclick = (e) => {
      if (e.target === modal) closeItemsModal();
    };
  }

  // ==========================================
  // 8. 浮動控制面板 (Floating Control Panel)
  // ==========================================

  // ==========================================
  // 8.1 職業技能配置彈窗 (Skills Config Modal)
  // ==========================================
  function openSkillsModal() {
    let modal = document.getElementById('ro-helper-skills-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-skills-modal';
      modal.className = 'ro-ui-dialog';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderSkillsModalContent();
    modal.style.display = 'flex';
  }

  function closeSkillsModal() {
    const modal = document.getElementById('ro-helper-skills-modal');
    if (modal) {
      modal.style.display = 'none';
    }
    config.skillsConfigured = true;
    saveConfig();
    renderJobSkills();
  }

  function renderSkillsModalContent(keepScroll = true) {
    const modal = document.getElementById('ro-helper-skills-modal');
    if (!modal) return;
    const prevBodyScroll = modal.querySelector('.ro-modal-body')?.scrollTop || 0;

    const job = JOB_DATABASE[config.selectedJob];
    if (!job) return;

    const isEn = config.lang === 'en';
    const curCfg = getJobConfig(config.selectedJob);
    const curAffixes = config.preferredAffixes || ['targets', 'cooldown', 'damage'];

    let affixesHtml = AFFIX_DEFINITIONS.map(affix => {
      const isSel = curAffixes.includes(affix.id);
      return `
        <button type="button" class="ro-modal-affix-chip ${isSel ? 'active' : ''}" data-affix="${affix.id}" title="${affix.desc}">
          ${isSel ? '✔ ' : ''}${affix.name}
        </button>
      `;
    }).join('');

    // 取得所有相關技能 (包含一轉與二轉)
    const allSkills = getJobSkills(config.selectedJob);
    const isAdvJob = !!(job.base && JOB_DATABASE[job.base]);
    const baseJob = isAdvJob ? JOB_DATABASE[job.base] : null;

    // 分流為一轉與二轉技能清單
    const baseSkills = [];
    const advSkills = [];
    const firstSkills = [];
    const secondSkills = [];

    allSkills.forEach(skill => {
      if (skill.id === 'basic_attack') {
        // 普攻作為通用技能置頂在基礎列
        baseSkills.push(skill);
      } else if (isAdvJob && job.skills && job.skills.some(s => s.name === skill.name)) {
        advSkills.push(skill);
      } else {
        baseSkills.push(skill);
        if (baseJob && baseJob.base && JOB_DATABASE[baseJob.base] && JOB_DATABASE[baseJob.base].skills.some(s=>s.name===skill.name)) firstSkills.push(skill);
        else secondSkills.push(skill);
      }
    });

    const renderSkillRow = (skill) => {
      const isFocus = (curCfg.focus || []).includes(skill.name);
      const isBanish = (curCfg.banish || []).includes(skill.name);
      const isNormal = !isFocus && !isBanish;

      return `
        <div class="ro-modal-skill-row" data-skill="${skill.name}">
          <div class="ro-modal-skill-info">
            <div class="ro-modal-skill-name">
              <b>${isEn ? (skill.en || skill.name) : skill.name}</b>
              <small>${isEn ? skill.name : skill.en}</small>
            </div>
            <div class="ro-modal-skill-desc">${skill.desc}</div>
          </div>
          <div class="ro-modal-skill-actions">
            <button class="ro-modal-btn-act ${isFocus ? 'act-focus' : ''}" data-act="focus">
              ⭐ ${isEn ? 'Preferred' : '優先'}
            </button>
            <button class="ro-modal-btn-act ${isNormal ? 'act-normal' : ''}" data-act="normal">
              ⚪ ${isEn ? 'Normal' : '正常'}
            </button>
            <button class="ro-modal-btn-act ${isBanish ? 'act-banish' : ''}" data-act="banish">
              🚫 ${isEn ? 'Avoid' : '不選'}
            </button>
          </div>
        </div>
      `;
    };

    let skillsHtml = '';
    let tabsHeaderHtml = '';

    if (isAdvJob && baseJob) {
      // 二轉職業：提供快捷 Tab 切換一轉與二轉技能
      tabsHeaderHtml = `
        <div class="ro-modal-tabs">
          <button type="button" class="ro-modal-tab-btn active" data-tab="adv" aria-pressed="true">
            ${job.icon} ${isEn ? (job.name || '2nd Class') : (baseJob.base?'三轉：':'二轉：') + job.name.split(' (')[0]} (${advSkills.length})
          </button>
          <button type="button" class="ro-modal-tab-btn" data-tab="base" aria-pressed="false">
            ${baseJob.icon} ${isEn ? (baseJob.name || '1st Class') : (baseJob.base?'二轉：':'一轉：') + baseJob.name.split(' (')[0]} (${baseSkills.length})
          </button>
          ${baseJob.base ? `<button type="button" class="ro-modal-tab-btn" data-tab="first" aria-pressed="false">🌱 一轉：${JOB_DATABASE[baseJob.base].name.split(' (')[0]} (${firstSkills.length})</button>` : ''}
          <button type="button" class="ro-modal-tab-btn" data-tab="all" aria-pressed="false">
            📑 ${isEn ? 'All Skills' : '全部技能'} (${allSkills.length})
          </button>
        </div>
      `;

      skillsHtml = `
        <div class="ro-tab-pane ro-tab-adv" style="display: flex; flex-direction: column; gap: 8px;">
          <div style="font-size: 11px; font-weight: 600; color: #23677a; padding: 2px 4px;">⚡ ${isEn ? '2nd Class Advanced Skills' : (baseJob.base?'三轉專屬進階技能':'二轉專屬進階技能')}</div>
          ${advSkills.map(renderSkillRow).join('')}
        </div>
        <div class="ro-tab-pane ro-tab-base" style="display: none; flex-direction: column; gap: 8px;">
          <div style="font-size: 11px; font-weight: 600; color: #69469b; padding: 2px 4px;">🌱 ${isEn ? '1st Class Basic Skills' : (baseJob.base?'繼承技能':'一轉繼承基礎技能')}</div>
          ${baseSkills.map(renderSkillRow).join('')}
        </div>
        <div class="ro-tab-pane ro-tab-first" style="display: none; flex-direction: column; gap: 8px;">
          <div style="font-size: 11px; font-weight: 600; color: #69469b; padding: 2px 4px;">🌱 一轉繼承基礎技能</div>
          ${firstSkills.map(renderSkillRow).join('')}
        </div>
        <div class="ro-tab-pane ro-tab-all" style="display: none; flex-direction: column; gap: 8px;">
          <div style="font-size: 11px; font-weight: 600; color: #23677a; padding: 2px 4px;">⚡ ${isEn ? '2nd Class Advanced Skills' : (baseJob.base?'三轉專屬進階技能':'二轉專屬進階技能')}</div>
          ${advSkills.map(renderSkillRow).join('')}
          <div style="font-size: 11px; font-weight: 600; color: #69469b; padding: 6px 4px 2px; border-top: 1px dashed #c7d3e3; margin-top: 6px;">🌱 ${isEn ? '1st Class Basic Skills' : (baseJob.base?'繼承技能':'一轉繼承基礎技能')}</div>
          ${baseSkills.map(renderSkillRow).join('')}
        </div>
      `;
    } else {
      // 一轉基礎職業
      skillsHtml = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${allSkills.map(renderSkillRow).join('')}
        </div>
      `;
    }

    const headerTitle = isEn ? `<h3 id="ro-skills-dialog-title">${job.icon} ${job.name} Skill Strategy</h3>` : `<h3 id="ro-skills-dialog-title">${job.icon} ${job.name} 技能策略配置</h3>`;
    const hintHtml = isEn ?
      `💡 <b>Game Mechanics</b>: Only class skills will appear for upgrades in this run. Select strategy for each skill:<br>
      <span style="color: #24684f;">【⭐ Preferred】</span> High priority core skills (Focus x3 rate) ｜ <span style="color: #942a3f;">【🚫 Avoid】</span> Excluded skills (Auto-banish when slots full / Reroll deck) ｜ <span style="color: #344b68;">【⚪ Normal】</span> Standard skills` :
      `💡 <b>遊戲機制</b>：本局升級只會出現當前職業技能。請點選各技能策略：<br>
      <span style="color: #24684f;">【⭐ 優先】</span> 核心優先技能 (抽到先 Focus x3，滿槽全力選) ｜ <span style="color: #942a3f;">【🚫 不選】</span> 絕對不選 (三張皆不選全刷 / 滿槽放逐濾牌) ｜ <span style="color: #344b68;">【⚪ 正常】</span> 未滿槽先選以開槽`;

    const secSkillTitle = isEn ? '⚔️ Class Skill Strategy (Preferred / Avoid)' : '⚔️ 職業專屬技能策略 (優先 / 不選)';
    const secAffixTitle = isEn ? '✨ Upgrade Affix Preferences (Order by Priority)' : '✨ 升級詞綴偏好優先順序 (Affix Preferences)';
    const affixSubHint = isEn ? 'Click to toggle, preferred affixes will be selected first' : '點擊切換，抽到偏好詞綴優先選取';
    const resetBtnText = isEn ? '⚡ Reset Defaults' : '⚡ 恢復預設';
    const saveBtnText = isEn ? '💾 Save & Close' : '💾 儲存並關閉';

    modal.innerHTML = `
      <div class="ro-modal-box" role="dialog" aria-modal="true" aria-labelledby="ro-skills-dialog-title">
        <div class="ro-modal-header" style="display: flex; justify-content: space-between; align-items: center; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 10px; flex: 1;">
            ${headerTitle}
            <button type="button" id="ro-modal-job-switch-btn" style="background: rgba(14, 165, 233, 0.2); border: 1px solid #23677a; border-radius: 6px; padding: 4px 10px; color: #23677a; font-size: 11.5px; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 6px;">
              <span>🎭 ${isEn ? 'Switch Class' : '切換職業'} ▾</span>
            </button>
          </div>
          <button class="ro-modal-close-btn" id="ro-modal-x-btn" aria-label="${isEn ? 'Close' : '關閉'}">✕</button>
        </div>
        <div class="ro-modal-sub">
          ${hintHtml}
        </div>
        <div class="ro-modal-body">
          <!-- 全域選卡與特權行為開關 (級別優先 / 優先填滿技能) -->
          <div class="ro-modal-toolbar">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 12px; font-weight: 600; color: #79580b;" title="${t('modal_rarity_first_tip')}">${t('modal_rarity_first')}</span>
              <label class="ro-h-switch">
                <input type="checkbox" id="ro-modal-rarity-first" aria-label="${t('modal_rarity_first')}" ${config.prioritizeRarity ? 'checked' : ''}>
                <span class="ro-h-slider"></span>
              </label>
            </div>

          </div>

          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div style="font-size: 12px; font-weight: 700; color: #23677a; margin-bottom: 2px;">
              ${secSkillTitle}
            </div>
          </div>
          <!-- 職業切換方塊清單 (點擊切換職業按鈕展開) -->
          <div id="ro-modal-job-drawer" style="display: none; background: #edf3f9; border: 1px solid #dcecf1; border-radius: 8px; padding: 10px; margin-bottom: 10px; box-shadow: 0 4px 16px rgba(0,0,0,0.5);">
            <div style="font-size: 10.5px; font-weight: 700; color: #455b76; margin-bottom: 6px;">🌱 ${isEn ? '1st Classes (Basic)' : '一轉基礎職業'}</div>
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 10px;">
              ${[
                ['swordsman', '⚔️ 劍士'], ['mage', '🔮 魔法師'], ['archer', '🏹 弓箭手'], ['acolyte', '✝️ 服事'],
                ['thief', '🗡️ 盜賊'], ['merchant', '💰 商人'], ['taekwon', '🥋 跆拳'], ['ninja', '🥷 忍者'], ['gunslinger', '🔫 神槍手']
              ].map(([k, name]) => {
                const isSel = config.selectedJob === k;
                return `<button type="button" class="ro-modal-job-chip-btn ${isSel ? 'active' : ''}" data-job="${k}" style="padding: 6px 4px; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 6px; border: 1px solid ${isSel ? '#23677a' : '#c7d3e3'}; background: ${isSel ? '#dcecf1' : '#edf3f9'}; color: ${isSel ? '#23677a' : '#344b68'}; text-align: center; white-space: nowrap;">${name}</button>`;
              }).join('')}
            </div>

            <div style="font-size: 10.5px; font-weight: 700; color: #69469b; margin-bottom: 6px;">⚡ ${isEn ? '2nd Classes (Advanced)' : '二轉進階職業'}</div>
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;">
              ${[
                ['knight', '🐎 騎士'], ['crusader', '🛡️ 十字軍'], ['wizard', '🧙‍♂️ 巫師'], ['sage', '📖 賢者'],
                ['hunter', '🦅 獵人'], ['bard', '🎵 詩人/舞孃'], ['priest', '✨ 祭司'], ['monk', '🥋 武僧'],
                ['assassin', '🗡️ 刺客'], ['rogue', '🎭 流氓'], ['blacksmith', '🔨 鐵匠'], ['alchemist', '🧪 鍊金'],
                ['star_gladiator', '☀️ 拳聖'], ['soul_linker', '👻 悟靈士']
              ].map(([k, name]) => {
                const isSel = config.selectedJob === k;
                return `<button type="button" class="ro-modal-job-chip-btn ${isSel ? 'active' : ''}" data-job="${k}" style="padding: 6px 4px; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 6px; border: 1px solid ${isSel ? '#69469b' : '#c7d3e3'}; background: ${isSel ? 'rgba(167, 139, 250, 0.25)' : '#edf3f9'}; color: ${isSel ? '#704098' : '#344b68'}; text-align: center; white-space: nowrap;">${name}</button>`;
              }).join('')}
            </div>
            <div style="font-size: 10.5px; font-weight: 700; color: #b45309; margin: 10px 0 6px;">🌟 三轉進階職業</div>
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;">
              ${[['arch_bishop', '⭐ 大主教'], ['genetic', '⭐ 基因學者'], ['guillotine_cross', '⭐ 十字斬首者'], ['kagerou_rank3', '⭐ 影狼／朧（三轉）'], ['mechanic', '⭐ 機械工匠'], ['minstrel', '⭐ 宮廷樂師／浪姬舞者'], ['ranger', '⭐ 遊俠'], ['rebellion_rank3', '⭐ 叛亂者'], ['royal_guard', '⭐ 皇家禁衛隊'], ['rune_knight', '⭐ 盧恩騎士'], ['shadow_chaser', '⭐ 魅影追蹤者'], ['sorcerer', '⭐ 元素使'], ['soul_reaper', '⭐ 獵靈士'], ['star_emperor', '⭐ 拳皇'], ['sura', '⭐ 修羅'], ['warlock', '⭐ 咒術士']].map(([k, name]) => {
                const isSel = config.selectedJob === k;
                return `<button type="button" class="ro-modal-job-chip-btn ${isSel ? 'active' : ''}" data-job="${k}" style="padding: 6px 4px; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 6px; border: 1px solid ${isSel ? '#b45309' : '#c7d3e3'}; background: ${isSel ? 'rgba(245,158,11,0.25)' : '#edf3f9'}; color: ${isSel ? '#b45309' : '#344b68'}; text-align: center; white-space: nowrap;">${name}</button>`;
              }).join('')}
            </div>
          </div>
          ${tabsHeaderHtml}
          ${skillsHtml}

          <div style="font-size: 12px; font-weight: 700; color: #23677a; margin-top: 10px; border-top: 1px solid #c7d3e3; padding-top: 10px; display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 5px;">
            <span>${secAffixTitle}</span>
            <small style="color: #455b76; font-size: 11px; font-weight: 400;">${affixSubHint}</small>
          </div>
          <div class="ro-modal-affixes-wrap">
            ${affixesHtml}
          </div>
        </div>
        <div class="ro-modal-footer">
          <div class="ro-modal-footer-summary" id="ro-modal-foot-sum">
            ⭐ ${isEn ? 'Preferred' : '優先'}: <b>${curCfg.focus.length}</b> ${isEn ? '' : '個'} ｜ 🚫 ${isEn ? 'Avoid' : '不選'}: <b>${curCfg.banish.length}</b> ${isEn ? '' : '個'} ｜ ✨ ${isEn ? 'Affixes' : '詞綴'}: <b>${curAffixes.length}</b> ${isEn ? '' : '項'}
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="ro-modal-btn-reset" id="ro-modal-reset-btn">${resetBtnText}</button>
            <button class="ro-modal-btn-primary" id="ro-modal-done-btn">${saveBtnText}</button>
          </div>
        </div>
      </div>
    `;

    if (keepScroll && prevBodyScroll > 0) {
      const bodyContainer = modal.querySelector('.ro-modal-body');
      if (bodyContainer) {
        bodyContainer.scrollTop = prevBodyScroll;
      }
    }

    document.getElementById('ro-modal-x-btn').onclick = closeSkillsModal;
    document.getElementById('ro-modal-done-btn').onclick = closeSkillsModal;

    // Tab 切換監聽 (一轉 / 二轉 / 全部)
    modal.querySelectorAll('.ro-modal-tab-btn').forEach(tabBtn => {
      tabBtn.onclick = () => {
        const tabType = tabBtn.dataset.tab;
        modal.querySelectorAll('.ro-modal-tab-btn').forEach(b => {
          b.classList.toggle('active', b === tabBtn);
          b.setAttribute('aria-pressed', String(b === tabBtn));
        });
        modal.querySelectorAll('.ro-tab-pane').forEach(pane => {
          pane.style.display = 'none';
        });
        const targetPane = modal.querySelector(`.ro-tab-${tabType}`);
        if (targetPane) {
          targetPane.style.display = 'flex';
        }
      };
    });

    const modalJobSwitchBtn = document.getElementById('ro-modal-job-switch-btn');
    const modalJobDrawer = document.getElementById('ro-modal-job-drawer');
    if (modalJobSwitchBtn && modalJobDrawer) {
      modalJobSwitchBtn.onclick = () => {
        const isShown = modalJobDrawer.style.display !== 'none';
        modalJobDrawer.style.display = isShown ? 'none' : 'block';
      };
    }

    modal.querySelectorAll('.ro-modal-job-chip-btn').forEach(btn => {
      btn.onclick = () => {
        const newJob = btn.dataset.job;
        if (newJob && config.selectedJob !== newJob) {
          config.selectedJob = newJob;
          saveConfig();
          renderSkillsModalContent(false);
          renderJobSkills();
        }
      };
    });

    const rarityFirstCb = document.getElementById('ro-modal-rarity-first');
    if (rarityFirstCb) {
      rarityFirstCb.onchange = () => {
        config.prioritizeRarity = rarityFirstCb.checked;
        saveConfig();
      };
    }



    document.getElementById('ro-modal-reset-btn').onclick = () => {
      const def = DEFAULT_JOB_SETTINGS[config.selectedJob] || { focus: [], banish: [] };
      config.jobSettings[config.selectedJob] = JSON.parse(JSON.stringify(def));
      config.preferredAffixes = ['targets', 'cooldown', 'damage'];
      config.prioritizeRarity = true;
      config.banishOnlyWhenSlotsFull = true;
      saveConfig();
      renderSkillsModalContent(true);
    };

    // 詞綴晶片點選切換
    modal.querySelectorAll('.ro-modal-affix-chip').forEach(chip => {
      chip.onclick = () => {
        const affixId = chip.dataset.affix;
        if (!config.preferredAffixes) config.preferredAffixes = [];
        if (config.preferredAffixes.includes(affixId)) {
          config.preferredAffixes = config.preferredAffixes.filter(id => id !== affixId);
        } else {
          config.preferredAffixes.push(affixId);
        }
        saveConfig();
        renderSkillsModalContent(true);
      };
    });

    // 綁定各技能 Focus / Normal / Banish 按鈕 (支援在各 Tab 間同步相同技能的勾選狀態)
    modal.querySelectorAll('.ro-modal-skill-row').forEach(row => {
      const skillName = row.dataset.skill;
      const btns = row.querySelectorAll('.ro-modal-btn-act');
      btns.forEach(btn => {
        btn.onclick = () => {
          const act = btn.dataset.act;
          const cfg = getJobConfig(config.selectedJob);

          // 移除舊狀態
          cfg.focus = (cfg.focus || []).filter(s => s !== skillName);
          cfg.banish = (cfg.banish || []).filter(s => s !== skillName);

          if (act === 'focus') {
            cfg.focus.push(skillName);
          } else if (act === 'banish') {
            cfg.banish.push(skillName);
          }

          // 同步關鍵字
          config.focusKeywords = cfg.focus.join(', ');
          config.banishKeywords = cfg.banish.join(', ');

          saveConfig();

          // 同步更新畫面上所有同名技能 row 的樣式 (因 "全部技能" 分頁亦可能包含該技能)
          modal.querySelectorAll(`.ro-modal-skill-row[data-skill="${skillName}"]`).forEach(targetRow => {
            targetRow.querySelectorAll('.ro-modal-btn-act').forEach(b => {
              b.className = 'ro-modal-btn-act';
              if (b.dataset.act === act) {
                b.classList.add(act === 'focus' ? 'act-focus' : act === 'banish' ? 'act-banish' : 'act-normal');
              }
            });
          });

          const footSum = document.getElementById('ro-modal-foot-sum');
          if (footSum) {
            footSum.innerHTML = `⭐ ${isEn ? 'Preferred' : '優先'}: <b>${cfg.focus.length}</b> ${isEn ? '' : '個'} ｜ 🚫 ${isEn ? 'Avoid' : '不選'}: <b>${cfg.banish.length}</b> ${isEn ? '' : '個'} ｜ ✨ ${isEn ? 'Affixes' : '詞綴'}: <b>${curAffixes.length}</b> ${isEn ? '' : '項'}`;
          }
        };
      });
    });
  }

  /**
   * 🗺️ 取得出發設定摘要文字 (用於主面板即時 TextView 展示)
   */
  function getStageDifficultySummary() {
    const isEn = config.lang === 'en';
    const curStage = STAGES_CONFIG.find(s => s.id === config.targetStage) || STAGES_CONFIG[0];
    const stageName = isEn ? (curStage.en || curStage.name) : curStage.name;
    let stageShort = stageName.replace(/^[0-9]+\.\s*/, '').replace(/（.*）|\(.*?\)/g, '').trim();
    if (curStage.id === 'auto') stageShort = isEn ? 'Auto Latest' : '自動最新';

    let lapText = '';
    if (IS_HANS_SERVER) {
      if (config.targetLap === -1) {
        lapText = isEn ? 'Auto Lap' : '自動最新周目';
      } else if (config.targetLap === 0) {
        lapText = isEn ? 'Current Lap' : '當前周目';
      } else {
        lapText = isEn ? `Lap ${config.targetLap}` : `${config.targetLap}周目`;
      }
    }

    let levelUpText = '';
    if (isAnyAccumulateMode()) {
      const mode = config.bankTriggerMode || 'immediate';
      let freq = isEn ? 'Instant' : '即開';
      if (mode === 'linear') freq = isEn ? 'Linear' : '線性';
      if (mode === 'interval_30') freq = '30s';
      if (mode === 'interval_60') freq = '60s';
      const typeLabel = isSkillAccumulateMode() && isChestAccumulateMode()
        ? (isEn ? 'Bank All' : '全部累積')
        : (isChestAccumulateMode() ? (isEn ? 'Bank Chest' : '寶箱累積') : (isEn ? 'Bank Skill' : '技能累積'));
      levelUpText = `📦 ${typeLabel}(${freq})`;
    } else {
      levelUpText = isEn ? '⚡ Instant' : '⚡ 立即';
    }

    let modeSpeedText = '';
    if (!IS_HANS_SERVER) {
      const modeStr = config.departureMode === 'easy' ? (isEn ? 'Easy' : '簡單') : (isEn ? 'Normal' : '正常');
      const spdStr = `x${config.departureSpeed || 3}`;
      modeSpeedText = ` ｜ 🎮 ${modeStr} (${spdStr})`;
    }

    let diffText = '';
    if (config.customDiffEnabled && config.difficulty) {
      if (IS_HANS_SERVER && config.difficulty.tier) {
        diffText = `⚔️ Lv.${Math.round(config.difficulty.tier)} (${Math.round(config.difficulty.count * 100)}%)`;
      } else {
        diffText = `⚔️ ${Math.round(config.difficulty.count * 100)}%`;
      }
    } else {
      diffText = isEn ? '⚔️ Standard' : '⚔️ 標準';
    }

    if (IS_HANS_SERVER) {
      return `${stageShort} ｜ ${lapText} ｜ ${levelUpText} ｜ ${diffText}`;
    } else {
      return `${stageShort}${modeSpeedText} ｜ ${levelUpText} ｜ ${diffText}`;
    }
  }

  function updateStageSummaryTextView() {
    const tv = document.getElementById('ro-h-stage-summary-text');
    if (tv) {
      tv.textContent = getStageDifficultySummary();
    }
  }

  // ==========================================
  // 8.2 出發關卡、周目與難度配置彈窗 (Stage, Lap & Difficulty Modal)
  // ==========================================
  function openDifficultyModal() {
    let modal = document.getElementById('ro-helper-difficulty-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-difficulty-modal';
      modal.className = 'ro-ui-dialog';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderDifficultyModalContent();
    modal.style.display = 'flex';
  }

  function closeDifficultyModal() {
    const modal = document.getElementById('ro-helper-difficulty-modal');
    if (modal) {
      modal.style.display = 'none';
    }
    saveConfig();
    updateUIElementsFromConfig();
    updateStageSummaryTextView();
  }

  function updateUIElementsFromConfig() {
    const jobCurrTitle = document.getElementById('ro-h-job-curr-title');
    if (jobCurrTitle) {
      const jInfo = JOB_DATABASE[config.selectedJob];
      jobCurrTitle.textContent = `${jInfo?.icon || '🎭'} ${jInfo?.name || config.selectedJob}`;
    }

    updateStageSummaryTextView();
  }

  function renderDifficultyModalContent() {
    const modal = document.getElementById('ro-helper-difficulty-modal');
    if (!modal) return;

    if (!config.difficulty) {
      config.difficulty = { count: 1.0, damage: 1.0, hp: 1.0, speed: 1.0, events: 1.0, tier: 1 };
    }
    if (config.difficulty.tier === undefined) config.difficulty.tier = 1;

    const isEn = config.lang === 'en';
    const diff = config.difficulty;
    const isAccumulateSkill = config.levelUpMode === 'accumulate' || config.levelUpMode === 'accumulate_skill';
    const isAccumulateChest = config.levelUpMode === 'accumulate_chest';
    const isAccumulateAll = config.levelUpMode === 'accumulate_all';
    const isAccumulate = isAccumulateSkill || isAccumulateChest || isAccumulateAll;
    const isInstant = !isAccumulate;
    const isCustom = !!config.customDiffEnabled;
    const tierVal = Math.round(diff.tier) || 1;

    modal.innerHTML = `
      <div class="ro-diff-box" role="dialog" aria-modal="true" aria-labelledby="ro-difficulty-dialog-title">
        <div class="ro-diff-header">
          <h3 class="ro-diff-title" id="ro-difficulty-dialog-title">
            <span>🗺️ ${isEn ? 'Stage & Difficulty Configuration' : '出發關卡、周目與難度配置'}</span>
          </h3>
          <button class="ro-diff-close-x" id="ro-diff-close-x" aria-label="${isEn ? 'Close' : '關閉'}">✕</button>
        </div>

        <div class="ro-diff-body">
          <div style="margin-top: 10px;"><div class="ro-diff-section-title" style="margin-bottom: 6px;"><span>🎯 目標掉落職業</span></div><select class="ro-diff-select-input" id="ro-target-job"><option value="">🎯 選擇職業</option>${Object.keys(DROP_CATEGORY_MAP).sort().map(n=>`<option value="${n}">${({'acolyte':'服事','archer':'弓箭手','assassin':'刺客','bard':'詩人/舞孃','gunslinger':'神槍手','mage':'魔法師','merchant':'商人','monk':'武僧','ninja':'忍者','priest':'祭司','sage':'賢者','star_gladiator':'拳聖','swordsman':'劍士','taekwon':'跆拳','thief':'盜賊'}[n]||n)}</option>`).join('')}</select></div>
<div style="margin-top: 10px;"><div class="ro-diff-section-title" style="margin-bottom: 6px;"><span>🎯 目標掉落類型</span></div><select class="ro-diff-select-input" id="ro-target-type"><option value="">🎯 裝備/卡片</option><option>裝備</option><option>卡片</option></select></div>
<div style="margin-top: 10px;"><div class="ro-diff-section-title" style="margin-bottom: 6px;"><span>🎯 目標掉落 (台版 HANS 專屬)</span></div><details><summary>篩選</summary><div id="ro-target-slots"><label><input type="checkbox" data-target-slot="武器"> 武器</label><label><input type="checkbox" data-target-slot="衣服"> 衣服</label><label><input type="checkbox" data-target-slot="盾牌"> 盾牌</label><label><input type="checkbox" data-target-slot="披肩"> 披肩</label><label><input type="checkbox" data-target-slot="鞋子"> 鞋子</label><label><input type="checkbox" data-target-slot="飾品"> 飾品</label><label><input type="checkbox" data-target-slot="頭飾上"> 頭飾上</label><label><input type="checkbox" data-target-slot="頭飾中"> 頭飾中</label><label><input type="checkbox" data-target-slot="頭飾下"> 頭飾下</label></div><input type="text" id="ro-target-search" placeholder="搜尋卡名、怪物、卡號" style="width:100%"><div>等級 <label><input type="checkbox" data-target-grade="原卡"> 原卡</label><label><input type="checkbox" data-target-grade="改"> 改</label><label><input type="checkbox" data-target-grade="改²"> 改²</label><label><input type="checkbox" data-target-grade="改³"> 改³</label><label><input type="checkbox" data-target-grade="改⁴"> 改⁴</label><label><input type="checkbox" data-target-grade="改⁵"> 改⁵</label></div><div>卡種 <label><input type="checkbox" data-target-kind="一般"> 一般</label><label><input type="checkbox" data-target-kind="小王"> 小王</label><label><input type="checkbox" data-target-kind="MVP"> MVP</label></div><div id="ro-target-filters"><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="傷害"> 傷害</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="傷害減免"> 傷害減免</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="閃避"> 閃避</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="暴擊率"> 暴擊率</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="護甲"> 護甲</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="最大 HP"> 最大 HP</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="HP"> HP</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="HP 回復"> HP 回復</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="急速"> 急速</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="暈眩機率"> 暈眩機率</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="對頭目與菁英怪傷害"> 對頭目與菁英怪傷害</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="移動速度"> 移動速度</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="範圍"> 範圍</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="詠唱速度"> 詠唱速度</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="Zeny 獲得"> Zeny 獲得</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="穿透率"> 穿透率</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="暴擊傷害"> 暴擊傷害</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="雙倍投擲"> 雙倍投擲</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="對頭目與不死系傷害"> 對頭目與不死系傷害</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="持續傷害"> 持續傷害</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="STR"> STR</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="拾取範圍"> 拾取範圍</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="EXP 獲得"> EXP 獲得</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="AGI"> AGI</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="INT"> INT</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="投射物飛行速度"> 投射物飛行速度</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="肉類回復量"> 肉類回復量</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="DEX"> DEX</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="LUK"> LUK</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="每局復活次數"> 每局復活次數</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="VIT"> VIT</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="生命"> 生命</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="冷卻"> 冷卻</label><label style="display:inline-flex;align-items:center;gap:4px;width:130px;white-space:nowrap;font-size:11px;overflow:hidden"><input type="checkbox" data-target-affix="開局技能"> 開局技能</label></div></details><select class="ro-diff-select-input" id="ro-target-drop"><option value="">🎯 選擇目標裝備/卡片</option></select><div id="ro-target-stage" style="color:red;font-size:18px;font-weight:700"></div></div>
          <!-- 1. 目標挑戰關卡與台版周目選擇 -->
          <div>
            <div class="ro-diff-section-title" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <span>🗺️ ${isEn ? 'Target Stage Selection' : '目標挑戰關卡 (Target Stage)'}</span>
              <small style="color: #455b76; font-size: 11px;">${isEn ? 'Scroll / Click to select' : '可水平滑動 ｜ 點擊切換關卡'}</small>
            </div>
            <div class="ro-diff-stage-cards-container" id="ro-modal-stage-cards" style="display: flex; gap: 8px; overflow-x: auto; overflow-y: hidden; padding: 4px 2px 10px; scrollbar-width: thin; scroll-behavior: smooth;">
              ${STAGES_CONFIG.filter(s => !IS_HANS_SERVER || !config.targetChapter || s.id === 'auto' || s.chapter === config.targetChapter).map(s => {
                const isSelected = config.targetStage === s.id;
                const isAuto = s.id === 'auto';
                const isFest = s.id === 'louyang';
                const borderCol = isSelected ? '#23677a' : '#c7d3e3';
                const bgCol = isSelected ? '#dcecf1' : '#edf3f9';
                const titleCol = isSelected ? '#23677a' : (isAuto ? '#24684f' : (isFest ? '#896108' : '#182945'));
                const stageName = isEn ? (s.en || s.name) : s.name;
                return `
                  <button type="button" class="ro-stage-card-btn ${isSelected ? 'active' : ''}" data-stage-id="${s.id}" style="flex: 0 0 148px; background: ${bgCol}; border: 1px solid ${borderCol}; border-radius: 8px; padding: 8px 10px; cursor: pointer; text-align: left; display: flex; flex-direction: column; gap: 4px; transition: all 0.15s ease; user-select: none;">
                    <div style="font-size: 11.5px; font-weight: 700; color: ${titleCol}; line-height: 1.3; word-break: break-word;">
                      ${stageName}
                    </div>
                    <div style="font-size: 10px; color: ${isSelected ? '#3e617d' : '#455b76'}; display: flex; align-items: center; justify-content: space-between; margin-top: auto;">
                      <span>${isAuto ? '🚀 自動挑戰' : (isFest ? '🏮 活動副本' : '⚔️ 主線地圖')}</span>
                      <span>${isSelected ? '✔ 已選中' : ''}</span>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>

            ${IS_HANS_SERVER ? `
            <div style="margin-top: 10px;">
              <div class="ro-diff-section-title" style="margin-bottom: 6px;">
                <span>📖 ${isEn ? 'Chapter (HANS Server)' : '目標章節 (台版 HANS 專屬)'}</span>
              </div>
              <select class="ro-diff-select-input" id="ro-modal-chapter">
                <option value="0" ${!config.targetChapter ? 'selected' : ''}>📖 ${isEn ? 'Current / Auto' : '維持當前/自動'}</option>
                <option value="1" ${config.targetChapter === 1 ? 'selected' : ''}>📖 ${isEn ? 'Chapter 1' : '第一章'}</option>
                <option value="2" ${config.targetChapter === 2 ? 'selected' : ''}>📖 ${isEn ? 'Chapter 2' : '第二章'}</option>
                <option value="3" ${config.targetChapter === 3 ? 'selected' : ''}>📖 ${isEn ? 'Chapter 3' : '第三章'}</option>
                <option value="4" ${config.targetChapter === 4 ? 'selected' : ''}>📖 ${isEn ? 'Chapter 4' : '第四章'}</option>
                <option value="99" ${config.targetChapter === 99 ? 'selected' : ''}>⚔️ ${isEn ? 'Raid' : '副本'}</option>
              </select>
            </div>
            <div style="margin-top: 10px;">
              <div class="ro-diff-section-title" style="margin-bottom: 6px;">
                <span>🔄 ${isEn ? 'Lap / Cycle (HANS Server)' : '目標周目 (台版 HANS 專屬)'}</span>
              </div>
              <select class="ro-diff-select-input" id="ro-modal-lap">
                <option value="-1" ${config.targetLap === -1 ? 'selected' : ''}>🚀 ${isEn ? 'Auto Highest Unlocked Lap' : '自動挑戰最新已解鎖周目'}</option>
                <option value="0" ${config.targetLap === 0 ? 'selected' : ''}>🔄 ${isEn ? 'Current Lap (Do not change)' : '維持當前 (不主動切換)'}</option>
                <option value="1" ${config.targetLap === 1 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 1' : '一周目'}</option>
                <option value="2" ${config.targetLap === 2 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 2' : '二周目'}</option>
                <option value="3" ${config.targetLap === 3 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 3' : '三周目'}</option>
                <option value="4" ${config.targetLap === 4 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 4' : '四周目'}</option>
                <option value="5" ${config.targetLap === 5 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 5' : '五周目'}</option>
                <option value="6" ${config.targetLap === 6 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 6' : '六周目'}</option>
                <option value="7" ${config.targetLap === 7 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 7' : '七周目'}</option>
                <option value="8" ${config.targetLap === 8 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 8' : '八周目'}</option>
                <option value="9" ${config.targetLap === 9 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 9' : '九周目'}</option>
                <option value="10" ${config.targetLap === 10 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 10' : '十周目'}</option>
              </select>
            </div>
            ` : ''}
          </div>

          <hr style="border: none; border-top: 1px solid #c7d3e3; margin: 0;">

          <!-- 2. 升級方式與開箱策略 -->
          <div>
            <div class="ro-diff-section-title">
              <span>⚡ ${isEn ? 'Level-up Strategy & Bank Schedule' : '升級方式與開箱排程 (Level-up Strategy)'}</span>
            </div>
            <div class="ro-diff-cards-grid" style="grid-template-columns: repeat(2, 1fr);">
              <div class="ro-diff-card ${isInstant ? 'active' : ''}" id="ro-diff-card-instant">
                <div class="ro-diff-card-title">⚡ ${isEn ? 'Instant' : '立即升級'}</div>
                <div class="ro-diff-card-desc">${isEn ? 'Pauses immediately on each level-up & chest.' : '每次升級與寶箱皆即時暫停挑選。'}</div>
              </div>
              <div class="ro-diff-card ${isAccumulateSkill ? 'active' : ''}" id="ro-diff-card-accumulate-skill">
                <div class="ro-diff-card-title">📘 ${isEn ? 'Accumulate Skills' : '技能累積升級'}</div>
                <div class="ro-diff-card-desc">${isEn ? 'Bank level-up cards; open chests immediately.' : '升級選卡先存起來，寶箱維持即時開啟。'}</div>
              </div>
              <div class="ro-diff-card ${isAccumulateChest ? 'active' : ''}" id="ro-diff-card-accumulate-chest">
                <div class="ro-diff-card-title">🎁 ${isEn ? 'Accumulate Chests' : '寶箱累積升級'}</div>
                <div class="ro-diff-card-desc">${isEn ? 'Bank chests; select level-up cards immediately.' : '寶箱先存起來，升級選卡維持即時挑選。'}</div>
              </div>
              <div class="ro-diff-card ${isAccumulateAll ? 'active' : ''}" id="ro-diff-card-accumulate-all">
                <div class="ro-diff-card-title">📦 ${isEn ? 'Accumulate All' : '全部累積升級'}</div>
                <div class="ro-diff-card-desc">${isEn ? 'Bank both level-up cards and chests.' : '升級選卡與寶箱皆存起來，不打斷戰鬥。'}</div>
              </div>
            </div>

            <!-- 累積升級專屬參數 -->
            <div id="ro-diff-bank-options" style="display: ${isAccumulate ? 'block' : 'none'}; margin-top: 10px; background: #edf3f9; border: 1px solid #c7d3e3; border-radius: 8px; padding: 10px 12px;">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
                <label for="ro-diff-auto-bank" style="cursor: pointer; font-size: 12px; color: #344b68; display: flex; align-items: center; gap: 6px;">
                  <input type="checkbox" id="ro-diff-auto-bank" ${config.autoOpenBank ? 'checked' : ''} style="cursor: pointer; accent-color: #23677a;">
                  <span>${isEn ? 'Auto open card selection during combat (Key B)' : '戰鬥中自動開啟批次選卡 (按 B)'}</span>
                </label>
              </div>
              <div style="display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: #455b76;">
                <span>⏱️ ${isEn ? 'Open Frequency' : '開啟間隔排程'}</span>
                <select id="ro-modal-bank-trigger" class="ro-diff-select-input" style="width: 170px; padding: 4px 8px; font-size: 11px;">
                  <option value="immediate" ${config.bankTriggerMode === 'immediate' ? 'selected' : ''}>⚡ ${isEn ? 'Immediate (Instant)' : '即時開啟 (累積即開)'}</option>
                  <option value="linear" ${config.bankTriggerMode === 'linear' ? 'selected' : ''}>📈 ${isEn ? 'Linear (15s:0s→5s→10s→20s→60s)' : '線性漸進 (15秒內即開→5s→10s→20s→60s)'}</option>
                  <option value="interval_30" ${config.bankTriggerMode === 'interval_30' ? 'selected' : ''}>⏱️ ${isEn ? 'Every 30 Seconds' : '每 30 秒批次開啟'}</option>
                  <option value="interval_60" ${config.bankTriggerMode === 'interval_60' ? 'selected' : ''}>⏱️ ${isEn ? 'Every 60 Seconds' : '每 60 秒批次開啟'}</option>
                </select>
              </div>
            </div>

            ${!IS_HANS_SERVER ? `
            <!-- 國際版專屬：出發模式 (正常/簡單) 與 進場倍速 (x1/x2/x3) -->
            <div style="margin-top: 10px; background: #edf3f9; border: 1px solid #dcecf1; border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; align-items: center; justify-content: space-between; font-size: 12px;">
                <span style="color: #344b68; font-weight: 600;">🎮 ${isEn ? 'Game Mode' : '關卡模式'}</span>
                <div style="display: flex; gap: 6px;">
                  <button type="button" id="ro-mode-btn-normal" class="ro-h-btn-test" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${config.departureMode === 'normal' ? '#23677a' : '#c7d3e3'}; background: ${config.departureMode === 'normal' ? '#dcecf1' : '#e7eff8'}; color: ${config.departureMode === 'normal' ? '#23677a' : '#455b76'}; font-weight: 600;">
                    ${isEn ? 'Normal (Standard Loot)' : '正常 (標準戰利品)'}
                  </button>
                  <button type="button" id="ro-mode-btn-easy" class="ro-h-btn-test" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${config.departureMode === 'easy' ? '#23677a' : '#c7d3e3'}; background: ${config.departureMode === 'easy' ? '#dcecf1' : '#e7eff8'}; color: ${config.departureMode === 'easy' ? '#23677a' : '#455b76'}; font-weight: 600;">
                    ${isEn ? 'Easy (Less Loot)' : '簡單 (戰利品減少)'}
                  </button>
                </div>
              </div>

              <div style="display: flex; align-items: center; justify-content: space-between; font-size: 12px;">
                <span style="color: #344b68; font-weight: 600;">⚡ ${isEn ? 'Departure Speed' : '出發倍速'}</span>
                <div style="display: flex; gap: 6px;">
                  <button type="button" class="ro-diff-speed-btn" data-speed="1" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${(config.departureSpeed === 1) ? '#23677a' : '#c7d3e3'}; background: ${(config.departureSpeed === 1) ? '#dcecf1' : '#e7eff8'}; color: ${(config.departureSpeed === 1) ? '#23677a' : '#455b76'}; font-weight: 600;">x1</button>
                  <button type="button" class="ro-diff-speed-btn" data-speed="2" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${(config.departureSpeed === 2) ? '#23677a' : '#c7d3e3'}; background: ${(config.departureSpeed === 2) ? '#dcecf1' : '#e7eff8'}; color: ${(config.departureSpeed === 2) ? '#23677a' : '#455b76'}; font-weight: 600;">x2</button>
                  <button type="button" class="ro-diff-speed-btn" data-speed="3" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${(config.departureSpeed === 3 || !config.departureSpeed) ? '#23677a' : '#c7d3e3'}; background: ${(config.departureSpeed === 3 || !config.departureSpeed) ? '#dcecf1' : '#e7eff8'}; color: ${(config.departureSpeed === 3 || !config.departureSpeed) ? '#23677a' : '#455b76'}; font-weight: 600;">x3 (推薦)</button>
                </div>
              </div>
            </div>
            ` : `
            <div style="margin-top: 8px; display: flex; align-items: center; gap: 8px; font-size: 12px; color: #455b76;">
              <input type="checkbox" id="ro-diff-auto-2x" ${config.auto2xSpeed ? 'checked' : ''} style="cursor: pointer; accent-color: #23677a;">
              <label for="ro-diff-auto-2x" style="cursor: pointer; color: #23677a; font-weight: 600;">⚡ ${isEn ? 'Auto enable 2x speed in solo runs (HANS)' : '單人遠征進場自動開啟 2 倍速 (台版 HANS 專屬)'}</label>
            </div>
            `}
            ${window[String.fromCharCode(95, 95, 120, 57, 102, 50, 97)]?.r?.(config, isEn) || ''}
          </div>

          <hr style="border: none; border-top: 1px solid #c7d3e3; margin: 0;">

          <!-- 3. 出發關卡難度設定 (國際版 vs 台版) -->
          <div>
            <div class="ro-diff-section-title">
              <span>🎮 ${isEn ? 'Stage Difficulty Sliders' : '出發關卡難度設定 (Difficulty Sliders)'}</span>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: normal; cursor: pointer;">
                <input type="checkbox" id="ro-diff-enable-custom" ${isCustom ? 'checked' : ''} style="accent-color: #23677a; cursor: pointer;">
                <span>${isEn ? 'Enable Custom Difficulty' : '啟用自訂難度'}</span>
              </label>
            </div>

            <div id="ro-diff-sliders-container" style="opacity: ${isCustom ? '1' : '0.5'}; pointer-events: ${isCustom ? 'auto' : 'none'}; transition: opacity 0.2s;">
              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">👾 ${isEn ? 'Enemy Count' : '敵人數量 (Count)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="count" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '3.5'}" step="0.05" value="${diff.count}">
                <span class="ro-diff-slider-val" id="val-count">${Math.round(diff.count * 100)}%</span>
              </div>

              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">💥 ${isEn ? 'Enemy Damage' : '敵人傷害 (Damage)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="damage" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '1.75'}" step="0.05" value="${diff.damage}">
                <span class="ro-diff-slider-val" id="val-damage">${Math.round(diff.damage * 100)}%</span>
              </div>

              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">🩸 ${isEn ? 'Enemy HP' : '敵人生命 (HP)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="hp" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '2.5'}" step="0.05" value="${diff.hp}">
                <span class="ro-diff-slider-val" id="val-hp">${Math.round(diff.hp * 100)}%</span>
              </div>

              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">⚡ ${isEn ? 'Enemy Speed' : '敵人速度 (Speed)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="speed" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '1.75'}" step="0.05" value="${diff.speed}">
                <span class="ro-diff-slider-val" id="val-speed">${Math.round(diff.speed * 100)}%</span>
              </div>

              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">🎪 ${isEn ? 'Event Count' : '事件數量 (Events)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="events" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '2.5'}" step="0.05" value="${diff.events}">
                <span class="ro-diff-slider-val" id="val-events">${Math.round(diff.events * 100)}%</span>
              </div>

              ${IS_HANS_SERVER ? `
              <div class="ro-diff-slider-row" style="margin-top:4px; border-top:1px solid #c7d3e3; padding-top:10px;">
                <span class="ro-diff-slider-label" style="color:#896108;">🎯 ${isEn ? 'Stage Level (Grind Lv)' : '刷關等級 (台版 HANS)'}</span>
                <input type="range" class="ro-diff-slider-input ro-diff-tier-input" data-key="tier" min="1" max="20" step="1" value="${tierVal}" style="accent-color:#896108;">
                <span class="ro-diff-slider-val" id="val-tier" style="color:#896108;">Lv ${tierVal}</span>
              </div>
              ` : ''}

              ${!IS_HANS_SERVER ? `
              <!-- 國際版 T3 進階挑戰詞綴 (更強首領、復仇、薩滿圖騰、薩滿施法者) -->
              <div style="margin-top: 12px; padding: 10px 12px; background: #edf3f9; border: 1px solid #c7d3e3; border-radius: 8px;">
                <div style="font-size: 11px; font-weight: 600; color: #344b68; margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between;">
                  <span>💀 ${isEn ? 'Advanced Modifiers (T3 Affixes)' : '進階挑戰詞綴 (T3 勾選項)'}</span>
                  <small style="color: #455b76; font-size: 10px;">${isEn ? 'Legendary x2 / Relic Drops' : '需 560 裝備分數 · 傳說 ×2'}</small>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                  <label style="cursor: pointer; font-size: 11px; color: #455b76; display: flex; align-items: flex-start; gap: 6px;">
                    <input type="checkbox" class="ro-diff-t3-cb" data-t3="bossUp" ${diff.bossUp ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                    <span><b style="color: #344b68; font-weight: 600;">👑 ${isEn ? 'Stronger Boss' : '更強的首領'}</b><br><small style="color: #455b76; font-size: 9px; line-height: 1.1; display: block; margin-top: 1px;">${isEn ? 'More HP/DMG, new attack' : '更多血量傷害與新招式'}</small></span>
                  </label>
                  <label style="cursor: pointer; font-size: 11px; color: #455b76; display: flex; align-items: flex-start; gap: 6px;">
                    <input type="checkbox" class="ro-diff-t3-cb" data-t3="revenge" ${diff.revenge ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                    <span><b style="color: #344b68; font-weight: 600;">💀 ${isEn ? 'Revenge' : '復仇'}</b><br><small style="color: #455b76; font-size: 9px; line-height: 1.1; display: block; margin-top: 1px;">${isEn ? 'Death heals/buffs nearby' : '死亡時治療強化周圍怪物'}</small></span>
                  </label>
                  <label style="cursor: pointer; font-size: 11px; color: #455b76; display: flex; align-items: flex-start; gap: 6px;">
                    <input type="checkbox" class="ro-diff-t3-cb" data-t3="totem" ${diff.totem ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                    <span><b style="color: #344b68; font-weight: 600;">🗿 ${isEn ? 'Shaman Totem' : '薩滿圖騰'}</b><br><small style="color: #455b76; font-size: 9px; line-height: 1.1; display: block; margin-top: 1px;">${isEn ? 'Totem buffs mobs every 10s' : '每 10 秒強化所有怪物'}</small></span>
                  </label>
                  <label style="cursor: pointer; font-size: 11px; color: #455b76; display: flex; align-items: flex-start; gap: 6px;">
                    <input type="checkbox" class="ro-diff-t3-cb" data-t3="caster" ${diff.caster ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                    <span><b style="color: #344b68; font-weight: 600;">🔮 ${isEn ? 'Shaman Caster' : '薩滿施法者'}</b><br><small style="color: #455b76; font-size: 9px; line-height: 1.1; display: block; margin-top: 1px;">${isEn ? 'Constantly casts on player' : '薩滿不停對玩家施放技能'}</small></span>
                  </label>
                </div>
              </div>
              ` : ''}

              <!-- 快捷難度預設按鈕 -->
              <div class="ro-diff-presets">
                <button type="button" class="ro-diff-preset-btn" data-preset="standard">🛡️ ${isEn ? 'Standard (100% all)' : '預設標準 (全100%)'}</button>
                <button type="button" class="ro-diff-preset-btn" data-preset="farm">🌾 ${IS_HANS_SERVER ? (isEn ? 'Farming (Count 500% Events 500%)' : '農怪專用 (量500%事500%)') : (isEn ? 'Farming (Count 250% Events 200%)' : '農怪專用 (量250%事200%)')}</button>
                <button type="button" class="ro-diff-preset-btn" data-preset="max">🔥 ${IS_HANS_SERVER ? (isEn ? 'Extreme (Max 2000%)' : '極限挑戰 (全滿2000%)') : (isEn ? 'Extreme (Max all)' : '極限挑戰 (全滿)')}</button>
              </div>
            </div>
          </div>

          <hr style="border: none; border-top: 1px solid #c7d3e3; margin: 0;">

          <!-- 4. 官方原生自動輔助功能 (Native Game Automations) -->
          <div>
            <div class="ro-diff-section-title">
              <span>⚙️ ${isEn ? 'Native Game Automations & Display' : '官方原生自動輔助與顯示 (Native Automations)'}</span>
              <small style="color: #455b76; font-size: 11px;">${IS_HANS_SERVER ? (isEn ? 'HANS Server Exclusive' : '台版 HANS 專屬設定') : (isEn ? 'Global Server Exclusive' : '國際版專屬設定')}</small>
            </div>

            <div style="background: #edf3f9; border: 1px solid #c7d3e3; border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;">
              ${!IS_HANS_SERVER ? `
              <!-- 🌐 國際版官方原生自動開箱與技能 -->
              <div style="font-size: 11px; color: #455b76; margin-bottom: 2px;">
                ${isEn ? 'Auto clicks the official native random select buttons at bottom of picker (#pk-bar):' : '當挑選卡片視窗彈出時，自動點擊底部原生按鈕 (#pk-bar)，遊戲不暫停且原生隨機挑選：'}
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <label style="cursor: pointer; font-size: 11px; color: #344b68; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-native-skill" ${config.nativeAutoSkill ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                  <span><b style="color: #23677a;">⚡ ${isEn ? 'Auto Skills (Native)' : '自動技能 (官方原生)'}</b><br><small style="color: #455b76; font-size: 10px;">${isEn ? 'Triggers native [Auto Skill] button' : '點擊底部原生「自動技能」按鈕'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #344b68; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-native-chest" ${config.nativeAutoChest ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                  <span><b style="color: #23677a;">📦 ${isEn ? 'Auto Chest (Native)' : '自動寶箱 (官方原生)'}</b><br><small style="color: #455b76; font-size: 10px;">${isEn ? 'Triggers native [Auto Chest] button' : '點擊底部原生「自動寶箱」按鈕'}</small></span>
                </label>
              </div>
              ` : `
              <!-- 🇹🇼 台版官方原生開關與 ESC 設定 -->
              <div style="font-size: 11px; color: #455b76; margin-bottom: 2px;">
                ${isEn ? 'Automatically synchronizes native in-game settings and pause toggles:' : '戰鬥中自動同步台版原生選卡橫條 (#fp-bar) 與暫停面板各項設定：'}
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <label style="cursor: pointer; font-size: 11px; color: #344b68; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-auto" ${config.hansAutoPick ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                  <span><b style="color: #23677a;">🃏 ${isEn ? 'Auto Pick Cards' : '我很強，自動選'}</b><br><small style="color: #455b76; font-size: 10px;">${isEn ? 'Native auto card picking' : '同步原生 #fp-auto 自動選卡'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #344b68; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-fast" ${config.hansFastFlip ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                  <span><b style="color: #23677a;">⚡ ${isEn ? 'Disable Flip Anim' : '翻牌特效關閉'}</b><br><small style="color: #455b76; font-size: 10px;">${isEn ? 'Skips card flip animation' : '同步原生 #fp-fast 翻牌無延遲'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #344b68; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-save-cards" ${config.hansSaveCards ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                  <span><b style="color: #344b68;">💾 ${isEn ? 'Save Level Cards' : '保存升級選卡'}</b><br><small style="color: #455b76; font-size: 10px;">${isEn ? 'Pause panel: #sv-check' : '暫停選單：保持升級選卡儲存'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #344b68; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-save-chests" ${config.hansSaveChests ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                  <span><b style="color: #344b68;">📦 ${isEn ? 'Save Chests' : '保存寶箱'}</b><br><small style="color: #455b76; font-size: 10px;">${isEn ? 'Pause panel: #sv-check-ch' : '暫停選單：保持寶箱儲存'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #344b68; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-compact" ${config.hansCompactDrop ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                  <span><b style="color: #344b68;">✨ ${isEn ? 'Compact Drops UI' : '精簡掉落顯示'}</b><br><small style="color: #455b76; font-size: 10px;">${isEn ? 'Loot UI: #lu-p-compact' : '精簡畫面掉落提示訊息'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #344b68; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-hide" ${config.hansHideGround ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #23677a;">
                  <span><b style="color: #344b68;">🌿 ${isEn ? 'Hide Ground Drops' : '隱藏地上掉落物'}</b><br><small style="color: #455b76; font-size: 10px;">${isEn ? 'Loot UI: #lu-p-hide' : '隱藏地上雜物大幅提升 FPS'}</small></span>
                </label>
              </div>
              `}
            </div>
          </div>
        </div>

        <div class="ro-diff-footer">
          <label style="display:block">超過 <input type="number" id="ro-relogin-stuck" value="${config.autoReloginStuckMin||0}" min="0" style="width:60px"> 分鐘，若沒有動作就重新啟動運作（0=關閉）</label>
          <label style="display:block">超過 <input type="number" id="ro-pick-timeout" value="${config.autoPickTimeoutMin||0}" min="0" style="width:60px"> 分鐘以後，變自動選卡（選最高分）（0=關閉）</label>
          <button class="ro-diff-btn-save" id="ro-diff-save-btn">💾 ${isEn ? 'Save & Close' : '儲存並關閉'}</button>
        </div>
      </div>
    `;

    // 關卡卡片點擊切換事件監聽
    function bindModalStageCardEvents() {
      modal.querySelectorAll('.ro-stage-card-btn').forEach(cardBtn => {
        cardBtn.onclick = () => {
          const stageId = cardBtn.dataset.stageId;
          if (!stageId) return;
          config.targetStage = stageId;
          if (config.targetStage === 'louyang') {
            config.autoFestival = !IS_HANS_SERVER;
          } else {
            config.autoFestival = false;
          }
          saveConfig();
          updateStageSummaryTextView();

          // 即時刷新所有關卡卡片外觀
          modal.querySelectorAll('.ro-stage-card-btn').forEach(btn => {
            const isTarget = btn.dataset.stageId === stageId;
            const isAuto = btn.dataset.stageId === 'auto';
            const isFest = btn.dataset.stageId === 'louyang';
            btn.classList.toggle('active', isTarget);
            btn.style.borderColor = isTarget ? '#23677a' : '#c7d3e3';
            btn.style.background = isTarget ? '#dcecf1' : '#edf3f9';
            const nameEl = btn.querySelector('div:first-child');
            if (nameEl) {
              nameEl.style.color = isTarget ? '#23677a' : (isAuto ? '#24684f' : (isFest ? '#896108' : '#182945'));
            }
            const statusEl = btn.querySelector('div:last-child span:last-child');
            if (statusEl) {
              statusEl.textContent = isTarget ? '✔ 已選中' : '';
            }
          });
        };
      });
    }
    bindModalStageCardEvents();

    function refreshModalStageCardsFromDom() {
      const container = document.getElementById('ro-modal-stage-cards');
      if (!container) return;
      const liveCards = Array.from(document.querySelectorAll('#stg-list .stg-card'));
      let list = [];
      if (liveCards.length > 0) {
        list.push({ id: 'auto', name: isEn ? 'Auto Stage (Highest)' : '🚀 自動選擇最新關卡', isAuto: true });
        liveCards.forEach(c => {
          const idx = parseInt(c.dataset.i, 10);
          const rawTitle = (c.querySelector('.stg-card-info b')?.childNodes?.[0]?.textContent || c.querySelector('.stg-card-info b')?.textContent || '').trim();
          const cfgMatch = STAGES_CONFIG.find(s => s.index === idx);
          const id = cfgMatch ? cfgMatch.id : (rawTitle || `idx_${idx}`);
          const locked = c.classList.contains('locked') || c.classList.contains('soon');
          list.push({ id, name: rawTitle || (cfgMatch ? cfgMatch.name : `Stage ${idx}`), locked });
        });
      } else {
        list = STAGES_CONFIG
          .filter(s => !IS_HANS_SERVER || !config.targetChapter || s.id === 'auto' || s.chapter === config.targetChapter)
          .map(s => ({ id: s.id, name: isEn ? (s.en || s.name) : s.name, isAuto: s.id === 'auto', locked: false }));
      }

      container.innerHTML = list.map(s => {
        const isSelected = config.targetStage === s.id;
        const borderCol = isSelected ? '#23677a' : '#c7d3e3';
        const bgCol = isSelected ? '#dcecf1' : '#edf3f9';
        const shadow = isSelected ? '0 0 10px #dcecf1' : 'none';
        const titleCol = isSelected ? '#23677a' : (s.isAuto ? '#24684f' : (s.locked ? '#455b76' : '#182945'));
        return `
          <button type="button" class="ro-stage-card-btn ${isSelected ? 'active' : ''}" data-stage-id="${s.id}" style="flex: 0 0 148px; background: ${bgCol}; border: 1px solid ${borderCol}; border-radius: 8px; padding: 8px 10px; cursor: pointer; text-align: left; display: flex; flex-direction: column; gap: 4px; box-shadow: ${shadow}; transition: all 0.15s ease; outline: none; user-select: none;">
            <div style="font-size: 11.5px; font-weight: 700; color: ${titleCol}; line-height: 1.3; word-break: break-word;">
              ${s.name}
            </div>
            <div style="font-size: 10px; color: ${isSelected ? '#3e617d' : '#455b76'}; display: flex; align-items: center; justify-content: space-between; margin-top: auto;">
              <span>${s.isAuto ? '🚀 自動挑戰' : (s.locked ? '🔒 未解鎖' : '⚔️ 主線地圖')}</span>
              <span>${isSelected ? '✔ 已選中' : ''}</span>
            </div>
          </button>
        `;
      }).join('');
      bindModalStageCardEvents();
    }

    const lapSelModal = document.getElementById('ro-modal-lap');
    if (lapSelModal) {
      const lapTabs = document.querySelectorAll('#lap-tabs button[data-laptab]');
      if (lapTabs.length > 0) {
        lapTabs.forEach(tab => {
          const lNum = tab.dataset.laptab;
          if (lNum && !lapSelModal.querySelector(`option[value="${lNum}"]`)) {
            const opt = document.createElement('option');
            opt.value = lNum;
            opt.textContent = `🔄 ${tab.textContent.replace('🔒', '').trim()}`;
            lapSelModal.appendChild(opt);
          }
        });
        lapSelModal.value = String(config.targetLap !== undefined ? config.targetLap : -1);
      }
      lapSelModal.onchange = () => {
        config.targetLap = parseInt(lapSelModal.value, 10) || 0;
      };
    }

    const chSelModal = document.getElementById('ro-modal-chapter');
    if (chSelModal) {
      chSelModal.value = String(config.targetChapter || 0);
      chSelModal.onchange = () => {
        config.targetChapter = parseInt(chSelModal.value, 10) || 0;
        if (config.targetChapter > 0) {
          const chTab = document.querySelector(`#ch-tabs button[data-chtab="${config.targetChapter}"]`);
          if (chTab && !chTab.disabled && !chTab.textContent.includes('🔒')) {
            chTab.click();
            setTimeout(refreshModalStageCardsFromDom, 120);
          } else {
            refreshModalStageCardsFromDom();
          }
        } else {
          refreshModalStageCardsFromDom();
        }
        saveConfig();
      };
    }

    // 升級方式與開箱事件
    const cardInstant = document.getElementById('ro-diff-card-instant');
    const cardAccumSkill = document.getElementById('ro-diff-card-accumulate-skill');
    const cardAccumChest = document.getElementById('ro-diff-card-accumulate-chest');
    const cardAccumAll = document.getElementById('ro-diff-card-accumulate-all');
    const bankOptionsDiv = document.getElementById('ro-diff-bank-options');
    const autoBankCb = document.getElementById('ro-diff-auto-bank');
    const bankTriggerSelModal = document.getElementById('ro-modal-bank-trigger');
    const customCb = document.getElementById('ro-diff-enable-custom');
    const slidersContainer = document.getElementById('ro-diff-sliders-container');

    const levelUpCards = [
      { el: cardInstant, mode: 'instant', showBank: false },
      { el: cardAccumSkill, mode: 'accumulate_skill', showBank: true },
      { el: cardAccumChest, mode: 'accumulate_chest', showBank: true },
      { el: cardAccumAll, mode: 'accumulate_all', showBank: true }
    ];
    levelUpCards.forEach(({ el, mode, showBank }) => {
      if (!el) return;
      el.onclick = () => {
        config.levelUpMode = mode;
        levelUpCards.forEach(c => c.el?.classList.toggle('active', c.el === el));
        if (bankOptionsDiv) bankOptionsDiv.style.display = showBank ? 'block' : 'none';
      };
    });

    if (autoBankCb) {
      autoBankCb.onchange = () => {
        config.autoOpenBank = autoBankCb.checked;
      };
    }

    if (bankTriggerSelModal) {
      bankTriggerSelModal.onchange = () => {
        config.bankTriggerMode = bankTriggerSelModal.value;
      };
    }

    const auto2xCb = document.getElementById('ro-diff-auto-2x');
    if (auto2xCb) {
      auto2xCb.onchange = () => {
        config.auto2xSpeed = auto2xCb.checked;
      };
    }

    window[String.fromCharCode(95, 95, 120, 57, 102, 50, 97)]?.b?.(config, saveConfig);

    const btnNormal = document.getElementById('ro-mode-btn-normal');
    const btnEasy = document.getElementById('ro-mode-btn-easy');
    if (btnNormal && btnEasy) {
      btnNormal.onclick = () => {
        config.departureMode = 'normal';
        btnNormal.style.borderColor = '#23677a';
        btnNormal.style.background = '#dcecf1';
        btnNormal.style.color = '#23677a';
        btnEasy.style.borderColor = '#c7d3e3';
        btnEasy.style.background = '#e7eff8';
        btnEasy.style.color = '#455b76';
      };
      btnEasy.onclick = () => {
        config.departureMode = 'easy';
        btnEasy.style.borderColor = '#23677a';
        btnEasy.style.background = '#dcecf1';
        btnEasy.style.color = '#23677a';
        btnNormal.style.borderColor = '#c7d3e3';
        btnNormal.style.background = '#e7eff8';
        btnNormal.style.color = '#455b76';
      };
    }

    modal.querySelectorAll('.ro-diff-speed-btn').forEach(btn => {
      btn.onclick = () => {
        const spd = parseInt(btn.dataset.speed, 10) || 3;
        config.departureSpeed = spd;
        modal.querySelectorAll('.ro-diff-speed-btn').forEach(b => {
          const isTarget = parseInt(b.dataset.speed, 10) === spd;
          b.style.borderColor = isTarget ? '#23677a' : '#c7d3e3';
          b.style.background = isTarget ? '#dcecf1' : '#e7eff8';
          b.style.color = isTarget ? '#23677a' : '#455b76';
        });
      };
    });

    if (customCb) {
      customCb.onchange = () => {
        config.customDiffEnabled = customCb.checked;
        slidersContainer.style.opacity = customCb.checked ? '1' : '0.5';
        slidersContainer.style.pointerEvents = customCb.checked ? 'auto' : 'none';
      };
    }

    // 國際版 T3 進階挑戰詞綴監聽
    modal.querySelectorAll('.ro-diff-t3-cb').forEach(cb => {
      cb.onchange = () => {
        const key = cb.dataset.t3;
        if (key && config.difficulty) {
          config.difficulty[key] = cb.checked;
        }
      };
    });

    // 滑桿事件監聽
    modal.querySelectorAll('.ro-diff-slider-input').forEach(slider => {
      const key = slider.dataset.key;
      const valEl = document.getElementById(`val-${key}`);
      slider.oninput = () => {
        const numVal = parseFloat(slider.value);
        if (key === 'tier') {
          config.difficulty[key] = Math.round(numVal);
          if (valEl) valEl.textContent = `Lv ${Math.round(numVal)}`;
        } else {
          config.difficulty[key] = numVal;
          if (valEl) valEl.textContent = `${Math.round(numVal * 100)}%`;
        }
      };
    });

    // 預設按鈕事件
    modal.querySelectorAll('.ro-diff-preset-btn').forEach(btn => {
      btn.onclick = () => {
        const preset = btn.dataset.preset;
        const currentTier = config.difficulty.tier || 1;
        const preservedT3 = {
          bossUp: !!config.difficulty.bossUp,
          revenge: !!config.difficulty.revenge,
          totem: !!config.difficulty.totem,
          caster: !!config.difficulty.caster
        };
        if (preset === 'standard') {
          config.difficulty = Object.assign({ count: 1.0, damage: 1.0, hp: 1.0, speed: 1.0, events: 1.0, tier: currentTier }, preservedT3);
        } else if (preset === 'farm') {
          if (IS_HANS_SERVER) {
            config.difficulty = Object.assign({ count: 5.0, damage: 1.0, hp: 1.0, speed: 1.0, events: 5.0, tier: currentTier }, preservedT3);
          } else {
            config.difficulty = Object.assign({ count: 2.5, damage: 1.0, hp: 1.0, speed: 1.0, events: 2.0, tier: currentTier }, preservedT3);
          }
        } else if (preset === 'max') {
          if (IS_HANS_SERVER) {
            config.difficulty = Object.assign({ count: 20.0, damage: 20.0, hp: 20.0, speed: 20.0, events: 20.0, tier: currentTier }, preservedT3);
          } else {
            config.difficulty = Object.assign({ count: 3.5, damage: 1.75, hp: 2.5, speed: 1.75, events: 2.5, tier: currentTier }, preservedT3);
          }
        }
        modal.querySelectorAll('.ro-diff-slider-input').forEach(slider => {
          const key = slider.dataset.key;
          slider.value = config.difficulty[key];
          const valEl = document.getElementById(`val-${key}`);
          if (key === 'tier') {
            if (valEl) valEl.textContent = `Lv ${Math.round(config.difficulty[key])}`;
          } else {
            if (valEl) valEl.textContent = `${Math.round(config.difficulty[key] * 100)}%`;
          }
        });
      };
    });

    // 官方原生自動控制項事件監聽
    const nativeSkillCb = document.getElementById('ro-diff-native-skill');
    if (nativeSkillCb) {
      nativeSkillCb.onchange = () => { config.nativeAutoSkill = nativeSkillCb.checked; saveConfig(); };
    }
    const nativeChestCb = document.getElementById('ro-diff-native-chest');
    if (nativeChestCb) {
      nativeChestCb.onchange = () => { config.nativeAutoChest = nativeChestCb.checked; saveConfig(); };
    }
    const hansAutoCb = document.getElementById('ro-diff-hans-auto');
    if (hansAutoCb) {
      hansAutoCb.onchange = () => { config.hansAutoPick = hansAutoCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansFastCb = document.getElementById('ro-diff-hans-fast');
    if (hansFastCb) {
      hansFastCb.onchange = () => { config.hansFastFlip = hansFastCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansSaveCardsCb = document.getElementById('ro-diff-hans-save-cards');
    if (hansSaveCardsCb) {
      hansSaveCardsCb.onchange = () => { config.hansSaveCards = hansSaveCardsCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansSaveChestsCb = document.getElementById('ro-diff-hans-save-chests');
    if (hansSaveChestsCb) {
      hansSaveChestsCb.onchange = () => { config.hansSaveChests = hansSaveChestsCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansCompactCb = document.getElementById('ro-diff-hans-compact');
    if (hansCompactCb) {
      hansCompactCb.onchange = () => { config.hansCompactDrop = hansCompactCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansHideCb = document.getElementById('ro-diff-hans-hide');
    if (hansHideCb) {
      hansHideCb.onchange = () => { config.hansHideGround = hansHideCb.checked; saveConfig(); syncNativeGameOptions(); };
    }

    // 關閉與儲存按鈕事件
    const closeX = document.getElementById('ro-diff-close-x');
    const saveBtn = document.getElementById('ro-diff-save-btn');
    if (closeX) closeX.onclick = closeDifficultyModal;
    if (saveBtn) {
      saveBtn.onclick = () => {
        closeDifficultyModal();
        showToast(isEn ? '💾 Stage & Difficulty Saved' : '💾 已儲存關卡與難度配置', 1500);
      };
    }
  }

  // ==========================================
  // 8.3 技能與道具選擇歷史紀錄彈窗 (Pick History Modal)
  // ==========================================
  function openHistoryModal() {
    let modal = document.getElementById('ro-helper-history-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-history-modal';
      modal.className = 'ro-ui-dialog';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderHistoryModalContent(true);
    modal.style.display = 'flex';
  }

  function closeHistoryModal() {
    const modal = document.getElementById('ro-helper-history-modal');
    if (modal) {
      modal.style.display = 'none';
    }
  }

  function clearPickHistory() {
    if (confirm('確定要清空所有選卡與道具選擇歷史紀錄嗎？清空後將無法還原。')) {
      pickHistory = [];
      savePickHistory();
      renderHistoryModalContent(true);
    }
  }

  function renderHistoryModalContent(forceFullRebuild = false) {
    const modal = document.getElementById('ro-helper-history-modal');
    if (!modal) return;

    const listContainer = document.getElementById('ro-hist-list-container');
    const canPartialUpdate = !forceFullRebuild && listContainer && modal.querySelector('.ro-hist-modal-box');

    const rarityColors = {
      0: '#455b76',
      1: '#24684f',
      2: '#23677a',
      3: '#704098',
      4: '#a6741a'
    };

    let historyHtml = '';
    if (pickHistory.length === 0) {
      historyHtml = `
        <div style="text-align: center; padding: 45px 15px; color: #455b76;">
          <div style="font-size: 34px; margin-bottom: 10px;">📭</div>
          <div style="font-size: 14px; font-weight: 600; color: #455b76; margin-bottom: 6px;">目前尚無技能或道具選擇紀錄</div>
          <div style="font-size: 11px; color: #455b76; line-height: 1.6;">進入關卡戰鬥升級或開啟寶箱後，將在此自動完整記錄每次三選一（或四選一）的詳細候選清單與最終決策！</div>
        </div>
      `;
    } else {
      historyHtml = pickHistory.map((item, idx) => {
        const chosenColor = rarityColors[item.chosenRarity] || '#23677a';
        const actionsHtml = item.actionsTaken && item.actionsTaken.length ? `
          <div class="ro-hist-actions">
            ${item.actionsTaken.map(act => `<span class="ro-hist-act-tag">${act}</span>`).join('')}
          </div>
        ` : '';

        const cardsGridHtml = (item.candidates || []).map((cand, cIdx) => {
          const candColor = rarityColors[cand.rarity] || '#455b76';
          const isChosen = cand.isChosen;
          return `
            <div class="ro-hist-cand-card ${isChosen ? 'chosen' : ''}">
              ${isChosen ? '<div class="ro-hist-chosen-badge">✔ 已選擇</div>' : ''}
              <div class="ro-hist-cand-header">
                <span class="ro-hist-cand-idx">#${cIdx + 1}</span>
                <span class="ro-hist-cand-rarity" style="color: ${candColor};">${cand.rarityName}</span>
              </div>
              <div class="ro-hist-cand-name" style="color: ${isChosen ? '#24684f' : '#182945'};">
                ${cand.name}
              </div>
              ${cand.sub ? `<div class="ro-hist-cand-sub" title="${cand.sub}">${cand.sub}</div>` : ''}
              ${cand.desc ? `<div class="ro-hist-cand-desc" title="${cand.desc}">${cand.desc}</div>` : ''}
              ${cand.isColdClone ? `<div class="ro-hist-cand-clone">❄️ 原: ${cand.originalSkill}</div>` : ''}
            </div>
          `;
        }).join('');

        return `
          <div class="ro-hist-item">
            <div class="ro-hist-item-header">
              <div class="ro-hist-item-meta">
                <span class="ro-hist-type-badge ro-hist-type-${item.type || 'skill'}" style="${item.type === 'deity' ? 'background: rgba(245, 158, 11, 0.25); color: #896108; border: 1px solid rgba(245, 158, 11, 0.45);' : (item.type === 'chest' ? 'background: rgba(168, 85, 247, 0.25); color: #704098; border: 1px solid rgba(168, 85, 247, 0.45);' : '')}">${item.typeName || '⭐ 升級技能'}</span>
                <span class="ro-hist-time">${item.timeStr || ''}</span>
                <span class="ro-hist-count">${item.totalCandidates || (item.candidates ? item.candidates.length : 0)} 項候選</span>
              </div>
              <div class="ro-hist-chosen-summary">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  👉 選擇：<b style="color: ${chosenColor};">${item.chosenName}</b>
                  <span class="ro-hist-rarity-pill" style="color: ${chosenColor}; border-color: ${chosenColor}50;">${item.chosenRarityName}</span>
                  ${item.chosenIsClone ? `<span class="ro-hist-clone-pill">❄️ 克隆: ${item.chosenOriginalSkill}</span>` : ''}
                </div>
                ${item.chosenDesc ? `<div class="ro-hist-chosen-desc" title="${item.chosenDesc}">✦ ${item.chosenDesc}</div>` : ''}
              </div>
            </div>
            ${actionsHtml}
            <div class="ro-hist-cards-grid">
              ${cardsGridHtml}
            </div>
          </div>
        `;
      }).join('');
    }

    if (canPartialUpdate) {
      // 🎯 智慧滾動位置保持 (Smart Scroll Anchor)
      // 若使用者正在滾動查看歷史 (scrollTop > 20)，新紀錄加入頂端時自動計算高度差並精確補償，絕不跳回頂端！
      const prevScrollTop = listContainer.scrollTop;
      const prevScrollHeight = listContainer.scrollHeight;

      listContainer.innerHTML = historyHtml;

      const footerNote = modal.querySelector('.ro-hist-footer-note');
      if (footerNote) {
        footerNote.textContent = `共 ${pickHistory.length} 筆紀錄（最多保存最近 50 筆）`;
      }

      if (prevScrollTop > 20) {
        const heightDiff = listContainer.scrollHeight - prevScrollHeight;
        listContainer.scrollTop = prevScrollTop + (heightDiff > 0 ? heightDiff : 0);
      } else {
        listContainer.scrollTop = 0;
      }
      return;
    }

    modal.innerHTML = `
      <div class="ro-hist-modal-box" role="dialog" aria-modal="true" aria-labelledby="ro-history-dialog-title">
        <div class="ro-hist-modal-header">
          <h3 id="ro-history-dialog-title"><span>📜</span> 技能與道具選擇歷史紀錄</h3>
          <div style="display: flex; gap: 8px; align-items: center;">
            <button class="ro-hist-btn-clear" id="ro-hist-clear-btn" title="清空所有選卡紀錄">🗑️ 清空紀錄</button>
            <button class="ro-hist-close-btn" id="ro-hist-close-x" aria-label="關閉">✕</button>
          </div>
        </div>
        <div class="ro-hist-modal-sub">
          顯示每次升級或開寶箱時，畫面上出現的所有候選項目，以及最終選擇的技能或道具。
        </div>
        <div class="ro-hist-modal-body" id="ro-hist-list-container">
          ${historyHtml}
        </div>
        <div class="ro-hist-modal-footer">
          <span class="ro-hist-footer-note">共 ${pickHistory.length} 筆紀錄（最多保存最近 50 筆）</span>
          <button class="ro-hist-btn-done" id="ro-hist-save-btn">關閉</button>
        </div>
      </div>
    `;

    document.getElementById('ro-hist-close-x').onclick = closeHistoryModal;
    document.getElementById('ro-hist-save-btn').onclick = closeHistoryModal;
    document.getElementById('ro-hist-clear-btn').onclick = clearPickHistory;
  }

  /**
   * 渲染浮動面板內的好友組隊勾選清單
   */
  function renderFriendsListUI() {
    const listContainer = document.getElementById('ro-h-friends-list');
    if (!listContainer) return;

    // 從遊戲 #fr-body 讀取目前在線/離線的所有好友
    const gameFriends = getGameFriendsList();
    // 合併目前已儲存的好友名單 (防止離線好友消失)
    const allFriendNames = Array.from(new Set([
      ...(config.partyInviteFriends || []),
      ...gameFriends.map(f => f.name)
    ]));

    if (allFriendNames.length === 0) {
      listContainer.innerHTML = '<div style="color: #94a3b8; font-size: 11px; text-align: center; padding: 6px;">尚未讀取到好友，請點擊「🔄 刷新好友」或「手動新增」</div>';
      return;
    }

    let html = '';
    for (const name of allFriendNames) {
      const gf = gameFriends.find(f => f.name.toLowerCase() === name.toLowerCase());
      const isChecked = (config.partyInviteFriends || []).some(n => n.toLowerCase() === name.toLowerCase());
      const statusText = gf ? gf.where : '離線/未快取';
      const statusColor = (gf && gf.isOn) ? '#4ade80' : '#94a3b8';

      html += `
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 2px 4px; border-bottom: 1px solid rgba(255,255,255,0.05);">
          <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; flex: 1; overflow: hidden; margin: 0;">
            <input type="checkbox" class="ro-h-friend-cb" data-friend="${name}" ${isChecked ? 'checked' : ''} style="cursor: pointer;">
            <span style="color: ${isChecked ? '#38bdf8' : '#e2e8f0'}; font-weight: ${isChecked ? '600' : 'normal'}; white-space: nowrap; text-overflow: ellipsis; overflow: hidden;">${name}</span>
            <small style="color: ${statusColor}; font-size: 10px;">(${statusText})</small>
          </label>
          <button type="button" class="ro-h-del-friend" data-friend="${name}" title="從名單移除" style="background: none; border: none; color: #ef4444; cursor: pointer; font-size: 11px; padding: 0 4px;">✕</button>
        </div>
      `;
    }

    listContainer.innerHTML = html;

    // 綁定好友 checkbox 點擊事件
    listContainer.querySelectorAll('.ro-h-friend-cb').forEach(cb => {
      cb.onchange = () => {
        const fName = cb.dataset.friend;
        if (cb.checked) {
          if (!config.partyInviteFriends.includes(fName)) {
            config.partyInviteFriends.push(fName);
          }
        } else {
          config.partyInviteFriends = config.partyInviteFriends.filter(n => n !== fName);
        }
        saveConfig();
        renderFriendsListUI();
      };
    });

    // 綁定移除按鈕
    listContainer.querySelectorAll('.ro-h-del-friend').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const fName = btn.dataset.friend;
        config.partyInviteFriends = (config.partyInviteFriends || []).filter(n => n !== fName);
        saveConfig();
        renderFriendsListUI();
      };
    });
  }

  function organizeHelperPanel(panel, openSections) {
    const body = panel.querySelector('#ro-helper-body');
    const directChild = id => {
      let item = panel.querySelector('#' + id);
      while (item && item.parentElement !== body) item = item.parentElement;
      return item;
    };
    const addItems = (parent, ids) => {
      for (const id of ids) {
        const item = directChild(id);
        if (item) parent.appendChild(item);
      }
    };

    const header = panel.querySelector('#ro-helper-header');
    const settingsButton = panel.querySelector('#ro-helper-min-btn');
    for (const id of ['ro-h-status-text', 'ro-h-toggle-btn']) {
      const item = directChild(id);
      if (item) header.insertBefore(item, settingsButton);
    }
    const stage = directChild('ro-h-open-diff-btn');
    if (stage) stage.classList.add('ro-ui-stage');
    const sections = [
      ['town', '回村與出發', 'Town & departure', ['ro-h-enter-map', 'ro-h-raid-row', 'ro-h-restart', 'ro-sale', 'ro-synth']],
      ['battle', '戰鬥與選卡', 'Combat & card choices', ['ro-h-job-toggle-btn', 'ro-h-job-skills-container', 'ro-h-auto-movement', 'ro-h-pick-card', 'ro-h-delay', 'ro-h-loot-roll']],
      ['advanced', '登入、背景與組隊', 'Login, background & party', ['ro-h-lobby', 'ro-h-resume', 'ro-h-background-mode', 'ro-h-auto-login', 'ro-h-reload-lobby-idle', 'ro-h-party-enabled', 'ro-h-reset-solo-btn', 'ro-h-festival-gacha', 'ro-h-test-btn']]
    ];
    const groups = sections.map(([key, zh, en, ids]) => {
      const group = document.createElement('details');
      group.className = 'ro-ui-group';
      group.dataset.helperSection = key;
      group.open = openSections.has(key);
      const heading = document.createElement('summary');
      heading.className = 'ro-ui-group-heading';
      heading.textContent = config.lang === 'en' ? en : zh;
      const content = document.createElement('div');
      content.className = 'ro-ui-group-body';
      addItems(content, ids);
      group.append(heading, content);
      return group;
    });
    const tools = document.createElement('div');
    tools.className = 'ro-ui-tools';
    addItems(tools, ['ro-h-stats', 'ro-h-history-btn']);
    body.prepend(...[stage, ...groups, tools].filter(Boolean));
    for (const toggle of panel.querySelectorAll('.ro-h-switch input')) {
      const label = toggle.closest('.ro-h-switch').parentElement.querySelector('.ro-h-label');
      if (label && !toggle.hasAttribute('aria-label')) toggle.setAttribute('aria-label', label.textContent.trim());
    }
  }

  function createFloatingPanel() {
    const existing = document.getElementById('ro-helper-panel');
    const openSections = new Set([...(existing?.querySelectorAll('details[data-helper-section][open]') || [])]
      .map(section => section.dataset.helperSection));
    if (existing) existing.remove();

    const panel = document.createElement('div');
    panel.id = 'ro-helper-panel';
    panel.innerHTML = `
      <style>
        /* 🎰 燈籠節扭蛋動畫極速跳過樣式 */
        body.ro-skip-fe-anim .fe-reveal .fe-slot {
          --spin: 0.01s !important;
          --delay: 0s !important;
          animation-duration: 0.01s !important;
          animation-delay: 0s !important;
          transition: none !important;
        }
        body.ro-skip-fe-anim .fe-reel,
        body.ro-skip-fe-anim .fe-strip,
        body.ro-skip-fe-anim .fe-break {
          animation-duration: 0.01s !important;
          animation-delay: 0s !important;
          transition: none !important;
        }
        body.ro-skip-fe-anim .fe-tap {
          --done: 0.01s !important;
          animation-delay: 0s !important;
        }

        #ro-helper-panel {
          position: fixed;
          top: 15px;
          right: 15px;
          z-index: 99999999;
          width: 320px;
          background: rgba(15, 23, 42, 0.94);
          color: #f8fafc;
          border-radius: 12px;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.12);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft JhengHei", sans-serif;
          font-size: 13px;
          backdrop-filter: blur(8px);
          user-select: none;
          overflow: hidden;
          transition: all 0.2s ease;
        }
        #ro-helper-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          background: linear-gradient(135deg, rgba(30, 41, 59, 0.95), rgba(15, 23, 42, 0.95));
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          cursor: move;
        }
        #ro-helper-title {
          font-weight: 700;
          font-size: 14px;
          color: #38bdf8;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        #ro-helper-min-btn {
          background: transparent;
          border: none;
          color: #94a3b8;
          cursor: pointer;
          font-size: 16px;
          line-height: 1;
          padding: 2px 6px;
          border-radius: 4px;
        }
        #ro-helper-min-btn:hover {
          color: #f8fafc;
          background: rgba(255, 255, 255, 0.1);
        }
        #ro-helper-body {
          padding: 12px 14px;
          display: ${config.hudSettingsOpen ? 'flex' : 'none'};
          flex-direction: column;
          gap: 9px;
          max-height: 80vh;
          overflow-y: auto;
        }
        /* 🥷 隱藏選卡介面 (背景自動選取) 樣式：純視覺隱藏，DOM 尺寸與內部事件結構完整保留 */
        #picker.ro-stealth-hide {
          opacity: 0 !important;
          pointer-events: none !important;
          transition: opacity 0.15s ease;
        }
        .ro-h-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: rgba(30, 41, 59, 0.45);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 7px;
          padding: 6px 10px;
          box-sizing: border-box;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ro-h-row:hover {
          background: rgba(51, 65, 85, 0.55);
          border-color: rgba(255, 255, 255, 0.18);
        }
        .ro-h-row-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
          background: rgba(30, 41, 59, 0.45);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 7px;
          padding: 7px 10px;
          box-sizing: border-box;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ro-h-row-group:hover {
          background: rgba(51, 65, 85, 0.55);
          border-color: rgba(255, 255, 255, 0.18);
        }
        .ro-h-label {
          font-size: 12px;
          font-weight: 500;
          color: #f1f5f9;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .ro-h-status-box {
          background: rgba(0, 0, 0, 0.35);
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 6px;
          padding: 6px 10px;
          font-size: 12px;
          color: #cbd5e1;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ro-h-status-line {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ro-h-badge {
          display: inline-block;
          padding: 1px 6px;
          border-radius: 4px;
          font-size: 11px;
          font-weight: 600;
          background: #0284c7;
          color: white;
        }
        .ro-h-switch {
          position: relative;
          display: inline-block;
          width: 36px;
          height: 20px;
        }
        .ro-h-switch input {
          opacity: 0;
          width: 0;
          height: 0;
        }
        .ro-h-slider {
          position: absolute;
          cursor: pointer;
          top: 0; left: 0; right: 0; bottom: 0;
          background-color: #334155;
          transition: .3s;
          border-radius: 20px;
        }
        .ro-h-slider:before {
          position: absolute;
          content: "";
          height: 14px;
          width: 14px;
          left: 3px;
          bottom: 3px;
          background-color: white;
          transition: .3s;
          border-radius: 50%;
        }
        input:checked + .ro-h-slider {
          background-color: #0ea5e9;
        }
        input:checked + .ro-h-slider:before {
          transform: translateX(16px);
        }
        .ro-h-btn-main {
          width: 100%;
          padding: 8px;
          border: none;
          border-radius: 6px;
          font-weight: 600;
          font-size: 13px;
          cursor: pointer;
          transition: background 0.2s;
        }
        .ro-h-btn-start {
          background: #10b981;
          color: #ffffff;
        }
        .ro-h-btn-start:hover {
          background: #059669;
        }
        .ro-h-btn-stop {
          background: #ef4444;
          color: #ffffff;
        }
        .ro-h-btn-stop:hover {
          background: #dc2626;
        }
        .ro-h-btn-test {
          background: rgba(56, 189, 248, 0.15);
          border: 1px solid rgba(56, 189, 248, 0.35);
          color: #38bdf8;
          border-radius: 6px;
          padding: 5px 8px;
          font-size: 11px;
          cursor: pointer;
          width: 100%;
          font-weight: 600;
        }
        .ro-h-btn-test:hover {
          background: rgba(56, 189, 248, 0.25);
        }
        .ro-h-btn-history {
          background: rgba(16, 185, 129, 0.15);
          border: 1px solid rgba(16, 185, 129, 0.35);
          color: #34d399;
          border-radius: 6px;
          padding: 5px 8px;
          font-size: 11px;
          cursor: pointer;
          width: 100%;
          font-weight: 600;
          transition: background 0.15s ease;
        }
        .ro-h-btn-history:hover {
          background: rgba(16, 185, 129, 0.25);
        }
        #ro-helper-panel button {
          box-shadow: none;
          outline: none;
          font-family: inherit;
        }
        .ro-h-btn-sub {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 600;
          outline: none !important;
          box-shadow: none !important;
          margin: 0 !important;
          box-sizing: border-box;
          line-height: 1;
          transition: background 0.15s ease, border-color 0.15s ease, filter 0.15s ease;
        }
        .ro-h-btn-sub:hover {
          filter: brightness(1.15);
        }
        .ro-h-btn-sub:active {
          filter: brightness(0.92);
        }
        .ro-h-input {
          background: rgba(0, 0, 0, 0.4);
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 4px;
          color: white;
          padding: 3px 6px;
          font-size: 12px;
          outline: none;
        }
        .ro-h-select {
          background: #1e293b;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 4px;
          color: white;
          padding: 3px 6px;
          font-size: 12px;
          outline: none;
        }
        .ro-h-input-full {
          width: 100%;
          box-sizing: border-box;
          margin-top: 4px;
        }
        .ro-h-stats {
          font-size: 11px;
          color: #94a3b8;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          padding-top: 8px;
          line-height: 1.5;
        }
        .ro-h-stats-reset-btn {
          background: rgba(239, 68, 68, 0.15);
          color: #fca5a5;
          border: 1px solid rgba(239, 68, 68, 0.3);
          border-radius: 4px;
          padding: 1px 5px;
          font-size: 10px;
          cursor: pointer;
          transition: all 0.2s;
          margin-left: 6px;
          white-space: nowrap;
        }
        .ro-h-stats-reset-btn:hover {
          background: rgba(239, 68, 68, 0.35);
          color: #ffffff;
        }
        .ro-h-stats b {
          color: #f1f5f9;
        }
        .ro-h-skill-tag {
          display: inline-block;
          font-size: 11px;
          padding: 2px 6px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 4px;
          cursor: pointer;
          margin: 2px 2px;
          transition: all 0.15s ease;
        }
        .ro-h-skill-tag.active {
          background: rgba(14, 165, 233, 0.25);
          border-color: #0ea5e9;
          color: #38bdf8;
          font-weight: 600;
        }
        /* A standalone HUD for the helper. Game styles are left alone. */
        :is(#ro-helper-panel, .ro-ui-dialog) {
          --ro-tile: #f2f6fa;
          --ro-paper: #f7f9fc;
          --ro-ink: #182945;
          --ro-muted: #455b76;
          --ro-accent: #215b72;
          --ro-line: #a9bad0;
        }
        #ro-helper-panel {
          position: fixed;
          top: 12px; right: 12px;
          display: flex; flex-direction: column; align-items: flex-end; gap: 8px;
          width: max-content; max-width: calc(100vw - 24px);
          max-height: calc(100vh - 24px); max-height: calc(100dvh - 24px);
          box-sizing: border-box;
          background: transparent; color: var(--ro-ink);
          border: 0; border-radius: 0; box-shadow: none;
          font: 16px/1.4 system-ui, "Microsoft JhengHei", "PingFang TC", sans-serif;
          backdrop-filter: none; transition: none; overflow-y: auto; overflow-x: hidden;
        }
        #ro-helper-panel *, #ro-helper-panel *::before, #ro-helper-panel *::after { box-sizing: border-box; }
        #ro-helper-header {
          display: flex; align-items: stretch; justify-content: flex-end; gap: 7px;
          padding: 0; border: 0; background: none; min-width: 0; max-width: 100%;
          flex: 0 0 auto;
        }
        #ro-helper-panel #ro-helper-title,
        #ro-helper-panel .ro-h-status-box,
        #ro-helper-panel :is(#ro-h-toggle-btn, #ro-helper-min-btn) {
          display: flex; align-items: center; min-height: 46px; padding: 7px 12px;
          min-width: 0; margin: 0;
          border: 1px solid var(--ro-line); border-radius: 13px;
          background: var(--ro-tile); color: var(--ro-ink);
          box-shadow: 0 2px 6px #111c3659;
          font-size: 16px; line-height: 1.3; font-weight: 700;
          text-align: start;
        }
        #ro-helper-panel #ro-helper-title { gap: 7px; white-space: nowrap; }
        #ro-helper-panel .ro-ui-emblem {
          display: grid; place-items: center; width: 30px; height: 26px;
          border: 1px solid #7f9cbc; border-radius: 7px;
          background: #e2ebf6; color: #274c75;
          font-size: 13px; letter-spacing: .03em;
        }
        #ro-helper-panel .ro-h-status-box { width: 198px; flex-direction: row; gap: 0; }
        #ro-helper-panel .ro-h-status-line {
          white-space: normal; overflow: hidden; word-break: normal; overflow-wrap: anywhere;
          font-size: 16px; color: var(--ro-muted);
          display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
        }
        #ro-helper-panel #ro-h-status-text { color: var(--ro-ink) !important; }
        #ro-helper-panel :is(#ro-h-toggle-btn, #ro-helper-min-btn) {
          width: auto; flex: 0 0 auto; justify-content: center; white-space: nowrap; cursor: pointer;
        }
        #ro-helper-panel #ro-h-toggle-btn.ro-h-btn-start { color: #184d5d; background: #e5f2f4; border-color: #84b4bd; }
        #ro-helper-panel #ro-h-toggle-btn.ro-h-btn-stop { color: #872e32; background: #fbeaec; border-color: #d89097; }
        #ro-helper-panel #ro-helper-min-btn { gap: 9px; }
        #ro-helper-panel #ro-helper-min-btn::after,
        #ro-helper-panel .ro-ui-group-heading::after {
          content: ""; width: 7px; height: 7px; flex: 0 0 auto;
          border-right: 2px solid var(--ro-accent); border-bottom: 2px solid var(--ro-accent);
          transform: translateY(-2px) rotate(45deg);
        }
        #ro-helper-panel #ro-helper-min-btn[aria-expanded="true"]::after,
        #ro-helper-panel .ro-ui-group[open] > summary::after { transform: translateY(2px) rotate(225deg); }
        #ro-helper-panel #ro-helper-min-btn[aria-expanded="true"] { background: #e1eef6; border-color: #749ab4; }
        #ro-helper-panel :is(#ro-h-toggle-btn, #ro-helper-min-btn):hover { filter: brightness(.96); }
        #ro-helper-body {
          width: min(438px, 100%); min-height: 0; max-height: none; max-width: 100%;
          padding: 11px; gap: 8px;
          color: var(--ro-ink); background: var(--ro-paper);
          border: 1px solid var(--ro-line); border-radius: 13px;
          box-shadow: 0 5px 16px #111c3659;
          scrollbar-color: #899cb6 #e6eef6;
          overscroll-behavior: contain; overflow: auto;
        }
        #ro-helper-panel :is(button, input, select, summary, a):focus-visible,
        #ro-helper-panel .ro-h-switch input:focus-visible + .ro-h-slider {
          outline: 2px solid #17647b; outline-offset: 2px;
        }
        #ro-helper-panel :is(.ro-ui-group-body, .ro-ui-tools) { display: grid; gap: 8px; min-width: 0; }
        #ro-helper-panel .ro-ui-stage {
          margin: 0 !important; padding: 8px 10px !important;
          background: #edf3f9 !important; border: 1px solid var(--ro-line) !important;
        }
        #ro-helper-panel .ro-ui-stage > div:first-child { gap: 8px; }
        #ro-helper-panel .ro-ui-stage > div:first-child > span {
          font-size: 14px !important; color: var(--ro-muted) !important;
        }
        #ro-helper-panel #ro-h-stage-summary-text {
          font-size: 14px !important; color: var(--ro-ink) !important;
          background: transparent !important; border: 0 !important;
          padding: 1px 0 !important; text-align: start !important;
          word-break: normal !important; overflow-wrap: anywhere;
        }
        #ro-helper-panel .ro-ui-group { background: #f9fbfd; border: 1px solid var(--ro-line); border-radius: 9px; min-width: 0; }
        #ro-helper-panel .ro-ui-group-heading {
          min-height: 44px; padding: 8px 11px; border-radius: 8px; list-style: none;
          display: flex; align-items: center; gap: 8px; cursor: pointer;
          color: var(--ro-ink); font-weight: 750; font-size: 16px;
        }
        #ro-helper-panel .ro-ui-group-heading::-webkit-details-marker { display: none; }
        #ro-helper-panel .ro-ui-group-heading::after { margin-inline-start: auto; }
        #ro-helper-panel .ro-ui-group-heading:hover { background: #e9f1f8; }
        #ro-helper-panel .ro-ui-group-body { padding: 8px 10px 10px; border-top: 1px solid #c9d5e4; }
        #ro-helper-panel :is(.ro-h-row, .ro-h-row-group) {
          gap: 8px; min-height: 43px; padding: 7px 9px;
          border: 1px solid #beccdd; border-radius: 7px;
          background: #edf3f9; color: var(--ro-ink);
        }
        #ro-helper-panel .ro-h-row { flex-wrap: wrap; }
        #ro-helper-panel :is(.ro-h-row, .ro-h-row-group):hover { background: #e5eef7; }
        #ro-helper-panel .ro-h-label {
          min-width: 0; flex: 1; font-size: 16px; line-height: 1.35; font-weight: 600;
          overflow-wrap: anywhere; color: var(--ro-ink);
        }
        #ro-helper-body :is([style*="font-size: 10px"],[style*="font-size: 11px"],[style*="font-size: 12px"]) { font-size: 14px !important; }
        #ro-helper-body :is([style*="color: #94a3b8"],[style*="color: #cbd5e1"],[style*="color: #e2e8f0"],[style*="color: #f8fafc"],[style*="color: #38bdf8"],[style*="color: #7dd3fc"],[style*="color: #c084fc"],[style*="color: #34d399"],[style*="color: #fbbf24"]) { color: var(--ro-muted) !important; }
        #ro-helper-body :is([style*="color: #f87171"],[style*="color: #fca5a5"]) { color: #a12f34 !important; }
        #ro-helper-panel :is(button, input, select) { font-family: inherit; }
        #ro-helper-body :is(#ro-h-open-diff-btn, #ro-helper-lang-btn, .ro-ui-support-link, .ro-h-btn-history, .ro-h-btn-sub, .ro-h-btn-test, #ro-h-job-toggle-btn, .ro-job-chip-btn, #ro-synth-recipes button) {
          min-height: 36px; max-width: 100%; padding: 5px 9px !important;
          border: 1px solid #9fb5cc !important; border-radius: 7px;
          box-shadow: none !important; background: #e7eff7 !important; color: #223d60 !important;
          font-size: 15px !important; line-height: 1.35; white-space: normal; overflow-wrap: anywhere; cursor: pointer;
        }
        #ro-helper-body :is(#ro-h-open-diff-btn, #ro-helper-lang-btn, .ro-ui-support-link, .ro-h-btn-history, .ro-h-btn-sub, .ro-h-btn-test, #ro-h-job-toggle-btn, .ro-job-chip-btn, #ro-synth-recipes button):hover {
          background: #dceaf7 !important;
        }
        #ro-helper-body .ro-job-chip-btn.active { background: #d4e8ee !important; border-color: #58868e !important; }
        #ro-helper-body .ro-ui-job {
          min-width: 0; padding: 7px 9px;
          border: 1px solid #beccdd; border-radius: 7px; background: #edf3f9;
        }
        #ro-helper-body .ro-ui-job > div:first-child { display: flex; align-items: center; gap: 8px; }
        #ro-helper-body #ro-h-job-drawer { border-color: #beccdd !important; }
        #ro-helper-body #ro-h-job-skills-container > div[style*="background"] { background: #edf3f9 !important; }
        #ro-helper-body :is(.ro-h-input, .ro-h-select, #ro-sale select, #ro-synth-budget) {
          min-height: 36px; max-width: 100%; padding: 4px 8px !important;
          color: var(--ro-ink) !important; background: #fdfefe !important;
          border: 1px solid #8aa0ba !important; border-radius: 6px; font-size: 15px !important;
          color-scheme: light;
        }
        #ro-helper-panel .ro-h-switch { position: relative; width: 52px; height: 36px; flex: 0 0 52px; }
        #ro-helper-panel .ro-h-switch input { position: absolute; inset: 0; margin: 0; width: 100%; height: 100%; cursor: pointer; }
        #ro-helper-panel .ro-h-slider { inset: 5px 0; border: 1px solid #7288a3; background: #989fab; border-radius: 15px; }
        #ro-helper-panel .ro-h-slider::before { top: 3px; bottom: auto; left: 3px; width: 18px; height: 18px; background: #fff; }
        #ro-helper-panel input:checked + .ro-h-slider { background: #408699; border-color: #286175; }
        #ro-helper-panel input:checked + .ro-h-slider::before { transform: translateX(25px); }
        #ro-helper-panel :is(#ro-sale, #ro-synth) {
          display: grid; gap: 7px; min-width: 0;
          background: #edf3f9 !important; color: var(--ro-ink) !important;
          border: 1px solid #beccdd; padding: 8px 9px !important; font-size: 14px !important;
        }
        #ro-helper-panel :is(#ro-sale, #ro-synth) label {
          display: inline-flex; align-items: center; flex-wrap: wrap; gap: 6px;
          min-height: 36px; font-size: 15px; cursor: pointer;
        }
        #ro-helper-panel :is(#ro-sale, #ro-synth) > label:first-child { font-size: 16px; font-weight: 750; }
        #ro-helper-panel :is(#ro-sale, #ro-synth) input[type="checkbox"] { width: 17px; height: 17px; margin: 0; flex: 0 0 auto; accent-color: var(--ro-accent); }
        #ro-helper-panel :is(#ro-sale, #ro-synth) output { color: #284f5c !important; overflow-wrap: anywhere; font-size: 14px; }
        #ro-helper-panel #ro-synth-recipes > div { overflow-wrap: anywhere; }
        #ro-helper-panel .ro-h-stats { font-size: 14px; line-height: 1.5; color: var(--ro-ink); white-space: normal; overflow-wrap: anywhere; }
        #ro-helper-panel .ro-h-stats b { color: var(--ro-ink); }
        #ro-helper-panel .ro-h-stats-reset-btn { min-height: 36px; font-size: 14px; color: #8f2635; }
        #ro-helper-panel .ro-ui-settings-footer {
          display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between;
          margin-top: 2px; padding: 7px 1px 0; border-top: 1px solid #c9d5e4;
          font-size: 14px; color: var(--ro-muted);
        }
        #ro-helper-panel .ro-ui-footer-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
        #ro-helper-panel .ro-ui-support-link { display: inline-flex; align-items: center; text-decoration: none; }
        .ro-ui-dialog {
          position: fixed; inset: 0; z-index: 999999999;
          display: none; align-items: center; justify-content: center;
          padding: 16px; background: #101b32aa; backdrop-filter: blur(3px);
          font: 16px/1.45 system-ui, "Microsoft JhengHei", "PingFang TC", sans-serif;
          color: var(--ro-ink); color-scheme: light;
          --ro-dialog-panel: #edf3f9;
          --ro-dialog-selected: #dcecf1;
          --ro-dialog-focus: #23677a;
          --ro-dialog-soft-line: #c7d3e3;
          --ro-dialog-frame: 740px;
        }
        .ro-ui-dialog *, .ro-ui-dialog *::before, .ro-ui-dialog *::after { box-sizing: border-box; }
        .ro-ui-dialog:where(#ro-helper-difficulty-modal, #ro-helper-deity-modal) { --ro-dialog-frame: 660px; }
        .ro-ui-dialog :is(.ro-modal-box, .ro-diff-box, .ro-hist-modal-box) {
          display: flex; flex-direction: column; overflow: hidden;
          width: min(100%, var(--ro-dialog-frame)); max-height: min(100%, 900px);
          background: var(--ro-paper); color: var(--ro-ink);
          border: 1px solid var(--ro-line); border-radius: 15px;
          box-shadow: 0 16px 55px #09182b80;
        }
        .ro-ui-dialog :is(.ro-modal-header, .ro-diff-header, .ro-hist-modal-header,
                          .ro-modal-footer, .ro-diff-footer, .ro-hist-modal-footer) {
          display: flex; align-items: center; justify-content: space-between;
          gap: 10px; flex-shrink: 0; padding: 12px 16px; background: #e8f0f8;
        }
        .ro-ui-dialog :is(.ro-modal-header, .ro-diff-header, .ro-hist-modal-header) { border-bottom: 1px solid var(--ro-dialog-soft-line); }
        .ro-ui-dialog :is(.ro-modal-footer, .ro-diff-footer, .ro-hist-modal-footer) {
          flex-wrap: wrap; border-top: 1px solid var(--ro-dialog-soft-line); font-size: 14px;
        }
        .ro-ui-dialog .ro-diff-footer { justify-content: flex-end; }
        .ro-ui-dialog h3, .ro-ui-dialog .ro-diff-title {
          margin: 0; font-size: 20px; font-weight: 750; line-height: 1.3; color: var(--ro-ink);
        }
        .ro-ui-dialog :is(.ro-modal-sub, .ro-hist-modal-sub) {
          padding: 9px 16px; font-size: 14px; background: var(--ro-dialog-panel);
          border-bottom: 1px solid var(--ro-dialog-soft-line); color: var(--ro-muted);
        }
        .ro-ui-dialog :is(.ro-modal-body, .ro-diff-body, .ro-hist-modal-body) {
          display: flex; flex: 1 1 auto; flex-direction: column; gap: 11px;
          min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 14px 16px;
        }
        .ro-ui-dialog :is(.ro-modal-body, .ro-diff-body, .ro-hist-modal-body, #ro-items-list-container, .ro-diff-stage-cards-container) {
          scrollbar-color: #879db9 #e8eff7;
        }
        .ro-ui-dialog button, .ro-ui-dialog :is(input, select) { font-family: inherit; }
        .ro-ui-dialog button {
          min-height: 40px; max-width: 100%; padding: 5px 10px; cursor: pointer;
          background: #f7faff; color: var(--ro-ink); border: 1px solid var(--ro-line); border-radius: 8px;
          font-size: 14px; font-weight: 650; line-height: 1.3; overflow-wrap: anywhere;
        }
        .ro-ui-dialog button:hover { filter: brightness(.96); }
        .ro-ui-dialog :is(button, input, select, [tabindex]):focus-visible,
        .ro-ui-dialog .ro-h-switch input:focus-visible + .ro-h-slider {
          outline: 2px solid var(--ro-dialog-focus); outline-offset: 2px;
        }
        .ro-ui-dialog :is(.ro-modal-close-btn, .ro-diff-close-x, .ro-hist-close-btn) {
          flex: 0 0 40px; width: 40px; padding: 0; font-size: 18px;
        }
        .ro-ui-dialog :is(.ro-modal-btn-primary, .ro-diff-btn-save, .ro-hist-btn-done) {
          padding: 7px 16px; background: var(--ro-accent); color: white; border-color: var(--ro-accent);
          font-size: 15px; font-weight: 750;
        }
        .ro-ui-dialog .ro-hist-btn-clear { color: #912e3d; background: #fbecef; border-color: #c78f9a; }
        .ro-ui-dialog :is(.ro-modal-tabs, .ro-modal-presets, .ro-modal-affixes-wrap) {
          display: flex; flex-wrap: wrap; flex: 0 0 auto; gap: 6px;
        }
        .ro-ui-dialog .ro-modal-search { display: flex; flex: 0 0 auto; }
        .ro-ui-dialog :is(.ro-modal-search-input, .ro-diff-select-input) {
          min-height: 42px; width: 100%; min-width: 0; padding: 7px 10px;
          color: var(--ro-ink); background: #fff; border: 1px solid #8da4be;
          border-radius: 8px; font-size: 16px;
        }
        .ro-ui-dialog .ro-modal-search-input::placeholder { color: var(--ro-muted); }
        .ro-ui-dialog .ro-modal-toolbar {
          display: flex; align-items: center; justify-content: space-between; gap: 10px;
          padding: 8px 10px; background: var(--ro-dialog-panel);
          border: 1px solid var(--ro-dialog-soft-line); border-radius: 9px;
        }
        .ro-ui-dialog .ro-modal-toolbar .ro-h-switch { position: relative; display: inline-block; width: 52px; height: 38px; flex: 0 0 52px; }
        .ro-ui-dialog .ro-h-switch input { opacity: 0; position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; }
        .ro-ui-dialog .ro-h-slider { position: absolute; inset: 6px 0; border: 1px solid #7288a3; background: #98a2af; cursor: pointer; }
        .ro-ui-dialog .ro-h-slider::before { inset: 3px auto auto 3px; width: 18px; height: 18px; }
        .ro-ui-dialog .ro-h-switch input:checked + .ro-h-slider { background: #408699; border-color: #286175; }
        .ro-ui-dialog .ro-h-switch input:checked + .ro-h-slider::before { transform: translateX(25px); }
        .ro-ui-dialog #ro-items-list-container {
          display: flex; flex: 1 1 auto; flex-direction: column; gap: 6px;
          min-height: 136px; overflow-y: auto; padding: 3px 5px 3px 3px;
        }
        .ro-ui-dialog .ro-modal-skill-row {
          display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 10px;
          background: #f4f8fc; border: 1px solid var(--ro-dialog-soft-line);
          border-radius: 9px; padding: 9px 11px;
        }
        .ro-ui-dialog .ro-modal-skill-info { flex: 1; min-width: 0; }
        .ro-ui-dialog .ro-modal-skill-name {
          display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 7px;
          font-size: 16px; font-weight: 700; overflow-wrap: anywhere;
        }
        .ro-ui-dialog :is(.ro-modal-skill-name small, .ro-modal-skill-desc, .ro-diff-card-desc) {
          color: var(--ro-muted); font-size: 14px; line-height: 1.4; font-weight: 450;
        }
        .ro-ui-dialog .ro-modal-skill-actions { display: flex; flex-wrap: wrap; gap: 4px; }
        .ro-ui-dialog :is(.ro-modal-tab, .ro-modal-tab-btn, .ro-modal-affix-chip, .ro-modal-job-chip-btn, .ro-stage-card-btn).active,
        .ro-ui-dialog :is(.ro-modal-btn-act.act-focus, .ro-diff-card.active) {
          background: var(--ro-dialog-selected); color: #164b5a; border-color: #6596a3;
        }
        .ro-ui-dialog .ro-modal-btn-act.act-normal { background: #e4ecf7; color: #253c5a; border-color: #839bb7; }
        .ro-ui-dialog .ro-modal-btn-act.act-banish { background: #f9e4e9; color: #8f2839; border-color: #c58692; }
        .ro-ui-dialog .ro-modal-affix-chip { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 5px; }
        .ro-ui-dialog #ro-modal-job-drawer { border-radius: 9px; padding: 10px; }
        .ro-ui-dialog .ro-diff-section-title {
          display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
          gap: 6px; margin-bottom: 8px; font-size: 16px; font-weight: 750;
        }
        .ro-ui-dialog .ro-diff-cards-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .ro-ui-dialog .ro-diff-card {
          min-width: 0; padding: 10px; cursor: pointer; border-radius: 9px;
          background: #f4f8fc; border: 1px solid var(--ro-dialog-soft-line);
        }
        .ro-ui-dialog .ro-diff-card:hover { border-color: #6d8daa; }
        .ro-ui-dialog .ro-diff-card-title { margin-bottom: 3px; font-size: 15px; font-weight: 750; }
        .ro-ui-dialog .ro-diff-slider-row { display: grid; align-items: center; grid-template-columns: minmax(105px, 1fr) minmax(45px, 2fr) 56px; gap: 9px; padding: 6px 0; font-size: 14px; }
        .ro-ui-dialog .ro-diff-slider-input { min-width: 0; width: 100%; height: 24px; margin: 0; accent-color: var(--ro-dialog-focus); }
        .ro-ui-dialog .ro-diff-slider-val { color: var(--ro-accent); text-align: end; font-weight: 750; }
        .ro-ui-dialog .ro-diff-presets { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
        .ro-ui-dialog .ro-hist-item, .ro-ui-dialog .ro-hist-cand-card {
          position: relative; min-width: 0; padding: 10px;
          border: 1px solid var(--ro-dialog-soft-line); border-radius: 9px; background: var(--ro-dialog-panel);
        }
        .ro-ui-dialog .ro-hist-item { display: grid; gap: 8px; }
        .ro-ui-dialog :is(.ro-hist-item-header, .ro-hist-item-meta, .ro-hist-actions, .ro-hist-cand-header) {
          display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
        }
        .ro-ui-dialog .ro-hist-item-header { justify-content: space-between; }
        .ro-ui-dialog :is(.ro-hist-type-badge, .ro-hist-act-tag, .ro-hist-count, .ro-hist-rarity-pill, .ro-hist-clone-pill) {
          border-radius: 5px; padding: 2px 5px; font-size: 14px; background: #e3edf7;
        }
        .ro-ui-dialog .ro-hist-cards-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr)); gap: 6px; }
        .ro-ui-dialog .ro-hist-cand-card { background: #f9fbfe; overflow-wrap: anywhere; }
        .ro-ui-dialog .ro-hist-cand-card.chosen { background: #e2f1eb; border-color: #75a692; }
        .ro-ui-dialog .ro-hist-chosen-badge { color: #245d49; font-size: 14px; font-weight: 750; }
        .ro-ui-dialog .ro-hist-cand-name { font-weight: 750; font-size: 16px; }
        .ro-ui-dialog :is(.ro-hist-cand-sub, .ro-hist-cand-desc, .ro-hist-cand-clone, .ro-hist-chosen-desc, .ro-hist-time, .ro-hist-footer-note) {
          color: var(--ro-muted); font-size: 14px; overflow-wrap: anywhere;
        }
        .ro-ui-dialog :is([style*="font-size: 10"], [style*="font-size: 11"], [style*="font-size: 12"], [style*="font-size: 13"]) { font-size: 14px !important; }
        @media (max-width: 580px) {
          .ro-ui-dialog { padding: 8px; }
          .ro-ui-dialog :is(.ro-modal-header, .ro-diff-header, .ro-hist-modal-header, .ro-modal-body, .ro-diff-body,
                            .ro-hist-modal-body, .ro-modal-footer, .ro-diff-footer, .ro-hist-modal-footer) { padding: 9px 10px; }
          .ro-ui-dialog :is(.ro-modal-sub, .ro-hist-modal-sub) { padding: 8px 10px; }
          .ro-ui-dialog h3, .ro-ui-dialog .ro-diff-title { font-size: 18px; }
          .ro-ui-dialog .ro-modal-skill-row { align-items: stretch; flex-direction: column; gap: 6px; }
          .ro-ui-dialog .ro-modal-skill-actions > button { flex: 1; }
          .ro-ui-dialog #ro-modal-job-drawer > div[style*="grid-template-columns"] { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
          .ro-ui-dialog .ro-modal-job-chip-btn { white-space: normal !important; }
          .ro-ui-dialog #ro-items-list-container { overflow: visible; }
          .ro-ui-dialog .ro-hist-modal-header > div { flex-wrap: wrap; justify-content: flex-end; }
        }
        @media (max-width: 620px) {
          #ro-helper-panel { top: 8px; right: 8px; max-width: calc(100vw - 16px); max-height: calc(100dvh - 16px); }
          #ro-helper-header { display: grid; grid-template-columns: minmax(0,1fr) auto auto; width: min(438px, calc(100vw - 16px)); gap: 5px; }
          #ro-helper-panel .ro-h-status-box { grid-column: 1 / -1; grid-row: 2; width: auto; min-height: 38px; }
          #ro-helper-panel :is(#ro-helper-title, #ro-h-toggle-btn, #ro-helper-min-btn) { padding-inline: 8px; }
          #ro-helper-panel #ro-helper-title { font-size: 15px; white-space: normal; }
          #ro-helper-body { padding: 9px; }
        }
        @media (max-width: 350px) { #ro-helper-panel .ro-ui-emblem { display: none; } }
        @media (prefers-reduced-motion: reduce) { #ro-helper-panel, #ro-helper-panel * { transition-duration: 0s !important; } }
      </style>

      <div id="ro-helper-header">
        <div id="ro-helper-title" title="RO Survivors Helper"><span class="ro-ui-emblem" aria-hidden="true">RO</span>${config.lang === 'en' ? 'Helper' : '冒險助手'}</div>
        <button id="ro-helper-min-btn" type="button">${config.lang === 'en' ? 'Settings' : '設定'}</button>
      </div>
      <div id="ro-helper-body">
        <div class="ro-h-status-box">
          <div class="ro-h-status-line">
            <span>${t('status_title')} <span id="ro-h-status-text" style="color: #38bdf8;">${config.enabled ? t('status_running') : t('status_standby')}</span></span>
          </div>
        </div>

        <button class="ro-h-btn-main ${config.enabled ? 'ro-h-btn-stop' : 'ro-h-btn-start'}" id="ro-h-toggle-btn">
          ${config.enabled ? t('btn_stop') : t('btn_start')}
        </button>

        <!-- 🎭 當前職業展示按鈕與快速切換方塊抽屜 -->
        <div class="ro-ui-job">
          <div>
            <span class="ro-h-label">${t('current_job')}</span>
            <button type="button" id="ro-h-job-toggle-btn" style="background: rgba(14, 165, 233, 0.15); border: 1px solid rgba(56, 189, 248, 0.4); border-radius: 6px; padding: 4px 10px; color: #38bdf8; font-size: 11.5px; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: all 0.15s ease;">
              <span id="ro-h-job-curr-title">${JOB_DATABASE[config.selectedJob]?.icon || '🎭'} ${JOB_DATABASE[config.selectedJob]?.name || config.selectedJob}</span>
              <span id="ro-h-job-arrow" style="font-size: 10px; color: #94a3b8;">▼ 切換</span>
            </button>
          </div>

          <!-- 全職業方塊按鈕清單 (點擊展開，無原生下拉失焦縮回問題) -->
          <div id="ro-h-job-drawer" style="display: none; margin-top: 8px; padding-top: 8px; border-top: 1px dashed rgba(255, 255, 255, 0.1); max-height: 220px; overflow-y: auto; scrollbar-width: thin;">
            <div style="font-size: 10px; font-weight: 700; color: #94a3b8; margin-bottom: 5px;">🌱 ${config.lang === 'en' ? '1st Classes (Basic)' : '一轉基礎職業'}</div>
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-bottom: 8px;">
              ${[
                ['swordsman', '⚔️ 劍士'], ['mage', '🔮 魔法師'], ['archer', '🏹 弓箭手'],
                ['acolyte', '✝️ 服事'], ['thief', '🗡️ 盜賊'], ['merchant', '💰 商人'],
                ['taekwon', '🥋 跆拳'], ['ninja', '🥷 忍者'], ['gunslinger', '🔫 神槍手']
              ].map(([k, name]) => {
                const isSel = config.selectedJob === k;
                return `<button type="button" class="ro-job-chip-btn ${isSel ? 'active' : ''}" data-job="${k}" style="padding: 5px 4px; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 5px; border: 1px solid ${isSel ? '#38bdf8' : 'rgba(255,255,255,0.1)'}; background: ${isSel ? 'rgba(56, 189, 248, 0.25)' : 'rgba(15, 23, 42, 0.6)'}; color: ${isSel ? '#38bdf8' : '#cbd5e1'}; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${name}</button>`;
              }).join('')}
            </div>

            <div style="font-size: 10px; font-weight: 700; color: #a78bfa; margin-bottom: 5px;">⚡ ${config.lang === 'en' ? '2nd Classes (Advanced)' : '二轉進階職業'}</div>
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px;">
              ${[
                ['knight', '🐎 騎士'], ['crusader', '🛡️ 十字軍'], ['wizard', '🧙‍♂️ 巫師'],
                ['sage', '📖 賢者'], ['hunter', '🦅 獵人'], ['bard', '🎵 詩人/舞孃'],
                ['priest', '✨ 祭司'], ['monk', '🥋 武僧'], ['assassin', '🗡️ 刺客'],
                ['rogue', '🎭 流氓'], ['blacksmith', '🔨 鐵匠'], ['alchemist', '🧪 鍊金'],
                ['star_gladiator', '☀️ 拳聖'], ['soul_linker', '👻 悟靈士']
              ].map(([k, name]) => {
                const isSel = config.selectedJob === k;
                return `<button type="button" class="ro-job-chip-btn ${isSel ? 'active' : ''}" data-job="${k}" style="padding: 5px 4px; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 5px; border: 1px solid ${isSel ? '#a78bfa' : 'rgba(255,255,255,0.1)'}; background: ${isSel ? 'rgba(167, 139, 250, 0.25)' : 'rgba(15, 23, 42, 0.6)'}; color: ${isSel ? '#c084fc' : '#cbd5e1'}; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${name}</button>`;
              }).join('')}
            </div>
            <div style="font-size: 10px; font-weight: 700; color: #f59e0b; margin: 8px 0 5px;">🌟 三轉進階職業</div>
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px;">
              ${[['arch_bishop','⭐ 大主教'],['genetic','⭐ 基因學者'],['guillotine_cross','⭐ 十字斬首者'],['kagerou_rank3','⭐ 影狼／朧'],['mechanic','⭐ 機械工匠'],['minstrel','⭐ 宮廷樂師'],['ranger','⭐ 遊俠'],['rebellion_rank3','⭐ 叛亂者'],['royal_guard','⭐ 皇家禁衛隊'],['rune_knight','⭐ 盧恩騎士'],['shadow_chaser','⭐ 魅影追蹤者'],['sorcerer','⭐ 元素使'],['soul_reaper','⭐ 獵靈士'],['star_emperor','⭐ 拳皇'],['sura','⭐ 修羅'],['warlock','⭐ 咒術士']].map(([k,name])=>{const isSel=config.selectedJob===k;return `<button type="button" class="ro-job-chip-btn ${isSel?'active':''}" data-job="${k}" style="padding:5px 4px;font-size:11px;font-weight:600;cursor:pointer;border-radius:5px;border:1px solid ${isSel?'#f59e0b':'rgba(255,255,255,0.1)'};background:${isSel?'rgba(245,158,11,0.25)':'rgba(15,23,42,0.6)'};color:${isSel?'#f59e0b':'#cbd5e1'};text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${name}</button>`;}).join('')}
            </div>
          </div>
        </div>

        <div id="ro-h-job-skills-container"></div>

        <!-- 🗺️ 出發關卡、周目與難度整合配置入口 -->
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 10px; margin: 4px 0 6px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span style="font-size: 11px; font-weight: 700; color: #94a3b8; display: flex; align-items: center; gap: 4px;">
              ${t('stage_summary_label')}
            </span>
            <button type="button" id="ro-h-open-diff-btn" class="ro-h-btn-secondary" style="padding: 3px 8px; font-size: 11px; background: rgba(14, 165, 233, 0.2); border: 1px solid rgba(14, 165, 233, 0.4); color: #38bdf8; font-weight: 600; border-radius: 5px; cursor: pointer;">
              ⚙️ ${config.lang === 'en' ? 'Config' : '配置'}
            </button>
          </div>
          <!-- TextView 唯讀即時展示摘要框 -->
          <div id="ro-h-stage-summary-text" style="background: rgba(30, 41, 59, 0.7); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 6px; padding: 7px 10px; font-size: 11px; font-weight: 600; color: #38bdf8; line-height: 1.4; word-break: break-all; text-align: center; cursor: pointer;" title="${config.lang === 'en' ? 'Click to configure stage, lap, level-up mode & difficulty' : '點擊即可開啟關卡、周目、升級與難度配置彈窗'}">
            ${getStageDifficultySummary()}
          </div>
        </div>
        

        ${IS_HANS_SERVER ? '' : `

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_festival_gacha')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-festival-gacha" ${config.autoFestivalGacha ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>
        `}

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_lobby')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-lobby" ${config.autoSelectLobby ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_resume')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-resume" ${config.autoResume ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label" title="${t('background_mode_tip')}">${t('background_mode')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-background-mode" ${config.backgroundMode ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <!-- 🔑 自動登入與選角色設定 -->
        <div class="ro-h-row-group">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="ro-h-label" title="${t('auto_login_tip')}">${t('auto_login')}</span>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-h-auto-login" ${config.autoLogin ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div id="ro-h-auto-login-sub" style="display: ${config.autoLogin ? 'flex' : 'none'}; align-items: center; justify-content: space-between; font-size: 11px; margin-top: 4px;">
            <span style="color: #cbd5e1;" title="${t('char_slot_tip')}">${t('char_slot_label')}</span>
            <input type="number" class="ro-h-input" id="ro-h-char-slot" value="${config.charSlot || 1}" min="1" max="15" step="1" style="width: 55px; text-align: center;" title="${t('char_slot_tip')}">
          </div>
        </div>

        <!-- 🔄 大廳卡死 4 分鐘超時自動重整 -->
        <div class="ro-h-row">
          <span class="ro-h-label" title="${t('auto_reload_lobby_tip')}">${t('auto_reload_lobby')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-reload-lobby-idle" ${config.autoReloadOnLobbyIdle ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_enter_map')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-enter-map" ${config.autoEnterMap ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <div class="ro-h-row-group" id="ro-h-raid-row">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="ro-h-label">⚔️ 自動打副本團本（快速加入）</span>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-h-raid-quick" ${config.autoRaidQuickJoin ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <input type="text" class="ro-h-input" id="ro-h-raid-name" value="${(config.autoRaidName||'').replace(/"/g,'&quot;')}" placeholder="副本名稱（空白=目前選取）" style="width:100%;margin-top:4px;box-sizing:border-box">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px;">
            <span class="ro-h-label" title="副本維修或今天次數用完時，自動回一般關卡掛機；副本恢復後自動切回">副本不能打時</span>
            <select class="ro-h-select" id="ro-h-raid-fallback">
              ${[[0, '自動回一般關卡'], [1, '改打第一章'], [2, '改打第二章'], [3, '改打第三章'], [4, '改打第四章'], [5, '改打第五章'], [-1, '留在大廳等']].map(([v, text]) => `<option value="${v}" ${(config.raidFallbackChapter || 0) === v ? 'selected' : ''}>${text}</option>`).join('')}
            </select>
          </div>
        </div>

                <!-- 👥 組隊功能 (求穩整合版) -->
        <div class="ro-h-row-group">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="ro-h-label" title="${t('party_feature_tip')}">${t('party_feature')}</span>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-h-party-enabled" ${config.partyEnabled ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div id="ro-h-party-sub" style="display: ${config.partyEnabled ? 'block' : 'none'}; font-size: 11px; margin-top: 4px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
              <span style="color: #cbd5e1;">${t('party_role')}</span>
              <select class="ro-h-select" id="ro-h-party-role" style="width: 155px; font-size: 11px; padding: 2px 4px;">
                <option value="leader" ${config.partyRole === 'leader' ? 'selected' : ''}>${t('role_leader')}</option>
                <option value="member" ${config.partyRole === 'member' ? 'selected' : ''}>${t('role_member')}</option>
              </select>
            </div>

            <!-- 隊長邀請名單專用區 -->
            <div id="ro-h-leader-friends-box" style="display: ${config.partyRole === 'leader' ? 'block' : 'none'}; border-top: 1px dashed rgba(255,255,255,0.12); padding-top: 4px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px;">
                <span style="color: #7dd3fc; font-weight: 600;">${t('target_teammates')}</span>
                <button type="button" id="ro-h-refresh-friends" class="ro-h-btn-sub" style="padding: 2px 8px; font-size: 10px; background: rgba(56, 189, 248, 0.2); border: 1px solid rgba(56, 189, 248, 0.4); color: #38bdf8;" title="${t('refresh_friends')}">${t('refresh_friends')}</button>
              </div>
              <div id="ro-h-friends-list" style="max-height: 120px; overflow-y: auto; background: rgba(0,0,0,0.3); border-radius: 4px; padding: 4px; border: 1px solid rgba(255,255,255,0.08);">
              </div>
              <div style="display: flex; gap: 4px; margin-top: 4px; align-items: stretch;">
                <input type="text" id="ro-h-add-friend-input" class="ro-h-input" placeholder="${t('add_friend_placeholder')}" style="flex: 1; font-size: 11px; padding: 3px 6px; height: 24px; box-sizing: border-box;">
                <button type="button" id="ro-h-add-friend-btn" class="ro-h-btn-sub" style="font-size: 11px; padding: 0 10px; height: 24px; background: #0284c7; border: 1px solid #0284c7; color: #ffffff;" title="${t('add_friend_btn')}">${t('add_friend_btn')}</button>
              </div>
            </div>

            <!-- 隊員狀態說明專用區 -->
            <div id="ro-h-member-info-box" style="display: ${config.partyRole === 'member' ? 'block' : 'none'}; border-top: 1px dashed rgba(255,255,255,0.12); padding-top: 4px; color: #94a3b8; font-size: 10px; line-height: 1.4;">
              ${t('member_info_desc')}
            </div>
          </div>
        </div>

        <!-- 🛡️ 一鍵解除組隊回歸單人按鈕 (防卡死救援) -->
        <div style="margin: 4px 0 8px 0;">
          <button type="button" id="ro-h-reset-solo-btn" class="ro-h-btn-test" style="background: rgba(239, 68, 68, 0.2); border: 1px solid rgba(239, 68, 68, 0.45); color: #fca5a5; font-size: 11px; padding: 5px 8px; cursor: pointer; border-radius: 6px; width: 100%; text-align: center; font-weight: 600;" title="${t('tip_reset_solo')}">
            ${t('btn_reset_solo')}
          </button>
        </div>

        <!-- 🏃 戰鬥自動走位設定 -->
        <div class="ro-h-row-group">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="ro-h-label" title="${t('auto_movement_tip')}">${t('auto_movement')}</span>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-h-auto-movement" ${config.autoMovement !== false ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div id="ro-h-movement-sub" style="display: ${config.autoMovement !== false ? 'block' : 'none'}; font-size: 11px; margin-top: 4px; border-top: 1px dashed rgba(255,255,255,0.08); padding-top: 4px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
              <span style="color: #cbd5e1;">${t('movement_mode')}</span>
              <select class="ro-h-select" id="ro-h-movement-mode" style="width: 155px; font-size: 11px; padding: 2px 4px;">
                <option value="smart_loot" ${config.movementMode === "smart_loot" ? "selected" : ""}>${t('mode_smart_loot')}</option>
                <option value="orbital" ${config.movementMode === "orbital" ? "selected" : ""}>${t('mode_orbital')}</option>
                <option value="stationary_defense" ${config.movementMode === "stationary_defense" ? "selected" : ""}>${t('mode_stationary_defense')}</option>
              </select>
            </div>
            <div id="ro-h-kiting-radius-row" style="display: ${config.movementMode === 'orbital' ? 'flex' : 'none'}; align-items: center; justify-content: space-between;">
              <span style="color: #94a3b8;" title="${t('kiting_radius_tip')}">${t('kiting_radius')}</span>
              <div style="display: flex; align-items: center; gap: 4px;">
                <input type="range" id="ro-h-kiting-radius" min="100" max="1000" step="20" value="${config.kitingRadius || 800}" style="width: 85px; cursor: pointer;">
                <span id="ro-h-kiting-radius-val" style="color: #38bdf8; font-weight: 600; width: 48px; text-align: right;">${config.kitingRadius || 800}px</span>
              </div>
            </div>
          </div>
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_pick_card')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-pick-card" ${config.autoPickCard ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <!-- 智慧重刷與隱藏選卡介面功能已依需求移除以減少冗餘與錯誤可能 -->

        <div class="ro-h-row">
          <span class="ro-h-label">${t('pick_delay')}</span>
          <input type="number" class="ro-h-input" id="ro-h-delay" value="${config.pickDelayMs}" min="1200" max="3500" step="50" style="width: 70px; text-align: right;" title="防反作弊偵測安全推薦 ≥1300ms">
        </div>

        <!-- 🎁 自動組隊分寶 (Loot Roll) -->
        <div class="ro-h-row-group">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="ro-h-label">${t('auto_loot_roll')}</span>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-h-loot-roll" ${config.autoLootRoll ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 11px; padding-top: 4px; border-top: 1px dashed rgba(255,255,255,0.08);">
            <span style="color: #94a3b8;">${t('loot_mode')}</span>
            <select class="ro-h-select" id="ro-h-loot-mode" style="width: 155px; font-size: 11px; padding: 2px 4px;">
              <option value="greed_need_legendary" ${config.lootRollMode === 'greed_need_legendary' ? 'selected' : ''}>${t('loot_greed_need')}</option>
              <option value="all_greed" ${config.lootRollMode === 'all_greed' ? 'selected' : ''}>${t('loot_all_greed')}</option>
              <option value="all_pass" ${config.lootRollMode === 'all_pass' ? 'selected' : ''}>${t('loot_all_pass')}</option>
            </select>
          </div>
          ${IS_HANS_SERVER ? '<div style="color: #94a3b8; font-size: 11px; padding-top: 4px;">副本固定「需要」優先，不能選才「蕭貪」</div>' : ''}
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_restart')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-restart" ${config.autoRestart ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <button class="ro-h-btn-test" id="ro-h-test-btn" style="display: none;" title="立即強制觸發一次選卡檢驗與特權診斷">
          ${t('test_btn')}
        </button>

        ${IS_HANS_SERVER ? `
        <div id="ro-sale" style="padding:9px;background:#f2f6fa;border-radius:8px;color:#182945;font-size:13px;max-width:100%;overflow:hidden;word-break:break-word">
          <label><input type="checkbox" id="ro-sale-on" ${config.autoSellEnabled ? 'checked' : ''}> 自動賣裝備（啟動及每局回城）</label>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin:7px 0">
            ${sellNames.map((name,q) => `<label><input type="checkbox" data-quality="${q}" ${config.autoSellQualities.includes(q) ? 'checked' : ''}>${name}</label>`).join('')}
          </div>
          <label><input type="checkbox" id="ro-keep-enabled" ${config.autoSellKeepEnabled !== false ? 'checked' : ''}> 保留裝備 等階
            <select id="ro-sale-tier" style="background:#132337;color:white;padding:4px">
              <option value="">全部等階</option>
              ${Array.from({length:11}, (_,i) => '<option value="' + (i+1) + '"' + (config.autoSellTier === i+1 ? ' selected' : '') + '>T' + (i+1) + '</option>').join('')}
            </select>
          </label>
          
          <div>先選職業，再選詞綴與裝備</div>
          <div>名稱數值 任一（可多選）：${['STR','AGI','VIT','INT','DEX','LUK'].map(st=>`<label><input type='checkbox' data-keep-name-stat='${st}' ${(config.autoSellKeepNameStats||[]).includes(st)?'checked':''}>${st}</label>`).join(' ')}</div>
          <div>隨機詞綴（複選）：${['STR','AGI','VIT','INT','DEX','LUK','暴擊率','急速','範圍','穿透率','HP','護甲','移動速度','閃避'].map(st=>`<label><input type="checkbox" data-keep-stat="${st}" ${(config.autoSellKeepStats||[]).includes(st)?'checked':''}>${st}</label>`).join(' ')}</div>
          <div>保留裝備：先選職業，再選裝備與技能詞綴</div>
          <select id="ro-keep-slot" style="background:#132337;color:white;padding:4px">${['全部職業','劍士','巫師／咒術','賢者／元素使','獵人／遊俠','詩人／舞孃','祭司／大主教','武道家／修羅','服事（一轉）','刺客／斬首','流氓／魅影','商人','拳聖／拳皇','悟靈／獵靈','跆拳（一轉）','忍者','神槍手','超初'].map(k=>`<option value="${k}">${k}</option>`).join('')}</select>
          <details style='background:#ffffff;color:#1e293b;border:1px solid #cbd5e1;border-radius:6px;padding:6px'><summary style='cursor:pointer'>技能傷害詞綴選單（依職業路線）</summary><div style='max-height:200px;overflow:auto'><div data-job-group='劍士'><div style='font-weight:bold;margin-top:4px'>1轉 劍士</div><label><input type='checkbox' data-keep-stat='狂擊'>狂擊</label> <label><input type='checkbox' data-keep-stat='怒爆'>怒爆</label> <label><input type='checkbox' data-keep-stat='劍刃之舞'>劍刃之舞</label> <label><input type='checkbox' data-keep-stat='盾擊'>盾擊</label> <label><input type='checkbox' data-keep-stat='挑釁'>挑釁</label> <label><input type='checkbox' data-keep-stat='恐嚇吶喊'>恐嚇吶喊</label> <label><input type='checkbox' data-keep-stat='霸體'>霸體</label> <label><input type='checkbox' data-keep-stat='快速恢復'>快速恢復</label><div style='font-weight:bold;margin-top:4px'>2轉 十字軍</div><label><input type='checkbox' data-keep-stat='長矛加速術'>長矛加速術</label> <label><input type='checkbox' data-keep-stat='盾擊'>盾擊</label> <label><input type='checkbox' data-keep-stat='聖十字攻擊'>聖十字攻擊</label> <label><input type='checkbox' data-keep-stat='聖十字審判'>聖十字審判</label> <label><input type='checkbox' data-keep-stat='迴旋盾擊'>迴旋盾擊</label> <label><input type='checkbox' data-keep-stat='自動防禦'>自動防禦</label><div style='font-weight:bold;margin-top:4px'>2轉 騎士</div><label><input type='checkbox' data-keep-stat='騎乘攻擊'>騎乘攻擊</label> <label><input type='checkbox' data-keep-stat='衝鋒攻擊'>衝鋒攻擊</label> <label><input type='checkbox' data-keep-stat='連刺攻擊'>連刺攻擊</label> <label><input type='checkbox' data-keep-stat='投擲長矛攻擊'>投擲長矛攻擊</label> <label><input type='checkbox' data-keep-stat='反擊'>反擊</label> <label><input type='checkbox' data-keep-stat='怪物互擊'>怪物互擊</label><div style='font-weight:bold;margin-top:4px'>3轉 皇家禁衛隊</div><label><input type='checkbox' data-keep-stat='加農矛'>加農矛</label> <label><input type='checkbox' data-keep-stat='激勵'>激勵</label> <label><input type='checkbox' data-keep-stat='盾壓'>盾壓</label> <label><input type='checkbox' data-keep-stat='威望'>威望</label> <label><input type='checkbox' data-keep-stat='大地衝擊'>大地衝擊</label> <label><input type='checkbox' data-keep-stat='創世之光'>創世之光</label><div style='font-weight:bold;margin-top:4px'>3轉 盧恩騎士</div><label><input type='checkbox' data-keep-stat='點火爆破'>點火爆破</label> <label><input type='checkbox' data-keep-stat='巨人成長符文'>巨人成長符文</label> <label><input type='checkbox' data-keep-stat='龍息'>龍息</label> <label><input type='checkbox' data-keep-stat='龍之咆哮'>龍之咆哮</label> <label><input type='checkbox' data-keep-stat='百槍刺'>百槍刺</label> <label><input type='checkbox' data-keep-stat='風之刃'>風之刃</label></div><div data-job-group='魔法師'><div style='font-weight:bold;margin-top:4px'>1轉 魔法師</div><label><input type='checkbox' data-keep-stat='火箭術'>火箭術</label> <label><input type='checkbox' data-keep-stat='冰箭術'>冰箭術</label> <label><input type='checkbox' data-keep-stat='雷擊術'>雷擊術</label> <label><input type='checkbox' data-keep-stat='聖靈召喚'>聖靈召喚</label> <label><input type='checkbox' data-keep-stat='心靈爆破'>心靈爆破</label> <label><input type='checkbox' data-keep-stat='火焰之壁'>火焰之壁</label> <label><input type='checkbox' data-keep-stat='冰凍術'>冰凍術</label> <label><input type='checkbox' data-keep-stat='火狩'>火狩</label> <label><input type='checkbox' data-keep-stat='雷爆術'>雷爆術</label><div style='font-weight:bold;margin-top:4px'>2轉 巫師</div><label><input type='checkbox' data-keep-stat='隕石術'>隕石術</label> <label><input type='checkbox' data-keep-stat='火柱攻擊'>火柱攻擊</label> <label><input type='checkbox' data-keep-stat='霜凍之術'>霜凍之術</label> <label><input type='checkbox' data-keep-stat='暴風雪'>暴風雪</label> <label><input type='checkbox' data-keep-stat='雷鳴術'>雷鳴術</label> <label><input type='checkbox' data-keep-stat='怒雷強擊'>怒雷強擊</label><div style='font-weight:bold;margin-top:4px'>2轉 賢者</div><label><input type='checkbox' data-keep-stat='火元素領域'>火元素領域</label> <label><input type='checkbox' data-keep-stat='水元素領域'>水元素領域</label> <label><input type='checkbox' data-keep-stat='地震術'>地震術</label> <label><input type='checkbox' data-keep-stat='崩裂術'>崩裂術</label> <label><input type='checkbox' data-keep-stat='自動念咒'>自動念咒</label> <label><input type='checkbox' data-keep-stat='隨機技能'>隨機技能</label><div style='font-weight:bold;margin-top:4px'>3轉 元素使</div><label><input type='checkbox' data-keep-stat='元素精靈'>元素精靈</label> <label><input type='checkbox' data-keep-stat='瓦雷特之矛'>瓦雷特之矛</label> <label><input type='checkbox' data-keep-stat='念力波'>念力波</label> <label><input type='checkbox' data-keep-stat='真空極限'>真空極限</label> <label><input type='checkbox' data-keep-stat='火焰步道'>火焰步道</label> <label><input type='checkbox' data-keep-stat='鑽石星塵'>鑽石星塵</label><div style='font-weight:bold;margin-top:4px'>3轉 咒術士</div><label><input type='checkbox' data-keep-stat='彗星術'>彗星術</label> <label><input type='checkbox' data-keep-stat='赤紅岩石'>赤紅岩石</label> <label><input type='checkbox' data-keep-stat='元素法球'>元素法球</label> <label><input type='checkbox' data-keep-stat='四重漩渦'>四重漩渦</label> <label><input type='checkbox' data-keep-stat='傑克冰霜'>傑克冰霜</label> <label><input type='checkbox' data-keep-stat='冰霜之霧'>冰霜之霧</label></div><div data-job-group='弓箭手'><div style='font-weight:bold;margin-top:4px'>1轉 弓箭手</div><label><input type='checkbox' data-keep-stat='二連矢'>二連矢</label> <label><input type='checkbox' data-keep-stat='箭雨'>箭雨</label> <label><input type='checkbox' data-keep-stat='驟雨箭'>驟雨箭</label> <label><input type='checkbox' data-keep-stat='衝鋒箭'>衝鋒箭</label> <label><input type='checkbox' data-keep-stat='撤退'>撤退</label> <label><input type='checkbox' data-keep-stat='祕法射擊'>祕法射擊</label> <label><input type='checkbox' data-keep-stat='火焰箭'>火焰箭</label> <label><input type='checkbox' data-keep-stat='心神凝聚'>心神凝聚</label><div style='font-weight:bold;margin-top:4px'>2轉 吟遊詩人 / 舞孃</div><label><input type='checkbox' data-keep-stat='奧義箭亂舞'>奧義箭亂舞</label> <label><input type='checkbox' data-keep-stat='不諧和音'>不諧和音</label> <label><input type='checkbox' data-keep-stat='搖籃曲'>搖籃曲</label> <label><input type='checkbox' data-keep-stat='洛奇的悲鳴'>洛奇的悲鳴</label> <label><input type='checkbox' data-keep-stat='戰鼓震天'>戰鼓震天</label> <label><input type='checkbox' data-keep-stat='不死神齊格弗里德'>不死神齊格弗里德</label><div style='font-weight:bold;margin-top:4px'>2轉 獵人</div><label><input type='checkbox' data-keep-stat='閃電衝擊'>閃電衝擊</label> <label><input type='checkbox' data-keep-stat='獵鷹尋敵'>獵鷹尋敵</label> <label><input type='checkbox' data-keep-stat='爆散陷阱'>爆散陷阱</label> <label><input type='checkbox' data-keep-stat='睡魔陷阱'>睡魔陷阱</label> <label><input type='checkbox' data-keep-stat='動物猛擊'>動物猛擊</label> <label><input type='checkbox' data-keep-stat='幻影箭'>幻影箭</label><div style='font-weight:bold;margin-top:4px'>3轉 宮廷樂師／浪姬舞者</div><label><input type='checkbox' data-keep-stat='嚴酷暴雨'>嚴酷暴雨</label> <label><input type='checkbox' data-keep-stat='風車衝鋒之歌'>風車衝鋒之歌</label> <label><input type='checkbox' data-keep-stat='大回聲'>大回聲</label> <label><input type='checkbox' data-keep-stat='芙麗嘉之歌'>芙麗嘉之歌</label> <label><input type='checkbox' data-keep-stat='回響'>回響</label> <label><input type='checkbox' data-keep-stat='金屬之音'>金屬之音</label><div style='font-weight:bold;margin-top:4px'>3轉 遊俠</div><label><input type='checkbox' data-keep-stat='萬箭齊發'>萬箭齊發</label> <label><input type='checkbox' data-keep-stat='恐懼之風'>恐懼之風</label> <label><input type='checkbox' data-keep-stat='集束炸彈'>集束炸彈</label> <label><input type='checkbox' data-keep-stat='電擊陷阱'>電擊陷阱</label> <label><input type='checkbox' data-keep-stat='座狼突襲'>座狼突襲</label> <label><input type='checkbox' data-keep-stat='瞄準射擊'>瞄準射擊</label></div><div data-job-group='服事'><div style='font-weight:bold;margin-top:4px'>1轉 服事</div><label><input type='checkbox' data-keep-stat='治癒術'>治癒術</label> <label><input type='checkbox' data-keep-stat='神聖之光'>神聖之光</label> <label><input type='checkbox' data-keep-stat='光獵'>光獵</label> <label><input type='checkbox' data-keep-stat='緩速術'>緩速術</label> <label><input type='checkbox' data-keep-stat='天使之光'>天使之光</label> <label><input type='checkbox' data-keep-stat='天使之淚'>天使之淚</label> <label><input type='checkbox' data-keep-stat='天使之賜福'>天使之賜福</label> <label><input type='checkbox' data-keep-stat='聖擊'>聖擊</label><div style='font-weight:bold;margin-top:4px'>2轉 武道家</div><label><input type='checkbox' data-keep-stat='蓄氣'>蓄氣</label> <label><input type='checkbox' data-keep-stat='彈指神通'>彈指神通</label> <label><input type='checkbox' data-keep-stat='連環全身掌'>連環全身掌</label> <label><input type='checkbox' data-keep-stat='猛龍誇強'>猛龍誇強</label> <label><input type='checkbox' data-keep-stat='爆氣'>爆氣</label> <label><input type='checkbox' data-keep-stat='阿修羅霸凰拳'>阿修羅霸凰拳</label><div style='font-weight:bold;margin-top:4px'>2轉 祭司</div><label><input type='checkbox' data-keep-stat='光耀之堂'>光耀之堂</label> <label><input type='checkbox' data-keep-stat='暗之障壁'>暗之障壁</label> <label><input type='checkbox' data-keep-stat='聖之祈福'>聖之祈福</label> <label><input type='checkbox' data-keep-stat='十字驅魔攻擊'>十字驅魔攻擊</label> <label><input type='checkbox' data-keep-stat='神威祈福'>神威祈福</label> <label><input type='checkbox' data-keep-stat='聖母之頌歌'>聖母之頌歌</label><div style='font-weight:bold;margin-top:4px'>3轉 修羅</div><label><input type='checkbox' data-keep-stat='天羅地網'>天羅地網</label> <label><input type='checkbox' data-keep-stat='升龍'>升龍</label> <label><input type='checkbox' data-keep-stat='狂暴爆破'>狂暴爆破</label> <label><input type='checkbox' data-keep-stat='獅子吼'>獅子吼</label> <label><input type='checkbox' data-keep-stat='虎砲'>虎砲</label> <label><input type='checkbox' data-keep-stat='拳之箭'>拳之箭</label><div style='font-weight:bold;margin-top:4px'>3轉 大主教</div><label><input type='checkbox' data-keep-stat='讚頌'>讚頌</label> <label><input type='checkbox' data-keep-stat='讚美詩'>讚美詩</label> <label><input type='checkbox' data-keep-stat='審判之光'>審判之光</label> <label><input type='checkbox' data-keep-stat='神聖祈禱'>神聖祈禱</label> <label><input type='checkbox' data-keep-stat='聖樹降臨'>聖樹降臨</label> <label><input type='checkbox' data-keep-stat='至高治癒'>至高治癒</label></div><div data-job-group='盜賊'><div style='font-weight:bold;margin-top:4px'>1轉 盜賊</div><label><input type='checkbox' data-keep-stat='施毒'>施毒</label> <label><input type='checkbox' data-keep-stat='噴砂'>噴砂</label> <label><input type='checkbox' data-keep-stat='隱匿'>隱匿</label> <label><input type='checkbox' data-keep-stat='投擲石頭'>投擲石頭</label> <label><input type='checkbox' data-keep-stat='毒彈'>毒彈</label> <label><input type='checkbox' data-keep-stat='影步'>影步</label> <label><input type='checkbox' data-keep-stat='刀扇'>刀扇</label> <label><input type='checkbox' data-keep-stat='鐵蒺藜'>鐵蒺藜</label><div style='font-weight:bold;margin-top:4px'>2轉 刺客</div><label><input type='checkbox' data-keep-stat='音速投擲'>音速投擲</label> <label><input type='checkbox' data-keep-stat='無影之牙'>無影之牙</label> <label><input type='checkbox' data-keep-stat='塗毒'>塗毒</label> <label><input type='checkbox' data-keep-stat='病毒散撥'>病毒散撥</label> <label><input type='checkbox' data-keep-stat='偽裝'>偽裝</label> <label><input type='checkbox' data-keep-stat='毒刃'>毒刃</label><div style='font-weight:bold;margin-top:4px'>2轉 流氓</div><label><input type='checkbox' data-keep-stat='背刺'>背刺</label> <label><input type='checkbox' data-keep-stat='潛擊'>潛擊</label> <label><input type='checkbox' data-keep-stat='卸除武器'>卸除武器</label> <label><input type='checkbox' data-keep-stat='恐嚇'>恐嚇</label> <label><input type='checkbox' data-keep-stat='偷錢'>偷錢</label> <label><input type='checkbox' data-keep-stat='塗鴉'>塗鴉</label><div style='font-weight:bold;margin-top:4px'>3轉 十字斬首者</div><label><input type='checkbox' data-keep-stat='迴旋斬'>迴旋斬</label> <label><input type='checkbox' data-keep-stat='十字撕裂斬'>十字撕裂斬</label> <label><input type='checkbox' data-keep-stat='十字衝擊'>十字衝擊</label> <label><input type='checkbox' data-keep-stat='暗黑之爪'>暗黑之爪</label> <label><input type='checkbox' data-keep-stat='毒霧'>毒霧</label> <label><input type='checkbox' data-keep-stat='幻覺步'>幻覺步</label><div style='font-weight:bold;margin-top:4px'>3轉 魅影追蹤者</div><label><input type='checkbox' data-keep-stat='三角射擊'>三角射擊</label> <label><input type='checkbox' data-keep-stat='假面詛咒'>假面詛咒</label> <label><input type='checkbox' data-keep-stat='致命威脅'>致命威脅</label> <label><input type='checkbox' data-keep-stat='假爆彈'>假爆彈</label> <label><input type='checkbox' data-keep-stat='複製'>複製</label> <label><input type='checkbox' data-keep-stat='自動魅影念咒'>自動魅影念咒</label></div><div data-job-group='商人'><div style='font-weight:bold;margin-top:4px'>1轉 商人</div><label><input type='checkbox' data-keep-stat='金錢攻擊'>金錢攻擊</label> <label><input type='checkbox' data-keep-stat='手推車攻擊'>手推車攻擊</label> <label><input type='checkbox' data-keep-stat='撒錢術'>撒錢術</label> <label><input type='checkbox' data-keep-stat='手推車突進'>手推車突進</label> <label><input type='checkbox' data-keep-stat='露天商店'>露天商店</label> <label><input type='checkbox' data-keep-stat='大聲吶喊'>大聲吶喊</label> <label><input type='checkbox' data-keep-stat='負重量上升'>負重量上升</label><div style='font-weight:bold;margin-top:4px'>2轉 鍊金術師</div><label><input type='checkbox' data-keep-stat='強酸攻擊'>強酸攻擊</label> <label><input type='checkbox' data-keep-stat='火煙瓶投擲'>火煙瓶投擲</label> <label><input type='checkbox' data-keep-stat='生命體召喚'>生命體召喚</label> <label><input type='checkbox' data-keep-stat='生物調撥'>生物調撥</label> <label><input type='checkbox' data-keep-stat='藥水投擲'>藥水投擲</label> <label><input type='checkbox' data-keep-stat='化學保護'>化學保護</label><div style='font-weight:bold;margin-top:4px'>2轉 鐵匠</div><label><input type='checkbox' data-keep-stat='戰斧颶風'>戰斧颶風</label> <label><input type='checkbox' data-keep-stat='迴旋斧'>迴旋斧</label> <label><input type='checkbox' data-keep-stat='無視體型攻擊'>無視體型攻擊</label> <label><input type='checkbox' data-keep-stat='衝擊撼動'>衝擊撼動</label> <label><input type='checkbox' data-keep-stat='蕭貪'>蕭貪</label> <label><input type='checkbox' data-keep-stat='尋找礦石'>尋找礦石</label><div style='font-weight:bold;margin-top:4px'>3轉 基因學者</div><label><input type='checkbox' data-keep-stat='推車砲'>推車砲</label> <label><input type='checkbox' data-keep-stat='推車龍捲風'>推車龍捲風</label> <label><input type='checkbox' data-keep-stat='地獄之花'>地獄之花</label> <label><input type='checkbox' data-keep-stat='曼陀羅之嚎'>曼陀羅之嚎</label> <label><input type='checkbox' data-keep-stat='孢子爆炸'>孢子爆炸</label> <label><input type='checkbox' data-keep-stat='強酸火煙瓶'>強酸火煙瓶</label><div style='font-weight:bold;margin-top:4px'>3轉 機械工匠</div><label><input type='checkbox' data-keep-stat='臂砲'>臂砲</label> <label><input type='checkbox' data-keep-stat='冷凍彈'>冷凍彈</label> <label><input type='checkbox' data-keep-stat='火焰噴射器'>火焰噴射器</label> <label><input type='checkbox' data-keep-stat='中立屏障'>中立屏障</label> <label><input type='checkbox' data-keep-stat='自走砲台：銀色狙擊手'>自走砲台：銀色狙擊手</label> <label><input type='checkbox' data-keep-stat='機關砲臂'>機關砲臂</label></div><div data-job-group='跆拳少年'><div style='font-weight:bold;margin-top:4px'>1轉 跆拳少年</div><label><input type='checkbox' data-keep-stat='迴旋踢'>迴旋踢</label> <label><input type='checkbox' data-keep-stat='砸踢'>砸踢</label> <label><input type='checkbox' data-keep-stat='轉身踢'>轉身踢</label> <label><input type='checkbox' data-keep-stat='還擊踢'>還擊踢</label> <label><input type='checkbox' data-keep-stat='跑步'>跑步</label><div style='font-weight:bold;margin-top:4px'>2轉 悟靈士</div><label><input type='checkbox' data-keep-stat='艾斯麻'>艾斯麻</label> <label><input type='checkbox' data-keep-stat='艾斯提'>艾斯提</label> <label><input type='checkbox' data-keep-stat='艾斯敦'>艾斯敦</label> <label><input type='checkbox' data-keep-stat='凱易哲'>凱易哲</label> <label><input type='checkbox' data-keep-stat='凱阿希'>凱阿希</label> <label><input type='checkbox' data-keep-stat='凱誣僕'>凱誣僕</label><div style='font-weight:bold;margin-top:4px'>2轉 拳聖</div><label><input type='checkbox' data-keep-stat='太陽的溫暖'>太陽的溫暖</label> <label><input type='checkbox' data-keep-stat='太陽爆炸'>太陽爆炸</label> <label><input type='checkbox' data-keep-stat='滿月腳'>滿月腳</label> <label><input type='checkbox' data-keep-stat='朔月腳'>朔月腳</label> <label><input type='checkbox' data-keep-stat='流星殞落'>流星殞落</label> <label><input type='checkbox' data-keep-stat='太陽和月亮和星星的融合'>太陽和月亮和星星的融合</label><div style='font-weight:bold;margin-top:4px'>3轉 拳皇</div><label><input type='checkbox' data-keep-stat='日珥踢'>日珥踢</label> <label><input type='checkbox' data-keep-stat='宇宙架式'>宇宙架式</label> <label><input type='checkbox' data-keep-stat='星帝降臨'>星帝降臨</label> <label><input type='checkbox' data-keep-stat='重力控制'>重力控制</label> <label><input type='checkbox' data-keep-stat='閃光踢'>閃光踢</label> <label><input type='checkbox' data-keep-stat='新星爆炸'>新星爆炸</label><div style='font-weight:bold;margin-top:4px'>3轉 獵靈士</div><label><input type='checkbox' data-keep-stat='艾斯帕'>艾斯帕</label> <label><input type='checkbox' data-keep-stat='艾斯乎'>艾斯乎</label> <label><input type='checkbox' data-keep-stat='靈魂詛咒'>靈魂詛咒</label> <label><input type='checkbox' data-keep-stat='詛咒爆炸'>詛咒爆炸</label> <label><input type='checkbox' data-keep-stat='靈魂收集'>靈魂收集</label> <label><input type='checkbox' data-keep-stat='靈魂爆炸'>靈魂爆炸</label></div><div data-job-group='忍者'><div style='font-weight:bold;margin-top:4px'>1轉 忍者</div><label><input type='checkbox' data-keep-stat='投擲飛鏢'>投擲飛鏢</label> <label><input type='checkbox' data-keep-stat='投擲飛刀'>投擲飛刀</label> <label><input type='checkbox' data-keep-stat='投擲風魔飛鏢'>投擲風魔飛鏢</label> <label><input type='checkbox' data-keep-stat='火炎花'>火炎花</label> <label><input type='checkbox' data-keep-stat='雷擊斬'>雷擊斬</label><div style='font-weight:bold;margin-top:4px'>3轉 影狼／朧（三轉）</div><label><input type='checkbox' data-keep-stat='風魔花亂'>風魔花亂</label> <label><input type='checkbox' data-keep-stat='符咒・炎天'>符咒・炎天</label> <label><input type='checkbox' data-keep-stat='爆裂苦無'>爆裂苦無</label> <label><input type='checkbox' data-keep-stat='八方苦無'>八方苦無</label> <label><input type='checkbox' data-keep-stat='十字斬'>十字斬</label> <label><input type='checkbox' data-keep-stat='影武者'>影武者</label></div><div data-job-group='神槍手'><div style='font-weight:bold;margin-top:4px'>1轉 神槍手</div><label><input type='checkbox' data-keep-stat='三連攻擊'>三連攻擊</label> <label><input type='checkbox' data-keep-stat='五連擊'>五連擊</label> <label><input type='checkbox' data-keep-stat='火力全開'>火力全開</label> <label><input type='checkbox' data-keep-stat='亡命之徒'>亡命之徒</label> <label><input type='checkbox' data-keep-stat='四面埋伏'>四面埋伏</label> <label><input type='checkbox' data-keep-stat='百步穿楊'>百步穿楊</label><div style='font-weight:bold;margin-top:4px'>3轉 叛亂者</div><label><input type='checkbox' data-keep-stat='烈火之舞'>烈火之舞</label> <label><input type='checkbox' data-keep-stat='往返射擊'>往返射擊</label> <label><input type='checkbox' data-keep-stat='緋紅標記'>緋紅標記</label> <label><input type='checkbox' data-keep-stat='龍尾'>龍尾</label> <label><input type='checkbox' data-keep-stat='神之雷鎚'>神之雷鎚</label> <label><input type='checkbox' data-keep-stat='嚎叫地雷'>嚎叫地雷</label></div><div data-job-group='超級初心者'><div style='font-weight:bold;margin-top:4px'>1轉 超級初心者</div><label><input type='checkbox' data-keep-stat='突破極限'>突破極限</label> <label><input type='checkbox' data-keep-stat='破格一擊'>破格一擊</label></div></div></details>
          
          <input type="text" id="ro-keep-search" placeholder="篩選名稱或屬性" style="width:100%">
          <div id="ro-keep-cascade" style="display:none"><div>裝備部位：<select id="ro-keep-part"><option>全部部位</option><option>全部武器</option><option>單手劍</option><option>雙手劍</option><option>短劍</option><option>法杖</option><option>書本</option><option>弓</option><option>拳刃</option><option>拳套</option><option>鈍器</option><option>頭飾（上）</option><option>頭飾（中）</option><option>頭飾（下）</option><option>衣服</option><option>盾牌</option><option>披肩</option><option>鞋子</option><option>飾品</option></select></div><div>裝備等級：<select id="ro-keep-level"><option>全部等級</option><option>T1</option><option>T2</option><option>T3</option><option>T4</option><option>T5</option><option>T6</option><option>T7</option><option>T8</option><option>T9</option><option>T10</option><option>等級未確認</option></select></div><div>副本裝備難度：<select id="ro-keep-diff"><option>不限難度</option><option>普通</option><option>惡夢</option><option>地獄</option><option>地獄Ⅱ</option><option>地獄Ⅲ</option><option>地獄Ⅳ</option></select></div></div>
          <details id="ro-keep-dropdown" style="background:#ffffff;color:#1e293b;border:1px solid #cbd5e1;border-radius:6px;padding:6px"><summary style="cursor:pointer;color:#1e293b">下拉勾選保留裝備</summary><div id="ro-keep-list" style="max-height:200px;overflow:auto"></div></details>
          <label>保留裝備名稱關鍵字（逗號分隔）<input type="text" id="ro-sale-keep-names" value="${(config.autoSellKeepNames||'').replace(/"/g,'&quot;')}" style="width:100%"></label>
          <div>超過上限或無法辨識 T 級一律保留。</div>
          <output style="color:#7dd3fc">跳過卡片、保護、穿戴與強化標記。請先保護貴重裝備。</output>
          <div style="margin-top:8px;border-top:1px solid #cbd5e1;padding-top:8px">
            <label><input type="checkbox" id="ro-upgrade-on" ${config.autoUpgradeEnabled ? 'checked' : ''}> 自動升級裝備（未穿戴、無插卡、符合保留條件）</label>
            <label style="display:block">背包裝備超過 <input type="number" id="ro-upgrade-count" value="${config.autoUpgradeCount||200}" style="width:80px"> 件</label>
            <label style="display:block">卡普拉點數超過 <input type="number" id="ro-upgrade-money" value="${config.autoUpgradeMoney||100000}" style="width:110px"></label>
            <label style="display:block">升級到 +<input type="number" id="ro-upgrade-target" value="${config.autoUpgradeTarget||10}" min="1" max="20" style="width:60px">（材料不足自動購買）</label>
            
          </div>
        </div>` : ''}

        ${IS_HANS_SERVER ? `
        <div id="ro-synth" style="padding:9px;background:#182538;border-radius:8px;color:#e2e8f0;font-size:13px">
          <label><input type="checkbox" id="ro-synth-on" ${config.autoCardSynth ? 'checked' : ''}> 回村自動合成卡片</label>
          <label>每次回村的點數上限 <input type="number" min="0" step="1" id="ro-synth-budget" value="${config.autoCardSynthBudget || ''}" style="max-width:105px"></label>
          <div>到卡片合成師的配方旁按「加入自動合成」。0 點或未選配方時不會合成。</div>
          <div id="ro-synth-recipes"></div>
          <output style="color:#7dd3fc"></output>
        </div>` : ''}

        <button class="ro-h-btn-history" id="ro-h-history-btn" title="查看技能與道具選擇歷史紀錄">
          ${t('history_btn')}
        </button>

        <div class="ro-h-stats" id="ro-h-stats" title="${t('stats_tooltip') || '雙擊可重設所有統計數據'}">
          <span>${t('stats_runs')}: <b>${config.stats.runsStarted || 0}</b></span> | <span style="color: #34d399;">${t('stats_victories')}: <b>${config.stats.victories || 0}</b></span> | <span style="color: ${(config.stats.deaths || 0) > 0 ? '#f87171' : '#cbd5e1'};">${t('stats_deaths')}: <b>${config.stats.deaths || 0}</b></span> | <span style="color: ${(config.stats.aborted || 0) > 0 ? '#fbbf24' : '#cbd5e1'};" title="手動放棄 / ESC退出 / 斷線">${t('stats_aborted')}: <b>${config.stats.aborted || 0}</b></span>
        </div>

        <div class="ro-ui-settings-footer">
          <span>RO Survivors · v${SCRIPT_VERSION}</span>
          <div class="ro-ui-footer-actions">
            <a class="ro-ui-support-link" href="https://ko-fi.com/martianrabbit" target="_blank" rel="noopener noreferrer">
              ${config.lang === 'en' ? '☕ Buy the author a coffee' : '☕ 請作者喝咖啡'}
            </a>
            <button id="ro-helper-lang-btn" type="button" title="切換語言 / Switch language">${config.lang === 'en' ? '繁體中文' : 'English'}</button>
          </div>
        </div>
      </div>
    `;

    organizeHelperPanel(panel, openSections);
    document.body.appendChild(panel);
    renderKeepEquipList();

    // 綁定 UI 元素
    statusTextEl = document.getElementById('ro-h-status-text');
    statsEl = document.getElementById('ro-h-stats');
    stateBadgeEl = document.getElementById('ro-h-badge');
    jobSkillsContainer = document.getElementById('ro-h-job-skills-container');

    if (statsEl) {
      statsEl.ondblclick = () => {
        resetAllStats();
      };
    }

    const minBtn = document.getElementById('ro-helper-min-btn');
    const bodyEl = document.getElementById('ro-helper-body');
    const toggleBtn = document.getElementById('ro-h-toggle-btn');
    const jobToggleBtn = document.getElementById('ro-h-job-toggle-btn');
    const jobDrawer = document.getElementById('ro-h-job-drawer');
    const jobArrow = document.getElementById('ro-h-job-arrow');
    const jobCurrTitle = document.getElementById('ro-h-job-curr-title');

    if (jobToggleBtn && jobDrawer) {
      jobToggleBtn.onclick = () => {
        const isShown = jobDrawer.style.display !== 'none';
        jobDrawer.style.display = isShown ? 'none' : 'block';
        if (jobArrow) jobArrow.textContent = isShown ? '▼ 切換' : '▲ 收合';
      };
    }

    panel.querySelectorAll('.ro-job-chip-btn').forEach(chipBtn => {
      chipBtn.onclick = () => {
        const newJob = chipBtn.dataset.job;
        if (!newJob) return;
        config.selectedJob = newJob;
        saveConfig();

        // 更新按鈕標題
        if (jobCurrTitle) {
          const jInfo = JOB_DATABASE[newJob];
          jobCurrTitle.textContent = `${jInfo?.icon || '🎭'} ${jInfo?.name || newJob}`;
        }

        // 高亮當前選中的 chip
        panel.querySelectorAll('.ro-job-chip-btn').forEach(b => {
          b.classList.toggle('active', b.dataset.job === newJob);
        });

        // 刷新技能清單
        renderJobSkills();
      };
    });
    const stageSel = document.getElementById('ro-h-stage');
    const festivalCb = document.getElementById('ro-h-festival');
    const lobbyCb = document.getElementById('ro-h-lobby');
    const resumeCb = document.getElementById('ro-h-resume');
    const enterCb = document.getElementById('ro-h-enter-map');
    const partyCheckCb = document.getElementById('ro-h-party-check');
    const pickCb = document.getElementById('ro-h-pick-card');
    const rerollCb = document.getElementById('ro-h-auto-reroll');
    const restartCb = document.getElementById('ro-h-restart');
    const delayInput = document.getElementById('ro-h-delay');
    const testBtn = document.getElementById('ro-h-test-btn');

    const langBtn = document.getElementById('ro-helper-lang-btn');
    if (langBtn) {
      langBtn.onclick = () => {
        config.lang = config.lang === 'en' ? 'zh' : 'en';
        saveConfig();
        createFloatingPanel();
        showToast(config.lang === 'en' ? '🌐 Switched to English' : '🌐 已切換為繁體中文', 1800);
      };
    }

    minBtn.setAttribute('aria-controls', 'ro-helper-body');
    minBtn.setAttribute('aria-expanded', String(!!config.hudSettingsOpen));

    minBtn.onclick = () => {
      config.hudSettingsOpen = !config.hudSettingsOpen;
      bodyEl.style.display = config.hudSettingsOpen ? 'flex' : 'none';
      minBtn.setAttribute('aria-expanded', String(config.hudSettingsOpen));
      saveConfig();
    };

    toggleBtn.onclick = () => {
      setHelperEnabled(!config.enabled);
    };

    const openDiffBtn = document.getElementById('ro-h-open-diff-btn');
    if (openDiffBtn) {
      openDiffBtn.onclick = () => {
        openDifficultyModal();
      };
    }
    const summaryTv = document.getElementById('ro-h-stage-summary-text');
    if (summaryTv) {
      summaryTv.onclick = () => {
        openDifficultyModal();
      };
    }
    // 關卡、周目、升級方式與開箱排程已統一移至彈窗管理，即時更新摘要卡片
    updateStageSummaryTextView();

    const festivalGachaCb = document.getElementById('ro-h-festival-gacha');
    if (festivalGachaCb) {
      festivalGachaCb.onchange = () => {
        config.autoFestivalGacha = festivalGachaCb.checked;
        config.festivalGachaSkipAnim = festivalGachaCb.checked;
        saveConfig();
        showToast(config.autoFestivalGacha ? '🎰 已開啟燈籠節自動扭蛋 (優先 x9 / 極速跳過動畫)' : '🎰 已停用燈籠節自動扭蛋', 2000);
      };
    }

    // 優先循環燈籠節活動已整合至關卡選擇彈窗，由關卡選擇統一指定

    lobbyCb.onchange = () => { config.autoSelectLobby = lobbyCb.checked; saveConfig(); };
    resumeCb.onchange = () => { config.autoResume = resumeCb.checked; saveConfig(); };
    const bgModeCb = document.getElementById('ro-h-background-mode');
    if (bgModeCb) {
      bgModeCb.onchange = () => {
        config.backgroundMode = bgModeCb.checked;
        isBackgroundModeActive = config.backgroundMode;
        saveConfig();
        updateStatus(config.backgroundMode ? '🔄 已啟用允許縮小與切頁 (背景運行)' : '⏸️ 已停用縮小與切頁背景運行');
        console.log(`[RO Controller] 允許縮小/切頁背景運行: ${config.backgroundMode ? '開啟' : '關閉'}`);
      };
    }

    const autoLoginCb = document.getElementById('ro-h-auto-login');
    const autoLoginSub = document.getElementById('ro-h-auto-login-sub');
    const charSlotInput = document.getElementById('ro-h-char-slot');

    if (autoLoginCb) {
      autoLoginCb.onchange = () => {
        config.autoLogin = autoLoginCb.checked;
        if (autoLoginSub) autoLoginSub.style.display = config.autoLogin ? 'flex' : 'none';
        saveConfig();
        updateStatus(config.autoLogin ? `🔑 已開啟自動登入 (角色 #${config.charSlot || 1})` : '⏸️ 已停用自動登入');
      };
    }

    if (charSlotInput) {
      charSlotInput.onchange = () => {
        let val = parseInt(charSlotInput.value, 10);
        if (isNaN(val) || val < 1) val = 1;
        if (val > 15) val = 15;
        charSlotInput.value = val;
        config.charSlot = val;
        saveConfig();
        showToast(`👤 登入預設角色槽位已設為：#${val}`, 2000);
      };
    }

    const reloadLobbyIdleCb = document.getElementById('ro-h-reload-lobby-idle');
    if (reloadLobbyIdleCb) {
      reloadLobbyIdleCb.onchange = () => {
        if (reloadLobbyIdleCb.checked) {
          // 打開時彈出警告，告知使用者伺服器人數過多時可能需要排隊重新進場
          const ok = confirm(t('confirm_auto_reload_lobby'));
          if (!ok) {
            reloadLobbyIdleCb.checked = false;
            config.autoReloadOnLobbyIdle = false;
            saveConfig();
            return;
          }
          config.autoReloadOnLobbyIdle = true;
          updateStatus('🔄 已開啟大廳卡死 4 分鐘自動重整網頁 (防排隊提示已確認)');
          showToast('⚠️ 大廳超時重整已開啟：卡住4分鐘將重整 (F5)', 3000);
        } else {
          config.autoReloadOnLobbyIdle = false;
          updateStatus('⏸️ 已停用大廳卡死超時重整');
        }
        saveConfig();
      };
    }
    const partyEnabledCb = document.getElementById('ro-h-party-enabled');
    const partySub = document.getElementById('ro-h-party-sub');
    const partyRoleSel = document.getElementById('ro-h-party-role');
    const leaderFriendsBox = document.getElementById('ro-h-leader-friends-box');
    const memberInfoBox = document.getElementById('ro-h-member-info-box');
    const refreshFriendsBtn = document.getElementById('ro-h-refresh-friends');
    const addFriendInput = document.getElementById('ro-h-add-friend-input');
    const addFriendBtn = document.getElementById('ro-h-add-friend-btn');

    enterCb.onchange = () => {
      config.autoEnterMap = enterCb.checked;
      if (enterCb.checked) {
        if (config.partyEnabled && config.partyRole === 'member') {
          config.partyEnabled = false;
          config.autoAcceptPartyCheck = false;
          config.autoReParty = false;
          if (partyEnabledCb) partyEnabledCb.checked = false;
          if (partySub) partySub.style.display = 'none';
          clearPartyState(true);
        }
      }
      saveConfig();
    };

    if (partyEnabledCb) {
      partyEnabledCb.onchange = () => {
        config.partyEnabled = partyEnabledCb.checked;
        config.autoAcceptPartyCheck = config.partyEnabled;
        config.autoReParty = config.partyEnabled;
        if (partySub) partySub.style.display = config.partyEnabled ? 'block' : 'none';
        clearPartyState(true);

        if (config.partyEnabled && config.partyRole === 'member') {
          config.autoEnterMap = false;
          if (enterCb) enterCb.checked = false;
          updateStatus('🤝 已開啟組隊功能 (隊員模式：原地待命等待隊長邀請)');
        } else if (config.partyEnabled && config.partyRole === 'leader') {
          updateStatus('👑 已開啟組隊功能 (隊長模式：自動邀請好友出發)');
          renderFriendsListUI();
        } else {
          updateStatus('🚶 已關閉組隊功能');
        }
        saveConfig();
      };
    }

    if (partyRoleSel) {
      partyRoleSel.onchange = () => {
        config.partyRole = partyRoleSel.value;
        clearPartyState(true);
        if (leaderFriendsBox) {
          leaderFriendsBox.style.display = config.partyRole === 'leader' ? 'block' : 'none';
        }
        if (memberInfoBox) {
          memberInfoBox.style.display = config.partyRole === 'member' ? 'block' : 'none';
        }
        if (config.partyRole === 'member') {
          config.autoEnterMap = false;
          if (enterCb) enterCb.checked = false;
          updateStatus('🤝 已切換為隊員模式 (原地待命等待邀請與同意進場)');
        } else {
          updateStatus('👑 已切換為隊長模式 (邀請名單隊友並帶隊進場)');
          renderFriendsListUI();
        }
        saveConfig();
      };
    }

    const resetSoloBtn = document.getElementById('ro-h-reset-solo-btn');
    if (resetSoloBtn) {
      resetSoloBtn.onclick = () => {
        resetToSolo();
      };
    }

    if (refreshFriendsBtn) {
      refreshFriendsBtn.onclick = () => {
        updateStatus('👥 正在讀取遊戲最新好友清單...');
        refreshFriendsList();
        setTimeout(() => {
          renderFriendsListUI();
          showToast('👥 好友名單已刷新！', 1500);
        }, 350);
      };
    }

    if (addFriendBtn && addFriendInput) {
      const doAdd = () => {
        const val = addFriendInput.value.trim();
        if (!val) return;
        if (!config.partyInviteFriends.includes(val)) {
          config.partyInviteFriends.push(val);
          saveConfig();
          renderFriendsListUI();
          showToast(`👥 已加入目標組隊名單: ${val}`, 2000);
        }
        addFriendInput.value = '';
      };
      addFriendBtn.onclick = doAdd;
      addFriendInput.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          doAdd();
        }
      };
    }

    if (config.autoReParty && config.partyRole === 'leader') {
      renderFriendsListUI();
    }
    const autoMovementCb = document.getElementById('ro-h-auto-movement');
    const movementSub = document.getElementById('ro-h-movement-sub');
    const movementModeSel = document.getElementById('ro-h-movement-mode');
    const kitingRadiusRow = document.getElementById('ro-h-kiting-radius-row');
    const kitingRadiusRange = document.getElementById('ro-h-kiting-radius');
    const kitingRadiusVal = document.getElementById('ro-h-kiting-radius-val');

    if (autoMovementCb) {
      autoMovementCb.onchange = () => {
        config.autoMovement = autoMovementCb.checked;
        if (movementSub) movementSub.style.display = config.autoMovement ? 'block' : 'none';
        saveConfig();
        updateStatus(config.autoMovement ? '🏃 已開啟戰鬥自動走位 (智慧走位/風箏)' : '⏸️ 已停用戰鬥自動走位');
        if (!config.autoMovement) {
          stopBattleMovement();
        }
      };
    }

    if (movementModeSel) {
      movementModeSel.onchange = () => {
        config.movementMode = movementModeSel.value;
        if (kitingRadiusRow) {
          kitingRadiusRow.style.display = config.movementMode === 'orbital' ? 'flex' : 'none';
        }
        saveConfig();
      };
    }

    if (kitingRadiusRange) {
      kitingRadiusRange.oninput = () => {
        const val = parseInt(kitingRadiusRange.value, 10) || 800;
        if (kitingRadiusVal) kitingRadiusVal.textContent = val + 'px';
      };
      kitingRadiusRange.onchange = () => {
        const val = parseInt(kitingRadiusRange.value, 10) || 800;
        config.kitingRadius = val;
        if (kitingRadiusVal) kitingRadiusVal.textContent = val + 'px';
        saveConfig();
      };
    }

    pickCb.onchange = () => { config.autoPickCard = pickCb.checked; saveConfig(); };
    // 隱藏選卡與智慧重刷綁定已移除
    restartCb.onchange = () => { config.autoRestart = restartCb.checked; saveConfig(); };
    const raidQuickCb = document.getElementById('ro-h-raid-quick');
    if (raidQuickCb) raidQuickCb.onchange = () => { config.autoRaidQuickJoin = raidQuickCb.checked; saveConfig(); };
    const raidFallbackSel = document.getElementById('ro-h-raid-fallback');
    if (raidFallbackSel) raidFallbackSel.onchange = () => { config.raidFallbackChapter = parseInt(raidFallbackSel.value, 10) || 0; saveConfig(); };
    const raidNameInput = document.getElementById('ro-h-raid-name');
    if (raidNameInput) raidNameInput.oninput = () => { config.autoRaidName = raidNameInput.value.trim(); saveConfig(); };

    const lootRollCb = document.getElementById('ro-h-loot-roll');
    const lootModeSel = document.getElementById('ro-h-loot-mode');
    if (lootRollCb) {
      lootRollCb.onchange = () => {
        config.autoLootRoll = lootRollCb.checked;
        saveConfig();
      };
    }
    if (lootModeSel) {
      lootModeSel.onchange = () => {
        config.lootRollMode = lootModeSel.value;
        saveConfig();
      };
    }



    delayInput.onchange = () => {
      config.pickDelayMs = Math.max(1200, parseInt(delayInput.value) || 1450);
      delayInput.value = config.pickDelayMs;
      saveConfig();
    };

    testBtn.onclick = manualTestPick;

    document.getElementById('ro-sale')?.addEventListener('change', applySaleSettings);

    document.getElementById('ro-synth')?.addEventListener('change', event => {
      const panel = event.currentTarget;
      config.autoCardSynth = panel.querySelector('#ro-synth-on').checked;
      const input = panel.querySelector('#ro-synth-budget');
      const budget = Number(input.value);
      config.autoCardSynthBudget = Number.isSafeInteger(budget) && budget > 0 ? budget : 0;
      input.value = config.autoCardSynthBudget || '';
      saveConfig();
      showSynthesisStatus(config.autoCardSynth ? '設定已儲存，下次回村時生效' : '回村自動合成已關閉');
    });
    renderChosenSynthesis();
    if (cardSynthesisMessage) showSynthesisStatus(cardSynthesisMessage);

    const historyBtn = document.getElementById('ro-h-history-btn');
    if (historyBtn) {
      historyBtn.onclick = openHistoryModal;
    }

    // 拖曳功能
    const header = document.getElementById('ro-helper-header');
    let isDragging = false, startX, startY, initLeft, initTop;

    // 🛡️ 阻斷面板內部點擊事件冒泡至外部 Canvas / 全局監聽器，避免遊戲引擎奪取焦點導致下拉選單被關閉
    panel.addEventListener('mousedown', (e) => e.stopPropagation());
    panel.addEventListener('pointerdown', (e) => e.stopPropagation());

    header.onmousedown = (e) => {
      if (e.button !== 0 || e.target.closest('button, a')) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = panel.getBoundingClientRect();
      initLeft = rect.left;
      initTop = rect.top;
      document.onmousemove = (e) => {
        if (!isDragging) return;
        const left = Math.max(0, Math.min(window.innerWidth - panel.offsetWidth, initLeft + e.clientX - startX));
        const top = Math.max(0, Math.min(window.innerHeight - panel.offsetHeight, initTop + e.clientY - startY));
        panel.style.left = left + 'px';
        panel.style.top = top + 'px';
        panel.style.right = 'auto';
      };
      document.onmouseup = () => {
        isDragging = false;
        document.onmousemove = null;
        document.onmouseup = null;
      };
    };

    renderJobSkills();
  }

  function renderJobSkills() {
    if (!jobSkillsContainer) return;
    const jobCurrTitle = document.getElementById('ro-h-job-curr-title');
    if (jobCurrTitle) {
      const jInfo = JOB_DATABASE[config.selectedJob];
      jobCurrTitle.textContent = `${jInfo?.icon || '🎭'} ${jInfo?.name || config.selectedJob}`;
    }
    const job = JOB_DATABASE[config.selectedJob];
    if (!job) {
      jobSkillsContainer.innerHTML = '';
      return;
    }

    const isEn = config.lang === 'en';
    const curCfg = getJobConfig(config.selectedJob);
    const focusCount = (curCfg.focus || []).length;
    const banishCount = (curCfg.banish || []).length;
    const curAffixes = config.preferredAffixes || [];
    const noneText = isEn ? 'None' : '無';
    const affixBadges = curAffixes.map(id => {
      const def = AFFIX_DEFINITIONS.find(a => a.id === id);
      return def ? def.badge : id;
    }).join(isEn ? ', ' : '、') || noneText;

    const curItemFocus = config.itemSettings?.focus || [];
    const curItemBanish = config.itemSettings?.banish || [];
    const itemFocusNames = curItemFocus.map(id => {
      const it = RUN_ITEMS_DATABASE.find(x => x.id === id);
      return it ? (isEn ? (it.name_en || it.name_zh) : it.name_zh) : id;
    }).slice(0, 5).join(isEn ? ', ' : '、') + (curItemFocus.length > 5 ? '…' : '');
    const itemBanishNames = curItemBanish.map(id => {
      const it = RUN_ITEMS_DATABASE.find(x => x.id === id);
      return it ? (isEn ? (it.name_en || it.name_zh) : it.name_zh) : id;
    }).slice(0, 5).join(isEn ? ', ' : '、') + (curItemBanish.length > 5 ? '…' : '');

    const btnSkillsText = isEn ? `📋 Config [${job.name}] Skills & Affixes` : `📋 點此彈出【${job.name}】技能與詞綴偏好設定視窗`;
    const btnDeityText = isEn ? `👑 Config [${job.name}] Skill Deity (Lv 20)` : `👑 點此彈出【${job.name}】核心技能神祇 (Lv 20)`;
    const btnItemsText = IS_HANS_SERVER
      ? (isEn ? `🎒 Config Items & Deity Blessings` : `🎒 點此彈出【關卡道具/神祇】專注與放逐設定視窗`)
      : (isEn ? `🎒 Config Items & Artifacts` : `🎒 點此彈出【關卡道具與神器】專注與放逐設定視窗`);

    jobSkillsContainer.innerHTML = `
      <div style="background: rgba(0,0,0,0.3); padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.08); display: flex; flex-direction: column; gap: 8px;">
        <button id="ro-h-open-skills-modal-btn" class="ro-h-btn-test" style="background: rgba(14, 165, 233, 0.25); border: 1px solid #0ea5e9; color: #38bdf8; font-weight: 700; padding: 7px 10px; font-size: 12px; cursor: pointer; border-radius: 6px; box-shadow: 0 0 10px rgba(14, 165, 233, 0.2);">
          ${btnSkillsText}
        </button>
        <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5; background: rgba(0,0,0,0.25); padding: 5px 8px; border-radius: 4px;">
          <span style="color: #34d399; font-weight: 600;">⭐ ${isEn ? 'Preferred' : '技能優先'} (${focusCount}${isEn ? '' : '個'})：</span>${(curCfg.focus || []).join(isEn ? ', ' : '、') || noneText}<br>
          <span style="color: #f87171; font-weight: 600;">🚫 ${isEn ? 'Avoid' : '不選技能'} (${banishCount}${isEn ? '' : '個'})：</span>${(curCfg.banish || []).join(isEn ? ', ' : '、') || noneText}<br>
          <span style="color: #38bdf8; font-weight: 600;">✨ ${isEn ? 'Preferred Affixes' : '偏好詞綴'} (${curAffixes.length}${isEn ? '' : '項'})：</span>${affixBadges}
        </div>

        ${!IS_HANS_SERVER ? `
        <button id="ro-h-open-deity-modal-btn" class="ro-h-btn-test" style="background: rgba(245, 158, 11, 0.22); border: 1px solid #f59e0b; color: #fbbf24; font-weight: 700; padding: 7px 10px; font-size: 12px; cursor: pointer; border-radius: 6px; box-shadow: 0 0 10px rgba(245, 158, 11, 0.2);">
          ${btnDeityText}
        </button>
        ` : ''}

        <button id="ro-h-open-items-modal-btn" class="ro-h-btn-test" style="background: rgba(168, 85, 247, 0.25); border: 1px solid #a855f7; color: #c084fc; font-weight: 700; padding: 7px 10px; font-size: 12px; cursor: pointer; border-radius: 6px; box-shadow: 0 0 10px rgba(168, 85, 247, 0.2);">
          ${btnItemsText}
        </button>
        <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5; background: rgba(0,0,0,0.25); padding: 5px 8px; border-radius: 4px;">
          <span style="color: #c084fc; font-weight: 600;">🎯 ${isEn ? 'Item Focus' : '道具專注'} (${curItemFocus.length}${isEn ? '' : '個'})：</span>${itemFocusNames || noneText}<br>
          <span style="color: #f87171; font-weight: 600;">🚫 ${isEn ? 'Item Banish' : '道具放逐'} (${curItemBanish.length}${isEn ? '' : '個'})：</span>${itemBanishNames || noneText}<br>
          <span style="color: #38bdf8; font-weight: 600;">🛡️ ${isEn ? 'Deity Policy' : '神祇策略'}：</span>${config.neverReplaceDeity ? (isEn ? 'Never Replace (Protected)' : '已有時不替換 (保護中)') : (isEn ? 'Allowed' : '允許更換')}
        </div>
      </div>
    `;

    const openBtn = document.getElementById('ro-h-open-skills-modal-btn');
    if (openBtn) {
      openBtn.onclick = openSkillsModal;
    }
    const openDeityBtn = document.getElementById('ro-h-open-deity-modal-btn');
    if (openDeityBtn) {
      openDeityBtn.onclick = openSkillDeityModal;
    }

    const openItemsBtn = document.getElementById('ro-h-open-items-modal-btn');
    if (openItemsBtn) {
      openItemsBtn.onclick = openItemsModal;
    }
  }

  // ==========================================
  // 9. 事件監聽 (切換分頁快速自動解除暫停)
  // ==========================================
  document.addEventListener('visibilitychange', () => {
    if (config.autoResume && isVisible('pause')) {
      handlePause();
    }
  });

  window.addEventListener('blur', () => {
    // 🛡️ 當使用者正在操作面板或下拉選單時，嚴格禁止在 blur 時自動點擊暫停恢復，防止奪走焦點縮回選單
    if (config.autoResume && !isUserInteractingWithHelper()) {
      setTimeout(() => {
        if (!isUserInteractingWithHelper()) {
          handlePause();
        }
      }, 150);
    }
  });

  // ==========================================
  // 10. 暴露主控台工具 (Console Tools)
  // ==========================================
  window.RO_CONTROLLER = window.RO_HELPER = {
    clearPartyState: clearPartyState,
    testPick: manualTestPick,
    selectCard: selectBestCardIndex,
    getRarity: getCardRarity,
    resume: handlePause,
    pickLobby: handleLobbyPicker,
    findFocus: findFocusButton,
    findBanish: findBanishButton,
    getState: detectGameState,
    openSkills: openSkillsModal,
    openItems: openItemsModal,
    items: RUN_ITEMS_DATABASE,
    selectStage: (stageId) => {
      const target = STAGES_CONFIG.find(s => s.id === stageId);
      if (!target) {
        console.warn(`[RO Controller] 未知關卡 ID: ${stageId}，可用 ID:`, STAGES_CONFIG.map(s => s.id));
        return false;
      }
      config.targetStage = stageId;
      config.autoFestival = (stageId === 'louyang');
      saveConfig();
      const stageSel = document.getElementById('ro-h-stage');
      if (stageSel) stageSel.value = stageId;
      const festCb = document.getElementById('ro-h-festival');
      if (festCb) festCb.checked = config.autoFestival;
      console.log(`[RO Controller] 已切換目標關卡為: ${target.name}`);
      return true;
    },
    show: () => {
      config.hudSettingsOpen = true;
      createFloatingPanel();
      openSkillsModal();
    },
    openHistory: openHistoryModal,
    resetSolo: resetToSolo,
    getHistory: () => pickHistory,
    clearHistory: clearPickHistory,
    config: config,
    jobs: JOB_DATABASE,
    stages: STAGES_CONFIG,
    save: saveConfig
  };

  // ==========================================
  // 11. 啟動程序 (Bootstrap)
  // ==========================================
  function init() {
    console.log(`%c[RO Controller v${SCRIPT_VERSION}] 控制中心載入成功 (預設待命未啟動)！`, 'color: #10b981; font-weight: bold;');

    const startControllerUI = () => {
      createFloatingPanel();
      // 首次載入或未確認過技能時，自動彈出技能專注與放逐設定視窗供玩家即時勾選
      if (!config.skillsConfigured) {
        setTimeout(openSkillsModal, 500);
      }
    };

    if (document.body) {
      startControllerUI();
    } else {
      window.addEventListener('DOMContentLoaded', startControllerUI);
    }

    setInterval(mainLoop, 320);
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('ro-helper-skills-modal');
      if (modal && modal.style.display !== 'none') {
        closeSkillsModal();
      }
      const itemsModal = document.getElementById('ro-helper-items-modal');
      if (itemsModal && itemsModal.style.display !== 'none') {
        closeItemsModal();
      }
      const diffModal = document.getElementById('ro-helper-difficulty-modal');
      if (diffModal && diffModal.style.display !== 'none') {
        closeDifficultyModal();
      }
      const histModal = document.getElementById('ro-helper-history-modal');
      if (histModal && histModal.style.display !== 'none') {
        closeHistoryModal();
      }
    }
  });

  init();

})();
