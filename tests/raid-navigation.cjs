const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('ro-survivors-helper.user.js', 'utf8');
const cut = (from, to) => {
  const start = source.indexOf(from), end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `missing section: ${from}`);
  return source.slice(start, end);
};
const CELL = 32;
const center = c => (c + 0.5) * CELL;

// 地形介面與遊戲相同；可用 RAID_WALK_CLASS 指向遊戲本體的類別做交叉驗證
class GridWalk {
  constructor(w, h, mask) { Object.assign(this, { w, h, mask, warpCells: null, warpFrom: [], warpTo: [], closed: new Set() }); }
  cellOf(x, y) {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    return cx < 0 || cy < 0 || cx >= this.w || cy >= this.h ? -1 : cy * this.w + cx;
  }
  setWarps(warps) { this.warpFrom = warps.map(v => v.from); this.warpTo = warps.map(v => v.to); this.build(); }
  build() {
    this.warpCells = new Uint8Array(this.w * this.h);
    this.warpFrom.forEach(([x, y], i) => {
      if (this.closed.has(i)) return;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const c = (y + dy) * this.w + x + dx;
        if (this.mask[c]) this.warpCells[c] = i + 1;
      }
    });
  }
  setWarpOpen(i, open) { if (open) this.closed.delete(i); else this.closed.add(i); this.build(); }
  walkable(x, y) { const c = this.cellOf(x, y); return c >= 0 && this.mask[c] === 1; }
  nearestWalkable(x, y) { return [x, y]; }
  lineClear(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL / 3)));
    for (let i = 1; i <= n; i++) if (!this.walkable(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
}
const Walk = process.env.RAID_WALK_CLASS ? require(process.env.RAID_WALK_CLASS) : GridWalk;

// 兩個互不相連的房間：A (x 1..28) 與 B (x 41..78)，A 中間有一道只留下方缺口的牆
function makeWalk() {
  const w = 80, h = 40, mask = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (x > 28 && x < 41) continue;
    if (x === 14 && y < 34) continue;
    mask[y * w + x] = 1;
  }
  const walk = new Walk(w, h, mask);
  walk.setWarps([{ name: 'A>B', from: [25, 5], to: [45, 20] }, { name: 'B>A', from: [43, 30], to: [20, 10] }]);
  return walk;
}

let now = 0;
const window = {};
const statuses = [];
const api = Function('window', 'performance', 'updateStatus', 'config', `
  let combatAnchor = null, orbitalAngle = 0, orbitalAngularSpeed = 1.2, currentMovementTarget = null, lastUserManualMoveTime = -1e9;
  const document = { getElementById: () => null };
  const maintainBattleSecurityGuard = () => {}, handleMoonlightBellGuard = () => false, logMovementConsole = () => {};
  const getActiveBattleGame = () => window.game;
  ${cut('  // ==== 副本導航 (raid navigation) 開始', '  function raidQuickJoinTick()')}
  ${cut('  function classifyPriorityEnemy(', '  /**\n   * 主循環 (Main Loop)'.replace(/\n/g, source.includes('\r\n') ? '\r\n' : '\n'))}
  return { getRaidContext, watchRaidTelegraphs, raidTelegraphDepth, updateBattleMovement, anchor: () => combatAnchor };
`)(window, { now: () => now }, s => statuses.push(s), { movementMode: 'smart_loot' });

