/* One student does all five exercises in a browser. Needs playwright and a running test server. */
const { chromium } = require('playwright'), assert = require('assert'), URL0 = process.argv[2] || 'http://localhost:8080', OUT = process.env.SHOTS, CODE = process.env.CODE || 'test';
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } }), errs = [];
  p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const shot = n => OUT && p.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
  await p.goto(URL0 + '/#exercise-1'); await shot('signin');
  await p.fill('#code', 'nope'); await p.fill('#nick', 'Gear <i>Greta'); await p.click('#signin button'); await p.waitForFunction(() => document.getElementById('inerr').textContent);
  await p.fill('#code', CODE); await p.click('#signin button'); await p.waitForSelector('.stores');
  const fill = async (t, o) => { for (const [k, v] of Object.entries(o)) await p.fill(`#q${t}-${k}`, String(v)); };
  await fill('A', { assembly: 30, shaft: 24, roller: 30, bracket: 48, bearing: 40, screw: 20 }); await p.click('[data-check=A]'); await p.click('[data-check=A]'); await shot('ex1');
  await fill('A', { assembly: 26, shaft: 20, roller: 26, bracket: 40, bearing: 32, screw: 4 }); await p.click('[data-check=A]');
  await fill('B', { assembly: 36, shaft: 30, roller: 36, bracket: 60, bearing: 52, screw: 44 }); await p.click('[data-check=B]');
  assert.match(await p.textContent('#exfoot'), /70 of 100/);
  await p.goto(URL0 + '/#exercise-2');
  for (const [k, l] of [['shaft', ['SAW', 'LATHE', 'MILL']], ['roller', ['SAW', 'LATHE']], ['bracket', ['SAW', 'MILL']]]) for (const id of l) await p.click(`[data-part=${k}][data-add=${id}]`);
  await p.click('#ra'); await p.fill('#lot', '23'); await p.fill('#lq', '23'); await p.click('#rb'); await shot('ex2'); assert.match(await p.textContent('#exfoot'), /100 of 100/);
  await p.goto(URL0 + '/#exercise-3');
  const drag = async (box, bar, start) => { const n = p.locator(`${box} .bar`).nth(bar); await n.scrollIntoViewIfNeeded(); const tr = await n.locator('..').boundingBox(), bb = await n.boundingBox(); await p.mouse.move(bb.x + 8, bb.y + 20); await p.mouse.down(); await p.mouse.move(bb.x + 8 + (start - +(await n.getAttribute('aria-valuenow'))) * tr.width / 480, bb.y + 20, { steps: 4 }); await p.mouse.up(); assert.equal(+(await n.getAttribute('aria-valuenow')), start); };
  await p.click('#ca'); await p.click('#cb'); await shot('ex3a');
  for (const [i, t] of [[3, 375], [0, 270], [1, 295], [2, 280]]) await drag('#tlA', i, t);
  await p.click('#ca'); assert.match(await p.textContent('#vA'), /Correct/);
  await p.click('#cb'); await p.click('#solve'); await p.click('#cb'); await shot('ex3b'); assert.match(await p.textContent('#vB'), /09:45/);
  await p.goto(URL0 + '/#exercise-5'); await p.click('[data-b="2"]'); await p.click('#run5'); await p.waitForSelector('#exfoot .learned', { timeout: 15000 }); await shot('ex5'); assert.match(await p.textContent('#out5'), /€90/);
  await p.goto(URL0 + '/#exercise-4'); await p.click('[data-run="0"]'); await p.waitForTimeout(3000); await shot('ex4run');
  await p.evaluate(() => Factory.finish()); assert.match(await p.textContent('#exbody'), /3 of 3.*5 h 32 min.*4\.3/s);
  await p.click('[data-run="1"]');
  await p.evaluate(() => { const s = Factory.state; for (const m of MODEL.stations) Engine.setRule(s, m.id, 'edd'); while (!s.over) { for (const w of s.wos) if (w.state === 'planned' && Engine.order(s, w.no).due - s.t <= 480) Engine.release(s, w.id); if (s.t >= 958 || s.orders.filter(o => o.shipped !== null).length === 2 && s.wos.filter(w => w.state !== 'done').length === 1) break; Engine.step(s); } Factory.finish(); });
  await shot('ex4'); assert.match(await p.textContent('#exbody'), /4 h 59 min.*2\.5/s); assert.match(await p.textContent('#exbody'), /Target reached/);
  await p.goto(URL0 + '/#home'); await p.waitForTimeout(500); await shot('home'); assert.equal((await p.textContent('.tiles')).match(/Done/g).length, 5);
  await p.setViewportSize({ width: 390, height: 800 });
  for (const h of ['home', 'exercise-1', 'exercise-2', 'exercise-3', 'exercise-4', 'exercise-5', 'challenge']) { await p.goto(URL0 + '/#' + h); await p.waitForTimeout(150); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, h + ' is too wide'); }
  assert.deepEqual(errs.filter(e => !/400/.test(e)), []); console.log('exercises ok'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
