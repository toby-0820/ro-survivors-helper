const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync('ro-survivors-helper.user.js', 'utf8');
const start = source.indexOf('  // ==== 副本不能打時改打一般關卡 開始');
const end = source.indexOf('  function handleEnterMap()', start);
assert.ok(start > 0 && end > start);

const npcStart = source.indexOf('  function isCaptainPrompt(text) {');
const npcCode = source.slice(npcStart, source.indexOf('  /**', source.indexOf('  function findNpcLabel(', npcStart)));
assert.ok(npcStart > 0 && npcCode.includes('findNpcLabel'));

const STAGES = [{ id: 'auto', index: -1, chapter: 0 }, { id: 'sewer', index: 1, chapter: 1 }, { id: 'c2_nif', index: 4, chapter: 2 }];
const done = { ok: false, done: true, why: 'rdDone' };
const ready = { ok: true };
const NOW = 1e12;

function setup({ config = {}, state = {}, mt = '', windowOpen = false } = {}) {
  const { window } = new JSDOM(`<body class="in-lobby"><div id="ch-tabs">
    <button data-chtab="1">第一章</button><button data-chtab="2">第二章</button><button data-chtab="3">第三章 🔒</button>
    <button data-chtab="99" class="primary">副本</button></div>
    <div id="raidshop" class="${windowOpen ? '' : 'hidden'}"><div id="rs-list"><button data-rid="r1">獸人的記憶</button><button data-rid="r2">章魚洞穴</button></div></div></body>`);
  window.HTMLElement.prototype.getBoundingClientRect = function () { return { width: this.closest('.hidden') ? 0 : 10, height: this.closest('.hidden') ? 0 : 10 }; };
  const env = { now: NOW, asks: 0, closed: 0, toasts: [], clicks: [], mt };
  window.document.addEventListener('click', e => env.clicks.push(e.target.dataset.rid || e.target.dataset.chtab || e.target.id));
  const full = { on: true, closed: false, infoAt: NOW, info: { raids: { r1: ready, r2: ready } }, g: null, pool: null, sel: 'r1', qdiff: 0, ...state };
  window.RO_RAIDUI = { state: () => full, mt: () => env.mt, ask: () => { env.asks++; } };
  const shop = window.document.getElementById('raidshop');
  window.RO_RAIDNPC = { isOpen: () => !shop.classList.contains('hidden'), close: () => { env.closed++; shop.classList.add('hidden'); } };
  const cfg = { enabled: true, autoRaidQuickJoin: true, autoRaidName: '', targetChapter: 0, targetStage: 'auto', raidFallbackChapter: 0, raidClimbDifficulty: false, ...config };
  const api = Function('window', 'document', 'Date', 'config', 'IS_HANS_SERVER', 'STAGES_CONFIG', 'showToast', 'updateStatus', 'SCRIPT_VERSION', 'detectGameState',
    `let raidLastClickAt = 0, raidAnyFilterDone = false;\n${npcCode}\n${source.slice(start, end)}\nreturn { isCaptainPrompt, findNpcLabel, raidBlockReason, raidQuickJoinTick, stageChapterToPlay, canFarmWhileQueued, raidQueueInRunTick, raidDifficultyToPlay, rotateSlowRaidQueue, raidChoices };`
  )(window, window.document, { now: () => env.now }, cfg, true, STAGES, t => env.toasts.push(t), () => {}, 'test', () => 'LOBBY');
  return { ...api, env, state: full, window };
}

// 還能打、資料沒到、在團裡或配對中：照常打副本
assert.equal(setup().raidBlockReason(), '');
assert.equal(setup({ state: { info: null } }).raidBlockReason(), '');
assert.equal(setup({ state: { info: { raids: { r1: done } }, pool: { rids: ['r1'] } } }).raidBlockReason(), '');
assert.equal(setup({ state: { info: { raids: { r1: { ok: false, why: 'rdBusy' } } } } }).raidBlockReason(), '');

// 維修：關掉副本視窗、只通知一次、放行一般關卡；恢復後自動切回副本
{
  const t = setup({ mt: '伺服器即將維修', windowOpen: true });
  assert.equal(t.raidQuickJoinTick(), true);
  assert.equal(t.env.closed, 1);
  assert.equal(t.raidQuickJoinTick(), false);
  assert.equal(t.env.toasts.length, 1);
  t.env.mt = '';
  assert.equal(t.raidBlockReason(), '');
  assert.equal(t.raidQuickJoinTick(), true, 'should return to the raid flow');
}

