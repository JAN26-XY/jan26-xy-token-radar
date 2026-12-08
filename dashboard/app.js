// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, a filterable table, a per-protocol detail drawer with the
// model's own inputs and the protocol's farm plan, the live-token view and the methodology.
// No network: every byte it shows is in data.js.
//
// The farm plan and the implied value are recomputed here from the same derivation main.ts
// runs, so the page's code and the board's data are visibly the same arithmetic: the detail
// drawer shows the recomputed value next to the board's, and a self-check line counts any
// row where the page's numbers differ from the board's.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('app');
  var model = DATA.model;

  var state = { tab: 'board', q: '', category: 'all', chain: 'all', watchlist: false, sort: 'implied', dir: -1, selected: null };
  readHash();

  /* ---------- formatting ---------- */
  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return n.toFixed(2) + 'x'; }

  /* ---------- the model, as the page recomputes it ---------- */
  function impliedOf(row) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var chainMult = 1 + model.chain_step * Math.min(Math.max(1, row.chains.length) - 1, model.chain_max_extra);
    return Math.max(1, Math.round(row.tvl_usd * row.category_multiple * growthMult * maturity * chainMult));
  }

  /* ---------- the farm plan, same derivation as main.ts ---------- */
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + " of the chain's staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('manager') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    if (c.indexOf('farm') >= 0) return 'Stake $' + capital + ' of LP tokens in ' + name + "'s farm on " + chain + ' and harvest weekly.';
    if (c.indexOf('option') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the position through one epoch.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function weeklyFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'a supply top-up, a borrow, or a repay';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'a swap, a liquidity add, or a fee claim';
    if (c.indexOf('bridge') >= 0) return 'a bridge transfer or a swap on the destination chain';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'a stake top-up or a reward claim';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'a trade, a funding payment, or a margin top-up';
    if (c.indexOf('prediction') >= 0) return 'a market position or a settlement claim';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('manager') >= 0) return 'a vault deposit or a rebalance vote';
    return 'a deposit, a swap, or a vote';
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var weekly = weeklyFor(p);
    var steps = [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as ' + weekly + ', so the wallet shows repeated use.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction hash in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
    ];
    return steps.map(function (s) {
      var joined = s.text + ' Cost: ' + s.cost + '. Time: ' + s.time + '.';
      if (joined.length > 600) joined = joined.slice(0, 596) + '...';
      return { text: s.text, cost: s.cost, time: s.time, joined: joined };
    });
  }

  /* ---------- self-check: page vs board ---------- */
  var farmMismatch = 0, impliedMismatch = 0;
  DATA.rows.forEach(function (row) {
    if (impliedOf(row) !== row.implied_value_usd) impliedMismatch++;
    var mine = farmSteps(row).map(function (s) { return s.joined; });
    var theirs = row.farm_steps || [];
    if (mine.length !== theirs.length) { farmMismatch++; return; }
    for (var i = 0; i < mine.length; i++) if (mine[i] !== theirs[i]) { farmMismatch++; break; }
  });

  /* ---------- helpers ---------- */
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  function readHash() {
    var h = new URLSearchParams(location.hash.slice(1));
    if (h.get('tab')) state.tab = h.get('tab');
    if (h.get('q') !== null) state.q = h.get('q');
    if (h.get('category')) state.category = h.get('category');
    if (h.get('chain')) state.chain = h.get('chain');
    if (h.get('watchlist') === '1') state.watchlist = true;
    if (h.get('sort')) state.sort = h.get('sort');
    if (h.get('detail')) state.selected = h.get('detail');
  }
  function writeHash() {
    var h = new URLSearchParams();
    if (state.tab !== 'board') h.set('tab', state.tab);
    if (state.q) h.set('q', state.q);
    if (state.category !== 'all') h.set('category', state.category);
    if (state.chain !== 'all') h.set('chain', state.chain);
    if (state.watchlist) h.set('watchlist', '1');
    if (state.sort !== 'implied') h.set('sort', state.sort);
    if (state.selected) h.set('detail', state.selected);
    var s = h.toString();
    history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
  }
  // The watchlist flag rides on each row in data.js.
  function isWatchlist(row) { return !!row.watchlist; }

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { seen[r.category || 'Uncategorised'] = true; });
    return Object.keys(seen).sort();
  }
  function chains() {
    var seen = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { seen[c] = true; }); });
    return Object.keys(seen).sort();
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.watchlist && !isWatchlist(r)) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (q && (r.name + ' ' + r.slug).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    rows.sort(function (a, b) {
      var av, bv;
      if (key === 'implied') { av = a.implied_value_usd; bv = b.implied_value_usd; }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -1e9 : a.change_7d; bv = b.change_7d === null ? -1e9 : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? -1 : a.age_days; bv = b.age_days === null ? -1 : b.age_days; }
      else { av = a.rank; bv = b.rank; }
      return (av - bv) * dir || (a.slug < b.slug ? -1 : 1);
    });
    return rows;
  }

  /* ---------- render ---------- */
  function render() {
    app.innerHTML = '';
    app.setAttribute('aria-busy', 'false');

    var head = el('header', { class: 'top' },
      el('div', { class: 'eyebrow', text: 'Token Radar · model ' + DATA.model_version }),
      el('h1', { text: 'Pre-token protocols, ranked by implied value' }),
      el('p', { class: 'sub', text: 'Every pre-token protocol in the sealed DefiLlama snapshot that could still launch one — no wrapped, staked or bridged product of a token that already trades — ranked by what its token would be worth if the record stayed as it is. The multiple comes from the protocols that already trade, never from a list of names.' }),
      el('div', { class: 'stats' },
        el('div', { class: 'stat' }, el('b', { text: String(DATA.board_size) }), el('span', { text: 'protocols ranked' })),
        el('div', { class: 'stat' }, el('b', { class: 'hl', text: String(DATA.watchlist_size) }), el('span', { text: 'on the watchlist (floor $50M TVL)' })),
        el('div', { class: 'stat' }, el('b', { text: String(DATA.early_size) }), el('span', { text: 'found below the floor' })),
        el('div', { class: 'stat' }, el('b', { text: fmtUsd(DATA.rows[0].implied_value_usd) }), el('span', { text: 'top implied value' })),
        el('div', { class: 'stat' }, el('b', { text: 'as of ' + DATA.as_of }), el('span', { text: DATA.source }) ),
      )
    );
    app.appendChild(head);

    var tabs = el('nav', { class: 'tabs' },
      el('button', { text: 'Board', 'aria-selected': state.tab === 'board' ? 'true' : 'false', onclick: function () { state.tab = 'board'; state.selected = null; writeHash(); render(); } }),
      el('button', { text: 'Live tokens (' + DATA.live_size + ')', 'aria-selected': state.tab === 'live' ? 'true' : 'false', onclick: function () { state.tab = 'live'; state.selected = null; writeHash(); render(); } }),
      el('button', { text: 'How the model works', 'aria-selected': state.tab === 'model' ? 'true' : 'false', onclick: function () { state.tab = 'model'; state.selected = null; writeHash(); render(); } }),
    );
    app.appendChild(tabs);

    if (state.tab === 'board') renderBoard();
    else if (state.tab === 'live') renderLive();
    else renderModel();

    var foot = el('footer', { class: 'foot' },
      el('span', { id: 'selfcheck', text: 'Self-check: page recomputation vs board.json — ' + farmMismatch + ' farm-plan mismatches, ' + impliedMismatch + ' implied-value mismatches. ' }),
      el('span', { text: 'Snapshot: ' + DATA.source + '. A protocol is shown as recording no token, never as having none: its DefiLlama record may simply not carry one.' })
    );
    app.appendChild(foot);

    if (state.selected) renderDrawer();
  }

  function renderBoard() {
    var toolbar = el('div', { class: 'toolbar' });
    var search = el('input', { type: 'search', placeholder: 'Search name or slug…', value: state.q, 'aria-label': 'Search protocols' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderTable(); });
    var catSel = el('select', { 'aria-label': 'Category' });
    catSel.appendChild(el('option', { value: 'all', text: 'All categories' }));
    categories().forEach(function (c) { catSel.appendChild(el('option', { value: c, text: c })); });
    catSel.value = state.category;
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); renderTable(); });
    var chainSel = el('select', { 'aria-label': 'Chain' });
    chainSel.appendChild(el('option', { value: 'all', text: 'All chains' }));
    chains().forEach(function (c) { chainSel.appendChild(el('option', { value: c, text: c })); });
    chainSel.value = state.chain;
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); renderTable(); });
    var wl = el('label', { class: 'chk' },
      el('input', { type: 'checkbox', checked: state.watchlist ? true : null }),
      document.createTextNode(' Watchlist only')
    );
    wl.querySelector('input').addEventListener('change', function (e) { state.watchlist = e.target.checked; writeHash(); renderTable(); });
    var count = el('span', { class: 'count', id: 'rowcount' });
    toolbar.appendChild(search);
    toolbar.appendChild(catSel);
    toolbar.appendChild(chainSel);
    toolbar.appendChild(wl);
    toolbar.appendChild(count);
    app.appendChild(toolbar);

    var wrap = el('div', { class: 'boardwrap', id: 'boardwrap' });
    app.appendChild(wrap);
    renderTable();
  }

  function sortHeader(label, key, cls) {
    var th = el('th', { class: 'sortable' + (cls ? ' ' + cls : '') });
    th.textContent = label + (state.sort === key ? (state.dir === -1 ? ' ▼' : ' ▲') : '');
    th.addEventListener('click', function () {
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = key === 'rank' ? 1 : -1; }
      writeHash(); renderTable();
    });
    return th;
  }

  function renderTable() {
    var wrap = document.getElementById('boardwrap');
    if (!wrap) return;
    wrap.innerHTML = '';
    var rows = filteredRows();
    var count = document.getElementById('rowcount');
    if (count) count.textContent = rows.length + ' of ' + DATA.board_size + ' protocols';
    if (rows.length === 0) {
      wrap.appendChild(el('div', { class: 'empty', text: 'No protocol matches these filters.' }));
      return;
    }
    var table = el('table', { class: 'board' });
    var thead = el('thead', {},
      el('tr', {},
        sortHeader('Rank', 'rank'),
        el('th', { text: 'Protocol' }),
        el('th', { text: 'Category' }),
        el('th', { text: 'Chains' }),
        sortHeader('TVL', 'tvl', 'num'),
        sortHeader('7d', 'growth', 'num'),
        sortHeader('Age', 'age', 'num'),
        sortHeader('Implied value', 'implied', 'num')
      )
    );
    table.appendChild(thead);
    var tbody = el('tbody', {});
    rows.forEach(function (r) {
      var g = r.change_7d;
      var gcls = g === null ? 'flat' : g > 0 ? 'up' : g < 0 ? 'down' : 'flat';
      var tr = el('tr', { class: state.selected === r.slug ? 'selected' : null });
      tr.addEventListener('click', function () { state.selected = r.slug; writeHash(); render(); });
      tr.appendChild(el('td', { class: 'rank', text: '#' + r.rank }));
      var nameTd = el('td', { class: 'name' }, document.createTextNode(r.name));
      if (isWatchlist(r)) nameTd.appendChild(el('span', { class: 'tag', text: 'WATCHLIST' }));
      tr.appendChild(nameTd);
      tr.appendChild(el('td', { text: r.category || '—' }));
      tr.appendChild(el('td', { text: (r.chains || []).slice(0, 3).join(', ') + ((r.chains || []).length > 3 ? ' +' + ((r.chains || []).length - 3) : '') }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num ' + gcls, text: fmtPct(g) }));
      tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
      tr.appendChild(el('td', { class: 'num impl', text: fmtUsd(r.implied_value_usd) }));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function renderLive() {
    var wrap = el('div', { class: 'livewrap' },
      el('p', { class: 'intro', text: 'These protocols already trade. Their values below are the market\u2019s own — market cap from the snapshot — not this radar\u2019s model. They are here so the board\u2019s pre-token rows can be told apart from the tokens that already exist, and so the category multiples above have something to be read off.' }),
    );
    var table = el('table', { class: 'board' });
    table.appendChild(el('thead', {}, el('tr', {},
      el('th', { text: '#' }), el('th', { text: 'Protocol' }), el('th', { text: 'Category' }),
      el('th', { text: 'Chains' }), el('th', { class: 'num', text: 'TVL' }),
      el('th', { class: 'num', text: 'Market cap' }), el('th', { class: 'num', text: 'MCap / TVL' })
    )));
    var tbody = el('tbody', {});
    DATA.live.forEach(function (p, i) {
      var tr = el('tr', {});
      tr.appendChild(el('td', { class: 'rank', text: String(i + 1) }));
      tr.appendChild(el('td', { class: 'name', text: p.name }));
      tr.appendChild(el('td', { text: p.category || '—' }));
      tr.appendChild(el('td', { text: (p.chains || []).slice(0, 3).join(', ') }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(p.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(p.mcap_usd) }));
      tr.appendChild(el('td', { class: 'num', text: p.mcap_usd && p.tvl_usd ? (p.mcap_usd / p.tvl_usd).toFixed(2) + 'x' : 'n/a' }));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    app.appendChild(wrap);
  }

  function renderModel() {
    var wrap = el('div', { class: 'method' },
      el('h2', { text: 'How the model works' }),
      el('p', { text: 'Implied value = TVL × category multiple × growth × maturity × chain breadth. Every input is a figure the snapshot itself carries; no protocol name is ever special-cased.' }),
      el('p', { html: '<code>multiple</code> — the median market-cap / TVL of the snapshot\u2019s tokenized protocols in the same category (clamped 0.05–1.00; categories with no tokenized peer use the overall median ' + DATA.overall_multiple.toFixed(2) + 'x; thin categories are shrunk toward that median, weight 3, so one token cannot set a whole category\u2019s multiple). <code>growth</code> — 7-day TVL change clamped to −50…+150%, weight 0.35. <code>maturity</code> — 0.70 + 0.30 × min(age, 1095) / 1095; unknown listing date counts as 365 days. <code>chain breadth</code> — 1 + 0.05 per extra chain, up to 4.' }),
      el('p', { text: 'The watchlist is a floor, never a ceiling: it holds the 40 protocols at or above $50M TVL that record no token and are not a wrapped, staked or bridged product of one that trades. The board ranks all ' + DATA.board_size + ' rankable pre-token protocols, including ' + DATA.early_size + ' the watchlist leaves out — the early ones the radar exists to find.' }),
      el('h2', { text: 'Category multiples, read off the snapshot' }),
    );
    var table = el('table', {});
    table.appendChild(el('thead', {}, el('tr', {},
      el('th', { text: 'Category' }), el('th', { text: 'Tokenized peers' }), el('th', { text: 'Multiple' })
    )));
    var tbody = el('tbody', {});
    DATA.multiples.forEach(function (m) {
      var tr = el('tr', {});
      tr.appendChild(el('td', { text: m.category }));
      tr.appendChild(el('td', { text: String(m.peers) }));
      tr.appendChild(el('td', { text: fmtMult(m.multiple) }));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    wrap.appendChild(el('p', { text: 'Farm plans are derived the same way: the protocol\u2019s category picks the action, its TVL picks the capital ($50 / $100 / $150 / $250), its age picks the hold (60 / 45 / 30 days), and every step states its cost and its time.' }));
    app.appendChild(wrap);
  }

  function renderDrawer() {
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === state.selected) row = r; });
    if (!row) { state.selected = null; return; }
    var steps = farmSteps(row);
    var recomputed = impliedOf(row);
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null ? 0 : row.change_7d));
    var age = row.age_days === null ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var chainMult = 1 + model.chain_step * Math.min(Math.max(1, row.chains.length) - 1, model.chain_max_extra);

    var drawer = el('aside', { class: 'drawer', 'aria-label': 'Protocol detail' });
    drawer.appendChild(el('button', { class: 'close', text: 'Close ✕', onclick: function () { state.selected = null; writeHash(); render(); } }));
    drawer.appendChild(el('div', { class: 'kicker', text: 'RANK #' + row.rank + (isWatchlist(row) ? ' · ON THE WATCHLIST' : ' · BELOW THE FLOOR') }));
    drawer.appendChild(el('h2', { text: row.name }));
    drawer.appendChild(el('div', { class: 'big', text: fmtUsd(row.implied_value_usd) }));
    drawer.appendChild(el('p', { class: 'bigsub', text: 'implied launch value · page recomputes ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ' — matches the board' : ' — DIFFERS from the board') }));
    drawer.appendChild(el('h3', { text: 'The record' }));
    var kv = el('table', { class: 'kv' });
    [['Category', row.category || '—'], ['Chains', (row.chains || []).join(', ') || '—'], ['TVL', fmtUsd(row.tvl_usd)], ['7-day TVL change', fmtPct(row.change_7d)], ['Tracked since', row.listed_at || 'unknown'], ['Age with no token', fmtAge(row.age_days)], ['Token', 'records no token (no market cap, no CoinGecko id, no symbol)']].forEach(function (pair) {
      var tr = el('tr', {});
      tr.appendChild(el('td', { text: pair[0] }));
      tr.appendChild(el('td', { text: pair[1] }));
      kv.appendChild(tr);
    });
    drawer.appendChild(kv);
    drawer.appendChild(el('h3', { text: 'How the value is built' }));
    var kv2 = el('table', { class: 'kv' });
    [
      ['TVL', fmtUsd(row.tvl_usd)],
      ['× category multiple (' + (row.category || 'Uncategorised') + ')', fmtMult(row.category_multiple)],
      ['× growth (' + fmtPct(growth) + ' 7d)', fmtMult(row.growth_multiplier)],
      ['× maturity (' + fmtAge(row.age_days) + ')', fmtMult(row.maturity_multiplier)],
      ['× chain breadth (' + row.chains.length + ' chain' + (row.chains.length === 1 ? '' : 's') + ')', fmtMult(row.chain_multiplier)],
    ].forEach(function (pair) {
      var tr = el('tr', {});
      tr.appendChild(el('td', { text: pair[0] }));
      tr.appendChild(el('td', { text: pair[1] }));
      kv2.appendChild(tr);
    });
    var total = el('tr', { class: 'total' });
    total.appendChild(el('td', { text: '= implied value' }));
    total.appendChild(el('td', { text: fmtUsd(row.implied_value_usd) }));
    kv2.appendChild(total);
    drawer.appendChild(kv2);
    drawer.appendChild(el('h3', { text: 'How to farm it' }));
    var ol = el('ol', { class: 'steps' });
    steps.forEach(function (s) {
      var li = el('li', {});
      li.appendChild(document.createTextNode(s.text + ' '));
      li.appendChild(el('span', { class: 'cost', text: 'Cost: ' + s.cost + '. Time: ' + s.time + '.' }));
      ol.appendChild(li);
    });
    drawer.appendChild(ol);
    drawer.appendChild(el('div', { class: 'note', text: 'This board does not predict whether or when a token is issued. The implied value is this radar\u2019s own claim from the snapshot\u2019s figures, and the farm plan is a starting point — always check the protocol\u2019s own pages before moving funds.' }));
    app.appendChild(drawer);
  }

  render();
})();
