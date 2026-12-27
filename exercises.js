/* The five individual exercises. Quantities and times come from model.js; the numbers the
   slides quote are listed in the exercise plan, so change both together. */
const Exercises = (() => {
  const { esc, eur, set, timeline } = UI, E = Engine;
  const P = MODEL.products['GR-100'], parts = P.items, PURCHASED = { bearing: { name: 'Bearings', per: 2 }, screw: { name: 'Screws', per: 4 } };
  const LIST = [
    { title: 'What do we need?', goal: 'Find out how many units to assemble, how many parts to make and how many parts to buy.', learned: 'Plan demand minus stock, level by level. The number of units you assemble decides how many parts you need, not the demand itself.' },
    { title: 'How is it made?', goal: 'Put the stations of a routing in order, then find a good lot size.', learned: 'The setup time is shared by all pieces of a lot. Small lots cost setup time, large lots cost stock.' },
    { title: 'When do we start?', goal: 'Schedule backwards from the due date. Start every work order as late as possible, but in time.', learned: 'The latest start follows from the due date, counted backwards. As soon as jobs share a station, they wait for each other and you have to start earlier.' },
    { title: 'Release and sequence', goal: 'Run the same two days twice. First everything is released at once, then you decide.', learned: 'Early release fills the intermediate storage and does not ship faster. Fewer work orders in the factory mean shorter throughput times.' },
    { title: 'When things go wrong', goal: 'Choose a time buffer for an order without knowing how long the disruptions will last.', learned: 'A lead time is an estimate. A buffer costs money, but no buffer costs more.' },
  ];
  let root = null, n = 0, extra = null;
  const points = {}; // exercise -> { task: 0..1 }

  const saved = k => (Store.me ? Store.data.score[Store.me.id + ':' + k] || UI.local.get(`score-${Store.me.id}-${k}`) : null);
  function record(task, value, of) {
    const old = saved(n)?.tasks || {}, tasks = { ...old, ...points[n] };
    tasks[task] = Math.max(tasks[task] || 0, value); points[n] = tasks;
    const sum = Object.values(tasks).reduce((a, b) => a + b, 0), done = Object.keys(tasks).length >= of;
    const value2 = { score: Math.round(100 * sum / of), done, tasks };
    UI.local.set(`score-${Store.me.id}-${n}`, value2);
    Store.put('score', Store.me.id + ':' + n, value2);
    footer();
  }
  function footer() {
    const r = saved(n);
    set($('exfoot'), r?.done ? `<div class="learned"><h2>What you learned</h2><p>${LIST[n - 1].learned}</p><p>Your score: <b>${r.score} of 100</b></p>${n < 5 ? `<a class="btn primary" href="#exercise-${n + 1}">Go to exercise ${n + 1}</a>` : '<a class="btn primary" href="#challenge">Go to the group challenge</a>'}</div>` : '');
  }
  const verdict = (el, ok, html) => { el.className = 'verdict ' + (ok ? 'ok' : 'no'); el.innerHTML = `<b>${ok ? 'Correct.' : 'Not yet.'}</b> ${html}`; };

  /* ---------- 1: net requirements ---------- */
  const STOCK = { done: 4, shaft: 6, roller: 0, bracket: 12, bearing: 20, screw: 100 };
  const need = (demand, stock) => {
    const assemble = Math.max(0, demand - stock.done), out = { assembly: assemble };
    for (const k of ['shaft', 'roller', 'bracket']) out[k] = Math.max(0, assemble * parts[k].per - stock[k]);
    for (const k of ['bearing', 'screw']) out[k] = Math.max(0, assemble * PURCHASED[k].per - stock[k]);
    return out;
  };
  function ex1(el) {
    const name = { assembly: 'Assemble', shaft: 'Make shafts', roller: 'Make rollers', bracket: 'Make brackets', bearing: 'Buy bearings', screw: 'Buy screws' };
    const per = { shaft: 1, roller: 1, bracket: parts.bracket.per, bearing: 2, screw: 4 };
    const row = (t, k, label, stock) => `<div class="shelf"><div><img src="art/${k === 'assembly' ? 'product-assembled' : 'part-' + k}.svg" alt=""><b>${label}</b><small>${k === 'assembly' ? 'finished units' : per[k] + ' per unit'}</small></div><span class="count">${stock}<small>in stock</small></span><label>${name[k]}<input id="q${t}-${k}" inputmode="numeric" autocomplete="off" maxlength="4"></label></div>`;
    const stores = t => `<div class="stores">
      <section><h3>Purchased parts</h3>${row(t, 'bearing', 'Bearings', STOCK.bearing)}${row(t, 'screw', 'Screws', STOCK.screw)}</section>
      <section><h3>Intermediate storage</h3>${row(t, 'shaft', 'Shafts', STOCK.shaft)}${row(t, 'roller', 'Rollers', STOCK.roller)}${row(t, 'bracket', 'Brackets', STOCK.bracket)}</section>
      <section><h3>Finished goods</h3>${row(t, 'assembly', 'GR-100', STOCK.done)}</section></div>`;
    el.innerHTML = [['A', 30], ['B', 40]].map(([t, d]) => `<section class="task"><h2>Task ${t}: customers need ${d} × GR-100</h2>${stores(t)}<button class="primary" data-check="${t}">Check task ${t}</button><p id="v${t}" class="verdict" role="status"></p></section>`).join('')
      + `<section class="task" id="tryout" hidden><h2>Try it out</h2><p>Change the demand and the finished stock and watch what happens to the parts.</p><div class="sliders"><label for="sd">Demand <output id="od"></output></label><input type="range" id="sd" min="0" max="80" value="30"><label for="ss">Finished stock <output id="os"></output></label><input type="range" id="ss" min="0" max="80" value="4"></div><div id="live" class="live"></div></section>`;
    const tries = {};
    for (const [t, d] of [['A', 30], ['B', 40]]) el.querySelector(`[data-check="${t}"]`).onclick = () => {
      const want = need(d, STOCK), wrong = [], first = !tries[t];
      tries[t] = (tries[t] || 0) + 1;
      for (const k of Object.keys(want)) { const i = $(`q${t}-${k}`), ok = i.value.trim() !== '' && +i.value === want[k]; i.classList.toggle('wrong', !ok); i.setAttribute('aria-invalid', !ok); i.classList.toggle('right', ok); if (!ok) wrong.push(k); }
      const v = $('v' + t);
      if (!wrong.length) { verdict(v, true, `You assemble ${want.assembly} units, because ${STOCK.done} of the ${d} are already in stock.`); record(t, first ? 1 : tries[t] === 2 ? 0.7 : 0.4, 2); $('tryout').hidden = !saved(1).done; }
      else if (tries[t] === 1) verdict(v, false, wrong.includes('assembly') ? 'Start with the finished goods: demand minus stock gives the units to assemble. All parts depend on that number.' : 'Check the marked fields. Units to assemble × quantity per unit − stock.');
      else verdict(v, false, 'This is the calculation:<br>' + wrong.map(k => k === 'assembly' ? `Assemble: ${d} − ${STOCK.done} = ${want[k]}` : `${name[k]}: ${want.assembly} × ${per[k]} − ${STOCK[k]} = ${want[k]}`).join('<br>') + '<br>Enter the numbers and check again.');
    };
    const live = () => {
      const d = +$('sd').value, st = +$('ss').value, x = need(d, { ...STOCK, done: st });
      $('od').textContent = d; $('os').textContent = st;
      set($('live'), Object.entries(x).map(([k, v]) => `<div><b>${v}</b>${name[k]}</div>`).join(''));
    };
    $('sd').oninput = $('ss').oninput = live; live(); $('tryout').hidden = !saved(1)?.done;
  }

  /* ---------- 2: routing and lot size ---------- */
  function ex2(el) {
    const what = { shaft: 'Cut from a round bar, turned to its diameter, with a milled keyway.', roller: 'Cut from a round bar, then turned.', bracket: 'Cut from flat bar, then milled and drilled.' };
    const chosen = { shaft: [], roller: [], bracket: [] }, st = Object.fromEntries(MODEL.stations.map(m => [m.id, m.name]));
    const setup = parts.shaft.route.reduce((a, r) => a + r[1], 0), run = parts.shaft.route.reduce((a, r) => a + r[2], 0), LIMIT = 8;
    const answer = Math.floor(setup / (LIMIT - run)) + 1;
    el.innerHTML = `<section class="task"><h2>Task A: put the stations in order</h2><p>Click the stations each part visits, in the right order. Not every part needs every station.</p><div id="routes" class="routes"></div><button class="primary" id="ra">Check task A</button><p id="vA" class="verdict" role="status"></p></section>
      <section class="task"><h2>Task B: how large should the lot be?</h2><p>The three stations for the shaft need ${setup} minutes of setup in total, no matter how many shafts you make. Each shaft then takes ${run} minutes.</p>
      <div class="sliders"><label for="lot">Lot size <output id="ol"></output></label><input type="range" id="lot" min="1" max="60" value="1"></div><div id="lotview"></div>
      <label class="ask" for="lq">What is the smallest lot with less than ${LIMIT} minutes per shaft?<input id="lq" inputmode="numeric" autocomplete="off" maxlength="3"></label><button class="primary" id="rb">Check task B</button><p id="vB" class="verdict" role="status"></p></section>`;
    const draw = () => set($('routes'), Object.keys(chosen).map(k => `<div class="route"><div><b>${parts[k].name}</b><small>${what[k]}</small></div><ol>${chosen[k].map((id, i) => `<li><button data-part="${k}" data-del="${i}" aria-label="Remove ${st[id]}"><svg viewBox="0 0 120 80" aria-hidden="true">${Factory.ICON[id]}</svg>${st[id]} ×</button></li>`).join('') || '<li class="empty">No station yet</li>'}</ol><div class="add">${['ASSY', 'MILL', 'SAW', 'LATHE'].filter(id => !chosen[k].includes(id)).map(id => `<button data-part="${k}" data-add="${id}">+ ${st[id]}</button>`).join('')}</div></div>`).join(''));
    $('routes').onclick = e => { const b = e.target.closest('button'); if (!b) return; const c = chosen[b.dataset.part]; if (b.dataset.add) c.push(b.dataset.add); else c.splice(+b.dataset.del, 1); draw(); };
    draw();
    let ta = 0, tb = 0;
    $('ra').onclick = () => {
      ta++;
      const wrong = Object.keys(chosen).filter(k => chosen[k].join() !== parts[k].route.map(r => r[0]).join());
      if (!wrong.length) { verdict($('vA'), true, 'These are the routings of the three parts. They all start at the saw, then the routes split.'); record('A', ta === 1 ? 1 : ta === 2 ? 0.7 : 0.4, 2); }
      else verdict($('vA'), false, ta === 1 ? `Look again at: ${wrong.map(k => parts[k].name.toLowerCase()).join(', ')}. The description tells you every step.` : wrong.map(k => `${parts[k].name}: ${parts[k].route.map(r => st[r[0]]).join(' → ')}`).join('<br>') + '<br>Correct the order and check again.');
    };
    const lot = () => {
      const q = +$('lot').value, share = setup / q, max = setup + run;
      $('ol').textContent = q;
      set($('lotview'), `<p class="big">${(share + run).toFixed(share + run < 10 ? 2 : 1)} min <small>per shaft</small></p><div class="stack" role="img" aria-label="${share.toFixed(1)} minutes setup share and ${run} minutes processing per shaft"><i class="run" style="width:${100 * run / max}%"></i><i class="set" style="width:${100 * share / max}%"></i></div><div class="key"><span><i style="background:var(--p100)"></i>Processing ${run} min</span><span><i style="background:var(--line);outline:1px solid var(--ink)"></i>Setup share ${share.toFixed(2)} min</span></div>`);
    };
    $('lot').oninput = lot; lot();
    $('rb').onclick = () => {
      tb++; const v = +$('lq').value;
      if (v === answer) { verdict($('vB'), true, `${setup} ÷ ${answer} + ${run} = ${(setup / answer + run).toFixed(2)} minutes. With ${answer - 1} shafts it is still ${(setup / (answer - 1) + run).toFixed(2)}.`); record('B', tb === 1 ? 1 : tb === 2 ? 0.7 : 0.4, 2); }
      else verdict($('vB'), false, tb === 1 ? 'Move the slider until the time per shaft drops below the limit, then try one shaft less.' : `The setup share has to be below ${LIMIT} − ${run} = ${LIMIT - run} minutes. ${setup} ÷ ${LIMIT - run} = ${setup / (LIMIT - run)}, so the smallest lot is ${answer}.`);
    };
  }

  /* ---------- 3: backward scheduling ---------- */
  const QTY = 10, DUE = 480;
  const total = k => parts[k].route.reduce((a, r) => a + r[1] + r[2] * QTY * parts[k].per, 0);
  function ex3(el) {
    const asm = DUE - total('assembly'), clock = m => E.clock(m, true).slice(4), BEST = asm - 150;
    el.innerHTML = `<section class="task"><h2>Task A: four work orders</h2><p>Order 101: ${QTY} × GR-100, due Monday ${clock(DUE)}. Drag each work order to its latest possible start. Assembly needs all three parts. You can also select a bar and use the arrow keys.</p><div id="tlA"></div><button class="primary" id="ca">Check task A</button><p id="vA" class="verdict" role="status"></p></section>
      <section class="task"><h2>Task B: one job at a time</h2><p>Now look at the stations. Each station can do only one job at a time, and every part has to follow its routing. Assembly is fixed at ${clock(asm)}. How late can the first job start?</p><div id="tlB"></div><p id="sB"></p><button class="primary" id="cb">Check task B</button> <button id="solve" hidden>Show one solution</button><p id="vB" class="verdict" role="status"></p></section>`;
    const A = ['shaft', 'roller', 'bracket', 'assembly'].map((k, i) => ({ id: k, lane: i, dur: total(k), start: 60 * i, label: `${E.dur(total(k))}`, cls: 'p100' }));
    const ta = timeline($('tlA'), { lanes: A.map(b => parts[b.id].name), bars: A, due: DUE });
    let na = 0, nb = 0;
    $('ca').onclick = () => {
      na++;
      const a = A[3], msg = [], bad = [];
      if (a.start !== asm) { bad.push('assembly'); msg.push(na > 1 ? `Assembly: ${clock(DUE)} − ${E.dur(a.dur)} = ${clock(asm)}` : a.start > asm ? 'Assembly ends after the due date.' : 'Assembly could start later.'); }
      for (const b of A.slice(0, 3)) if (b.start !== asm - b.dur) { bad.push(b.id); msg.push(na > 1 ? `${parts[b.id].name}: ${clock(asm)} − ${E.dur(b.dur)} = ${clock(asm - b.dur)}` : b.start + b.dur > asm ? `The ${parts[b.id].name.toLowerCase()} is not ready when assembly has to start at ${clock(asm)}.` : `The ${parts[b.id].name.toLowerCase()} could start later.`); }
      ta.mark(bad);
      if (!bad.length) { verdict($('vA'), true, `The shaft takes longest, so it has to start first, at ${clock(asm - total('shaft'))}.`); record('A', na === 1 ? 1 : na === 2 ? 0.7 : 0.4, 2); }
      else verdict($('vA'), false, msg.join('<br>'));
    };
    const lanes = ['SAW', 'LATHE', 'MILL', 'ASSY'], B = [];
    for (const k of ['shaft', 'roller', 'bracket']) parts[k].route.forEach(([st, su, r], i) => B.push({ id: k + i, part: k, i, lane: lanes.indexOf(st), dur: su + r * QTY * parts[k].per, start: 0, label: parts[k].name, cls: 'part-' + k }));
    { let t = 120; for (const b of B) { b.start = t; t += 25; } }
    B.push({ id: 'asm', lane: 3, dur: total('assembly'), start: asm, label: 'Assembly and test', cls: 'dark', fixed: true });
    const jobs = B.filter(b => !b.fixed);
    const status = () => { set($('sB'), `First job starts at <b>${clock(Math.min(...jobs.map(b => b.start)))}</b>.`); };
    const tb = timeline($('tlB'), { lanes: ['Sawing', 'Turning', 'Milling', 'Assembly'], bars: B, due: asm, from: 120, onChange: status }); status();
    const problems = () => {
      const bad = new Set(), msg = new Set(), end = b => b.start + b.dur;
      for (const a of jobs) for (const b of jobs) {
        if (a.id < b.id && a.lane === b.lane && a.start < end(b) && b.start < end(a)) { bad.add(a.id).add(b.id); msg.add(`Two jobs overlap at ${['sawing', 'turning', 'milling'][a.lane]}.`); }
        if (a.part === b.part && b.i === a.i + 1 && b.start < end(a)) { bad.add(b.id); msg.add(`The ${a.part} moves on before its previous step is finished.`); }
      }
      for (const a of jobs) if (end(a) > asm) { bad.add(a.id); msg.add(`The ${a.part} is not ready at ${clock(asm)}.`); }
      return { bad: [...bad], msg: [...msg] };
    };
    let shownSolution = false;
    $('cb').onclick = () => {
      nb++;
      const { bad, msg } = problems(), first = Math.min(...jobs.map(b => b.start));
      tb.mark(bad); $('solve').hidden = nb < 2;
      if (bad.length) verdict($('vB'), false, msg.join('<br>'));
      else if (first < BEST) verdict($('vB'), false, `The plan works and starts at ${clock(first)}. It is possible to start ${E.dur(BEST - first)} later. Which part should go to its longest station first?`);
      else { verdict($('vB'), true, `${clock(BEST)} is the latest possible start, ${E.dur(asm - total('shaft') - BEST)} earlier than in task A. The parts wait for each other at the stations.`); record('B', shownSolution ? 0.3 : nb === 1 ? 1 : nb <= 3 ? 0.8 : 0.6, 2); }
    };
    $('solve').onclick = () => {
      shownSolution = true;
      const at = { shaft0: 0, bracket0: 20, roller0: 40, shaft1: 20, roller1: 70, bracket1: 40, shaft2: 115 };
      for (const b of jobs) b.start = BEST + at[b.id];
      tb.refresh(); tb.mark([]); status(); verdict($('vB'), false, 'This is one solution. Look at the milling station: the bracket goes first, because the shaft is still on the lathe. Then check it.');
    };
  }

  /* ---------- 4: two runs of the training shift ---------- */
  function ex4(el) {
    const key = i => `ex4-${Store.me.id}-${i}`, runs = [UI.local.get(key(0)), UI.local.get(key(1))];
    const start = (i, state) => {
      const s = state || E.create('training', Store.me.nick);
      $('exercise').hidden = true; $('factory').hidden = false; scrollTo(0, 0);
      Factory.open(s, {
        title: `Exercise 4, run ${i + 1}`, sub: i ? 'You release the work orders' : 'Everything is released at once', speeds: [1, 2, 4], speed: i ? 2 : 4, autoRelease: i === 0,
        onLeave: back,
        onOver: x => {
          const k = E.kpis(x), r = { onTime: k.onTime, total: k.total, throughput: k.throughput, wip: k.avgWip, result: k.result, points: x.wip };
          if (i === 0 || !runs[1] || r.onTime > runs[1].onTime || (r.onTime === runs[1].onTime && r.throughput < runs[1].throughput)) { runs[i] = r; UI.local.set(key(i), r); }
          runs.last = i ? r : null;
          if (i) { const hit = r.onTime === r.total && r.throughput < 300; record('A', 1, 2); record('B', hit ? 1 : 0.4 * r.onTime / r.total + (r.throughput && r.throughput < 332 ? 0.2 : 0), 2); }
          back();
        },
      });
      if (i === 0) Factory.play(true);
    };
    function back() { Factory.close(); $('factory').hidden = true; $('exercise').hidden = false; show(); scrollTo(0, 0); }
    function show() {
      const [a, b] = runs, col = (r, f) => r ? f(r) : '–';
      el.innerHTML = `<section class="task"><h2>Run 1: everything at once</h2><p>All work orders are released as soon as the order arrives. Watch where the jobs wait.</p><button class="${a ? '' : 'primary'}" data-run="0">${a ? 'Watch again' : 'Start run 1'}</button></section>
        <section class="task"><h2>Run 2: you decide</h2><p>Same orders, but now you choose when to release each work order and in which sequence the stations work. <b>Target: all three orders on time and an average throughput time below 5 h.</b></p><p>Hint: look at the buffer of each order in the order pool.</p><button class="${a ? 'primary' : ''}" data-run="1" ${a ? '' : 'disabled'}>${b ? 'Try again' : 'Start run 2'}</button></section>
        ${a ? `<section class="task"><h2>Your two runs</h2><div class="scroll"><table><tr><th></th><th class="n">Run 1: all at once</th><th class="n">Run 2: your best</th></tr>
          <tr><td>Shipped on time</td><td class="n">${a.onTime} of ${a.total}</td><td class="n">${col(b, r => `${r.onTime} of ${r.total}`)}</td></tr>
          <tr><td>Average throughput time</td><td class="n">${E.dur(a.throughput)}</td><td class="n">${col(b, r => r.throughput ? E.dur(r.throughput) : '–')}</td></tr>
          <tr><td>Work orders in the factory on average</td><td class="n">${a.wip.toFixed(1)}</td><td class="n">${col(b, r => r.wip.toFixed(1))}</td></tr>
          <tr><td>Result</td><td class="n">${eur(a.result)}</td><td class="n">${col(b, r => eur(r.result))}</td></tr></table></div>
          <svg id="wip4" class="wip" role="img" aria-label="Work orders in the factory over time, run 1 and run 2"></svg><div class="key"><span><i style="background:var(--grey)"></i>Run 1</span>${b ? '<span><i style="background:var(--p100)"></i>Run 2</span>' : ''}</div>
          ${runs.last ? `<p class="verdict ${runs.last.onTime === runs.last.total && runs.last.throughput < 300 ? 'ok' : 'no'}">${runs.last.onTime === runs.last.total && runs.last.throughput < 300 ? '<b>Target reached.</b>' : `<b>Last run:</b> ${runs.last.onTime} of ${runs.last.total} on time${runs.last.throughput ? ', throughput time ' + E.dur(runs.last.throughput) : ''}. ${runs.last.onTime < runs.last.total ? 'Release a little earlier.' : 'Release a little later, and not all orders together.'}`}</p>` : ''}</section>` : ''}`;
      if (a) UI.wipChart($('wip4'), [{ name: 'Run 1', color: 'var(--grey)', points: a.points }, ...(b ? [{ name: 'Run 2', color: 'var(--p100)', points: b.points }] : [])], 960, 2);
      for (const b2 of el.querySelectorAll('[data-run]')) b2.onclick = () => start(+b2.dataset.run);
    }
    show();
    return { stop: () => { if (Factory.state) { Factory.close(); $('factory').hidden = true; } } };
  }

  /* ---------- 5: buffer against unknown delays ---------- */
  const DELAYS = [0, 1, 0, 3, 2], EARLY = 12, LATE = 30, WORK = 210;
  const buffer = b => DELAYS.map(d => ({ d, early: Math.max(0, b - d), late: Math.max(0, d - b), cost: Math.max(0, b - d) * EARLY + Math.max(0, d - b) * LATE }));
  const sum = b => buffer(b).reduce((a, x) => a + x.cost, 0);
  function ex5(el) {
    const clock = m => E.clock(m, true).slice(4), tried = [], best = Math.min(...[0, 1, 2, 3, 4].map(sum));
    let choice = null, timer = 0;
    el.innerHTML = `<section class="task"><h2>Choose your buffer</h2><p>Every day you make order 101. It needs at least ${E.dur(WORK)} and is due at ${clock(DUE)}. Some days something goes wrong, and nobody can say how much time that costs.</p><p>Too early costs €${EARLY} per hour, because the finished goods wait. Too late costs €${LATE} per hour.</p>
      <div class="choices" role="group" aria-label="Buffer">${[0, 1, 2, 3, 4].map(b => `<button data-b="${b}" aria-pressed="false">${b} h<small>start ${clock(DUE - WORK - 60 * b)}</small></button>`).join('')}</div><button class="primary" id="run5" disabled>Play five days</button></section><section class="task" id="out5" hidden></section>`;
    const pick = el.querySelector('.choices');
    pick.onclick = e => { const b = e.target.closest('button'); if (!b) return; choice = +b.dataset.b; for (const x of pick.children) x.setAttribute('aria-pressed', x === b); $('run5').disabled = false; };
    $('run5').onclick = () => {
      const b = choice, days = buffer(b), pc = m => 100 * m / 660; let shown = 0;
      $('run5').disabled = true; $('out5').hidden = false; clearInterval(timer);
      const draw = () => {
        const cost = days.slice(0, shown).reduce((a, x) => a + x.cost, 0), end = shown === 5;
        $('out5').innerHTML = `<h2>${end ? `Five days with a ${b} h buffer: ${eur(cost)}` : 'Five days'}</h2><div class="days">${days.map((x, i) => {
          const s0 = DUE - WORK - 60 * b;
          return `<div class="dayrow"><span>${MODEL.days[i]}</span><div class="track" style="--h:11">${i < shown ? `<i class="p100" style="left:${pc(s0)}%;width:${pc(WORK)}%"></i>${x.d ? `<i class="delay" style="left:${pc(s0 + WORK)}%;width:${pc(60 * x.d)}%"></i>` : ''}` : ''}<u style="left:${pc(DUE)}%"></u></div><span>${i < shown ? (x.late ? `<b class="bad">${x.late} h late, €${x.cost}</b>` : x.early ? `${x.early} h early, €${x.cost}` : 'just in time, €0') : ''}</span></div>`;
        }).join('')}</div><div class="key"><span class="p100"><i></i>Planned work</span><span><i class="delay"></i>Disruption</span><span><i style="background:var(--ink);width:3px"></i>Due ${clock(DUE)}</span></div>`
          + (end ? `<h3>Your attempts</h3><div class="hb">${tried.map(t => `<span>${t} h buffer</span><div class="tr"><i style="width:${70 * sum(t) / 180}%"></i><b>${eur(sum(t))}</b></div>`).join('')}</div><p class="verdict ${sum(b) === best ? 'ok' : 'no'}">${sum(b) === best ? '<b>This is the cheapest buffer.</b> It is about as long as a normal bad day, not as long as the worst one.' : b * 1 < 2 ? 'Late deliveries cost more than waiting. Try a different buffer.' : 'Most days the goods waited. Try a different buffer.'}</p>` : '');
      };
      if (!tried.includes(b)) tried.push(b);
      const step = () => { shown++; draw(); if (shown === 5) { clearInterval(timer); $('run5').disabled = false; const first = best / sum(tried[0]); record('A', tried.includes(2) ? (first + 1) / 2 : first, 1); } };
      draw(); timer = setInterval(step, matchMedia('(prefers-reduced-motion: reduce)').matches ? 60 : 900);
    };
    return { stop: () => clearInterval(timer) };
  }

  const RUN = [ex1, ex2, ex3, ex4, ex5];
  function open(el, number) {
    close(); root = el; n = number; const x = LIST[n - 1];
    points[n] = {};
    root.innerHTML = `<header class="page"><nav><a href="#home">Overview</a>${LIST.map((_, i) => `<a href="#exercise-${i + 1}" ${i + 1 === n ? 'aria-current="page"' : ''} aria-label="Exercise ${i + 1}">${i + 1}</a>`).join('')}</nav><h1>Exercise ${n}: ${x.title}</h1><p>${x.goal}</p></header><div class="wrap" id="exbody"></div><div class="wrap" id="exfoot"></div>`;
    extra = RUN[n - 1]($('exbody')); footer();
  }
  function close() { extra?.stop?.(); extra = null; if (root) root.innerHTML = ''; }
  return { LIST, open, close, saved, need, STOCK, sum };
})();