// 次數：全部打完才切；只剩一個沒打完就換去打那一個
assert.match(setup({ state: { info: { raids: { r1: done, r2: done } } } }).raidBlockReason(), /次數已用完/);
{
  const t = setup({ windowOpen: true, state: { info: { raids: { r1: done, r2: ready } } } });
  assert.equal(t.raidQuickJoinTick(), true);
  assert.deepEqual(t.env.clicks, ['r2']);
}

// 指定副本打完就切，不看別的副本
assert.match(setup({ config: { autoRaidName: '獸人' }, state: { info: { raids: { r1: done, r2: ready } } } }).raidBlockReason(), /次數已用完/);

// 玩家選惡夢、地獄時看該難度自己的次數
{
  const raids = { r1: { ...done, dmax: 3, dused: 1, dday: 1, hu: [1, 0, 0, 0], hday: 1 } };
  const at = qdiff => setup({ state: { qdiff, info: { qd: true, raids } } }).raidBlockReason();
  assert.match(at(1), /用完/);
  assert.match(at(2), /用完/);
  assert.equal(at(3), '');
  assert.match(at(4), /用完/, 'locked difficulty is not playable');
}

// 沒開放：剛連線先等 30 秒
{
  const t = setup({ state: { on: false } });
  assert.equal(t.raidBlockReason(), '');
  for (let i = 0; i < 16; i++) { t.env.now += 2000; t.raidBlockReason(); }
  assert.match(t.raidBlockReason(), /沒有開放/);
}

// 資料過期才重問，而且有間隔；隔天次數重置靠這個發現
{
  const t = setup({ state: { infoAt: NOW - 61000 } });
  t.raidBlockReason(); t.raidBlockReason();
  assert.equal(t.env.asks, 1);
  t.env.now += 11000; t.raidBlockReason();
  assert.equal(t.env.asks, 2);
}

// 章節：自動選最高已解鎖，或用指定關卡／備援章節；上鎖的不選
assert.equal(setup().stageChapterToPlay(), 2);
assert.equal(setup({ config: { targetStage: 'sewer' } }).stageChapterToPlay(), 1);
assert.equal(setup({ config: { targetChapter: 99, raidFallbackChapter: 1 } }).stageChapterToPlay(), 1);
assert.equal(setup({ config: { raidFallbackChapter: 3 } }).stageChapterToPlay(), 2);
assert.equal(setup({ config: { targetChapter: 1 } }).stageChapterToPlay(), 1);
assert.equal(setup({ config: { autoRaidQuickJoin: false, targetChapter: 0 } }).stageChapterToPlay(), 0);

// 選「留在大廳等」就不切換
assert.equal(setup({ mt: '維修', config: { raidFallbackChapter: -1 } }).raidBlockReason(), '');

// 排隊 2 分鐘沒配到：收掉視窗但保留配對，放行去刷關卡
const pool = { rids: ['r1'] };
{
  const t = setup({ windowOpen: true, state: { pool } });
  t.raidQuickJoinTick();
  assert.equal(t.env.closed, 0, 'wait in the lobby first');
  t.env.now += 60000; t.raidQuickJoinTick();
  assert.equal(t.env.closed, 0);
  t.env.now += 61000;
  assert.equal(t.raidQuickJoinTick(), true);
  assert.equal(t.env.closed, 1);
  assert.equal(t.raidQuickJoinTick(), false, 'stage flow takes over');
  assert.equal(t.canFarmWhileQueued(), true);
  assert.ok(!t.env.clicks.includes('rg-unq'), 'must stay in the queue');

  // 關卡中配到團：按一次準備；倒數時不再去刷關卡
  const body = t.window.document.body;
  body.classList.remove('in-lobby');
  t.env.now += 1000;
  const me = { aid: 7, ready: false };
  Object.assign(t.state, { pool: null, meAid: 7, g: { gid: 1, leader: 1, state: 'recruit', members: [{ aid: 1 }, me] } });
  t.window.RO_RAIDUI.open = () => body.insertAdjacentHTML('beforeend', '<button id="rg-w-ready">準備好了</button><button id="rg-w-close">收起</button>');
  t.raidQueueInRunTick(); t.raidQueueInRunTick();
  assert.equal(t.env.clicks.filter(c => c === 'rg-w-ready').length, 1);
  me.ready = true;
  t.env.now += 6000;
  t.raidQueueInRunTick();
  assert.equal(t.env.clicks.filter(c => c === 'rg-w-ready').length, 1, 'must not toggle ready off');
  assert.ok(t.env.clicks.includes('rg-w-close'));
  assert.equal(t.canFarmWhileQueued(), true);
  t.state.g.state = 'count';
  assert.equal(t.canFarmWhileQueued(), false);
  t.state.g = { ...t.state.g, state: 'recruit', leader: 7 };
  assert.equal(t.canFarmWhileQueued(), false, 'leader stays to depart');
}