function makeGame({ x, y }, raid = true) {
  const game = {
    state: 'playing', hp: 100, stats: { maxHp: 100 }, player: { x: center(x), y: center(y), dead: false },
    walk: makeWalk(), enemies: [], pickups: [], fx: [], movePath: null, touchMove: { x: 0, y: 0 }, moveToCalls: 0,
    moveTo(tx, ty) { this.moveToCalls++; this.movePath = [{ x: tx, y: ty }]; }
  };
  window.game = game;
  window.__RDF = raid ? { game, T: new Map(), state: 'run', zone: 0, zi: { z: 0 }, arrow: null, skew: 0 } : undefined;
  return game;
}
function addTarget(game, id, kind, cx, cy) {
  const enemy = { x: center(cx), y: center(cy), hp: 1e9, maxHp: 1e9, roT: id, def: { id, name: id, radius: 24, boss: kind === 'obj' ? undefined : 'mvp' } };
  game.enemies.push(enemy);
  window.__RDF?.T.set(id, { alive: true, e: enemy, info: { id, kind, name: id } });
  return enemy;
}
// 模擬遊戲：每 320ms 決策一次，其間沿 movePath 前進並處理傳送點
function run(game, seconds, onTick = () => {}) {
  for (let t = 0; t < seconds * 1000; t += 320) {
    api.updateBattleMovement('副本');
    onTick(game);
    for (let f = 0; f < 20; f++) {
      now += 16;
      const p = game.player, path = game.movePath;
      while (path && path.length && Math.hypot(path[0].x - p.x, path[0].y - p.y) < 6) path.shift();
      if (!path || !path.length) continue;
      const d = Math.hypot(path[0].x - p.x, path[0].y - p.y), nx = p.x + (path[0].x - p.x) / d * 4, ny = p.y + (path[0].y - p.y) / d * 4;
      // 與遊戲 walk.resolve 相同：擦到牆角時沿牆滑動
      if (game.walk.walkable(nx, ny)) { p.x = nx; p.y = ny; }
      else if (game.walk.walkable(nx, p.y)) p.x = nx;
      else if (game.walk.walkable(p.x, ny)) p.y = ny;
      const warp = game.walk.warpCells[game.walk.cellOf(p.x, p.y)];
      if (warp) { const [tx, ty] = game.walk.warpTo[warp - 1]; p.x = center(tx); p.y = center(ty); game.movePath = null; }
    }
  }
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// 1. 王在另一個只能靠傳送點抵達的房間：要繞過牆、走進傳送點、跑到王旁邊
{
  const game = makeGame({ x: 5, y: 5 });
  const boss = addTarget(game, 'boss', 'boss', 70, 10);
  run(game, 40);
  assert.ok(distance(game.player, boss) < 500, `should reach the boss, got ${distance(game.player, boss)}`);
  assert.ok(distance(api.anchor(), game.player) < 700, 'anchor must follow, not stay at the entrance');
}

// 2. 門還沒開：不可去撞牆找王，要先打走得到的目標（含沒有 boss 標記的物件）
{
  const game = makeGame({ x: 5, y: 5 });
  game.walk.setWarpOpen(0, false);
  addTarget(game, 'boss', 'boss', 70, 10);
  const obj = addTarget(game, 'altar', 'obj', 24, 30);
  run(game, 20);
  assert.ok(distance(game.player, obj) < 400, 'should go to the reachable objective');
  assert.ok(game.player.x < center(29));
}

// 3. 清完一區、下一區目標尚未出現：跟著「下一區」位置走，到了之後不再往回走（連打兩場都要有效）
for (let round = 0; round < 2; round++) {
  const game = makeGame({ x: 5, y: 5 });
  window.__RDF.arrow = { x: center(46), y: center(20), zone: 1 };
  run(game, 30);
  assert.ok(game.player.x > center(40), 'should enter the next zone');
  const elite = addTarget(game, 'elite', 'elite', 70, 35);
  window.__RDF.arrow = null; // 進到下一區後遊戲會清掉門口記號
  run(game, 15);
  assert.ok(distance(game.player, elite) < 400, 'should leave the entrance and hunt the new target');
}

// 4. 守點圈：沒有目標時要站進去
{
  const game = makeGame({ x: 5, y: 5 });
  window.__RDF.zi.hold = { at: [22, 30], r: 5, secs: 40, acc: 0 };
  run(game, 20);
  assert.ok(distance(game.player, { x: center(22), y: center(30) }) <= 5 * CELL, 'should stand in the circle');
}

// 5. 趕路閃招：路上的紅圈生效時人不能在圈內；結束後要繼續前進
{
  const game = makeGame({ x: 44, y: 20 });
  const boss = addTarget(game, 'boss', 'boss', 76, 20);
  let drawn = 0;
  window.RO_WBTT = () => { drawn++; return 'ok'; };
  api.watchRaidTelegraphs();
  api.watchRaidTelegraphs();
  const circle = { kind: 'circle', x: center(54), y: center(20), r: 180 };
  assert.equal(window.RO_WBTT(game, boss, circle, 2500, () => {}, () => {}), 'ok');
  assert.equal(drawn, 1, 'the warning must still be drawn exactly once');
  run(game, 2.5, g => assert.ok(distance(g.player, circle) > circle.r + 10, 'must stay out of the warned circle'));
  run(game, 12);
  assert.ok(distance(game.player, boss) < 500, 'should continue to the boss afterwards');

  // 站在圈內時要跑出去
  const under = { kind: 'circle', x: game.player.x, y: game.player.y, r: 120 };
  window.RO_WBTT(game, boss, under, 2500, () => {}, () => {});
  run(game, 2.2);
  assert.equal(api.raidTelegraphDepth(under, game.player.x, game.player.y) > 35, false, 'must leave a circle drawn on the player');
}

// 6. 即死鐘的安全圈是要站進去的，不能當成危險躲開
{
  const game = makeGame({ x: 60, y: 10 });
  const boss = addTarget(game, 'boss', 'boss', 62, 10);
  const spot = { x: center(62), y: center(28) };
  window.RO_WBTT(game, boss, { kind: 'circle', ...spot, r: 150 }, 6000, () => {}, () => {});
  window.__RDF.safe = { spots: [spot], r: 150, until: Date.now() + 60000 };
  run(game, 5);
  assert.ok(distance(game.player, spot) < 150, 'must be inside the safe circle');
}

// 7. 四種預警形狀
{
  const depth = api.raidTelegraphDepth;
  assert.ok(depth({ kind: 'line', x: 0, y: 0, ang: 0, len: 500, w: 80 }, 250, 10) > 0);
  assert.equal(depth({ kind: 'line', x: 0, y: 0, ang: 0, len: 500, w: 80 }, 250, 90), 0);
  assert.equal(depth({ kind: 'ring', x: 0, y: 0, r: 400, r0: 200 }, 0, 0), 0);
  assert.ok(depth({ kind: 'ring', x: 0, y: 0, r: 400, r0: 200 }, 300, 0) > 0);
  assert.ok(depth({ kind: 'cone', x: 0, y: 0, r: 400, ang: 0, half: 0.5 }, 300, 0) > 0);
  assert.equal(depth({ kind: 'cone', x: 0, y: 0, r: 400, ang: 0, half: 0.5 }, -200, 0), 0);
}

// 8. 一般關卡、或殘留上一場副本的資料時，一律走原本的 moveTo 邏輯
for (const stale of [false, true]) {
  const game = makeGame({ x: 44, y: 5 }, false);
  if (stale) window.__RDF = { game: {}, T: new Map(), state: 'run' };
  game.enemies.push({ x: center(76), y: center(35), hp: 100, maxHp: 100, def: { id: 'mvp', name: 'mvp', boss: 'mvp' } });
  assert.equal(api.getRaidContext(game), null);
  api.updateBattleMovement('地圖');
  assert.equal(game.moveToCalls, 1);
  assert.match(statuses.at(-1), /鎖定目標/);
}

// 9. 副本不看血量：瀕死、旁邊有肉也照樣往王前進；一般關卡仍會先找肉
{
  const game = makeGame({ x: 5, y: 5 });
  const boss = addTarget(game, 'boss', 'boss', 70, 10);
  game.hp = 5;
  game.pickups.push({ kind: 'meat', x: center(3), y: center(3) });
  run(game, 40);
  assert.ok(distance(game.player, boss) < 500, 'low HP must not stop the run to the boss');
  game.pickups.push({ kind: 'meat', x: center(44), y: center(35) });
  run(game, 10);
  assert.ok(distance(game.player, boss) < 500, 'low HP must not pull the player off the boss');

  const normal = makeGame({ x: 44, y: 5 }, false);
  normal.hp = 5;
  normal.pickups.push({ kind: 'meat', x: center(60), y: center(5) });
  api.updateBattleMovement('地圖');
  assert.match(statuses.at(-1), /肉塊/);
}

// 10. 「下一區」要真的走到位置，不能在附近就停
{
  const game = makeGame({ x: 5, y: 5 });
  window.__RDF.arrow = { x: center(60), y: center(20), zone: 1 };
  run(game, 60);
  assert.ok(distance(game.player, window.__RDF.arrow) <= 64, 'must walk all the way to the next-zone spot');
}

// 10b. 門口記號一直沒消失：到門口後等王，王出來就去打，不會來回跑
{
  const game = makeGame({ x: 5, y: 5 });
  window.__RDF.arrow = { x: center(60), y: center(20), zone: 1 };
  run(game, 60);
  const waiting = { ...game.player };
  run(game, 20);
  assert.ok(distance(game.player, waiting) < 64, 'must wait at the door');
  const boss = addTarget(game, 'boss', 'boss', 70, 35);
  run(game, 15);
  assert.ok(distance(game.player, boss) < 400, 'must fight the boss once it is out');
}

// 10c. 門還沒開：先打目標、守點，只剩小怪時就到門口等
{
  const cells = /'300x360x6': (\[\[.*?\]\])/.exec(source);
  assert.ok(cells, 'door table');
  const w = 300, h = 360, mask = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) mask[y * w + x] = 1;
  const [first] = JSON.parse(cells[1]);
  const door = { x: center(first[0]), y: center(first[1]) };
  const game = makeGame({ x: first[0] - 30, y: first[1] });
  game.walk = new Walk(w, h, mask);
  game.walk.setWarps([1, 2, 3, 4, 5, 6].map(i => ({ name: String(i), from: [i * 4, 4], to: [i * 4, 10] })));
  window.__RDF.doors = new Set();
  const elite = addTarget(game, 'elite', 'elite', first[0] - 30, first[1] + 30);
  run(game, 15);
  assert.ok(distance(game.player, elite) < 400, 'targets come first');
  window.__RDF.T.get('elite').alive = false;
  game.enemies.length = 0;
  run(game, 40);
  assert.ok(distance(game.player, door) <= 64, 'must wait at the closed door');
}

