/* Small helpers shared by all pages. */
const $ = id => document.getElementById(id);
const UI = (() => {
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const eur = n => (Math.round(n) < 0 ? '−' : '') + '€' + Math.abs(Math.round(n)).toLocaleString('en-GB');
  const cls = p => p === 'GR-200' ? 'p200' : 'p100';
  /* Changes the page only when the content changed, so clicks and focus survive the redraws. */
  const set = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };
  const local = {
    get(k) { try { return JSON.parse(localStorage.getItem('pps-' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('pps-' + k, JSON.stringify(v)); } catch { /* private mode */ } },
    del(k) { try { localStorage.removeItem('pps-' + k); } catch { /* private mode */ } },
  };
  let onButton = null, closable = true;
  function dialog(html, { alarm = false, close = true, click = null } = {}) {
    const d = $('dlg'); d.className = alarm ? 'alarm' : ''; d.innerHTML = html; onButton = click; closable = close;
    if (!d.open) d.showModal();
  }
  const closeDialog = () => { if ($('dlg').open) $('dlg').close(); };
  $('dlg').addEventListener('cancel', e => { if (!closable) e.preventDefault(); });
  $('dlg').onclick = e => { const b = e.target.closest('button'); if (b && onButton) onButton(b); };
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* Line of released work orders over the round. */
  function wipChart(svg, series, end, days) {
    const W = svg.clientWidth || 600, H = 150, max = Math.max(4, ...series.flatMap(s => s.points.map(p => p[1])));
    const x = t => 28 + (W - 36) * t / end, y = v => H - 24 - (H - 40) * v / max;
    svg.innerHTML = [0, max].map(v => `<path d="M28 ${y(v)}H${W - 8}" stroke="var(--line)"/><text x="22" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')
      + MODEL.days.slice(0, days).map((d, i) => `<text x="${x((i + .5) * MODEL.shift)}" y="${H - 5}" text-anchor="middle">${d}</text>`).join('')
      + series.map(s => `<path d="M${s.points.map(([t, v]) => x(t).toFixed(1) + ' ' + y(v).toFixed(1)).join('L')}" fill="none" stroke="${s.color}" stroke-width="2.5"/>`
        + s.points.map(([t, v]) => `<circle cx="${x(t)}" cy="${y(v)}" r="8" fill="transparent"><title>${s.name ? s.name + ', ' : ''}${Engine.clock(t, true)}: ${v} work orders</title></circle>`).join('')).join('');
  }

  /* Time line with bars that are dragged or moved with the arrow keys.
     bars: {id, lane, dur, start, label, cls, fixed}. Times in minutes after 06:00. */
  function timeline(el, { lanes, bars, from = 0, to = 480, due = null, snap = 5, onChange }) {
    const pc = m => 100 * (m - from) / (to - from), clock = m => Engine.clock(m, true).slice(4);
    el.innerHTML = `<div class="tl"><div class="tlrow axis"><span></span><div class="hours">${Array.from({ length: (to - from) / 60 }, (_, i) => `<span style="left:${pc(from + i * 60)}%">${clock(from + i * 60)}</span>`).join('')}</div></div>
      ${lanes.map((l, i) => `<div class="tlrow"><span>${l}</span><div class="track" data-lane="${i}" style="--h:${(to - from) / 60}">${due !== null ? `<u style="left:${pc(due)}%"></u>` : ''}</div></div>`).join('')}</div>`;
    const nodes = {};
    const place = b => {
      const n = nodes[b.id]; n.style.left = pc(b.start) + '%'; n.style.width = pc(from + b.dur) + '%';
      n.innerHTML = `<b>${b.label}</b><small>${clock(b.start)}</small>`; n.title = `${b.label}: ${clock(b.start)} to ${clock(b.start + b.dur)}`;
      n.setAttribute('aria-valuenow', b.start); n.setAttribute('aria-valuetext', `starts ${clock(b.start)}, ends ${clock(b.start + b.dur)}`);
    };
    const move = (b, start) => {
      const v = Math.min(to - b.dur, Math.max(from, Math.round(start / snap) * snap));
      if (v !== b.start) { b.start = v; place(b); onChange?.(); }
    };
    for (const b of bars) {
      const n = nodes[b.id] = document.createElement('div');
      n.className = 'bar ' + (b.cls || '') + (b.fixed ? ' fixed' : '');
      el.querySelector(`[data-lane="${b.lane}"]`).append(n); place(b);
      if (b.fixed) continue;
      n.tabIndex = 0; n.setAttribute('role', 'slider'); n.setAttribute('aria-label', `Start of ${b.label}, ${lanes[b.lane]}`); n.setAttribute('aria-valuemin', from); n.setAttribute('aria-valuemax', to - b.dur);
      n.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1, PageDown: -12, PageUp: 12 }[e.key]; if (k) { e.preventDefault(); move(b, b.start + k * snap); } };
      n.onpointerdown = e => {
        n.setPointerCapture(e.pointerId); n.focus(); e.preventDefault();
        const x0 = e.clientX, s0 = b.start, perPx = (to - from) / n.parentElement.clientWidth;
        n.onpointermove = m => move(b, s0 + (m.clientX - x0) * perPx);
        n.onpointerup = n.onpointercancel = () => { n.onpointermove = null; };
      };
    }
    return { refresh: () => bars.forEach(place), mark: ids => bars.forEach(b => nodes[b.id].classList.toggle('wrong', ids.includes(b.id))) };
  }
  return { esc, eur, cls, set, local, dialog, closeDialog, mmss, wipChart, timeline };
})();
