const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync('ro-survivors-helper.user.js', 'utf8');
const start = source.indexOf('  function handleRaidLootRolls()');
const end = source.indexOf('  function handleInRunDropReveal()', start);
const helper = name => { const i = source.indexOf(`  function ${name}(`); assert.ok(i > 0, name); return source.slice(i, source.indexOf('\n  }', i) + 4); };
const helpers = ['raidRollChoiceFromButtons'].map(helper).join('\n');
assert.ok(start > 0 && end > start);

// 照遊戲擲骰框的結構：按鈕依序為需要、蕭貪、放棄；選過的列會加上 done
function setup({ autoLootRoll = true, rows }) {
  const { document } = new JSDOM('<div id="rd-roll"><div class="rd-more"><button data-c="pass">剩下全部放棄</button></div></div>').window;
  const picks = [];
  document.querySelector('.rd-more button').onclick = () => picks.push('all-pass');
  rows.forEach(({ noNeed, assign, done, hidden }, i) => {
    const row = document.createElement('div');
    row.className = `rd-it${done ? ' done' : ''}${hidden ? ' rd-hid' : ''}`;
    row.innerHTML = assign ? '<div class="btn-row"><select></select><button>分配</button></div>'
      : '<div class="btn-row"><button>需要</button><button>蕭貪</button><button>放棄</button></div>';
    const buttons = [...row.querySelectorAll('button')];
    const pick = c => { picks.push(`${i}:${c}`); buttons.forEach(b => { b.disabled = true; }); row.classList.add('done'); };
    buttons.forEach((b, n) => { b.onclick = () => pick(assign ? 'assign' : ['need', 'greed', 'pass'][n]); });
    if (!assign) row._pick = pick;
    if (noNeed) buttons[0].disabled = true;
    document.getElementById('rd-roll').appendChild(row);
  });
  const run = Function('document', 'config', 'IS_HANS_SERVER', 'updateStatus', 'scanRaidRollResults', 'addRaidRollRecord', `${helpers}\n${source.slice(start, end)}\nreturn handleRaidLootRolls;`)(document, { autoLootRoll }, true, () => {}, () => {}, () => {});
  return { run, picks };
}

// 需要優先、不能需要才蕭貪、收起來的也選；隊長分配與已選過的不碰
{
  const t = setup({ rows: [{}, { noNeed: true }, { hidden: true }, { assign: true }, { done: true }] });
  assert.equal(t.run(), 3);
  assert.deepEqual(t.picks, ['0:need', '1:greed', '2:need']);
  assert.equal(t.run(), 0, 'must not pick twice');
}

// 關掉自動分寶就不動作
{
  const t = setup({ autoLootRoll: false, rows: [{}] });
  assert.equal(t.run(), 0);
  assert.deepEqual(t.picks, []);
}

console.log('raid-loot-roll: PASS');
