// 副本難度裝（惡夢、地獄）：勾選的難度不會被自動賣掉，其他裝備照常賣
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync('ro-survivors-helper.user.js', 'utf8').replace(/\r\n/g, '\n');
const start = source.indexOf('  // HANS merchant automation.');
const code = source.slice(start, source.indexOf('  let raidLastClickAt = 0;', start));
assert.ok(start > 0 && code.includes('function merchantTick'));

// [名稱, 背包格子的難度標記]
const GEAR = [
  ['鏡盾・改³', ''], ['鏡盾・副本T10・惡夢', 's-dg1'], ['鏡盾・副本T10・地獄', 's-dg2'], ['鏡盾・副本T10・地獄Ⅱ', 's-dg3'],
  ['鏡盾・副本T10・地獄Ⅲ', 's-dg4'], ['鏡盾・副本T10・地獄Ⅳ', 's-dg5'], ['鏡盾・四章T10', 's-dg6'],
];

function sell(keep, { hasMarks = true } = {}) {
  const { window } = new JSDOM(`<button id="lobby-char"></button>
    <div id="charpanel" hidden><button id="cp-back"></button><button class="tab-btn active" data-tab="inv"></button><button id="bgf-inv-btn" aria-expanded="true"></button>
      <div id="bgf-inv">${['t0', 't1'].map(k => `<select data-bk="${k}">${[1, 11].map(t => `<option value="${t}">T${t}</option>`).join('')}</select>`).join('')}
        <select data-bk="set"><option value=""></option></select><select data-bk="mk"><option value=""></option><option value="dg">副本難度裝 惡夢</option></select></div>
      <div><div class="inv-filters"><button class="active" data-f="all"></button></div><div id="cp-inventory"></div></div><div id="detail"></div></div>
    <button id="lobby-prompt">和裝備商人交談</button>
    <div class="shop-window" hidden><div class="ro-title">裝備商人</div><div id="shop-sell"><div id="shop-filters"><b class="active" data-f="all"></b></div>
      <div id="shop-quality">${['普通', '優良', '稀有', '史詩', '傳說'].map((n, q) => `<button class="q-chip" data-q="${q}">${n} <small>0</small></button>`).join('')}</div>
      <div id="shop-info"></div><div id="shop-items"></div><span id="shop-total"></span><span id="shop-kafra">10</span><button id="shop-sell-btn"></button><button id="shop-close"></button></div></div>`);
  const { document } = window, $ = s => document.querySelector(s);
  Object.defineProperty(window.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  window.HTMLElement.prototype.getClientRects = function () { return this.closest('[hidden]') ? [] : [{}]; };

  const drawBag = () => {
    $('#cp-inventory').innerHTML = GEAR.map(([, mark], uid) => `<div class="item-cell q1" data-uid="${uid}"><img>${mark && hasMarks ? `<span class="bgp"><i class="${mark}"></i></span>` : ''}</div>`).join('');
    for (const cell of $('#cp-inventory').children) cell.onclick = () => {
      $('#cp-inventory .sel')?.classList.remove('sel');
      cell.classList.add('sel');
      $('#detail').innerHTML = '優良 Tier 10<button id="cp-safe">🔒 上鎖</button>';
    };
  };
  $('#lobby-char').onclick = () => { $('#charpanel').hidden = false; drawBag(); };
  $('#cp-back').onclick = () => { $('#charpanel').hidden = true; };
  document.querySelectorAll('#bgf-inv select').forEach(s => { s.onchange = drawBag; });
  $('#lobby-prompt').onclick = () => { $('.shop-window').hidden = false; };
  $('#shop-items').innerHTML = GEAR.map((_, uid) => `<div class="item-cell shop-cell q1" data-uid="${uid}"><img src="assets/items/1.png"><span class="price">65</span></div>`).join('');
  for (const cell of $('#shop-items').children) cell.onclick = () => {
    cell.classList.toggle('picked');
    $('#shop-info').textContent = `${GEAR[cell.dataset.uid][0]} · 優良 · 65 卡普拉點數`;
    const n = document.querySelectorAll('.picked').length;
    $('#shop-total').textContent = n ? `已選 ${n} 個 · ${65 * n} 卡普拉點數` : '';
  };

  const config = { enabled: true, autoSellEnabled: true, autoSellKeepDifficulties: keep };
  const tick = Function('window', 'document', 'config', 'getComputedStyle', 'MutationObserver', 'Event', 'saveConfig', `${code}\nreturn merchantTick;`)(
    window, document, config, () => ({ visibility: 'visible' }), window.MutationObserver, window.Event, () => {});
  for (let i = 0; i < 3; i++) tick();
  return [...document.querySelectorAll('.picked')].map(c => Number(c.dataset.uid));
}

assert.deepEqual(sell([1, 2, 3, 4, 5]), [0, 6], 'every difficulty is kept, ordinary gear is sold');
assert.deepEqual(sell([2, 3, 4, 5]), [0, 1, 6], 'only the unticked difficulty is sold');
assert.deepEqual(sell([]), [0, 1, 2, 3, 4, 5, 6], 'nothing ticked: same as before');
assert.deepEqual(sell([1, 2, 3, 4, 5], { hasMarks: false }), [0, 6], 'the name at the merchant is a second check');

console.log('keep-difficulty-gear: PASS');