// 伺服器在進關卡後取消配對：下次先等 3 分鐘
{
  const t = setup({ state: { pool } });
  t.canFarmWhileQueued(); t.env.now += 121000; t.raidQuickJoinTick();
  t.window.document.body.classList.remove('in-lobby');
  Object.assign(t.state, { pool: null, infoAt: t.env.now + 500 });
  t.env.now += 1000; t.raidQueueInRunTick();
  t.window.document.body.classList.add('in-lobby');
  t.canFarmWhileQueued(); t.state.pool = pool; t.canFarmWhileQueued();
  t.env.now += 60000; assert.equal(t.canFarmWhileQueued(), false);
  t.env.now += 121000; assert.equal(t.canFarmWhileQueued(), true);
}

// 選「留在大廳等」就一直等
{
  const t = setup({ config: { raidFallbackChapter: -1 }, state: { pool } });
  t.canFarmWhileQueued(); t.env.now += 600000;
  assert.equal(t.canFarmWhileQueued(), false);
}

// 從已解鎖的最高難度打起，往下補到普通打滿才停
{
  const climb = { raidClimbDifficulty: true };
  const raid = { ok: true, dmax: 3, dused: 0, dday: 1, hu: [0, 0, 0, 0], hday: 1 };
  const t = setup({ config: climb, state: { info: { qd: true, raids: { r1: raid } } } });
  assert.equal(t.raidDifficultyToPlay(t.state), 3, 'hardest unlocked first');
  raid.hu = [0, 1, 0, 0]; assert.equal(t.raidDifficultyToPlay(t.state), 2);
  raid.dmax = 4; assert.equal(t.raidDifficultyToPlay(t.state), 4, 'newly unlocked level comes first');
  raid.hu = [1, 1, 1, 0]; assert.equal(t.raidDifficultyToPlay(t.state), 1);
  raid.dused = 1; assert.equal(t.raidDifficultyToPlay(t.state), 0);
  assert.equal(t.raidBlockReason(), '');
  Object.assign(raid, done); assert.match(t.raidBlockReason(), /用完/, 'locked levels are not attempted');

  // 先換難度再按快速加入；一直排不進去就跳過，換下一個副本
  const raids = { r1: { ...done, dmax: 1, dused: 0, dday: 1, hused: 0 }, r2: { ...done, dmax: 1, dused: 0, dday: 1, hused: 0 } };
  const u = setup({ windowOpen: true, config: climb, state: { info: { qd: true, raids } } });
  const shop = u.window.document.getElementById('raidshop');
  shop.insertAdjacentHTML('beforeend', '<select id="rg-q-diff"><option value="0">0</option><option value="1">1</option></select><button id="any">⚡ 我能打的都可以</button><button id="rg-quick">⚡ 快速加入</button>');
  shop.querySelector('select').onchange = e => { u.state.qdiff = +e.target.value; };
  u.raidQuickJoinTick();
  assert.equal(u.state.qdiff, 1);
  assert.deepEqual(u.env.clicks, []);
  for (let i = 0; i < 4; i++) { u.env.now += 3000; u.raidQuickJoinTick(); }
  assert.equal(u.env.clicks.filter(c => c === 'rg-quick').length, 3);
  assert.match(u.raidBlockReason(), /都排不進去/);
  u.env.now += 10 * 60000; u.state.infoAt = u.env.now;
  assert.equal(u.raidBlockReason(), '', 'tried again later');
}

