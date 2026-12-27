/* Local test server: serves the page and answers the Supabase calls.
   node test/server.js [port]            answers from memory
   PGDATABASE=... node test/server.js    answers from a Postgres database with backend/supabase.sql
   FAST='plan: .2, run: .6, recap: .2, weekIn: .5' shortens the challenge.
   Workshop code TEST, host password test-password. */
const http = require('http'), fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const root = path.join(__dirname, '..'), demo = require('../backend/demo.js')({}, { code: 'TEST', password: 'test-password' });
const TYPES = { ws_list: { p_kinds: 'text[]' }, ws_put: { p_data: 'jsonb' }, ws_host: { p_data: 'jsonb' }, ws_team: { p_desk: 'boolean' } };
const lit = v => v == null ? 'null' : "'" + String(v).replace(/'/g, "''") + "'";
const viaPg = (fn, a) => new Promise((ok, no) => {
  const args = Object.entries(a).map(([k, v]) => `${k} => ${lit(Array.isArray(v) ? '{' + v.join(',') + '}' : v && typeof v === 'object' ? JSON.stringify(v) : v)}::${TYPES[fn]?.[k] || 'text'}`);
  const p = execFile('psql', ['-qAt', '-v', 'ON_ERROR_STOP=1'], { maxBuffer: 1e8 }, (e, out, err) => e ? no(new Error((/ERROR:\s+(\S+)/.exec(err) || [, err])[1])) : ok(JSON.parse(out)));
  p.stdin.end(`set role anon; select public.${fn}(${args.join(', ')});`);
});
const call = async (fn, a) => { if (!/^ws_(join|team|put|list|host)$/.test(fn)) throw new Error('unknown'); return process.env.PGDATABASE ? viaPg(fn, a) : demo[fn](a); };
module.exports = { call };
if (require.main === module) http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x');
  if (url.pathname === '/config.js') { r.setHeader('content-type', 'text/javascript'); return r.end(`const CONFIG = { url: 'http://' + location.host, key: 'test' };`); }
  if (url.pathname.startsWith('/rest/v1/rpc/')) {
    let body = ''; q.on('data', d => body += d).on('end', () => call(url.pathname.slice(13), JSON.parse(body)).then(x => r.end(JSON.stringify(x)), e => { r.statusCode = 400; r.end(JSON.stringify({ message: e.message })); }));
    return;
  }
  const f = path.join(root, path.normalize(url.pathname === '/' ? '/index.html' : url.pathname));
  if (!f.startsWith(root)) { r.statusCode = 403; return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); }
    if (process.env.FAST && f.endsWith('model.js')) d = String(d).replace('plan: 4, run: 12, recap: 4, weekIn: 10', process.env.FAST); r.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(f)] || 'application/octet-stream'); r.end(d); });
}).listen(+process.argv[2] || 8080, () => console.log('http://localhost:' + (process.argv[2] || 8080)));
