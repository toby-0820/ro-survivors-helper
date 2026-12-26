#!/usr/bin/env node
// roctl — RO Survivors helper status / verify gate (pilot, .68 baseline)
// Usage:
//   node tools/roctl.cjs status [--json]
//   node tools/roctl.cjs verify [--json]
// Default output: bullet summary followed by a JSON block. --json prints JSON only.
// Exit code: 0 = all checks pass, 1 = at least one check failed, 2 = usage/runtime error.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const OWNER = 'toby-0820';
const REPO = 'ro-survivors-helper';
const UPSTREAM = 'hijacker4163';

function emit(result, jsonOnly) {
  if (!jsonOnly) {
    for (const line of result.summary) console.log(`- ${line}`);
    console.log('---JSON---');
  }
  console.log(JSON.stringify(result, null, 2));
}

async function gh(pathname) {
  const headers = { 'User-Agent': 'roctl-pilot', Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com${pathname}`, { headers });
  if (!res.ok) throw new Error(`GitHub API ${pathname} -> HTTP ${res.status}`);
  return res.json();
}

function versionFromMessage(msg) {
  const m = /v?(2\.0\.\d+(?:\.\d+)?(?:-[\w.]+)?)/.exec(msg || '');
  return m ? m[1] : null;
}

async function status() {
  const branches = await gh(`/repos/${OWNER}/${REPO}/branches?per_page=100`);
  const branchInfo = [];
  for (const b of branches) {
    const commit = await gh(`/repos/${OWNER}/${REPO}/commits/${b.commit.sha}`);
    branchInfo.push({
      name: b.name,
      sha: b.commit.sha,
      protected: b.protected,
      date: commit.commit.author.date,
      message: commit.commit.message.split('\n')[0],
      versionInMessage: versionFromMessage(commit.commit.message),
    });
  }
  const prs = [];
  for (const owner of [UPSTREAM, OWNER]) {
    const list = await gh(`/repos/${owner}/${REPO}/pulls?state=open&per_page=100`);
    for (const pr of list) {
      prs.push({
        repo: `${owner}/${REPO}`, number: pr.number, title: pr.title,
        headRef: pr.head.ref, headSha: pr.head.sha, baseRef: pr.base.ref,
        updatedAt: pr.updated_at, url: pr.html_url,
      });
    }
  }
  // Same-version collision among branch tips: same version, different commit.
  const byVersion = new Map();
  for (const b of branchInfo) {
    if (!b.versionInMessage) continue;
    if (!byVersion.has(b.versionInMessage)) byVersion.set(b.versionInMessage, []);
    byVersion.get(b.versionInMessage).push(b);
  }
  const collisions = [...byVersion.entries()]
    .filter(([, bs]) => new Set(bs.map((b) => b.sha)).size > 1)
    .map(([version, bs]) => ({ version, branches: bs.map((b) => ({ name: b.name, sha: b.sha })) }));

  const summary = [
    `branches: ${branchInfo.length}`,
    ...branchInfo.map((b) => `${b.name} @ ${b.sha.slice(0, 12)} (${b.date}) version-in-message=${b.versionInMessage || 'unknown'} — ${b.message}`),
    `open PRs: ${prs.length}`,
    ...prs.map((p) => `${p.repo} #${p.number} head=${p.headRef}@${p.headSha.slice(0, 12)} base=${p.baseRef} — ${p.title}`),
    collisions.length
      ? `VERSION COLLISIONS among branch tips: ${collisions.map((c) => c.version).join(', ')}`
      : 'no same-version collision among branch tips (tip scope only; history not scanned)',
    'installed version on Toby device: unknown (not observable from GitHub)',
    'local unpushed version: unknown (not observable from GitHub)',
  ];
  return {
    ok: collisions.length === 0, command: 'status', checkedAt: new Date().toISOString(),
    repo: `${OWNER}/${REPO}`, branches: branchInfo, openPullRequests: prs, collisions,
    unknown: ['installedVersion', 'localUnpushedVersion'], summary,
  };
}

function check(name, pass, detail) {
  return { name, pass: Boolean(pass), detail };
}

