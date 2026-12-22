// 綜合配對：「⚡ 我能打的都可以」本身就是送出配對（不是篩選鈕），排不進去要換難度；綜合配對池不能被當成單副本取消
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync('ro-survivors-helper.user.js', 'utf8');
const start = source.indexOf('  // ==== 副本不能打時改打一般關卡 開始');
const end = source.indexOf('  function handleEnterMap()', start);
assert.ok(start > 0 && end > start);
const hs = source.indexOf('  let raidLastClickAt = 0;'), he = source.indexOf('  // ==== 副本導航 (raid navigation) 開始', hs);
assert.ok(hs > 0 && he > hs);
const helpers = source.slice(hs, he);
const names = /const RAID_NAMES = \{[\s\S]*?\};/.exec(source);
assert.ok(names, 'RAID_NAMES');

let NOW = 1e12;
function setup({ state = {}, diffs = [0, 1, 2] } = {}) {
  const { window } = new JSDOM(`<body class="in-lobby"><div id="ch-tabs"><button data-chtab="99" class="primary">副本</button></div>
    <div id="raidshop"><div id="rs-bar"><button class="ro-btn small primary" data-rgf="all">全部</button><button id="any" class="ro-btn small">⚡ 我能打的都可以</button></div>
    <div id="rs-list"><button data-rid="r1" class="sel">獸人的記憶</button><button data-rid="r2">章魚洞穴</button></div>
    <select id="rg-q-diff">${diffs.map(d => `<option value="${d}">${d}</option>`).join('')}</select>
    <button id="rg-quick" disabled>⚡ 快速加入</button></div></body>`);
  window.HTMLElement.prototype.getBoundingClientRect = function () { return { width: this.closest('.hidden') ? 0 : 10, height: this.closest('.hidden') ? 0 : 10 }; };
  const env = { clicks: [], toasts: [], statuses: [], gameToasts: [] };
  const row = { ok: true, dmax: 2, hu: [0, 0, 0, 0, 0], hday: 1, dused: 0, dday: 1 };
  const full = { on: true, closed: false, infoAt: NOW, info: { qd: true, raids: { r1: { ...row }, r2: { ...row } } }, g: null, pool: null, sel: 'r1', qdiff: 2, meAid: 1, ...state };
  const select = window.document.getElementById('rg-q-diff');
  select.value = String(full.qdiff);
  select.addEventListener('change', () => { full.qdiff = Number(select.value); });
  window.document.getElementById('any').addEventListener('click', () => { env.clicks.push('any'); if (env.serverAccepts) full.pool = { rids: ['r1', 'r2'], diff: full.qdiff }; });
  window.RO_RAIDUI = { state: () => full, mt: () => '', ask: () => {}, open: () => {} };
  window.RO_RAID = { toast: m => env.gameToasts.push(m), inRaid: () => false };
  window.RO_RAIDNPC = { isOpen: () => true, close: () => {} };
  const cfg = { enabled: true, autoRaidQuickJoin: true, autoRaidName: '', targetChapter: 0, targetStage: 'auto', raidFallbackChapter: 0, raidClimbDifficulty: true };
  const api = Function('window', 'document', 'Date', 'config', 'IS_HANS_SERVER', 'STAGES_CONFIG', 'showToast', 'updateStatus', 'SCRIPT_VERSION', 'detectGameState', 'performance',
    `${helpers}\nconst isShopWindowOpen = () => false, noteRaidRunStarted = () => {};\n${source.slice(start, end)}\nreturn { raidQuickJoinTick, raidSingleQueueName, raidDifficultyToPlay, raidBlockReason };`
  )(window, window.document, { now: () => NOW }, cfg, true, [], t => env.toasts.push(t), t => env.statuses.push(t), 'test', () => 'LOBBY', { now: () => NOW });
  return { ...api, env, state: full, window };
}
const tick = (t, ms = 1000) => { NOW += ms; return t.raidQuickJoinTick(); };

// 1. 綜合配對池（好幾個副本）不是單副本，不能取消
{
  const t = setup();
  assert.equal(t.raidSingleQueueName({ pool: { rids: ['r1', 'r2', 'r3'], diff: 2 } }), '');
  assert.ok(t.raidSingleQueueName({ pool: { rids: ['r1'], diff: 2 } }), 'one raid in the pool is a single queue');
}

// 2. 按「我能打的都可以」就進配對池：不重按、不取消
{
  const t = setup();
  t.env.serverAccepts = true;
  for (let i = 0; i < 20; i++) tick(t);
  assert.deepEqual(t.env.clicks, ['any'], 'one press joins the pool');
  assert.ok(t.state.pool, 'still queued, not cancelled');
}

// 3. 伺服器不收（這個難度排不進去）：3 次後換下一個難度，再按就排進去
{
  const t = setup();
  t.env.serverAccepts = false;
  for (let i = 0; i < 40 && t.state.qdiff === 2; i++) tick(t);
  assert.equal(t.env.clicks.length, 3, 'three presses at the hardest difficulty');
  assert.equal(t.state.qdiff, 1, 'moves down one difficulty');
  t.env.serverAccepts = true;
  for (let i = 0; i < 10; i++) tick(t);
  assert.equal(t.env.clicks.length, 4);
  assert.equal(t.state.pool.diff, 1);
}
// 4. 入場費不夠：這個難度以上先不排；連普通都付不起就去刷關卡，10 分鐘後再回來
{
  const t = setup();
  tick(t);
  t.window.RO_RAID.toast('卡普拉點數不夠付入場費。（入場費 500，你有 100）');
  assert.equal(t.env.gameToasts.length, 1, 'the game still shows its message');
  assert.equal(t.raidDifficultyToPlay(t.state), 1, 'skips the difficulty it cannot pay for');
  t.state.qdiff = 0;
  t.window.RO_RAID.toast('卡普拉點數不夠付入場費。');
  assert.match(t.raidBlockReason(), /入場費/, 'nothing affordable: go farm stages');
  NOW += 10 * 60000 + 1;
  assert.equal(t.raidBlockReason(), '', 'back to the raid after 10 minutes');
  assert.equal(t.raidDifficultyToPlay(t.state), 2);
}
console.log('raid-any-queue: PASS');
