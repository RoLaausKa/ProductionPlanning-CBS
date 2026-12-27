/* Group challenge: shared clock, control desk per group, recap, leaderboard, host page. */
const Challenge = (() => {
  const { esc, eur, set, mmss, local } = UI, E = Engine, C = CHALLENGE, MIN = 60000;
  const RATE = 5 * MODEL.shift / (C.weekIn * 60); // factory minutes per second
  const PHASES = { plan: 'Plan', run: 'Run', recap: 'Recap' };

  /* The clock. control = { run, startAt, pausedAt, rounds }; every browser computes the phase itself. */
  function phase(now = Store.now(), c = Store.data.control.challenge) {
    if (!c?.startAt) return { name: 'lobby', round: 0, left: 0 };
    const t = (c.pausedAt || now) - c.startAt, len = (C.plan + C.run + C.recap) * MIN, rounds = c.rounds ?? C.rounds.length;
    const round = Math.max(0, Math.floor(t / len));
    if (round >= rounds) return { name: 'final', round: rounds - 1, left: 0 };
    let at = t - round * len;
    for (const name of ['plan', 'run', 'recap']) { if (at < C[name] * MIN) return { name, round, left: C[name] * MIN - at, paused: !!c.pausedAt }; at -= C[name] * MIN; }
  }
  const runId = () => Store.data.control.challenge?.run;

  /* ---------- results ---------- */
  function table(upTo) {
    const teams = Object.entries(Store.data.team).map(([id, t]) => ({ id, name: t.name, rounds: [], points: 0, sum: 0 }));
    for (let r = 0; r <= upTo; r++) {
      const list = teams.map(t => { const d = Store.data.result[`${t.id}:${r}`]; return d && d.run === runId() ? d : null; });
      teams.forEach((t, i) => {
        const d = list[i], points = d ? Math.max(1, C.maxGroups - list.filter(x => x && x.result > d.result).length) : 0;
        t.rounds[r] = d ? { ...d, points } : null; t.points += points; t.sum += d ? d.result : 0;
      });
    }
    return teams.sort((a, b) => b.points - a.points || b.sum - a.sum || a.name.localeCompare(b.name));
  }
  function leaderboard(r, final) {
    const rows = table(r), round = [...rows].filter(t => t.rounds[r]).sort((a, b) => b.rounds[r].result - a.rounds[r].result), waiting = rows.length - round.length;
    const max = Math.max(1, ...rows.map(t => t.points)), mine = Store.myTeam?.id;
    const board = `<ol class="board">${rows.map((t, i) => `<li class="${t.id === mine ? 'mine' : ''}"><b class="rank">${i + 1}</b><span class="name">${esc(t.name)}</span><span class="pts"><i style="width:${100 * t.points / max}%"></i></span><b class="num">${t.points} <small>points</small></b></li>`).join('')}</ol>`;
    if (final) return board;
    const fair = round.filter(t => t.rounds[r].shipped >= 0.8 * t.rounds[r].total); // fast only counts for groups that ship
    const best = (f, dir) => fair.length ? fair.reduce((a, t) => dir * (f(t.rounds[r]) - f(a.rounds[r])) > 0 ? t : a) : null;
    const quick = best(x => x.throughput || 1e9, -1), sure = best(x => x.onTime, 1), lean = best(x => x.avgWip, -1);
    const facts = fair.length > 1 ? `<div class="factsrow"><div><small>Most orders on time</small><b>${esc(sure.name)}</b>${sure.rounds[r].onTime} of ${sure.rounds[r].total}</div><div><small>Shortest throughput time</small><b>${esc(quick.name)}</b>${E.dur(quick.rounds[r].throughput)}</div><div><small>Fewest work orders in the factory</small><b>${esc(lean.name)}</b>${lean.rounds[r].avgWip} on average</div></div>` : '';
    return `<h2>Leaderboard after round ${r + 1}</h2>${board}${facts}<h2>Round ${r + 1} in detail</h2><div class="scroll"><table class="detail"><tr><th>Group</th><th class="n">Result</th>${r === 1 ? '<th class="n">Against week 1</th>' : ''}<th class="n">On time</th><th class="n">Throughput time</th><th class="n">Work orders in factory</th><th class="n">Late orders</th><th class="n">Work in progress</th><th class="n">Operators</th><th class="n">Decisions</th><th class="n">Points</th></tr>
      ${round.map(t => { const x = t.rounds[r], p = t.rounds[0]; return `<tr class="${t.id === mine ? 'mine' : ''}"><td>${esc(t.name)}</td><td class="n"><b>${eur(x.result)}</b></td>${r === 1 ? `<td class="n">${p ? (x.result > p.result ? '+' : '') + eur(x.result - p.result) : '–'}</td>` : ''}<td class="n">${x.onTime} of ${x.total}</td><td class="n">${x.throughput ? E.dur(x.throughput) : '–'}</td><td class="n">${x.avgWip}</td><td class="n">${eur(-x.late)}</td><td class="n">${eur(-x.wipCost)}</td><td class="n">${eur(-x.extra)}</td><td class="n">${eur(-x.events)}</td><td class="n">${x.points}</td></tr>`; }).join('')}</table></div>${waiting ? `<p>Waiting for ${waiting} ${waiting === 1 ? 'group' : 'groups'}.</p>` : ''}`;
  }
  const podium = () => { const rows = table((Store.data.control.challenge.rounds ?? 3) - 1), [first] = rows; return `<div class="winner"><img src="art/product-assembled.svg" alt=""><div><p>The challenge is over. The winner is</p><h1>${first ? esc(first.name) : 'nobody yet'}</h1></div></div><h2>Final ranking</h2>${leaderboard(rows[0]?.rounds.length - 1 || 0, true)}`; };

  /* ---------- group page ---------- */
  let root = null, open = null, timer = 0, busy = false, error = '', lastSent = 0, polls = 0;
  const fkey = (run, r) => `desk-${run}-${r}`;
  const onDesk = () => Store.myTeam && Store.myTeam.desk === Store.me.id;

  function publish(s, r, force) {
    if (!force && Date.now() - lastSent < 4000) return;
    lastSent = Date.now(); Store.put('factory', Store.myTeam.id, { run: runId(), r, s });
  }
  function sendResult(s, r) {
    const k = E.kpis(s), run = runId(), key = `${Store.myTeam.id}:${r}`;
    if (Store.data.result[key]?.run === run) return;
    Store.put('result', key, { run, onTime: k.onTime, shipped: k.shipped, total: k.total, throughput: Math.round(k.throughput || 0), avgWip: +k.avgWip.toFixed(1), result: Math.round(k.result), late: Math.round(k.late), wipCost: Math.round(k.wipCost), extra: Math.round(k.extra), events: k.events, code: E.resultCode(s) });
  }
  const headline = s => {
    const p = phase(), left = mmss(p.left), what = `Round ${p.round + 1}`;
    if (p.paused) return `${what}: the host has stopped the clock.`;
    if (p.name === 'plan') return `${what}, plan: ${left} left. Time is stopped. Discuss your strategy, release the first work orders and choose the sequencing rules.`;
    if (s.over) return `${what}: your week is finished. Recap in ${left}.`;
    const spare = p.left - (s.end - s.t) / RATE * 1000;
    return `${what}, run: ${left} left. ${spare > 0 ? `Time reserve for pauses and decisions: ${mmss(spare)}.` : 'No time reserve left. What is not played at the end is played automatically.'}`;
  };
  function factoryOpts(r, readonly) {
    return { title: Store.myTeam.name, sub: ROUNDS[C.rounds[r]].name, rate: RATE, readonly, header: headline,
      canPlay: () => { const p = phase(); return p.name === 'run' && !p.paused; },
      onSave: s => { local.set(fkey(runId(), r), s); publish(s, r, s.over); }, onOver: s => sendResult(s, r), onLeave: () => { location.hash = '#home'; } };
  }
  function showFactory(r, name) {
    const desk = onDesk(), run = runId(), id = [run, r, desk].join();
    const remote = Store.data.factory[Store.myTeam.id], rs = remote && remote.run === run && remote.r === r ? remote.s : null;
    if (open !== id) {
      const mine = desk ? local.get(fkey(run, r)) : null;
      const s = mine && (!rs || mine.t >= rs.t) ? mine : rs || (desk ? E.create(C.rounds[r], Store.myTeam.name) : null);
      if (!s) return lobbyText('Waiting for the control desk of your group.');
      open = id; root.hidden = true; $('factory').hidden = false; $('deskbar').hidden = false;
      Factory.open(s, factoryOpts(r, !desk));
      if (desk) { publish(s, r, true); if (name === 'run') Factory.play(true); }
    } else if (!desk && rs && rs !== Factory.state) Factory.open(rs, factoryOpts(r, true));
    set($('deskbar'), desk ? '<b>You are at the control desk.</b> Your group decides together, you click.' : `<b>${esc(Store.data.player[Store.myTeam.desk]?.nick || 'Nobody')}</b> is at the control desk. You see the same factory a few seconds later. <button id="takeover">Take over the desk</button>`);
    Factory.draw();
  }
  function closeFactory() { if (open) { Factory.close(); open = null; } $('factory').hidden = true; $('deskbar').hidden = true; if (root) root.hidden = false; }
  function lobbyText(t) { closeFactory(); set(root, `${head()}<div class="wrap"><section class="task"><h2>${t}</h2></section></div>`); }
  const head = () => `<header class="page"><nav><a href="#home">Overview</a></nav><h1>Challenge</h1><p>Three rounds, one factory week each. Every group runs its own factory with the same orders and the same disruptions.</p></header>`;

  function lobby() {
    closeFactory();
    const teams = Object.entries(Store.data.team), mine = Store.myTeam, people = Object.values(Store.data.player);
    const typed = $('tname')?.value, typing = document.activeElement?.id === 'tname';
    set(root, `${head()}<div class="wrap">
      ${mine ? `<section class="task"><h2>Your group: ${esc(mine.name)}</h2><p>${people.filter(p => p.team === mine.id).map(p => esc(p.nick)).join(', ')}</p><p>${onDesk() ? '<b>You are at the control desk.</b> You click, the group decides.' : `<b>${esc(Store.data.player[mine.desk]?.nick || 'Nobody')}</b> is at the control desk.`} ${onDesk() ? '' : '<button id="takeover">Take over the desk</button>'}</p><p><b>Share the work:</b> one person watches the due dates, one the queues, one the costs, one the buffers for disruptions.</p><p class="wait">The first round starts automatically when the host starts the clock.</p></section>` : ''}
      <section class="task"><h2>${mine ? 'Change group' : 'Join a group'}</h2><div class="choices">${teams.map(([id, t]) => `<button data-join="${esc(id)}" aria-pressed="${id === mine?.id}">${esc(t.name)}<small>${people.filter(p => p.team === id).map(p => esc(p.nick)).join(', ') || 'empty'}</small></button>`).join('') || '<p>There is no group yet. Found the first one.</p>'}</div></section>
      ${teams.length < C.maxGroups ? `<section class="task"><h2>Found a new group</h2><form id="newteam" class="row"><label for="tname">Group name</label><input id="tname" maxlength="20" autocomplete="off"><button class="primary">Found group</button></form><p>${C.maxGroups - teams.length} of ${C.maxGroups} groups still free.</p></section>` : ''}
      <p class="err" id="teamerr" role="alert"></p><section class="task"><h2>Scoring</h2>${scoring()}<p>Each round the best result gets ${C.maxGroups} points, the next ${C.maxGroups - 1}, and so on. The sum of the points decides.</p></section></div>`);
    if ($('tname') && typed && !$('tname').value && !(mine && lobby.was !== mine.id)) $('tname').value = typed;
    if (typing) $('tname')?.focus();
    lobby.was = mine?.id;
    if ($('teamerr')) $('teamerr').textContent = error;
  }
  const scoring = () => { const c = MODEL.cost; return `<div class="scroll"><table>${[
    ['Shipped order', `+ €${MODEL.products['GR-100'].price} per GR-100, + €${MODEL.products['GR-200'].price} per GR-200`], ['Work order in the factory', `− €${c.wipPerHour} per hour from release to completion`],
    ['Late order', `− €${c.latePerHour} per started hour after the due date`], ['Order not shipped by the end', `− €${c.notDelivered} as well`],
    ['Extra operator', `− €${c.extraPerHour} per hour and station, which then works ${c.extraSpeed} times as fast`]].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table></div>`; };

  function tick() {
    if (!root || !Store.me) return;
    const p = phase();
    if (!Store.myTeam || p.name === 'lobby') return lobby();
    if (p.name === 'plan' || p.name === 'run') {
      const was = tick.phase; tick.phase = p.name + p.round;
      showFactory(p.round, p.name);
      if (onDesk() && open) {
        const s = Factory.state;
        if (p.paused) { if (Factory.playing) Factory.play(false); tick.hold = true; }
        else if (p.name === 'run' && s && !s.over && !Factory.playing && s.pending === null && (was !== tick.phase || tick.hold || p.left < (s.end - s.t) / RATE * 1000)) { tick.hold = false; Factory.play(true); }
      }
      return;
    }
    /* Recap or end: finish an unfinished week, also after a reload. */
    if (onDesk()) for (let r = 0; r <= p.round; r++) {
      const st = open && Factory.state?.round === C.rounds[r] ? Factory.state : null;
      if (st && !st.over) Factory.finish();
      else if (!Store.data.result[`${Store.myTeam.id}:${r}`] || Store.data.result[`${Store.myTeam.id}:${r}`].run !== runId()) {
        const s = local.get(fkey(runId(), r)); if (!s) continue;
        while (!s.over) { if (s.pending !== null) E.decide(s, 0); E.step(s); }
        sendResult(s, r);
      }
    }
    closeFactory(); tick.phase = p.name + p.round;
    set(root, p.name === 'final' ? `<div class="wrap wide">${podium()}</div>` : `${phaseBar(p)}<div class="wrap wide">${leaderboard(p.round)}${codeOf(p.round)}</div>`);
    const clock = $('phclock'); if (clock) clock.textContent = mmss(p.left);
  }
  const codeOf = r => { const d = Store.myTeam && Store.data.result[`${Store.myTeam.id}:${r}`]; return d?.code ? `<details><summary>Result code of your group</summary><p>Only needed if your group is missing in the leaderboard: give this code to the host.</p><code>${esc(d.code)}</code></details>` : ''; };
  const phaseBar = p => `<header class="phase"><span>Round ${p.round + 1}: ${ROUNDS[C.rounds[p.round]].name.replace(/^Week \d: /, '')}</span><b>${PHASES[p.name]}${p.paused ? ' (clock stopped)' : ''}</b><output id="phclock"></output></header>`;

  async function act(f) { if (busy) return; busy = true; error = ''; try { await f(); await Store.load(['player', 'team']); } catch (e) { error = Store.explain(e); } busy = false; tick(); }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'takeover') act(async () => { await Store.load(['factory'], Store.myTeam.id); await Store.team(Store.myTeam.id, null, true); });
    if (b.dataset.join && root && !root.hidden) act(() => Store.team(b.dataset.join, null, false));
  });
  document.addEventListener('submit', e => { if (e.target.id === 'newteam') { e.preventDefault(); act(() => Store.team(null, $('tname').value, true)); } });

  async function poll() {
    if (!root || poll.on) return; poll.on = true;
    await Store.load(['player', 'team', 'control', 'result']);
    if (Store.myTeam && !onDesk() && ['plan', 'run'].includes(phase().name)) await Store.load(['factory'], Store.myTeam.id);
    poll.on = false; tick();
  }

  /* ---------- host page ---------- */
  let hostRoot = null, confirmId = '';
  function drawHost() {
    if (!hostRoot || !Store.host) return;
    const p = phase(), c = Store.data.control.challenge, teams = Object.entries(Store.data.team), people = Object.entries(Store.data.player);
    const ask = (id, text, sure) => `<button data-do="${esc(id)}">${confirmId === id ? sure : text}</button>`;
    const controls = p.name === 'lobby' ? `<button class="primary" data-do="start" ${teams.length ? '' : 'disabled'}>Start the challenge</button>${teams.length ? '' : ' <span>There is no group yet.</span>'}`
      : `${p.name === 'final' ? '' : `<button data-do="${c.pausedAt ? 'resume' : 'pause'}">${c.pausedAt ? 'Continue the clock' : 'Stop the clock'}</button><button data-do="skip">Go to the next phase now</button>${(c.rounds ?? 3) > p.round + 1 ? ask('last', 'End after this round', 'Really make this the last round?') : ''}`}${ask('reset', 'Reset the challenge', 'Really delete all rounds?')}`;
    const main = p.name === 'lobby' ? `<header class="page"><h1>Planning & Control</h1><p>${people.length} students signed in, ${teams.length} of ${C.maxGroups} groups.</p></header><div class="wrap wide"><section class="task"><h2>Exercises</h2><div class="hb">${Exercises.LIST.map((x, i) => {
        const all = people.map(([id]) => Store.data.score[id + ':' + (i + 1)]).filter(s => s?.done); return `<span>${i + 1}. ${x.title}</span><div class="tr"><i style="width:${people.length ? 60 * all.length / people.length : 0}%"></i><b>${all.length} of ${people.length} done${all.length ? `, ${Math.round(all.reduce((a, s) => a + s.score, 0) / all.length)} points on average` : ''}</b></div>`; }).join('')}</div></section>
        <section class="task"><h2>Groups</h2><div class="choices">${teams.map(([, t], i) => `<div class="team"><b>${esc(t.name)}</b><small>${people.filter(([, x]) => x.team === teams[i][0]).map(([, x]) => esc(x.nick)).join(', ') || 'empty'}</small></div>`).join('') || '<p>Groups appear here as soon as they are founded.</p>'}</div></section></div>`
      : p.name === 'final' ? `<div class="wrap wide">${podium()}</div>`
      : p.name === 'recap' ? `${phaseBar(p)}<div class="wrap wide">${leaderboard(p.round)}</div>`
      : `${phaseBar(p)}<div class="wrap wide"><div class="mega"><output id="mega"></output><p>${p.name === 'plan' ? 'Discuss your strategy. Release the first work orders and choose the sequencing rules.' : 'One factory week. Keep an eye on the due dates and the queues.'}</p></div>${p.round ? leaderboard(p.round - 1).split('<div class="factsrow">')[0].split('<h2>Round')[0] : ''}</div>`;
    set(hostRoot, `${main}<footer class="hostbar"><div class="row">${controls}</div><details id="manage"><summary>Manage names and results</summary>
      <div class="row">${people.map(([id, x]) => ask('player ' + id, `Remove ${esc(x.nick)}`, `Really remove ${esc(x.nick)}?`)).join('')}${teams.map(([id, t]) => ask('team ' + id, `Remove group ${esc(t.name)}`, `Really remove ${esc(t.name)}?`)).join('')}</div>
      <form id="addcode" class="row"><label for="ccode">Enter a result code by hand (if a group had no connection)</label><select id="cteam" aria-label="Group">${teams.map(([id, t]) => `<option value="${esc(id)}">${esc(t.name)}</option>`).join('')}</select><input id="ccode" autocomplete="off" placeholder="PPS-…"><button>Add</button></form><button data-do="out">Sign out as host</button></details><p class="err" id="hosterr" role="alert"></p></footer>`);
    if ($('hosterr')) $('hosterr').textContent = error;
    for (const id of ['mega', 'phclock']) if ($(id)) $(id).textContent = mmss(p.left);
  }
  async function hostAct(what) {
    const c = Store.data.control.challenge, now = Math.round(Store.now()), p = phase();
    if (/^(last|reset|player|team)/.test(what) && confirmId !== what) { confirmId = what; return drawHost(); }
    confirmId = ''; error = '';
    try {
      if (what === 'start') await Store.hostDo('control', null, { run: Store.newId(), startAt: now, pausedAt: null, rounds: C.rounds.length });
      if (what === 'pause') await Store.hostDo('control', null, { ...c, pausedAt: now });
      if (what === 'resume') await Store.hostDo('control', null, { ...c, startAt: c.startAt + now - c.pausedAt, pausedAt: null });
      if (what === 'skip') await Store.hostDo('control', null, { ...c, startAt: Math.floor(c.startAt - p.left) - 1 });
      if (what === 'last') await Store.hostDo('control', null, { ...c, rounds: p.round + 1 });
      if (what === 'reset') await Store.hostDo('control', null, {});
      if (what.startsWith('player ')) await Store.hostDo('remove_player', what.slice(7));
      if (what.startsWith('team ')) await Store.hostDo('remove_team', what.slice(5));
      if (what === 'out') { Store.hostOut(); return host(hostRoot); }
      await Store.load(['player', 'team', 'control', 'result', 'score']);
    } catch (e) { error = Store.explain(e); }
    drawHost();
  }
  function host(el) {
    hostRoot = el;
    if (!Store.host) {
      el.innerHTML = `<header class="page"><h1>Host page</h1><p>For the projector: exercise progress, challenge clock and leaderboard.</p></header><div class="wrap"><form id="hostin" class="task signin">${Store.demo ? '<p class="note">Demo: no storage is connected yet. Everything stays in this browser, and any password works.</p>' : '<label for="hcode">Workshop code</label><input id="hcode" autocomplete="off" maxlength="12">'}<label for="hpw">Host password</label><input id="hpw" type="password" autocomplete="current-password"><button class="primary">Open host page</button><p class="err" id="hinerr" role="alert"></p></form></div>`; el._h = null;
      $('hostin').onsubmit = async e => { e.preventDefault(); try { await Store.hostIn($('hcode')?.value, $('hpw').value); el._h = null; pollHost(); } catch (x) { $('hinerr').textContent = Store.explain(x); } };
      return;
    }
    el._h = null; pollHost();
  }
  async function pollHost() { if (!hostRoot || !Store.host || pollHost.on) return; pollHost.on = true; await Store.load(['player', 'team', 'control', 'result', 'score']); pollHost.on = false; if (!$('manage')?.open) drawHost(); }
  document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && hostRoot) hostAct(b.dataset.do); });
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'addcode') return;
    e.preventDefault();
    const d = E.readCode($('ccode').value), r = d ? C.rounds.indexOf(d.round) : -1;
    if (r < 0 || !runId()) { error = 'This code could not be read, or the challenge has not started.'; return drawHost(); }
    try { await Store.hostDo('result', `${$('cteam').value}:${r}`, { ...d, run: runId() }); error = ''; await Store.load(['result']); } catch (x) { error = Store.explain(x); }
    drawHost();
  });

  return {
    phase, table,
    open(el) { root = el; tick.phase = ''; error = ''; poll(); clearInterval(timer); timer = setInterval(() => { tick(); if (++polls % 8 === 0) poll(); }, 500); },
    openHost(el) { host(el); clearInterval(timer); timer = setInterval(() => { if (!Store.host) return; const p = phase(), id = p.name + p.round; for (const k of ['mega', 'phclock']) if ($(k)) $(k).textContent = mmss(p.left); if (id !== host.last) { host.last = id; drawHost(); } if (++polls % 6 === 0) pollHost(); }, 500); },
    close() { clearInterval(timer); closeFactory(); if (root) { root.innerHTML = ''; root._h = null; } if (hostRoot) { hostRoot.innerHTML = ''; hostRoot._h = null; } root = hostRoot = null; },
  };
})();
