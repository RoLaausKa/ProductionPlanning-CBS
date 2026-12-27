/* The factory screen: order pool, five stations, schedule. Used by exercise 4 and the challenge. */
const Factory = (() => {
  const E = Engine, { eur, cls, set, dialog, closeDialog } = UI;
  const ICON = {
    SAW: '<rect class="body" x="14" y="58" width="92" height="16" rx="2"/><rect class="metal" x="8" y="50" width="104" height="8"/><rect class="job" x="22" y="38" width="62" height="12"/><circle class="metal" cx="74" cy="26" r="19"/><circle class="body" cx="74" cy="26" r="7"/><rect class="tool" x="72" y="4" width="34" height="8" rx="3"/>',
    LATHE: '<rect class="body" x="10" y="52" width="100" height="22" rx="2"/><rect class="body" x="10" y="16" width="30" height="38" rx="3"/><rect class="metal" x="40" y="22" width="9" height="26"/><rect class="job" x="49" y="29" width="40" height="12"/><path class="tool" d="M66 52V44l4-4 4 4v8z"/><path class="metal" d="M89 35l9-6h10v23H98V41z"/>',
    MILL: '<rect class="body" x="16" y="62" width="88" height="12" rx="2"/><path class="body" d="M80 6h18v56H80z"/><rect class="body" x="42" y="6" width="40" height="18" rx="3"/><rect class="metal" x="52" y="24" width="14" height="8"/><path class="tool" d="M56 32h6v10l-3 4-3-4z"/><rect class="job" x="36" y="44" width="40" height="11"/><rect class="metal" x="26" y="55" width="60" height="7"/>',
    ASSY: '<rect class="metal" x="10" y="48" width="100" height="7"/><path class="body" d="M16 55h9v20h-9zM95 55h9v20h-9z"/><rect class="body" x="14" y="8" width="92" height="6"/><path class="tool" d="M84 14h5v12h4v8H80v-8h4z"/><rect class="job" x="38" y="28" width="34" height="13" rx="6"/><path class="metal" d="M32 26h6v22h-6zM72 26h6v22h-6z"/>',
    TEST: '<path class="body" d="M10 60h100v8H10z"/><circle class="metal" cx="24" cy="72" r="5"/><circle class="metal" cx="60" cy="72" r="5"/><circle class="metal" cx="96" cy="72" r="5"/><rect class="job" x="34" y="32" width="38" height="28"/><rect class="tool" x="50" y="32" width="6" height="28"/><path class="body" d="M84 10h20v50h-8V20H84z"/><rect class="metal" x="74" y="12" width="12" height="9"/>',
  };
  const RULES = { manual: 'By hand', fifo: 'First come, first served', edd: 'Earliest due date', spt: 'Shortest operation' };

  const between = key => s.estimate[key].map(t => E.clock(t)).join(' to ');

  /* opt: title, sub, speeds (list) or rate (factory minutes per second), readonly, autoRelease,
     canPlay() and header() for the challenge clock, onSave(s), onOver(s), onResult(s), onLeave() */
  let s = null, opt = {}, playing = false, speed = 2, tab = 'gantt', carry = 0, last = 0, timer = 0, shown = '';

  function drawPool() {
    const open = s.orders.filter(o => o.shipped === null).sort((a, b) => a.due - b.due), done = s.orders.filter(o => o.shipped !== null);
    set($('orders'), open.map(o => {
      const wos = s.wos.filter(w => w.no === o.no), planned = wos.filter(w => w.state === 'planned');
      return `<article class="order ${cls(o.product)}">
        <div class="top"><b>${o.no}</b><span class="tag">${o.qty} × ${o.product}</span>${o.rush ? '<span class="bad">Rush</span>' : ''}<span class="due">due ${E.clock(o.due, true)}</span></div>
        <div class="slack" data-slack="${o.no}"></div>
        <div class="wos">${wos.map(w => {
          const name = `${w.qty} × ${E.item(w).name}`;
          if (w.state === 'planned') return `<button class="wo" data-release="${w.id}" ${opt.readonly ? 'disabled' : ''}>Release ${w.replacement ? 'replacement' : ''}<small>${name}</small></button>`;
          const where = w.state === 'done' ? '✓ finished' : MODEL.stations.find(m => m.id === E.route(w)[w.op][0]).name + (w.state === 'queued' ? ', waiting' : ', in work');
          return `<div class="wo">${name}<small>${where}</small></div>`;
        }).join('')}</div>
        ${planned.length > 1 && !opt.readonly ? `<button class="all" data-all="${o.no}">Release all ${planned.length}</button>` : ''}</article>`;
    }).join('') + done.map(o => `<div class="shipped ${cls(o.product)}"><b>${o.no}</b><span class="tag">${o.qty} × ${o.product}</span><span class="${o.shipped <= o.due ? 'good' : 'bad'}">${o.shipped <= o.due ? 'shipped on time' : 'shipped ' + E.dur(o.shipped - o.due) + ' late'}</span></div>`).join(''));
    for (const el of $('orders').querySelectorAll('[data-slack]')) {
      const o = E.order(s, +el.dataset.slack), need = E.minRemaining(s, o), slack = o.due - s.t - need;
      el.textContent = `Needs at least ${E.dur(need)}. ` + (slack >= 0 ? `Buffer ${E.dur(slack)}` : `Late by at least ${E.dur(-slack)}`);
      const why = E.uncertain(s, o);
      if (why) el.textContent += `. Exact time unknown: ${why}`;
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
      set(el.querySelector('.now'), (down ? `<b class="bad">Breakdown</b>Repair probably done ${between(id)}` : w ? `<b>${w.id} ${E.item(w).name}</b>${m.phase === 'setup' ? 'Setup' : 'Processing'}, ${w.qty} pcs` : `<b>${idle}</b>${queue.length ? 'No job in the queue can start' : 'The queue is empty'}`)
        + (!down && m.slowUntil > s.t ? '<br><span class="bad">Reduced speed</span>' : '') + (w && !down ? '<div class="meter"><i></i></div>' : ''));
      const bar = el.querySelector('.meter i'); if (bar) bar.style.width = 100 * (1 - Math.max(0, m.rem) / m.total) + '%';
      set(el.querySelector('.queue'), `<p>Queue: ${queue.length}</p>` + queue.map((q, i) => {
        const b = E.blocked(s, q), same = m.last === q.product + '/' + q.item;
        return `<div class="q ${cls(q.product)}"><div><span class="tag">${q.id} ${E.item(q).name}</span><small class="${b ? 'block' : ''}">${b || E.dur(E.opTime(q, q.op)) + (same ? ', no setup' : '')}</small></div>${i && !opt.readonly ? `<button data-front="${q.id}" data-st="${id}" aria-label="Move ${q.id} to the front" title="Move to the front">▲</button>` : ''}</div>`;
      }).join(''));
      $('rule-' + id).value = m.rule; $('extra-' + id).checked = m.extra;
      $('rule-' + id).disabled = $('extra-' + id).disabled = s.over || opt.readonly;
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

  function header() {
    const k = E.kpis(s);
    set($('who'), `${UI.esc(opt.title)}<small>${UI.esc(opt.sub)}</small>`);
    $('clock').textContent = E.clock(s.t, s.over);
    const can = !opt.canPlay || opt.canPlay();
    $('play').hidden = !!opt.readonly || (s.over && !opt.onResult);
    $('play').disabled = !s.over && !can;
    $('play').textContent = s.over ? 'Result' : playing ? 'Pause' : s.t ? 'Continue' : 'Start';
    $('speeds').hidden = !opt.speeds || opt.readonly;
    if (opt.speeds) set($('speeds'), opt.speeds.map(x => `<button data-speed="${x}" aria-pressed="${x === speed}" aria-label="Speed ${x}">${x}×</button>`).join(''));
    set($('kpis'), [['Shipped on time', `${k.onTime} of ${k.total}`], ['Avg. throughput time', k.throughput === null ? '–' : E.dur(k.throughput)], ['Work orders in factory', k.wip], ['Result so far', eur(k.result)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''));
    const late = Object.entries(s.materialUntil).filter(([, t]) => t > s.t).map(([p]) => `Bearings for ${p} probably arrive ${between(p)}.`);
    const waiting = opt.readonly && s.pending !== null ? [`Decision at the control desk: ${ROUNDS[s.round].events[s.pending].title}.`] : [];
    const hint = !opt.header && !s.t && !E.wipCount(s) && !playing && !opt.autoRelease ? ['Time is stopped. Release your first work orders, then press Start.'] : [];
    const text = [opt.header ? opt.header(s) : '', ...hint, ...waiting, ...late].filter(Boolean).join(' ');
    set($('banner'), UI.esc(text)); $('banner').hidden = !text;
  }
  function draw() { if (!s || $('factory').hidden) return; header(); drawPool(); drawStations(); drawPanel(); }

  function askDecision() {
    const e = ROUNDS[s.round].events[s.pending];
    shown = 'decision';
    dialog(`<h2>${e.title}</h2><p>${e.text}</p><p>It is ${E.clock(s.t)}. ${opt.header ? 'The factory waits for you, but the round clock keeps running.' : 'Time is stopped.'}</p><div class="opts">${e.options.map((o, i) => `<button data-choice="${i}">${o.label}<small>${o.detail}</small></button>`).join('')}</div>`,
      { alarm: true, close: false, click: b => { if (b.dataset.choice) { shown = ''; closeDialog(); E.decide(s, +b.dataset.choice); save(); play(true); } } });
  }
  const save = () => { if (s && !opt.readonly) opt.onSave?.(s); };

  function play(on) {
    playing = on && !s.over && !opt.readonly && s.pending === null; clearInterval(timer); last = performance.now(); carry = 0;
    if (playing) timer = setInterval(tick, 100);
    draw();
  }
  function advance() {
    if (opt.autoRelease) for (const w of s.wos) if (w.state === 'planned') E.release(s, w.id);
    E.step(s);
  }
  function tick() {
    const now = performance.now(), before = s.t;
    carry += Math.min(now - last, 5000) / 1000 * (opt.rate || 2 * speed); last = now;
    while (carry >= 1 && !s.over && s.pending === null) { carry--; advance(); }
    if (s.pending !== null) { play(false); save(); askDecision(); }
    else if (s.over) over();
    else { draw(); if (Math.floor(before / 10) !== Math.floor(s.t / 10)) save(); }
  }
  function over() { play(false); save(); if (shown === 'decision') { shown = ''; closeDialog(); } opt.onOver?.(s); draw(); }
  /* Plays the rest of the round at once. Open decisions take the first, free option. */
  function finish() {
    if (!s || s.over) return;
    while (!s.over) { if (s.pending !== null) E.decide(s, 0); advance(); }
    over();
  }

  $('play').onclick = () => s.over ? opt.onResult(s) : play(!playing);
  $('speeds').onclick = e => { const b = e.target.closest('button'); if (b) { speed = +b.dataset.speed; draw(); } };
  $('leave').onclick = () => { play(false); save(); opt.onLeave(); };
  $('orders').onclick = e => {
    const b = e.target.closest('button'); if (!b || opt.readonly) return;
    if (b.dataset.release) E.release(s, b.dataset.release);
    if (b.dataset.all) s.wos.filter(w => w.no === +b.dataset.all && w.state === 'planned').forEach(w => E.release(s, w.id));
    save(); draw();
  };
  $('stations').onclick = e => { const b = e.target.closest('[data-front]'); if (b && !s.over && !opt.readonly) { E.toFront(s, b.dataset.st, b.dataset.front); save(); draw(); } };
  $('stations').onchange = e => {
    const d = e.target.dataset; if (opt.readonly) return;
    if (d.rule) E.setRule(s, d.rule, e.target.value);
    if (d.extra) E.setExtra(s, d.extra, e.target.checked);
    save(); draw();
  };
  $('tabs').onclick = e => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; draw(); } };

  return {
    ICON, draw, finish, play,
    open(state, options) {
      clearInterval(timer); playing = false; s = state; opt = options; if (opt.speed) speed = opt.speed;
      draw(); if (s.pending !== null && !opt.readonly) askDecision();
    },
    close() { clearInterval(timer); playing = false; if (shown) { shown = ''; closeDialog(); } save(); s = null; },
    get state() { return s; }, get playing() { return playing; },
  };
})();