// 10d. 組隊時：先到門口等，不先跑去清目標；等 40 秒門還沒開才回頭清
{
  const cells = /'300x360x6': (\[\[.*?\]\])/.exec(source);
  const w = 300, h = 360, mask = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) mask[y * w + x] = 1;
  const [first] = JSON.parse(cells[1]);
  const door = { x: center(first[0]), y: center(first[1]) };
  const game = makeGame({ x: first[0] - 30, y: first[1] });
  game.walk = new Walk(w, h, mask);
  game.walk.setWarps([1, 2, 3, 4, 5, 6].map(i => ({ name: String(i), from: [i * 4, 4], to: [i * 4, 10] })));
  Object.assign(window.__RDF, { doors: new Set(), n: 6 });
  const elite = addTarget(game, 'elite', 'elite', first[0] - 30, first[1] + 40);
  run(game, 40);
  assert.ok(distance(game.player, door) <= 64, 'party: door first');
  run(game, 130);
  assert.ok(distance(game.player, elite) < 400, 'door still closed after 40 s: help clear');
  window.__RDF.n = 1;
}

// 12. 走到王很近才交給繞王走位，不在 600px 外就慢慢繞
{
  const game = makeGame({ x: 41, y: 20 });
  const boss = addTarget(game, 'boss', 'boss', 41 + 17, 20);
  statuses.length = 0;
  run(game, 0.3);
  assert.match(statuses.at(-1), /前往 \[boss\]/, 'still walking to the boss at 550px');
  run(game, 20);
  assert.ok(distance(game.player, boss) < 320);
}

