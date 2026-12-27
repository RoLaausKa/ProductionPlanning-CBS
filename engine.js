/* Factory simulation. No randomness: the same decisions always give the same result,
   so the four groups can be compared. The state is plain JSON and can be saved. */
const Engine = (() => {
  const M = typeof MODEL !== 'undefined' ? MODEL : require('./model.js').MODEL;
  const R = typeof ROUNDS !== 'undefined' ? ROUNDS : require('./model.js').ROUNDS;
  const at = ([day, hour]) => (day - 1) * M.shift + (hour - M.startHour) * 60;
  const EPS = 1e-6;

  function create(round, group) {
    const s = {
      v: 2, round, group, t: 0, end: R[round].days * M.shift, over: false,
      orders: [], wos: [], stations: {}, fired: [], pending: null, scrapDone: false,
      materialUntil: {}, estimate: {}, cost: { wip: 0, extra: 0, events: 0 }, decisions: [], log: [], gantt: [], wip: [[0, 0]],
    };
    for (const m of M.stations) s.stations[m.id] = {
      queue: [], cur: null, phase: null, rem: 0, total: 0, last: null, rule: 'manual',
      downUntil: 0, slowUntil: 0, slow: 1, extra: false, busy: 0, setup: 0,
    };
    arrivals(s);
    return s;
  }

  const wo = (s, id) => s.wos.find(w => w.id === id);
  const order = (s, no) => s.orders.find(o => o.no === no);
  const item = w => M.products[w.product].items[w.item];
  const route = w => item(w).route;
  const partKey = w => w.product + '/' + w.item;
  const opTime = (w, i) => { const [, setup, run] = route(w)[i]; return setup + run * w.qty; };
  const note = (s, kind, text) => s.log.push({ t: s.t, kind, text });

  function addOrder(s, [no, product, qty, , due], factor = 1) {
    s.orders.push({ no, product, qty, arrived: s.t, due: at(due), value: qty * M.products[product].price * factor, rush: factor > 1, shipped: null });
    for (const [key, it] of Object.entries(M.products[product].items))
      s.wos.push(newWo(`${no}-${key[0].toUpperCase()}`, no, product, key, qty * it.per));
    note(s, 'order', `Order ${no} received: ${qty} × ${product}`);
  }
  const newWo = (id, no, product, item, qty) =>
    ({ id, no, product, item, qty, op: 0, state: 'planned', released: null, done: null });

  function arrivals(s) {
    for (const o of R[s.round].orders)
      if (at(o[3]) <= s.t && !order(s, o[0])) addOrder(s, o);
  }

  function release(s, id) {
    const w = wo(s, id);
    if (!w || w.state !== 'planned' || s.over) return false;
    w.state = 'queued'; w.released = s.t; w.since = s.t;
    s.stations[route(w)[0][0]].queue.push(id);
    note(s, 'release', `Work order ${id} released`);
    return true;
  }

  /* Why a queued work order cannot start; null means it can. */
  function blocked(s, w) {
    if (w.item !== 'assembly' || w.op > 0) return null;
    const open = s.wos.filter(x => x.no === w.no && x.item !== 'assembly' && x.state !== 'done');
    if (open.length) return 'Waiting for parts';
    if ((s.materialUntil[w.product] || 0) > s.t) return 'Bearings missing';
    return null;
  }

  function sorted(s, id) {
    const m = s.stations[id], q = m.queue.map(x => wo(s, x));
    if (m.rule === 'edd') q.sort((a, b) => order(s, a.no).due - order(s, b.no).due);
    if (m.rule === 'spt') q.sort((a, b) => opTime(a, a.op) - opTime(b, b.op));
    if (m.rule === 'fifo') q.sort((a, b) => a.since - b.since);
    return q;
  }

  function setRule(s, id, rule) {
    const m = s.stations[id];
    if (rule === 'manual') m.queue = sorted(s, id).map(w => w.id);
    m.rule = rule;
  }
  function toFront(s, id, woId) {
    setRule(s, id, 'manual');
    const q = s.stations[id].queue;
    q.splice(q.indexOf(woId), 1); q.unshift(woId);
  }
  function setExtra(s, id, on) { s.stations[id].extra = on; }

  function dispatch(s, id) {
    const m = s.stations[id];
    if (m.cur || m.downUntil > s.t) return;
    const w = sorted(s, id).find(x => !blocked(s, x));
    if (!w) return;
    m.queue.splice(m.queue.indexOf(w.id), 1);
    const [, setup, run] = route(w)[w.op];
    w.state = 'running'; m.cur = w.id;
    const same = m.last === partKey(w);
    m.runTime = run * w.qty;
    begin(s, m, same ? 'run' : 'setup', same ? m.runTime : setup);
    m.last = partKey(w);
  }
  function begin(s, m, phase, minutes) { m.phase = phase; m.rem = m.total = minutes; }

  /* Gantt bars: extend the last bar of the station or open a new one. */
  function mark(s, id, kind, w) {
    const key = w ? w.id : '';
    for (let i = s.gantt.length - 1; i >= 0; i--) {
      const g = s.gantt[i];
      if (g.m !== id) continue;
      if (g.kind === kind && g.wo === key && g.b === s.t) { g.b = s.t + 1; return; }
      break;
    }
    s.gantt.push({ m: id, kind, wo: key, product: w ? w.product : null, a: s.t, b: s.t + 1 });
  }

  function finishOp(s, m) {
    const w = wo(s, m.cur);
    m.cur = m.phase = null;
    w.op++;
    if (w.op < route(w).length) {
      w.state = 'queued'; w.since = s.t;
      s.stations[route(w)[w.op][0]].queue.push(w.id);
      return;
    }
    w.state = 'done'; w.done = s.t;
    const sc = R[s.round].scrap;
    if (sc && !s.scrapDone && w.no === sc.order && w.item === sc.item) {
      s.scrapDone = true;
      const r = newWo(w.id + '2', w.no, w.product, w.item, sc.qty);
      r.replacement = true;
      s.wos.push(r);
      note(s, 'alert', `Quality: ${sc.qty} of ${w.qty} ${item(w).name.toLowerCase()}s of order ${w.no} are scrap. Replacement work order ${r.id} is in the order pool.`);
      s.notice = { title: 'Scrap found', text: `${sc.qty} of ${w.qty} ${item(w).name.toLowerCase()}s of order ${w.no} are out of tolerance. Release the replacement work order ${r.id}. Assembly of order ${w.no} has to wait for it.` };
    }
    if (w.item === 'assembly') {
      const o = order(s, w.no);
      o.shipped = s.t;
      note(s, 'ship', `Goods issue: order ${o.no} shipped ${s.t <= o.due ? 'on time' : 'late by ' + dur(s.t - o.due)}`);
    }
  }

  function step(s) {
    if (s.over || s.pending) return;
    arrivals(s);
    const list = R[s.round].events;
    for (let i = 0; i < list.length; i++)
      if (!s.fired.includes(i) && at(list[i].at) <= s.t) { s.fired.push(i); s.pending = i; return; }

    for (const { id } of M.stations) {
      const m = s.stations[id];
      dispatch(s, id);
      if (m.extra) s.cost.extra += M.cost.extraPerHour / 60;
      if (m.downUntil > s.t) { mark(s, id, 'down', null); continue; }
      if (!m.cur) continue;
      const w = wo(s, m.cur);
      mark(s, id, m.phase, w);
      if (m.phase === 'setup') m.setup++; else m.busy++;
      m.rem -= speed(s, m);
    }
    s.cost.wip += wipCount(s) * M.cost.wipPerHour / 60;
    s.t++;
    for (const { id } of M.stations) {
      const m = s.stations[id];
      if (!m.cur || m.rem > EPS) continue;
      if (m.phase === 'setup') begin(s, m, 'run', m.runTime); else finishOp(s, m);
    }
    if (s.t % 30 === 0) s.wip.push([s.t, wipCount(s)]);
    const more = R[s.round].orders.some(o => !order(s, o[0])) || s.fired.length < list.length;
    if (s.t >= s.end || (!more && s.orders.every(o => o.shipped !== null))) {
      s.over = true;
      if (s.t % 30) s.wip.push([s.t, wipCount(s)]);
      note(s, 'end', 'End of the round');
    }
  }
  const speed = (s, m) => (m.slowUntil > s.t ? m.slow : 1) * (m.extra ? M.cost.extraSpeed : 1);

  function decide(s, choice) {
    const e = R[s.round].events[s.pending], o = e.options[choice];
    s.cost.events += o.cost;
    if (o.range) s.estimate[e.station || e.product] = o.range.map(m => s.t + m);
    if (e.type === 'breakdown') s.stations[e.station].downUntil = s.t + o.minutes;
    if (e.type === 'slow') Object.assign(s.stations[e.station], { slowUntil: s.t + o.minutes, slow: e.speed });
    if (e.type === 'material') s.materialUntil[e.product] = s.t + o.minutes;
    if (e.type === 'rush' && o.accept) addOrder(s, e.order, e.factor);
    s.decisions.push([e.title, o.label]);
    note(s, 'alert', `${e.title}: ${o.label.toLowerCase()}`);
    s.pending = null;
  }

  /* Name of a disruption that makes the finish time of an order uncertain, or null. */
  function uncertain(s, o) {
    const open = s.wos.filter(w => w.no === o.no && w.state !== 'done');
    if ((s.materialUntil[o.product] || 0) > s.t && open.some(w => w.item === 'assembly' && w.op === 0)) return 'bearings are late';
    for (const { id, name } of M.stations) {
      const m = s.stations[id];
      if (!open.some(w => route(w).slice(w.op).some(r => r[0] === id))) continue;
      if (m.downUntil > s.t) return `${name.toLowerCase()} has stopped`;
      if (m.slowUntil > s.t) return `${name.toLowerCase()} is slower`;
    }
    return null;
  }

  const wipCount = s => s.wos.reduce((n, w) => n + (w.state === 'queued' || w.state === 'running'), 0);

  /* Shortest possible time from now to goods issue with no waiting. */
  function minRemaining(s, o) {
    const left = w => {
      if (w.state === 'done') return 0;
      let sum = 0;
      for (let i = w.op; i < route(w).length; i++) {
        const m = s.stations[route(w)[i][0]];
        sum += w.state === 'running' && i === w.op ? m.rem + (m.phase === 'setup' ? m.runTime : 0) : opTime(w, i);
      }
      return sum;
    };
    const mine = s.wos.filter(w => w.no === o.no);
    return Math.max(0, ...mine.filter(w => w.item !== 'assembly').map(left)) + left(mine.find(w => w.item === 'assembly'));
  }

  function kpis(s) {
    const shipped = s.orders.filter(o => o.shipped !== null);
    const onTime = shipped.filter(o => o.shipped <= o.due).length;
    const revenue = shipped.reduce((a, o) => a + o.value, 0);
    let late = 0;
    for (const o of s.orders) {
      const ref = o.shipped !== null ? o.shipped : s.t;
      if (ref > o.due) late += Math.ceil((ref - o.due) / 60) * M.cost.latePerHour;
      if (s.over && o.shipped === null) late += M.cost.notDelivered;
    }
    const tp = shipped.map(o => o.shipped - Math.min(...s.wos.filter(w => w.no === o.no && w.released !== null).map(w => w.released)));
    const cost = late + s.cost.wip + s.cost.extra + s.cost.events;
    return {
      total: s.orders.length, shipped: shipped.length, onTime,
      throughput: tp.length ? tp.reduce((a, b) => a + b, 0) / tp.length : null,
      wip: wipCount(s),
      avgWip: s.wip.reduce((a, x) => a + x[1], 0) / s.wip.length,
      revenue, late, wipCost: s.cost.wip, extra: s.cost.extra, events: s.cost.events, result: revenue - cost,
      util: Object.fromEntries(M.stations.map(({ id }) => [id, s.t ? s.stations[id].busy / s.t : 0])),
      setup: Object.fromEntries(M.stations.map(({ id }) => [id, s.t ? s.stations[id].setup / s.t : 0])),
    };
  }

  function clock(t, endOfDay = false) {
    let day = Math.floor(t / M.shift), min = t - day * M.shift;
    if (min === 0 && t > 0 && endOfDay) { day--; min = M.shift; }
    const h = M.startHour + Math.floor(min / 60);
    return `${M.days[day] || M.days[M.days.length - 1]} ${String(h).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
  }
  const dur = m => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`; };

  /* Short text a group sends to the teacher. */
  function resultCode(s) {
    const k = kpis(s);
    const raw = [s.group, s.round, k.onTime, k.shipped, k.total, Math.round(k.throughput || 0), Math.round(k.avgWip * 10), Math.round(k.result), Math.round(k.late), Math.round(k.wipCost), Math.round(k.extra), Math.round(k.events)].join('~');
    return 'PPS-' + btoa(raw + '~' + check(raw)).replace(/=+$/, '');
  }
  function readCode(code) {
    try {
      const p = atob(code.trim().replace(/^PPS-/, '')).split('~'), c = p.pop();
      if (p.length !== 12 || check(p.join('~')) !== c || !R[p[1]]) return null;
      const n = p.map(Number);
      return { group: n[0], round: p[1], onTime: n[2], shipped: n[3], total: n[4], throughput: n[5], avgWip: n[6] / 10, result: n[7], late: n[8], wipCost: n[9], extra: n[10], events: n[11] };
    } catch { return null; }
  }
  const check = str => { let h = 7; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) % 46656; return h.toString(36); };

  return { create, step, release, decide, setRule, toFront, setExtra, sorted, blocked, uncertain, kpis, minRemaining, clock, dur, resultCode, readCode, wo, order, item, route, opTime, wipCount, at };
})();
if (typeof module !== 'undefined') module.exports = Engine;