// 依遊戲真正的畫面：目前難度打完時「快速加入」是鎖住的，難度選單只反映選到的副本
{
  const raids = {
    r1: { ...done, dmax: 1, dused: 0, dday: 1, hu: [0, 0, 0, 0], hday: 1 },
    r2: { ...done, dmax: 3, dused: 0, dday: 1, hu: [0, 0, 0, 0], hday: 1 },
  };
  const game = (options = {}) => {
    const t = setup({ windowOpen: true, config: { raidClimbDifficulty: true }, state: { info: { qd: true, raids } } });
    const doc = t.window.document, shop = doc.getElementById('raidshop');
    const bar = doc.createElement('div'), card = doc.createElement('div');
    shop.append(bar, card);
    const used = (m, d) => (d === 1 ? m.dused : m.hu[d - 2]);
    const can = d => { const m = raids[t.state.sel]; return d === 0 ? m.ok : m.dmax >= d && used(m, d) < 1 && !(options.refuse || []).includes(d); };
    const render = () => {
      bar.innerHTML = '<button id="any">⚡ 我能打的都可以</button>';
      card.innerHTML = `<select id="rg-q-diff">${[0, 1, 2, 3, 4, 5].map(d => `<option value="${d}"${can(d) ? '' : ' disabled'}${d === t.state.qdiff ? ' selected' : ''}>難度</option>`).join('')}</select><button id="rg-quick"${can(t.state.qdiff) ? '' : ' disabled'}>⚡ 快速加入</button>`;
      card.querySelector('select').onchange = e => { t.state.qdiff = +e.target.value; render(); };
    };
    doc.querySelectorAll('#rs-list [data-rid]').forEach(b => { b.onclick = () => { t.state.sel = b.dataset.rid; render(); }; });
    render();
    return { ...t, tick: () => { t.env.now += 3000; t.raidQuickJoinTick(); } };
  };

  const t = game();
  for (let i = 0; i < 4; i++) t.tick();
  assert.equal(t.state.sel, 'r2', 'the raid with the hardest open difficulty');
  assert.equal(t.state.qdiff, 3);
  assert.deepEqual(t.env.clicks, ['r2', 'any', 'rg-quick']);

  // 選單鎖著資料說能打的難度：往下一個難度，不可卡住
  const u = game({ refuse: [3] });
  for (let i = 0; i < 9; i++) u.tick();
  assert.equal(u.state.qdiff, 2);
  assert.ok(u.env.clicks.includes('rg-quick'));
}

// 整晚卡住的情況：伺服器沒給次數、惡夢其實打完了，怎麼按都排不進去
{
  const noCounts = { ...done, dmax: 1 };
  const t = setup({ windowOpen: true, config: { raidClimbDifficulty: true }, state: { qdiff: 1, info: { qd: true, raids: { r1: noCounts, r2: noCounts } } } });
  const shop = t.window.document.getElementById('raidshop');
  shop.insertAdjacentHTML('beforeend', '<button id="any">⚡ 我能打的都可以</button><button id="rg-quick">⚡ 快速加入</button>');
  shop.querySelectorAll('[data-rid]').forEach(b => { b.onclick = () => { t.state.sel = b.dataset.rid; }; });
  for (let i = 0; i < 20; i++) { t.env.now += 3000; t.raidQuickJoinTick(); }
  assert.match(t.raidBlockReason(), /都排不進去/, 'every refused difficulty is skipped within a minute');
  assert.equal(t.env.closed, 1);
  assert.equal(t.raidQuickJoinTick(), false, 'stages take over');
}

// 防呆：任何原因卡在大廳 3 分鐘就去刷關，15 分鐘後再回來試；有在配對就不算卡住
for (const broken of [{}, { info: null }]) {
  const t = setup({ windowOpen: true, state: broken });
  const run = seconds => { for (let i = 0; i < seconds; i++) { t.env.now += 1000; t.raidQuickJoinTick(); } };
  run(170);
  assert.equal(t.raidBlockReason(), '');
  run(20);
  assert.match(t.raidBlockReason(), /排不進去/);
  assert.equal(t.env.closed, 1);
  t.env.now += 15 * 60000; t.state.infoAt = t.env.now;
  assert.equal(t.raidBlockReason(), '', 'raids are tried again');
  t.state.pool = { rids: ['r1'], diff: 0 };
  run(400);
  assert.equal(t.raidBlockReason(), '');
}
{
  const t = setup({ windowOpen: true, config: { raidFallbackChapter: -1 } });
  for (let i = 0; i < 400; i++) { t.env.now += 1000; t.raidQuickJoinTick(); }
  assert.equal(t.raidBlockReason(), '', 'the player chose to stay in the lobby');
}

// 排隊中要去刷關：站在遠征副本管理員旁邊也不可再跟他說話，要去找遠征隊長
{
  const manager = '找遠征副本管理員（副本招募、個人副本、勳章兌換）';
  const t = setup({ windowOpen: true });
  t.window.document.body.insertAdjacentHTML('beforeend', '<div id="lobby-labels"><span class="lobby-name npc">遠征副本管理員</span><span class="lobby-name npc">遠征隊長</span></div>');
  assert.equal(t.isCaptainPrompt(manager), true, 'raids are wanted');
  t.state.pool = { rids: ['r1'], diff: 0 };
  t.canFarmWhileQueued(); t.env.now += 121000;
  assert.equal(t.raidQuickJoinTick(), true, 'closes the raid window');
  assert.equal(t.raidQuickJoinTick(), false);
  assert.equal(t.isCaptainPrompt(manager), false);
  assert.equal(t.isCaptainPrompt('和遠征隊長說話'), true);
  assert.equal(t.findNpcLabel('captain').textContent, '遠征隊長');
  t.state.pool = null; t.env.mt = '維修';
  assert.equal(t.isCaptainPrompt(manager), false, 'raids are closed');
  assert.equal(setup({ config: { autoRaidQuickJoin: false } }).isCaptainPrompt(manager), false, 'raid mode is off');
}

