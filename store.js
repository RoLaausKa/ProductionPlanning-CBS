/* Sign-in and shared data. Talks to five functions (see backend/), either through the
   Supabase address in config.js or, in demo mode, to a copy that lives in this browser.
   To move to another server, offer the same five functions there and change `call`. */
const Store = (() => {
  const { local } = UI, demo = !CONFIG.url;
  const id = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
  let me = local.get('me'), host = null, offset = 0, online = true, fails = 0;
  try { host = JSON.parse(sessionStorage.getItem('pps-host')); } catch { /* not signed in as host */ }
  const data = { player: {}, team: {}, score: {}, control: {}, result: {}, factory: {} };
  let outbox = local.get('outbox') || {};

  async function call(fn, args) {
    if (demo) {
      const db = local.get('demo') || {}, out = JSON.parse(JSON.stringify(DemoBackend(db)[fn](JSON.parse(JSON.stringify(args)))));
      local.set('demo', db);
      return out;
    }
    let r;
    try {
      r = await fetch(`${CONFIG.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: CONFIG.key, 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
    } catch { throw new Error('offline'); }
    if (r.status >= 500 || r.status === 429) throw new Error('offline');
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.message || 'offline');
    return body;
  }
  const auth = () => ({ p_code: me.code, p_player: me.id, p_token: me.token });
  const TEXT = {
    wrong_code: 'This workshop code is not known. Check the code on the slide.', name_taken: 'This name is already taken. Choose another one.',
    bad_name: 'Use 2 to 20 characters.', full: 'There is no free place left.', offline: 'No connection. Check the WiFi and try again.',
    wrong_password: 'The password is not right.', not_signed_in: 'Your sign-in is no longer valid. Sign in again.', no_group: 'This group no longer exists.',
  };
  const explain = e => TEXT[e.message] || 'That did not work. Try again.';

  async function join(code, nick) {
    code = (code || 'DEMO').trim().toUpperCase();
    const next = me && me.code === code ? { ...me } : { code, id: id(8), token: id(16) };
    await call('ws_join', { p_code: code, p_player: next.id, p_token: next.token, p_nick: nick });
    me = { ...next, nick: nick.trim() }; local.set('me', me);
  }
  function signOut() { me = null; local.del('me'); outbox = {}; local.del('outbox'); }

  /* Loads the given kinds. Records that vanished on the server vanish here too. */
  async function load(kinds, key = null) {
    const code = host?.code || me?.code; if (!code) return;
    const t0 = Date.now();
    try {
      const r = await call('ws_list', { p_code: code, p_kinds: kinds, p_key: key });
      offset = r.now - (t0 + Date.now()) / 2;
      for (const k of kinds) if (key === null) data[k] = {};
      for (const x of r.records) data[x.kind][x.key] = x.data;
      for (const [k, v] of Object.entries(outbox)) { const i = k.indexOf('/'); data[k.slice(0, i)][k.slice(i + 1)] = v; }
      online = true; fails = 0;
      if (me && !host && kinds.includes('player') && !data.player[me.id]) signOut();
    } catch (e) { if (++fails > 1) online = false; if (e.message === 'wrong_code' && !host) signOut(); }
  }

  /* Scores and results are kept until the server has them. */
  function put(kind, key, value) { outbox[kind + '/' + key] = value; local.set('outbox', outbox); data[kind][key] = value; return flush(); }
  let flushing = false;
  async function flush() {
    if (flushing || !me) return;
    flushing = true;
    for (const [k, value] of Object.entries(outbox)) {
      const i = k.indexOf('/');
      try { await call('ws_put', { ...auth(), p_kind: k.slice(0, i), p_key: k.slice(i + 1), p_data: value }); }
      catch (e) { if (e.message === 'offline') { online = false; break; } }
      if (outbox[k] === value) delete outbox[k];
    }
    local.set('outbox', outbox); flushing = false;
  }
  setInterval(flush, 4000);

  const team = (teamId, name, desk) => call('ws_team', { ...auth(), p_team: teamId || 'team-' + id(6), p_name: name, p_desk: desk });
  async function hostIn(code, password) {
    code = (code || 'DEMO').trim().toUpperCase();
    await call('ws_host', { p_code: code, p_password: password, p_action: 'check', p_key: null, p_data: null });
    host = { code, password };
    try { sessionStorage.setItem('pps-host', JSON.stringify(host)); } catch { /* sign in again after a reload */ }
  }
  const hostDo = (action, key = null, value = null) => call('ws_host', { p_code: host.code, p_password: host.password, p_action: action, p_key: key, p_data: value });
  function hostOut() { host = null; try { sessionStorage.removeItem('pps-host'); } catch { /* nothing stored */ } }

  return { demo, data, join, signOut, load, put, team, hostIn, hostDo, hostOut, explain, newId: () => id(6),
    now: () => Date.now() + offset, get me() { return me; }, get host() { return host; }, get online() { return online; },
    get myTeam() { const t = me && data.player[me.id]?.team; return t && data.team[t] ? { id: t, ...data.team[t] } : null; } };
})();
