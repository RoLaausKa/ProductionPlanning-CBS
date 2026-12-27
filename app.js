{
  const E = Engine, $ = id => document.getElementById(id);
  const eur = n => (Math.round(n) < 0 ? '−' : '') + '€' + Math.abs(Math.round(n)).toLocaleString('en-GB');
  const cls = p => p === 'GR-200' ? 'p200' : 'p100';
  const set = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('pps-' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('pps-' + k, JSON.stringify(v)); } catch { /* private mode: play without saving */ } },
  };
  const SPEEDS = [1, 2, 4, 8], MIN_PER_SEC = 2; // speed 1: two factory minutes per second, a week takes 20 minutes
  const ICON = {
    SAW: '<rect class="body" x="14" y="58" width="92" height="16" rx="2"/><rect class="metal" x="8" y="50" width="104" height="8"/><rect class="job" x="22" y="38" width="62" height="12"/><circle class="metal" cx="74" cy="26" r="19"/><circle class="body" cx="74" cy="26" r="7"/><rect class="tool" x="72" y="4" width="34" height="8" rx="3"/>',
    LATHE: '<rect class="body" x="10" y="52" width="100" height="22" rx="2"/><rect class="body" x="10" y="16" width="30" height="38" rx="3"/><rect class="metal" x="40" y="22" width="9" height="26"/><rect class="job" x="49" y="29" width="40" height="12"/><path class="tool" d="M66 52V44l4-4 4 4v8z"/><path class="metal" d="M89 35l9-6h10v23H98V41z"/>',
    MILL: '<rect class="body" x="16" y="62" width="88" height="12" rx="2"/><path class="body" d="M80 6h18v56H80z"/><rect class="body" x="42" y="6" width="40" height="18" rx="3"/><rect class="metal" x="52" y="24" width="14" height="8"/><path class="tool" d="M56 32h6v10l-3 4-3-4z"/><rect class="job" x="36" y="44" width="40" height="11"/><rect class="metal" x="26" y="55" width="60" height="7"/>',
    ASSY: '<rect class="metal" x="10" y="48" width="100" height="7"/><path class="body" d="M16 55h9v20h-9zM95 55h9v20h-9z"/><rect class="body" x="14" y="8" width="92" height="6"/><path class="tool" d="M84 14h5v12h4v8H80v-8h4z"/><rect class="job" x="38" y="28" width="34" height="13" rx="6"/><path class="metal" d="M32 26h6v22h-6zM72 26h6v22h-6z"/>',
    TEST: '<path class="body" d="M10 60h100v8H10z"/><circle class="metal" cx="24" cy="72" r="5"/><circle class="metal" cx="60" cy="72" r="5"/><circle class="metal" cx="96" cy="72" r="5"/><rect class="job" x="34" y="32" width="38" height="28"/><rect class="tool" x="50" y="32" width="6" height="28"/><path class="body" d="M84 10h20v50h-8V20H84z"/><rect class="metal" x="74" y="12" width="12" height="9"/>',
  };
  const RULES = { manual: 'By hand', fifo: 'First come, first served', edd: 'Earliest due date', spt: 'Shortest operation' };

  let s = null, playing = false, speed = 1, tab = 'gantt', carry = 0, last = 0, timer = 0;
  let pick = store.get('pick') || { group: 1, round: 'training' };
  if (!ROUNDS[pick.round]) pick.round = 'training';
  const slot = (g, r) => `game-${g}-${r}`;
  const save = () => { if (s) store.set(slot(s.group, s.round), s); };

  /* ---------- start page ---------- */
  function drawStart() {
    set($('groups'), [1, 2, 3, 4].map(g => `<button data-group="${g}" aria-pressed="${g === pick.group}">Group ${g}</button>`).join(''));
    set($('rounds'), Object.entries(ROUNDS).map(([id, r]) => `<button data-round="${id}" aria-pressed="${id === pick.round}">${r.name}<small>${r.blurb}</small></button>`).join(''));
    const old = store.get(slot(pick.group, pick.round));
    $('go').textContent = !old ? 'Start round' : old.over ? 'Show result' : `Continue at ${E.clock(old.t)}`;
    $('again').hidden = !old;
    const c = MODEL.cost;
    set($('costs'), [
      ['Shipped order', `+ €${MODEL.products['GR-100'].price} per GR-100, + €${MODEL.products['GR-200'].price} per GR-200`],
      ['Work order in the factory', `− €${c.wipPerHour} per hour from release to completion`],
      ['Late order', `− €${c.latePerHour} per started hour after the due date`],
      ['Order not shipped by the end', `− €${c.notDelivered} as well`],
      ['Extra operator', `− €${c.extraPerHour} per hour and station, which then works ${c.extraSpeed} times as fast`],
    ].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join(''));
  }
  $('groups').onclick = e => { const b = e.target.closest('button'); if (b) { pick.group = +b.dataset.group; store.set('pick', pick); drawStart(); } };
  $('rounds').onclick = e => { const b = e.target.closest('button'); if (b) { pick.round = b.dataset.round; store.set('pick', pick); drawStart(); } };
  const open = fresh => {
    s = (!fresh && store.get(slot(pick.group, pick.round))) || E.create(pick.round, pick.group);
    save(); store.set('active', true); playing = false; show('factory');
  };
  $('go').onclick = () => open(false);
  $('again').onclick = () => open(true);

  /* ---------- factory ---------- */
  function drawPool() {
    const open = s.orders.filter(o => o.shipped === null).sort((a, b) => a.due - b.due), done = s.orders.filter(o => o.shipped !== null);
    set($('orders'), open.map(o => {
      const wos = s.wos.filter(w => w.no === o.no), planned = wos.filter(w => w.state === 'planned');
      return `<article class="order ${cls(o.product)}">
        <div class="top"><b>${o.no}</b><span class="tag">${o.qty} × ${o.product}</span>${o.rush ? '<span class="bad">Rush</span>' : ''}<span class="due">due ${E.clock(o.due, true)}</span></div>
        <div class="slack" data-slack="${o.no}"></div>
        <div class="wos">${wos.map(w => {
          const name = `${w.qty} × ${E.item(w).name}`;
          if (w.state === 'planned') return `<button class="wo" data-release="${w.id}">Release ${w.replacement ? 'replacement' : ''}<small>${name}</small></button>`;
          const where = w.state === 'done' ? '✓ finished' : MODEL.stations.find(m => m.id === E.route(w)[w.op][0]).name + (w.state === 'queued' ? ', waiting' : ', in work');
          return `<div class="wo">${name}<small>${where}</small></div>`;
        }).join('')}</div>
        ${planned.length > 1 ? `<button class="all" data-all="${o.no}">Release all ${planned.length}</button>` : ''}</article>`;
    }).join('') + done.map(o => `<div class="shipped ${cls(o.product)}"><b>${o.no}</b><span class="tag">${o.qty} × ${o.product}</span><span class="${o.shipped <= o.due ? 'good' : 'bad'}">${o.shipped <= o.due ? 'shipped on time' : 'shipped ' + E.dur(o.shipped - o.due) + ' late'}</span></div>`).join(''));
    for (const el of $('orders').querySelectorAll('[data-slack]')) {
      const o = E.order(s, +el.dataset.slack), need = E.minRemaining(s, o), slack = o.due - s.t - need;
      el.textContent = `Needs at least ${E.dur(need)}. ` + (slack >= 0 ? `Buffer ${E.dur(slack)}` : `Late by at least ${E.dur(-slack)}`);
      el.classList.toggle('warn', slack < 60);
    }
  }

  function drawStations() {
    if (!$('stations').children.length) $('stations').innerHTML = MODEL.stations.map(m => `<article class="st" id="st-${m.id}">
      <header><h3>${m.name}</h3><small>${m.note}</small></header><svg viewBox="0 0 120 80" aria-hidden="true">${ICON[m.id]}</svg>
      <div class="now"></div><div class="queue"></div>
      <footer><select id="rule-${m.id}" data-rule="${m.id}" aria-label="Sequence at ${m.name}">${Object.entries(RULES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <label class="x"><input type="checkbox" id="extra-${m.id}" data-extra="${m.id}">Extra operator</label></footer></article>`).join('');
    for (const { id } of MODEL.stations) {
      const m = s.stations[id], el = $('st-' + id), w = m.cur && E.wo(s, m.cur), down = m.downUntil > s.t;
      el.className = 'st' + (down ? ' down' : '') + (m.phase === 'setup' ? ' setup' : '') + (w ? ' ' + cls(w.product) : '');
      el.querySelector('svg').style.setProperty('--jobc', w ? 'var(--c)' : 'transparent');
      const queue = E.sorted(s, id);
      const idle = queue.length ? 'Waiting' : 'No work';
      set(el.querySelector('.now'), (down ? `<b class="bad">Breakdown</b>Repaired ${E.clock(m.downUntil)}` : w ? `<b>${w.id} ${E.item(w).name}</b>${m.phase === 'setup' ? 'Setup' : 'Processing'}, ${w.qty} pcs` : `<b>${idle}</b>${queue.length ? 'No job in the queue can start' : 'The queue is empty'}`)
        + (!down && m.slowUntil > s.t ? '<br><span class="bad">Reduced speed</span>' : '') + (w && !down ? '<div class="meter"><i></i></div>' : ''));
      const bar = el.querySelector('.meter i'); if (bar) bar.style.width = 100 * (1 - Math.max(0, m.rem) / m.total) + '%';
      set(el.querySelector('.queue'), `<p>Queue: ${queue.length}</p>` + queue.map((q, i) => {
        const b = E.blocked(s, q), same = m.last === q.product + '/' + q.item;
        return `<div class="q ${cls(q.product)}"><div><span class="tag">${q.id} ${E.item(q).name}</span><small class="${b ? 'block' : ''}">${b || E.dur(E.opTime(q, q.op)) + (same ? ', no setup' : '')}</small></div>${i ? `<button data-front="${q.id}" data-st="${id}" aria-label="Move ${q.id} to the front" title="Move to the front">▲</button>` : ''}</div>`;
      }).join(''));
      $('rule-' + id).value = m.rule; $('extra-' + id).checked = m.extra;
      $('rule-' + id).disabled = $('extra-' + id).disabled = s.over;
    }
  }

  function drawPanel() {
    for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.tab === tab);
    if (tab === 'gantt') {
      const pc = x => 100 * x / s.end, days = ROUNDS[s.round].days;
      set($('panel'), `<div class="scroll"><div class="gantt" style="--d:${days}"><div class="gl"><span></span><div class="axis">${MODEL.days.slice(0, days).map(d => `<span>${d}</span>`).join('')}</div></div>${MODEL.stations.map(m =>
        `<div class="gl"><span>${m.name}</span><div class="lane">${s.gantt.filter(g => g.m === m.id).map(g => `<i class="${g.kind} ${g.product ? cls(g.product) : ''}" style="left:${pc(g.a)}%;width:${pc(g.b - g.a)}%" title="${g.wo ? g.wo + ' ' + E.item(E.wo(s, g.wo)).name + ', ' : ''}${{ run: 'processing', setup: 'setup', down: 'breakdown' }[g.kind]}, ${E.clock(g.a)} to ${E.clock(g.b, true)}"></i>`).join('')}<u style="left:${pc(s.t)}%"></u></div></div>`).join('')}</div></div>
        <div class="key"><span class="p100"><i></i>GR-100</span><span class="p200"><i></i>GR-200</span><span class="p100"><i class="setup"></i>Setup</span><span><i class="down"></i>Breakdown</span></div>`);
    } else if (tab === 'routing') {
      set($('panel'), Object.entries(MODEL.products).map(([id, p]) => `<h3 class="tag ${cls(id)}">${id} ${p.name}</h3><div class="scroll"><table><tr><th>Part</th><th class="n">Per unit</th><th>Routing: setup + time per piece, in minutes</th></tr>${Object.values(p.items).map(it =>
        `<tr><td>${it.name}</td><td class="n">${it.per}</td><td>${it.route.map(([st, a, b]) => `${MODEL.stations.find(m => m.id === st).name} ${a} + ${b}`).join(' → ')}</td></tr>`).join('')}<tr><td>Bought parts</td><td></td><td>${MODEL.bought.join(', ')} per unit</td></tr></table></div><br>`).join(''));
    } else set($('panel'), `<ol id="log">${[...s.log].reverse().map(l => `<li class="${l.kind}"><time>${E.clock(l.t)}</time>${l.text}</li>`).join('')}</ol>`);
  }

  function draw() {
    if (!s || $('factory').hidden) return;
    const k = E.kpis(s);
    set($('who'), `Group ${s.group}<small>${ROUNDS[s.round].name}</small>`);
    $('clock').textContent = E.clock(s.t, s.over);
    $('play').textContent = s.over ? 'Result' : playing ? 'Pause' : s.t ? 'Continue' : 'Start';
    set($('speeds'), SPEEDS.map(x => `<button data-speed="${x}" aria-pressed="${x === speed}" aria-label="Speed ${x}">${x}×</button>`).join(''));
    set($('kpis'), [['Shipped on time', `${k.onTime} of ${k.total}`], ['Avg. throughput time', k.throughput === null ? '–' : E.dur(k.throughput)], ['Work orders in factory', k.wip], ['Result so far', eur(k.result)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''));
    const late = Object.entries(s.materialUntil).filter(([, t]) => t > s.t).map(([p, t]) => `Bearings for ${p} arrive ${E.clock(t)}.`);
    const hint = !s.t && !k.wip && !playing ? ['Time is stopped. Release your first work orders, then press Start.'] : [];
    set($('banner'), [...hint, ...late].join(' ')); $('banner').hidden = !(hint.length || late.length);
    drawPool(); drawStations(); drawPanel();
  }

  /* ---------- dialogs ---------- */
  function dialog(html, alarm) { $('dlg').className = alarm ? 'alarm' : ''; $('dlg').innerHTML = html; if (!$('dlg').open) $('dlg').showModal(); }
  function askDecision() {
    const e = ROUNDS[s.round].events[s.pending];
    dialog(`<h2>${e.title}</h2><p>${e.text}</p><p>It is ${E.clock(s.t)}. Time is stopped, so discuss it in your group.</p><div class="opts">${e.options.map((o, i) => `<button data-choice="${i}">${o.label}<small>${o.detail}</small></button>`).join('')}</div>`, true);
  }
  function showResult() {
    const k = E.kpis(s), row = (a, b) => `<tr><td>${a}</td><td class="n">${b}</td></tr>`;
    dialog(`<h2>Group ${s.group}, ${ROUNDS[s.round].name}</h2><p class="big">${eur(k.result)}</p>
      <dl class="facts">${[['shipped on time', `${k.onTime} of ${k.total}`], ['average throughput time', k.throughput === null ? '–' : E.dur(k.throughput)], ['work orders in factory on average', k.avgWip.toFixed(1)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      <table style="width:100%">${row('Revenue', eur(k.revenue))}${row('Late and missing orders', eur(-k.late))}${row('Work orders in the factory', eur(-k.wipCost))}${row('Extra operators', eur(-k.extra))}${row('Decisions during disruptions', eur(-k.events))}</table>
      <h3>Work orders in the factory over time</h3><svg id="wip" role="img" aria-label="Line chart of released, unfinished work orders over the round. Highest value ${Math.max(...s.wip.map(p => p[1]))}."></svg>
      <h3>Your result code for the teacher</h3><code>${E.resultCode(s)}</code>
      <div class="row"><button id="copy" class="primary">Copy code</button><button id="close">Look at the factory</button><button id="toStart">Next round</button></div>`);
    const svg = $('wip'), W = svg.clientWidth, H = 150, max = Math.max(4, ...s.wip.map(p => p[1])), days = ROUNDS[s.round].days;
    const x = t => 28 + (W - 36) * t / s.end, y = v => H - 24 - (H - 40) * v / max;
    svg.innerHTML = [0, max].map(v => `<path d="M28 ${y(v)}H${W - 8}" stroke="var(--line)"/><text x="22" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')
      + MODEL.days.slice(0, days).map((d, i) => `<text x="${x((i + .5) * MODEL.shift)}" y="${H - 5}" text-anchor="middle">${d}</text>`).join('')
      + `<path d="M${s.wip.map(([t, v]) => x(t).toFixed(1) + ' ' + y(v).toFixed(1)).join('L')}" fill="none" stroke="var(--p100)" stroke-width="2"/>`
      + s.wip.map(([t, v]) => `<circle cx="${x(t)}" cy="${y(v)}" r="9" fill="transparent"><title>${E.clock(t, true)}: ${v} work orders</title></circle>`).join('');
  }
  $('dlg').addEventListener('cancel', e => { if (s && s.pending !== null) e.preventDefault(); });
  $('dlg').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.choice) { E.decide(s, +b.dataset.choice); $('dlg').close(); save(); play(true); }
    if (b.id === 'ok') { $('dlg').close(); }
    if (b.id === 'close') $('dlg').close();
    if (b.id === 'toStart') { $('dlg').close(); leave(); }
    if (b.id === 'copy') navigator.clipboard.writeText(E.resultCode(s)).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Select the code and copy it'; });
  };

  /* ---------- time ---------- */
  function play(on) {
    playing = on && !s.over; clearInterval(timer); last = performance.now(); carry = 0;
    if (playing) timer = setInterval(tick, 100);
    draw();
  }
  function tick() {
    const now = performance.now();
    carry += Math.min(now - last, 1000) / 1000 * MIN_PER_SEC * speed; last = now;
    while (carry >= 1 && !s.over && s.pending === null && !s.notice) { carry--; E.step(s); }
    if (s.notice) { const n = s.notice; delete s.notice; play(false); dialog(`<h2>${n.title}</h2><p>${n.text}</p><button id="ok" class="primary">Back to the factory</button>`, true); save(); }
    else if (s.pending !== null) { play(false); askDecision(); save(); }
    else if (s.over) { play(false); showResult(); save(); }
    else { draw(); if (s.t % 10 === 0) save(); }
  }
  $('play').onclick = () => s.over ? showResult() : play(!playing);
  $('speeds').onclick = e => { const b = e.target.closest('button'); if (b) { speed = +b.dataset.speed; draw(); } };
  const leave = () => { play(false); save(); store.set('active', false); show('start'); };
  $('leave').onclick = leave;
  $('orders').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.release) E.release(s, b.dataset.release);
    if (b.dataset.all) s.wos.filter(w => w.no === +b.dataset.all && w.state === 'planned').forEach(w => E.release(s, w.id));
    save(); draw();
  };
  $('stations').onclick = e => { const b = e.target.closest('[data-front]'); if (b && !s.over) { E.toFront(s, b.dataset.st, b.dataset.front); save(); draw(); } };
  $('stations').onchange = e => {
    const d = e.target.dataset;
    if (d.rule) E.setRule(s, d.rule, e.target.value);
    if (d.extra) E.setExtra(s, d.extra, e.target.checked);
    save(); draw();
  };
  $('tabs').onclick = e => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; draw(); } };

  /* ---------- teacher page ---------- */
  function drawTeacher() {
    const lines = $('codes').value.split(/\s+/).filter(Boolean), all = lines.map(E.readCode), good = all.filter(Boolean);
    $('codeErr').textContent = lines.length > good.length ? `${lines.length - good.length} code(s) could not be read. Check that each code was copied completely.` : '';
    set($('compare'), Object.keys(ROUNDS).filter(r => good.some(g => g.round === r)).map(r => {
      const rows = good.filter(g => g.round === r).sort((a, b) => a.group - b.group), max = Math.max(1, ...rows.map(g => Math.abs(g.result)));
      return `<section><h2>${ROUNDS[r].name}</h2><div class="hb">${rows.map(g => `<span>Group ${g.group}</span><div class="tr"><i style="width:${75 * Math.max(0, g.result) / max}%"></i><b>${eur(g.result)}</b></div>`).join('')}</div>
        <div class="scroll"><table><tr><th>Group</th><th class="n">On time</th><th class="n">Shipped</th><th class="n">Throughput time</th><th class="n">Avg. work orders in factory</th><th class="n">Late cost</th><th class="n">Factory cost</th><th class="n">Extra operators</th><th class="n">Decisions</th></tr>${rows.map(g =>
          `<tr><td>${g.group}</td><td class="n">${g.onTime} of ${g.total}</td><td class="n">${g.shipped}</td><td class="n">${E.dur(g.throughput)}</td><td class="n">${g.avgWip}</td><td class="n">${eur(g.late)}</td><td class="n">${eur(g.wipCost)}</td><td class="n">${eur(g.extra)}</td><td class="n">${eur(g.events)}</td></tr>`).join('')}</table></div></section>`;
    }).join(''));
  }
  $('codes').value = store.get('codes') || '';
  $('codes').oninput = () => { store.set('codes', $('codes').value); drawTeacher(); };

  /* ---------- views: #group-1 to #group-4 preselect a group, #teacher opens the comparison ---------- */
  function show(view) {
    for (const id of ['start', 'factory', 'teacher']) $(id).hidden = id !== view;
    if (view === 'start') drawStart();
    if (view === 'teacher') drawTeacher();
    if (view === 'factory') { draw(); if (s.pending !== null) askDecision(); else if (s.over) showResult(); }
    scrollTo(0, 0);
  }
  function route() {
    if (location.hash === '#teacher') { if (s) { play(false); save(); } return show('teacher'); }
    const g = /^#group-([1-4])$/.exec(location.hash);
    if (g && +g[1] !== pick.group) { pick.group = +g[1]; store.set('pick', pick); store.set('active', false); s = null; }
    if (store.get('active') && store.get(slot(pick.group, pick.round))) return open(false);
    show('start');
  }
  addEventListener('hashchange', route);
  addEventListener('pagehide', save);
  route();
}
