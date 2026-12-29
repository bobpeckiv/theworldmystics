/* The World Mystics: search, link previews and the random page. Every page works without it. */
(function () {
  var data = null, waiting = null, tip = null, tipTimer = 0;
  function root() { return document.documentElement.getAttribute('data-root') || './'; }
  function load() {
    if (data) return Promise.resolve(data);
    return waiting || (waiting = fetch(root() + 'data/pages.json').then(function (r) { return r.json(); }).then(function (d) {
      d.forEach(function (p) { p.key = plain([p.t].concat(p.a || []).join(' | ')); p.all = plain(p.t + ' ' + p.e + ' ' + p.l); });
      return (data = d);
    }).catch(function () { waiting = null; return []; }));
  }
  function plain(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function pic(p, cls) {
    if (!p.i) { var s = el('span', cls + ' dot'); s.style.background = p.o; return s; }
    var i = el('img', cls); i.src = root() + p.i; i.alt = ''; return i;
  }

  function search(q) {
    q = plain(q).trim(); if (!q) return [];
    return data.map(function (p) {
      var k = p.key, s = k.indexOf(q) === 0 ? 4 : (' ' + k).indexOf(' ' + q) >= 0 ? 3 : k.indexOf(q) >= 0 ? 2 : q.length > 2 && p.all.indexOf(q) >= 0 ? 1 : 0;
      return [s, p];
    }).filter(function (x) { return x[0]; }).sort(function (a, b) { return b[0] - a[0] || a[1].t.localeCompare(b[1].t); }).slice(0, 8).map(function (x) { return x[1]; });
  }
  function wireSearch(form) {
    var input = form.querySelector('input'), list = form.querySelector('.hits'), at = -1;
    function close() { list.hidden = true; at = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
    function mark() {
      [].forEach.call(list.children, function (li, i) { li.setAttribute('aria-selected', i === at ? 'true' : 'false'); });
      if (at >= 0) { input.setAttribute('aria-activedescendant', list.children[at].id); list.children[at].scrollIntoView({ block: 'nearest' }); }
    }
    function show() {
      if (!input.value.trim()) return close();
      load().then(function () {
        if (!data) return;
        var hits = search(input.value); list.textContent = ''; at = -1;
        hits.forEach(function (p, i) {
          var li = el('li'), a = el('a'), w = el('span'); li.id = list.id + '-' + i; li.setAttribute('role', 'option');
          a.href = root() + p.p; a.tabIndex = -1; a.appendChild(pic(p, 'th')); w.appendChild(el('b', '', p.t)); w.appendChild(el('small', '', p.e)); a.appendChild(w); li.appendChild(a); list.appendChild(li);
        });
        if (!hits.length) list.appendChild(el('li', 'none', 'Nothing by that name yet.'));
        list.hidden = false; input.setAttribute('aria-expanded', 'true');
      });
    }
    input.addEventListener('focus', load); input.addEventListener('input', show);
    input.addEventListener('keydown', function (e) {
      var n = list.querySelectorAll('a').length;
      if (e.key === 'Escape') { close(); }
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n && !list.hidden) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; mark(); }
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); var a = list.querySelectorAll('a')[Math.max(at, 0)]; if (a && !list.hidden) a.click(); });
    form.addEventListener('focusout', function (e) { if (!form.contains(e.relatedTarget)) setTimeout(close, 150); });
    list.addEventListener('mousedown', function (e) { e.preventDefault(); });
  }

  function pathOf(a) {
    var base = new URL(root(), document.baseURI).href, h = new URL(a.getAttribute('href'), document.baseURI).href.split('#')[0].replace(/index\.html$/, '');
    return h.indexOf(base) === 0 ? h.slice(base.length) : null;
  }
  function hide() { clearTimeout(tipTimer); if (tip) { tip.remove(); tip = null; } }
  function over(e) {
    var a = e.target.closest && e.target.closest('main a.wl, main .prose a, main .navbox a, main .infobox a, main .backlinks a'); if (!a) return;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () {
      load().then(function (d) {
        var k = pathOf(a), p = d.filter(function (x) { return x.p === k; })[0]; if (!p || !a.isConnected || !a.matches(':hover,:focus')) return;
        hide(); tip = el('div', 'tip'); tip.setAttribute('aria-hidden', 'true');
        if (p.i) tip.appendChild(pic(p, 'tip-pic'));
        var w = el('div'); w.appendChild(el('b', '', p.t)); w.appendChild(el('small', '', p.e)); w.appendChild(el('p', '', p.l)); tip.appendChild(w); document.body.appendChild(tip);
        var r = a.getClientRects()[0], W = tip.offsetWidth, H = tip.offsetHeight, below = r.bottom + H + 12 < innerHeight || r.top < H + 12;
        tip.style.left = Math.max(12, Math.min(r.left, innerWidth - W - 12)) + 'px';
        tip.style.top = (below ? r.bottom + 8 : r.top - H - 8) + 'px';
      });
    }, 280);
  }

  /* Home page: the boxes that change every day, and the circle that introduces someone new. */
  function today() { var n = new Date(); return Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5); }
  function daily(box) {
    var items = box.children, n = +box.getAttribute('data-daily'), from = today() * n;
    [].forEach.call(items, function (x) { x.hidden = true; });
    for (var i = 0; i < n; i++) items[(from + i) % items.length].hidden = false;
  }
  function near(box) {
    var n = new Date(), now = Date.UTC(2000, n.getMonth(), n.getDate()), items = [].slice.call(box.children);
    items.forEach(function (x) {
      var md = x.getAttribute('data-md').split('-'), d = Math.round((Date.UTC(2000, md[0] - 1, md[1]) - now) / 864e5);
      x.gap = d < -183 ? d + 366 : d > 183 ? d - 366 : d; x.hidden = true;
    });
    items.sort(function (a, b) { return Math.abs(a.gap) - Math.abs(b.gap) || b.gap - a.gap; }).slice(0, +box.getAttribute('data-near')).sort(function (a, b) { return a.gap - b.gap; })
      .reverse().forEach(function (x) { x.hidden = false; if (!x.gap) x.querySelector('b').textContent = 'Today'; box.insertBefore(x, box.firstChild); });
  }
  function meet(box) {
    var b = box.querySelector('button'), img = box.querySelector('img'), a = box.querySelector('p a'), sub = box.querySelector('p span'), bag = [];
    b.addEventListener('click', function () {
      load().then(function (d) {
        if (!bag.length) bag = d.filter(function (p) { return p.k === 'mystics' && p.i && p.t !== a.textContent; }).sort(function () { return Math.random() - .5; });
        var p = bag.pop(); if (!p) return;
        var next = new Image(); next.onload = function () {
          img.src = next.src; a.href = root() + p.p; a.firstChild.textContent = p.t; sub.textContent = p.e;
          b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
        }; next.src = root() + p.i;
      });
    });
  }

  function init() {
    hide();
    [].forEach.call(document.querySelectorAll('[data-daily]'), daily);
    [].forEach.call(document.querySelectorAll('[data-near]'), near);
    [].forEach.call(document.querySelectorAll('[data-meet]'), meet);
    [].forEach.call(document.querySelectorAll('form.search'), wireSearch);
    [].forEach.call(document.querySelectorAll('[data-random]'), function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        load().then(function (d) { var m = d.filter(function (p) { return p.k === 'mystics'; }); if (!m.length) return; var g = el('a'); g.href = root() + m[Math.floor(Math.random() * m.length)].p; document.body.appendChild(g); g.click(); g.remove(); });
      });
    });
    var chips = document.querySelectorAll('.chips button'), box = document.querySelector('.filter input'), count = document.querySelector('.count'), items = document.querySelectorAll('.tiles.all li'), fam = 'all';
    function apply() {
      var q = box ? plain(box.value).trim() : '', n = 0;
      [].forEach.call(items, function (li) { var ok = (fam === 'all' || li.getAttribute('data-family') === fam) && (!q || plain(li.textContent).indexOf(q) >= 0); li.hidden = !ok; if (ok) n++; });
      if (count) count.textContent = n + (n === 1 ? ' life' : ' lives');
    }
    [].forEach.call(chips, function (b) { b.addEventListener('click', function () { fam = b.getAttribute('data-f'); [].forEach.call(chips, function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); }); apply(); }); });
    if (box) box.addEventListener('input', apply);
  }
  if (matchMedia('(hover:hover)').matches) { document.addEventListener('mouseover', over); document.addEventListener('mouseout', function (e) { if (e.target.closest && e.target.closest('a')) hide(); }); addEventListener('scroll', hide, { passive: true }); }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') hide();
    if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !e.metaKey && !e.ctrlKey) { var i = document.querySelector('form.search input'); if (i) { e.preventDefault(); i.focus(); } }
  });
  window.WorldMystics = { init: init };
  init();
})();