// 還有次數就先把每個難度都排過，全部沒人才去刷關；刷完一場回來換難度再排
{
  const raid = { ok: true, dmax: 2, dused: 0, dday: 1, hu: [0, 0, 0, 0], hday: 1 };
  const t = setup({ windowOpen: true, config: { raidClimbDifficulty: true }, state: { info: { qd: true, raids: { r1: raid } } } });
  const { state, env } = t, body = t.window.document.body;
  body.insertAdjacentHTML('beforeend', '<button id="rg-chip-x">取消</button>');
  t.window.document.getElementById('rg-chip-x').onclick = () => { state.pool = null; };
  const join = () => { const d = t.raidDifficultyToPlay(state); t.canFarmWhileQueued(); state.pool = { rids: ['r1'], diff: d }; return d; };
  const run = seconds => { for (let i = 0; i < seconds && state.pool; i++) { env.now += 1000; state.infoAt = env.now; t.raidQuickJoinTick(); } };

  for (const d of [2, 1, 0]) { // 先快速掃一輪
    assert.equal(join(), d);
    run(15); assert.ok(state.pool);
    run(10); assert.equal(state.pool, null, 'quick sweep');
  }
  assert.equal(join(), 2, 'then wait longer from the hardest');
  run(110); assert.ok(state.pool); assert.equal(env.closed, 0);
  run(15); assert.equal(state.pool, null, 'nobody came: next difficulty');
  assert.equal(join(), 1);
  run(125); assert.equal(state.pool, null);
  assert.equal(env.closed, 0, 'no stages while a difficulty is untried');
  assert.equal(join(), 0);
  run(125);
  assert.ok(state.pool, 'keeps the queue');
  assert.equal(env.closed, 1, 'all tried: farm stages');

  body.classList.remove('in-lobby'); env.now += 300000; t.raidQueueInRunTick();
  body.classList.add('in-lobby'); run(5);
  assert.equal(state.pool, null, 'back from a stage: another difficulty');
  assert.equal(join(), 2, 'the one queued longest ago');
  run(15); assert.equal(t.canFarmWhileQueued(), false);
  run(10); assert.equal(t.canFarmWhileQueued(), true);

  // 打完一場解鎖新難度：從最難的重新開始
  t.window.RO_RAID = { inRaid: () => true }; t.raidQuickJoinTick();
  t.window.RO_RAID = { inRaid: () => false };
  Object.assign(raid, { dmax: 3, hu: [1, 0, 0, 0] });
  assert.equal(t.raidDifficultyToPlay(state), 3);
  assert.equal(t.canFarmWhileQueued(), false);

  // 打完一場也會重新掃一輪
  state.pool = null; assert.equal(join(), 3);
  run(25); assert.equal(state.pool, null);
  assert.equal(join(), 1);
}

// 最難的排不進去（戰力不夠等）：改排下面還有次數的難度，不可跑去刷關
{
  const raids = { r1: { ok: true, dmax: 2, dused: 0, dday: 1, hu: [0, 0, 0, 0], hday: 1 } };
  const t = setup({ windowOpen: true, config: { raidClimbDifficulty: true }, state: { info: { qd: true, raids } } });
  const shop = t.window.document.getElementById('raidshop');
  shop.insertAdjacentHTML('beforeend', '<select id="rg-q-diff"><option value="0">0</option><option value="1">1</option><option value="2">2</option></select><button id="any">⚡ 我能打的都可以</button><button id="rg-quick">⚡ 快速加入</button>');
  shop.querySelector('select').onchange = e => { t.state.qdiff = +e.target.value; };
  shop.querySelector('#rg-quick').onclick = () => { if (t.state.qdiff === 1) t.state.pool = { rids: ['r1'], diff: 1 }; };
  for (let i = 0; i < 20; i++) { t.env.now += 3000; t.raidQuickJoinTick(); }
  assert.equal(t.state.pool && t.state.pool.diff, 1);
  assert.equal(t.env.closed, 0);
}

console.log('raid-fallback: PASS');