// 11. 一直沒有靠近目標時要脫困；正常前進、或剛換到更遠的目標時不可誤判
{
  const game = makeGame({ x: 5, y: 5 });
  addTarget(game, 'boss', 'boss', 70, 10);
  let cleared = 0;
  game.keys = { clear() { cleared++; } };
  statuses.length = 0;
  for (let t = 0; t < 5000; t += 320) { now += 320; api.updateBattleMovement('地圖'); } // 角色完全沒動
  assert.ok(statuses.some(s => /卡住/.test(s)), 'must detect being stuck');
  assert.ok(cleared > 0, 'must drop leftover keys');
  assert.ok(game.movePath && game.movePath.length > 0, 'must still have a route');

  const moving = makeGame({ x: 5, y: 5 });
  window.__RDF.arrow = { x: center(12), y: center(5), zone: 1 };
  statuses.length = 0;
  run(moving, 2);
  window.__RDF.arrow = { x: center(70), y: center(20), zone: 2 };
  run(moving, 60);
  assert.ok(!statuses.some(s => /卡住/.test(s)), 'a farther goal is not being stuck');
}


// 13. 王房大招：王身邊 650px 的圓、腳下 300px 的英雄之躍、1500px 衝鋒線、擴散環、吐息。
//     預警結束那一刻要站在範圍外（判定與遊戲相同：多 10px）
{
  const hit = (s, x, y) => {
    const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy), T = 10;
    if (s.kind === 'circle') return d < s.r + T;
    if (s.kind === 'ring') return d < s.r + T && d > s.r0 - T;
    if (s.kind === 'cone') { if (d > s.r + T) return false; if (d < T * 2) return true; let o = Math.atan2(dy, dx) - s.ang; o = Math.atan2(Math.sin(o), Math.cos(o)); return Math.abs(o) < s.half + T / d; }
    const a = dx * Math.cos(s.ang) + dy * Math.sin(s.ang), c = -dx * Math.sin(s.ang) + dy * Math.cos(s.ang);
    return a > -T && a < s.len + T && Math.abs(c) < s.w / 2 + T;
  };
  const openWalk = () => {
    const w = 140, h = 100, mask = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) mask[y * w + x] = 1;
    const walk = new Walk(w, h, mask); walk.setWarps([]); return walk;
  };
  const cases = [
    ['尾掃 650', (b, p) => ({ kind: 'circle', x: b.x, y: b.y, r: 650 }), 2300],
    ['英雄之躍 300', (b, p) => ({ kind: 'circle', x: p.x, y: p.y, r: 300 }), 1500],
    ['衝鋒線 1500', (b, p) => ({ kind: 'line', x: b.x, y: b.y, ang: Math.atan2(p.y - b.y, p.x - b.x), len: 1500, w: 240 }), 1700],
    ['擴散環', (b, p) => ({ kind: 'ring', x: b.x, y: b.y, r0: 350, r: 1100 }), 2300],
    ['吐息', (b, p) => ({ kind: 'cone', x: b.x, y: b.y, r: 1100, ang: Math.atan2(p.y - b.y, p.x - b.x), half: 0.5 }), 1700],
  ];
  for (const [name, make, ms] of cases) {
    const game = makeGame({ x: 70, y: 50 });
    game.walk = openWalk();
    const boss = addTarget(game, 'boss', 'boss', 70, 50);
    game.player.x = boss.x + 240; game.player.y = boss.y;
    run(game, 1); // 先進入繞王輸出
    const shape = make(boss, game.player);
    window.RO_WBTT(game, boss, shape, ms, () => {}, () => {});
    run(game, (ms - 40) / 1000);
    assert.equal(hit(shape, game.player.x, game.player.y), false, `${name}: still inside when it lands (${Math.round(game.player.x - boss.x)},${Math.round(game.player.y - boss.y)})`);
  }
}

console.log('raid-navigation: PASS');
