/* The same five functions as backend/supabase.sql, in JavaScript. Used for the demo mode
   in one browser and by the tests. db is a plain object that the caller saves. */
const DemoBackend = (db, { code = null, password = null } = {}) => {
  db.players ||= {}; db.teams ||= {}; db.records ||= {};
  const fail = m => { throw new Error(m); };
  const okCode = c => { if (code && c !== code) fail('wrong_code'); };
  const me = a => { const p = db.players[a.p_player]; if (!p || p.token !== a.p_token) fail('not_signed_in'); return p; };
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const drop = (kinds, id) => { for (const k of Object.keys(db.records)) { const [kind, key] = [k.slice(0, k.indexOf('/')), k.slice(k.indexOf('/') + 1)]; if (kinds.includes(kind) && key.split(':')[0] === id) delete db.records[k]; } };
  return {
    ws_join(a) {
      okCode(a.p_code); const n = a.p_nick.trim();
      if (n.length < 2 || n.length > 20) fail('bad_name');
      if (Object.entries(db.players).some(([id, p]) => id !== a.p_player && same(p.nick, n))) fail('name_taken');
      if (db.players[a.p_player]) me(a).nick = n;
      else { if (Object.keys(db.players).length >= 60) fail('full'); db.players[a.p_player] = { token: a.p_token, nick: n, team: null }; }
      return { ok: true };
    },
    ws_team(a) {
      const p = me(a);
      if (a.p_name != null) {
        const n = a.p_name.trim();
        if (n.length < 2 || n.length > 20) fail('bad_name');
        if (db.teams[a.p_team] || Object.values(db.teams).some(t => same(t.name, n))) fail('name_taken');
        if (Object.keys(db.teams).length >= 6) fail('full');
        db.teams[a.p_team] = { name: n, desk: a.p_player };
      } else if (!db.teams[a.p_team]) fail('no_group');
      p.team = a.p_team;
      const t = db.teams[a.p_team];
      if (a.p_desk || db.players[t.desk]?.team !== a.p_team) t.desk = a.p_player;
      return { ok: true };
    },
    ws_put(a) {
      const p = me(a), [id, n] = a.p_key.split(':');
      const ok = (a.p_kind === 'score' && id === a.p_player && /^[1-5]$/.test(n)) || (p.team && ((a.p_kind === 'factory' && a.p_key === p.team) || (a.p_kind === 'result' && id === p.team && /^[0-2]$/.test(n))));
      if (!ok) fail('not_allowed');
      db.records[a.p_kind + '/' + a.p_key] = a.p_data;
      return { ok: true };
    },
    ws_list(a) {
      okCode(a.p_code);
      const out = [], want = k => a.p_kinds.includes(k);
      if (want('player')) for (const [key, p] of Object.entries(db.players)) out.push({ kind: 'player', key, data: { nick: p.nick, team: p.team } });
      if (want('team')) for (const [key, t] of Object.entries(db.teams)) out.push({ kind: 'team', key, data: { ...t } });
      for (const [k, data] of Object.entries(db.records)) { const i = k.indexOf('/'), kind = k.slice(0, i), key = k.slice(i + 1); if (want(kind) && (a.p_key == null || a.p_key === key)) out.push({ kind, key, data }); }
      return { now: Date.now(), records: out };
    },
    ws_host(a) {
      okCode(a.p_code); if (password && a.p_password !== password) fail('wrong_password');
      if (a.p_action === 'control') db.records['control/challenge'] = a.p_data;
      else if (a.p_action === 'result') db.records['result/' + a.p_key] = a.p_data;
      else if (a.p_action === 'remove_player') { delete db.players[a.p_key]; drop(['score'], a.p_key); }
      else if (a.p_action === 'remove_team') { for (const p of Object.values(db.players)) if (p.team === a.p_key) p.team = null; delete db.teams[a.p_key]; drop(['factory', 'result'], a.p_key); }
      else if (a.p_action !== 'check') fail('not_allowed');
      return { ok: true };
    },
  };
};
if (typeof module !== 'undefined') module.exports = DemoBackend;