function verify() {
  const checks = [];
  const userPath = path.join(ROOT, 'ro-survivors-helper.user.js');
  const consolePath = path.join(ROOT, 'console-script.js');
  const userSrc = fs.readFileSync(userPath, 'utf8');
  const consoleSrc = fs.readFileSync(consolePath, 'utf8');

  for (const [label, src] of [['userscript', userSrc], ['console-script', consoleSrc]]) {
    try {
      new vm.Script(src, { filename: label });
      checks.push(check(`${label} syntax`, true, 'vm.Script parse ok'));
    } catch (e) {
      checks.push(check(`${label} syntax`, false, String(e.message).slice(0, 300)));
    }
  }

  const metaVersion = (/@version\s+(\S+)/.exec(userSrc) || [])[1] || null;
  const scriptVersion = (/SCRIPT_VERSION\s*=\s*'([^']+)'/.exec(userSrc) || [])[1] || null;
  const consoleVersion = (/SCRIPT_VERSION\s*=\s*'([^']+)'/.exec(consoleSrc) || [])[1] || null;
  checks.push(check('userscript version strings agree', metaVersion && metaVersion === scriptVersion,
    `@version=${metaVersion} SCRIPT_VERSION=${scriptVersion}`));
  checks.push(check('console-script version agrees with userscript', consoleVersion === scriptVersion,
    `console SCRIPT_VERSION=${consoleVersion} userscript=${scriptVersion}`));

  const matches = [...userSrc.matchAll(/@match\s+(\S+)/g)].map((m) => m[1]);
  const badMatch = matches.filter((m) =>
    /localhost|127\.0\.0\.1/.test(m) || m === '*://*/*' || m === 'https://*/*' || m === 'http://*/*');
  checks.push(check('@match scope', matches.length > 0 && badMatch.length === 0,
    `matches=${JSON.stringify(matches)} bad=${JSON.stringify(badMatch)}`));

  const updateURL = (/@updateURL\s+(\S+)/.exec(userSrc) || [])[1] || null;
  const pinned = updateURL ? /\/[0-9a-f]{40}\//.test(updateURL) : false;
  checks.push(check('@updateURL commit-pinned (no silent downgrade)', pinned,
    `@updateURL=${updateURL}`));

  const panelFn = /function\s+createFloatingPanel\s*\(/.test(userSrc);
  const panelId = userSrc.includes('ro-helper-panel');
  checks.push(check('panel function present', panelFn && panelId,
    `createFloatingPanel=${panelFn} ro-helper-panel=${panelId}`));

  const testsDir = path.join(ROOT, 'tests');
  const testFiles = fs.existsSync(testsDir)
    ? fs.readdirSync(testsDir).filter((f) => f.endsWith('.cjs')).sort()
    : [];
  const testResults = [];
  for (const f of testFiles) {
    const src = fs.readFileSync(path.join(testsDir, f), 'utf8');
    const assertions = (src.match(/assert\./g) || []).length;
    const needsJsdom = /require\(['"]jsdom['"]\)/.test(src);
    const run = spawnSync(process.execPath, [path.join(testsDir, f)], {
      cwd: ROOT, encoding: 'utf8', timeout: 60000,
      env: { ...process.env },
    });
    const pass = run.status === 0;
    testResults.push({
      file: `tests/${f}`, pass, exitCode: run.status, assertions, needsJsdom,
      outputTail: `${run.stdout || ''}${run.stderr || ''}`.trim().split('\n').slice(-3).join(' | ').slice(0, 400),
    });
    checks.push(check(`test tests/${f}`, pass,
      `exit=${run.status} assertions~${assertions}${needsJsdom ? ' needs-jsdom' : ''} ${testResults[testResults.length - 1].outputTail}`));
  }
  if (testFiles.length === 0) checks.push(check('tests present', false, 'no tests/*.cjs found'));

  const hasPackageJson = fs.existsSync(path.join(ROOT, 'package.json'));
  const anyJsdom = testResults.some((t) => t.needsJsdom);
  checks.push(check('test dependency declared (package.json)', !anyJsdom || hasPackageJson,
    anyJsdom ? `tests require jsdom; package.json ${hasPackageJson ? 'present' : 'MISSING'}` : 'no external test deps'));

  const failed = checks.filter((c) => !c.pass);
  const summary = [
    `verify: ${checks.length - failed.length}/${checks.length} checks pass`,
    ...checks.map((c) => `${c.pass ? 'PASS' : 'FAIL'} ${c.name} — ${c.detail}`),
    'offline gate only: passing does not prove real-device behavior',
  ];
  return {
    ok: failed.length === 0, command: 'verify', checkedAt: new Date().toISOString(),
    version: scriptVersion, checks, tests: testResults, summary,
  };
}

(async () => {
  const [cmd, ...rest] = process.argv.slice(2);
  const jsonOnly = rest.includes('--json');
  try {
    let result;
    if (cmd === 'status') result = await status();
    else if (cmd === 'verify') result = verify();
    else {
      console.error('usage: node tools/roctl.cjs <status|verify> [--json]');
      process.exit(2);
    }
    emit(result, jsonOnly);
    process.exit(result.ok ? 0 : 1);
  } catch (e) {
    console.error(`roctl error: ${e.message}`);
    process.exit(2);
  }
})();
