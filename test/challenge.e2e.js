/* Six groups, one watching student and the host play the whole challenge on a shortened clock.
   Start the server with FAST='plan: .15, run: .35, recap: .15, weekIn: .28'.
   Against the published page: give its address, CODE and PASSWORD of a separate test workshop, and PATCH with the same text as FAST. */
const { chromium } = require('playwright'), assert = require('assert'), U = process.argv[2] || 'http://localhost:8080', OUT = process.env.SHOTS, CODE = process.env.CODE || 'test';
(async () => {
  const b = await chromium.launch(), errs = [], t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
  const page = async (hash, w = 1366) => { const p = await (await b.newContext({ viewport: { width: w, height: 768 } })).newPage(); if (process.env.PATCH) await p.route('**/model.js', async r => { await r.fulfill({ contentType: 'text/javascript', body: require('fs').readFileSync(require('path').join(__dirname, '../model.js'), 'utf8').replace('plan: 4, run: 12, recap: 4, weekIn: 10', process.env.PATCH) }); }); p.on('pageerror', e => errs.push(e.stack)); await p.goto(U + hash); return p; };
  const shot = (p, n) => OUT && p.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
  const join = async nick => { const p = await page('/#challenge'); await p.fill('#code', CODE); await p.fill('#nick', nick); await p.click('#signin button'); await p.waitForSelector('#challenge h1'); return p; };
  const names = ['Gear Heads', 'Lean Machine', '<b>Bold</b>', 'Kanban Kings', 'Just in Time', 'Bottleneck Busters'];
  const host = await page('/#host'); await host.fill('#hcode', CODE); await host.fill('#hpw', 'wrong'); await host.click('#hostin button'); await host.waitForFunction(() => document.getElementById('hinerr').textContent);
  await host.fill('#hpw', process.env.PASSWORD || 'test-password'); await host.click('#hostin button'); await host.waitForSelector('[data-do=start]');
  const desks = await Promise.all(names.map(async (n, i) => { const p = await join('Player ' + i); await p.fill('#tname', n); await p.click('#newteam button'); await p.waitForFunction(() => /Your group/.test(document.body.innerText)); return p; }));
  const viewer = await join('Watcher'); await viewer.click('[data-join]:has-text("Lean Machine")'); await viewer.waitForFunction(() => /Your group: Lean/.test(document.body.textContent)); await shot(viewer, 'lobby');
  assert.equal(await viewer.locator('#newteam').count(), 0);
  await host.waitForTimeout(3500); await shot(host, 'host-lobby'); await host.click('[data-do=start]'); log('started');
  /* Each group follows its own rule: release this many minutes before the due date. */
  await Promise.all(desks.map((p, i) => p.evaluate(lead => setInterval(() => { const s = Factory.state; if (!s || s.over || lead === null) return; if (!s.t) for (const m of MODEL.stations) Engine.setRule(s, m.id, 'edd'); for (const w of s.wos) if (w.state === 'planned' && Engine.order(s, w.no).due - s.t <= lead) Engine.release(s, w.id); }, 100), [9999, 960, 720, 480, 1200, null][i])));
  const bot = {}; (async () => { while (!bot.stop) { for (const [i, p] of desks.entries()) if (i !== 3) await p.locator('[data-choice="0"]').click({ timeout: 40 }).catch(() => {}); } })();
  const wait = (p, re, ms = 70000) => p.waitForFunction(r => new RegExp(r).test(document.body.innerText), re, { timeout: ms });
  await wait(viewer, 'is at the control desk'); await shot(viewer, 'viewer'); await shot(desks[0], 'plan'); await shot(host, 'host-plan');
  await wait(desks[0], 'Round 1, run'); log('run 1'); await viewer.waitForTimeout(5000); await shot(desks[1], 'run');
  await desks[2].reload(); await desks[2].waitForFunction(() => Factory.state && Factory.state.t > 0); log('reload keeps the week');
  assert.ok(await viewer.evaluate(() => Factory.state.t) > 0, 'watcher sees progress');
  await wait(host, 'Leaderboard after round 1'); await host.waitForTimeout(5000); await shot(host, 'recap1');
  const res = async () => host.evaluate(() => Object.fromEntries(Object.entries(Store.data.result).map(([k, v]) => [Store.data.team[k.split(':')[0]].name + ':' + k.split(':')[1], v.result])));
  let r = await res(); log(r); assert.equal(Object.keys(r).length, 6);
  await wait(desks[1], 'Round 2, plan'); await viewer.click('#takeover'); await viewer.waitForFunction(() => /You are at the control desk/.test(document.body.innerText)); await desks[1].waitForFunction(() => /Watcher/.test(document.getElementById('deskbar').textContent)); log('desk taken over');
  await wait(host, 'Leaderboard after round 2'); await host.waitForTimeout(5000); await shot(host, 'recap2'); await shot(viewer, 'recap2-group');
  r = await res(); assert.equal(Object.keys(r).length, 12);
  await host.click('[data-do=pause]'); await wait(host, 'clock stopped'); const c1 = await host.textContent('#phclock'); await host.waitForTimeout(1500); assert.equal(await host.textContent('#phclock'), c1); await host.click('[data-do=resume]'); log('pause works');
  await wait(host, 'The winner is', 60000); await host.waitForTimeout(5000); await shot(host, 'final');
  r = await res(); log(r); assert.equal(Object.keys(r).length, 18);
  const pts = await host.evaluate(() => Challenge.table(2).map(t => [t.name, t.points, t.rounds.map(x => x.points)])); log(JSON.stringify(pts));
  for (let i = 0; i < 3; i++) assert.equal(Math.max(...pts.map(p => p[2][i])), 6);
  bot.stop = true; assert.deepEqual(errs, []); console.log('challenge ok'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
