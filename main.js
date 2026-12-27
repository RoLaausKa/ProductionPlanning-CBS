/* Pages: #home, #exercise-1 to #exercise-5, #challenge, #host. */
{
  const { esc, set } = UI;
  const pages = ['home', 'exercise', 'challenge', 'host'];
  function signIn(target) {
    $('home').innerHTML = `<header class="hero"><div><h1>Planning & Control</h1><p>From the finished design to goods issue: plan, release and steer a small factory.</p></div><img src="art/product-assembled.svg" alt="Guide roller, the product of the factory"></header>
      <div class="wrap"><form id="signin" class="task signin"><h2>Sign in${target ? ' to go to ' + target : ''}</h2>${Store.demo ? '<p class="note">Demo: no storage is connected yet. Your results stay in this browser.</p>' : '<label for="code">Workshop code</label><input id="code" autocomplete="off" maxlength="12" required>'}
      <label for="nick">Nickname</label><input id="nick" autocomplete="off" maxlength="20" required><p>Choose any nickname. Please do not use your real name or student number.</p><button class="primary">Sign in</button><p class="err" id="inerr" role="alert"></p></form></div>`; $('home')._h = null;
    $('signin').onsubmit = async e => {
      e.preventDefault();
      try { await Store.join($('code')?.value, $('nick').value); await Store.load(['player', 'score']); route(); } catch (x) { $('inerr').textContent = Store.explain(x); }
    };
  }
  function home() {
    set($('home'), `<header class="hero"><div><h1>Planning & Control</h1><p>From the finished design to goods issue: plan, release and steer a small factory.</p></div><img src="art/product-assembled.svg" alt="Guide roller, the product of the factory"></header>
      <div class="wrap"><div class="row between"><p>You are signed in as <b>${esc(Store.me.nick)}</b>.</p><button id="out">Sign out</button></div><h2>Exercises</h2><div class="tiles">${Exercises.LIST.map((x, i) => {
        const r = Exercises.saved(i + 1); return `<a href="#exercise-${i + 1}"><img src="art/${['product-exploded', 'station-turning', 'delivery', 'station-milling', 'issue-breakdown'][i]}.svg" alt=""><b><span class="badge">${i + 1}</span>${x.title}</b><span>${r ? (r.done ? `Done: ${r.score} of 100` : 'Started') : 'Open'}</span></a>`; }).join('')}<a href="#challenge" class="chal"><img src="art/issue-rush.svg" alt=""><b>Challenge</b><span>Three rounds, group against group</span></a></div></div>`);
    $('out').onclick = () => { Store.signOut(); route(); };
  }
  function route() {
    const h = location.hash.slice(1), ex = /^exercise-([1-5])$/.exec(h), page = ex ? 'exercise' : h === 'challenge' || h === 'host' ? h : 'home';
    Exercises.close(); Challenge.close(); UI.closeDialog(); $('factory').hidden = true;
    const need = page !== 'host' && !Store.me;
    for (const p of pages) $(p).hidden = p !== (need ? 'home' : page);
    scrollTo(0, 0);
    if (need) return signIn(ex ? 'exercise ' + ex[1] : page === 'challenge' ? 'the challenge' : '');
    if (page === 'home') home();
    if (page === 'exercise') Exercises.open($('exercise'), +ex[1]);
    if (page === 'challenge') Challenge.open($('challenge'));
    if (page === 'host') Challenge.openHost($('host'));
  }
  setInterval(() => { $('offline').hidden = Store.online; }, 1000);
  addEventListener('hashchange', route);
  route();
  if (Store.me) Store.load(['player', 'score']).then(() => { if (!$('home').hidden) route(); });
}
