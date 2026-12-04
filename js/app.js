/* 外交危機 Démarche — 線上版
 * 架構：主持人的瀏覽器即為本局伺服器（PeerJS / WebRTC 點對點連線），外交官以 PIN 碼連線加入。
 * 網址加上 ?local=1 時改用 BroadcastChannel，可在同一台電腦開多個分頁測試。
 */
(function () {
  'use strict';
  const D = window.GAME_DATA;
  const UI = D.UI;
  const STRAT = Object.fromEntries(D.STRAT.map(c => [c.id, c]));
  const SITS = Object.fromEntries(D.SITS.map(c => [c.id, c]));
  const SPEC = Object.fromEntries(D.SPECIALS.map(c => [c.id, c]));
  const LOCAL = new URLSearchParams(location.search).has('local');
  const PEER_PREFIX = 'demarche-tw-v1-';
  const $app = document.getElementById('app');

  // ---------- utils ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } },
  };
  const av = (animal) => ANIMALS.svg(animal || 'lion');
  let toastT;
  function toast(msg, ms = 2200) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(() => el.style.display = 'none', ms);
  }
  function modal(html, onMount) {
    const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="box">${html}</div>`;
    document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m) m.remove(); });
    onMount && onMount(m); return m;
  }

  // ---------- preferences ----------
  const prefs = ls.get('dm_prefs', { fs: 2 });
  document.documentElement.dataset.fs = prefs.fs;
  let wakeLock = null;
  async function keepAwake() { try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); } } catch (e) { } }

  // ---------- network ----------
  const ICE = { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };
  function hostNet(pin, h) {
    if (LOCAL) {
      const bc = new BroadcastChannel('dm-' + pin);
      bc.onmessage = e => { const d = e.data; if (d.to === 'host') h.msg(d.from, d.msg); };
      return Promise.resolve({ send: (id, msg) => bc.postMessage({ to: id, msg }), close: () => bc.close() });
    }
    return new Promise((res, rej) => {
      const peer = new Peer(PEER_PREFIX + pin, ICE);
      const conns = {};
      let opened = false;
      peer.on('open', () => { opened = true; res({ send: (id, msg) => { const c = conns[id]; if (c && c.open) c.send(msg); }, close: () => peer.destroy() }); });
      peer.on('connection', c => {
        c.on('open', () => { conns[c.connectionId] = c; });
        c.on('data', m => h.msg(c.connectionId, m));
        c.on('close', () => { delete conns[c.connectionId]; h.close(c.connectionId); });
        c.on('error', () => { });
      });
      peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (e) { } }, 1500); });
      peer.on('error', e => { if (!opened) rej(e.type || 'error'); });
    });
  }
  function clientNet(pin, h) {
    if (LOCAL) {
      const bc = new BroadcastChannel('dm-' + pin); const me = rid();
      bc.onmessage = e => { const d = e.data; if (d.to === me) h.msg(d.msg); };
      return Promise.resolve({ send: msg => bc.postMessage({ to: 'host', from: me, msg }), close: () => bc.close() });
    }
    return new Promise((res, rej) => {
      const peer = new Peer(ICE);
      let done = false;
      const fail = (why) => { if (!done) { done = true; try { peer.destroy(); } catch (e) { } rej(why); } };
      const t = setTimeout(() => fail('timeout'), 15000);
      peer.on('open', () => {
        const c = peer.connect(PEER_PREFIX + pin, { reliable: true, serialization: 'json' });
        c.on('open', () => { done = true; clearTimeout(t); res({ send: m => c.open && c.send(m), close: () => peer.destroy() }); });
        c.on('data', h.msg);
        c.on('close', () => { if (done) h.close(); });
        c.on('error', () => { });
      });
      peer.on('error', e => { if (!done) { clearTimeout(t); fail(e.type === 'peer-unavailable' ? 'nohost' : (e.type || 'error')); } else if (e.type === 'peer-unavailable') h.close(); });
      peer.on('disconnected', () => { if (done && !peer.destroyed) { try { peer.reconnect(); } catch (e) { } } });
    });
  }

  // ---------- app state ----------
  const ui = { screen: 'landing', role: null, mapOpen: false, setOpen: false, sel: null, showHidden: false, sitOpen: false, rail: {}, connecting: false, err: '' };
  const profile = ls.get('dm_profile', { name: '', animal: 'lion', role: 'player' });
  ui.role = profile.role;
  let NET = null;         // network handle
  let G = null;           // host: authoritative game state
  let S = null;           // client: last state view
  let connMap = {};       // host: connId -> cid
  let pickTimer = null;
  let me = null;          // client: {cid, pin, name, animal}
  let localDeadline = null;

  // ===================================================================
  //  HOST
  // ===================================================================
  function newGame(pin) {
    return {
      pin, v: 1, host: { name: profile.name, animal: profile.animal }, phase: 'lobby',
      players: {}, order: [], strat: shuffle(D.STRAT.map(c => c.id)), discard: [],
      sits: shuffle(D.SITS.map(c => c.id)), roundNo: 0, round: null, history: [], usedSpecials: [],
      settings: { tNormal: 10, tSpecial: 15 },
    };
  }
  function drawCard() {
    if (!G.strat.length) { G.strat = shuffle(G.discard); G.discard = []; }
    return G.strat.pop();
  }
  function refill(p, mark = true) { p.fresh = []; while (p.hand.length < 5) { const c = drawCard(); if (!c) break; p.hand.unshift(c); if (mark) p.fresh.push(c); } }

  async function startHosting(resume) {
    ui.connecting = true; ui.err = ''; render();
    let pin, tries = 0;
    while (tries < 6) {
      pin = resume ? resume.pin : String(Math.floor(1000 + Math.random() * 9000));
      try {
        NET = await hostNet(pin, { msg: hostOnMsg, close: hostOnClose });
        break;
      } catch (e) {
        NET = null; tries++;
        if (resume || e !== 'unavailable-id') { ui.connecting = false; ui.err = resume && e === 'unavailable-id' ? '這個 PIN 目前已被使用（可能有另一個分頁正在主持），請關閉其他分頁後再試。' : '無法連上連線伺服器，請確認網路後再試一次。（' + e + '）'; render(); return; }
      }
    }
    if (!NET) { ui.connecting = false; ui.err = '無法取得 PIN，請稍後再試。'; render(); return; }
    G = resume || newGame(pin);
    connMap = {};
    Object.values(G.players).forEach(p => p.connected = false);
    ui.role = 'host'; ui.screen = 'game'; ui.connecting = false;
    if (G.phase === 'picking') { const left = G.round.deadline - Date.now(); if (left <= 0) endPicking(); else pickTimer = setTimeout(endPicking, left); }
    keepAwake(); hostSync();
  }
  function hostOnMsg(connId, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') {
      const cid = String(m.cid || '').slice(0, 40); if (!cid) return;
      connMap[connId] = cid;
      let p = G.players[cid];
      if (!p) {
        p = G.players[cid] = { cid, name: String(m.name || '外交官').slice(0, 30), animal: ANIMALS.ORDER.includes(m.animal) ? m.animal : 'lion', score: 0, hand: [], connected: true };
        G.order.push(cid);
        if (G.phase !== 'lobby' && G.phase !== 'ended') refill(p, false);
      } else {
        p.connected = true;
        if (m.name) p.name = String(m.name).slice(0, 30);
        if (ANIMALS.ORDER.includes(m.animal)) p.animal = m.animal;
      }
      hostSync();
    } else if (m.t === 'pick') {
      const cid = connMap[connId]; const p = G.players[cid];
      if (!p || !G.round) return;
      if (G.phase !== 'reading' && G.phase !== 'picking') return;
      if (m.card === null) delete G.round.picks[cid];
      else if (p.hand.includes(m.card)) G.round.picks[cid] = m.card;
      hostSync();
    }
  }
  function hostOnClose(connId) {
    const cid = connMap[connId]; delete connMap[connId];
    if (cid && G.players[cid] && !Object.values(connMap).includes(cid)) { G.players[cid].connected = false; hostSync(); }
  }
  function ownerInfo(cid) { const p = G.players[cid]; return p ? { name: p.name, animal: p.animal } : { name: '（已離開）', animal: 'lion' }; }
  function viewFor(cid) {
    const p = G.players[cid];
    const r = G.round;
    const showOwners = G.phase === 'result';
    const v = {
      t: 'state', pin: G.pin, phase: G.phase, host: G.host, settings: G.settings,
      me: p ? { name: p.name, animal: p.animal, score: p.score, hand: p.hand, fresh: p.fresh || [], pick: r && r.picks[cid] || null } : null,
      roster: G.order.map(id => ({ name: G.players[id].name, animal: G.players[id].animal, on: G.players[id].connected })),
      round: r ? {
        n: r.n, sit: r.sit, special: r.special, remain: r.deadline ? Math.max(0, r.deadline - Date.now()) : null,
        nPicked: Object.keys(r.picks).length,
        reveal: r.reveal ? r.reveal.map(x => ({ card: x.card, mine: x.owner === cid, owner: showOwners ? ownerInfo(x.owner) : null })) : null,
        chosen: showOwners ? r.chosen : null, gain: r.special ? 2 : 1,
      } : null,
    };
    if (G.phase === 'ended') v.final = finalData();
    return v;
  }
  function finalData() {
    const ranking = G.order.map(id => G.players[id]).map(p => ({ name: p.name, animal: p.animal, score: p.score })).sort((a, b) => b.score - a.score);
    return { ranking, history: G.history };
  }
  function broadcast() {
    if (!NET || !G) return;
    for (const [connId, cid] of Object.entries(connMap)) { try { NET.send(connId, viewFor(cid)); } catch (e) { } }
  }
  function hostSync() {
    ls.set('dm_host_game', G);
    broadcast();
    render();
  }
  // 每 3 秒重送一次完整狀態，避免手機休眠或訊息遺失造成畫面不同步
  setInterval(() => { if (ui.role === 'host' && G) broadcast(); }, 3000);
  // host actions
  const H = {
    start() { if (!G.order.length) return toast('還沒有外交官加入'); G.order.forEach(id => refill(G.players[id], false)); G.phase = 'idle'; hostSync(); },
    draw() {
      if (!G.sits.length) G.sits = shuffle(D.SITS.map(c => c.id));
      const sit = G.sits.pop();
      G.roundNo++; G.round = { n: G.roundNo, sit, special: null, picks: {}, deadline: null, reveal: null, chosen: null };
      G.phase = 'reading'; ui.sel = null; ui.showHidden = false; ui.rail = {}; hostSync(); window.scrollTo(0, 0);
    },
    startPick() {
      const t = (G.round.special ? G.settings.tSpecial : G.settings.tNormal) * 1000;
      G.round.deadline = Date.now() + t; G.phase = 'picking';
      clearTimeout(pickTimer); pickTimer = setTimeout(endPicking, t); hostSync();
    },
    confirm() {
      const r = G.round;
      if (r.reveal.length && (ui.sel === null || ui.sel === undefined)) return toast('請先點選一張策略卡');
      const gain = r.special ? 2 : 1;
      let chosen = null;
      if (r.reveal.length) {
        r.chosen = ui.sel; const w = r.reveal[ui.sel];
        if (G.players[w.owner]) G.players[w.owner].score += gain;
        chosen = { card: w.card, ...ownerInfo(w.owner) };
      }
      G.history.push({ n: r.n, sit: r.sit, special: r.special, gain, chosen, plays: r.reveal.map(x => ({ card: x.card, ...ownerInfo(x.owner) })) });
      r.reveal.forEach(x => { const p = G.players[x.owner]; if (p) { const i = p.hand.indexOf(x.card); if (i >= 0) p.hand.splice(i, 1); } G.discard.push(x.card); });
      G.order.forEach(id => refill(G.players[id]));
      G.phase = 'result'; hostSync();
    },
    next() { G.phase = 'idle'; G.round = null; ui.sel = null; hostSync(); window.scrollTo(0, 0); },
    special(xid) {
      const prev = G.round;
      if (!G.usedSpecials.includes(xid)) G.usedSpecials.push(xid);
      G.roundNo++; G.round = { n: G.roundNo, sit: prev.sit, special: xid, picks: {}, deadline: null, reveal: null, chosen: null };
      G.phase = 'reading'; ui.sel = null; ui.rail = {}; hostSync(); window.scrollTo(0, 0);
    },
    end() { clearTimeout(pickTimer); G.phase = 'ended'; ui.setOpen = false; ui.mapOpen = false; hostSync(); window.scrollTo(0, 0); },
  };
  function endPicking() {
    clearTimeout(pickTimer);
    if (!G || G.phase !== 'picking') return;
    const r = G.round;
    r.reveal = shuffle(Object.entries(r.picks).filter(([cid, c]) => G.players[cid] && G.players[cid].hand.includes(c)).map(([cid, card]) => ({ card, owner: cid })));
    r.deadline = null; G.phase = 'reveal'; ui.sel = null; ui.rail = {}; hostSync(); window.scrollTo(0, 0);
  }

  // ===================================================================
  //  CLIENT (外交官)
  // ===================================================================
  async function joinGame(pin, isRetry) {
    if (NET) { try { NET.close(); } catch (e) { } NET = null; }
    ui.connecting = true; ui.err = ''; if (!isRetry) render();
    try {
      NET = await clientNet(pin, { msg: clientOnMsg, close: clientOnClose });
      me.pin = pin; ls.set('dm_client', me);
      NET.send({ t: 'join', cid: me.cid, name: me.name, animal: me.animal });
      ui.connecting = false; ui.role = 'player'; ui.screen = 'game'; ui.lost = false; lastMsgAt = Date.now(); keepAwake(); render();
    } catch (e) {
      ui.connecting = false; NET = null;
      if (isRetry) { setTimeout(() => ui.lost && joinGame(pin, true), 3000); return; }
      ui.err = e === 'nohost' ? '找不到這個 PIN 的遊戲，請確認 PIN 碼是否正確、主持人是否已建立遊戲。' : e === 'timeout' ? '連線逾時，請確認網路後再試一次。' : '連線失敗，請再試一次。（' + e + '）';
      render();
    }
  }
  let lastMsgAt = 0, lastKey = '';
  function clientOnMsg(m) {
    if (!m || m.t !== 'state') return;
    const wasLost = ui.lost;
    lastMsgAt = Date.now(); if (ui.lost) { ui.lost = false; }
    // 內容沒有變化（只是定期重送）時不重畫畫面，避免打斷滑動與點選
    const key = JSON.stringify({ ...m, round: m.round ? { ...m.round, remain: null } : null });
    if (key === lastKey && !wasLost) { if (m.round && m.phase === 'picking' && m.round.remain !== null) localDeadline = Date.now() + m.round.remain; return; }
    lastKey = key;
    const prevPhase = S && S.phase, prevRound = S && S.round && S.round.n;
    S = m;
    if (m.round && m.round.remain !== null && m.phase === 'picking') localDeadline = Date.now() + m.round.remain; else localDeadline = null;
    if (prevPhase !== m.phase || prevRound !== (m.round && m.round.n)) { ui.rail = {}; if (['reading', 'reveal', 'ended', 'idle'].includes(m.phase)) window.scrollTo(0, 0); ui.sitOpen = false; }
    if (prevPhase && prevPhase !== 'result' && m.phase === 'result' && m.round && m.round.chosen !== null) {
      const w = m.round.reveal[m.round.chosen]; if (w && w.mine) toast(`你的策略被選中！+${m.round.gain} 分`, 3000);
    }
    render();
  }
  function clientOnClose() {
    if (S && S.phase === 'ended') return;
    ui.lost = true; render();
    setTimeout(() => ui.lost && joinGame(me.pin, true), 1500);
  }
  // 超過 10 秒沒收到主持人的狀態更新，就自動重新連線
  setInterval(() => {
    if (ui.role !== 'player' || ui.screen !== 'game' || !me || ui.connecting) return;
    if (S && S.phase === 'ended') return;
    if (lastMsgAt && Date.now() - lastMsgAt > 10000 && !ui.lost) { ui.lost = true; render(); joinGame(me.pin, true); }
  }, 2000);
  function sendPick(card) { if (NET) NET.send({ t: 'pick', card }); }

  // ===================================================================
  //  RENDER HELPERS
  // ===================================================================
  function sitHTML(id, opts = {}) {
    const c = SITS[id]; if (!c) return '';
    const compact = opts.compact && !ui.sitOpen;
    return `<section class="sit ${compact ? 'compact' : ''}">
      <div class="h"><span>情境 ${c.type}｜${esc(c.typeName)}</span><span>${c.id}</span></div>
      <div class="t"><div class="mi">${c.icon}</div><h2>${esc(c.name)}</h2></div>
      <div class="b">
        <div class="s"><span class="lb">事件背景</span>${esc(c.bg)}</div>
        <div class="s"><span class="lb o">涉及國家／角色</span>${esc(c.who)}</div>
        <div class="s"><span class="lb o">外交問題</span>${esc(c.prob)}</div>
        <div class="core"><small>核心問題　需要你決定</small><b>${esc(c.core)}</b></div>
        ${opts.compact ? `<button class="morebtn" data-act="sitToggle">${compact ? '▼ 查看完整情境' : '▲ 收合情境'}</button>` : ''}
        ${opts.hidden ? `<div class="hidden-info"><button data-act="hiddenToggle">${ui.showHidden ? UI['eye-off'] : UI.eye} 補充資訊（僅主持人可見）</button>${ui.showHidden ? `<div>${esc(c.hidden)}</div>` : ''}</div>` : ''}
      </div></section>`;
  }
  function specHTML(xid) {
    const x = SPEC[xid]; if (!x) return '';
    return `<section class="spec"><div class="h"><span>${UI.bolt} 特殊事件｜得分 2 分</span><span>${x.id}</span></div>
      <div class="bd"><h3>${esc(x.name)}</h3><div>${esc(x.ev)}</div><div class="cond">決策條件改變：${esc(x.cond)}</div></div></section>`;
  }
  function cardHTML(id, o = {}) {
    const c = STRAT[id]; if (!c) return '';
    const cat = D.CATS[c.cat];
    return `<div class="scard ${o.sel ? 'sel' : ''} ${o.win ? 'win' : ''} ${o.tap ? 'tapcard' : ''}" ${o.tap ? `data-act="${o.tap}" data-i="${o.i}"` : ''}>
      <div class="h"><span>${cat.icon}${c.cat}　${esc(c.catName)}</span><span>${c.id}</span></div>
      ${o.mine ? '<span class="pill wine mine">我的出牌</span>' : ''}${o.fresh ? '<span class="pill gold mine">新補的牌</span>' : ''}
      <div class="t"><div class="mi">${c.icon}</div><h3>${esc(c.name)}</h3></div>
      <div class="d">${esc(c.desc)}</div>
      <div class="pr"><b>＋ 可能優點</b>${esc(c.pro)}</div>
      <div class="rk"><b>！ 潛在風險</b>${esc(c.risk)}</div>
      ${o.owner ? `<div class="owner">${av(o.owner.animal)}<span>${esc(o.owner.name)}</span>${o.win ? `<span class="plus">+${o.gain}</span>` : ''}</div>` : ''}
      ${o.btn ? `<div class="act">${o.btn}</div>` : ''}
    </div>`;
  }
  function rail(key, cardsHTML) {
    return `<div class="rail" data-rail="${key}">${cardsHTML.join('')}</div>${cardsHTML.length > 1 ? `<div class="dots" data-dots="${key}">${cardsHTML.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>` : ''}`;
  }
  function playersHTML(list, extra) {
    if (!list.length) return '<div class="muted center" style="padding:14px">尚無外交官加入</div>';
    return `<div class="plist">${list.map(p => `<div class="pcard ${extra && extra(p) ? 'picked' : ''}">${av(p.animal)}<div><div class="n">${esc(p.name)}</div><div class="s"><span class="dot ${p.on === false ? 'off' : ''}"></span>${p.score !== undefined ? p.score + ' 分' : ''}${extra && extra(p) ? '　已選牌' : ''}</div></div></div>`).join('')}</div>`;
  }
  function headerHTML() {
    let name, animal, sub, status = '';
    if (ui.role === 'host') {
      name = G.host.name; animal = G.host.animal; sub = '主持人（評審）';
      const n = G.order.length;
      status = `<span>PIN <b>${G.pin}</b>　${G.round ? `第 <b>${G.round.n}</b> 回合` : ''}　<b>${n}</b> 位外交官</span>`;
    } else {
      name = me.name; animal = me.animal; sub = S && S.me ? `得分 ${S.me.score}` : '連線中';
      status = S ? `<span>PIN <b>${S.pin}</b>　${S.round ? `第 <b>${S.round.n}</b> 回合` : ''}${ui.lost ? '　<b style="color:#9A2F25">連線中斷，重新連線中…</b>' : ''}</span>` : '';
    }
    return `<header class="hdr"><div class="row1">
        <div class="me">${av(animal)}<div><div class="nm">${esc(name)}</div><div class="sc">${sub}</div></div></div>
        <button class="iconbtn ${ui.setOpen ? 'on' : ''}" data-act="settings" aria-label="設定">${UI.settings}</button>
      </div><div class="row2">
        <button class="iconbtn ${ui.mapOpen ? 'on' : ''}" data-act="map" aria-label="地圖">${UI.map}</button>
        <div class="status">${status}<span class="timer" id="timer"></span></div>
      </div></header>`;
  }
  function dock(inner, note) { return `<div class="dock">${note ? `<div class="note">${note}</div>` : ''}<div class="in">${inner}</div></div>`; }

  // ===================================================================
  //  SCREENS
  // ===================================================================
  function landing() {
    const saved = ls.get('dm_host_game', null);
    const savedClient = ls.get('dm_client', null);
    const isHost = ui.role === 'host';
    return `<div class="lux-frame" aria-hidden="true"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i></div>
    <main class="nohdr landing">
      <div class="hero"><div class="book" role="img" aria-label="外交危機 Démarche"><span class="band" style="top:16%"></span><span class="band" style="top:40%"></span><span class="band" style="top:64%"></span><span class="band" style="top:86%"></span><div class="gilt"><i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i></div>
        <div class="in"><img src="img/logo-emblem.svg" alt="" class="emb"><div class="ttl foil">DÉMARCHE</div><div class="rule"></div><div class="zh foil">外交危機</div><div class="sub">THE GAME OF DIPLOMATIC CRISIS</div></div><div class="ed">外交情境策略遊戲・線上版</div></div></div>
      <div class="orn"><span>選擇你的身分</span></div>
      <div class="roles">
        <button class="role ${isHost ? 'on' : ''}" data-act="role" data-v="host"><span class="ring">${UI.crown.replace('class="ic"', 'class="ri"')}</span><b>主持人</b><em>CHAIR</em><span class="d">老師／評審<br>建立遊戲並評選</span></button>
        <button class="role ${!isHost ? 'on' : ''}" data-act="role" data-v="player"><span class="ring">${UI.users.replace('class="ic"', 'class="ri"')}</span><b>外交官</b><em>DIPLOMAT</em><span class="d">玩家<br>以 PIN 碼加入</span></button>
      </div>
      <div class="orn"><span>你的名字</span></div>
      <div class="field"><input id="nm" maxlength="30" value="${esc(profile.name)}" placeholder="輸入暱稱" autocomplete="off" aria-label="你的名字"></div>
      <div class="orn"><span>代表角色</span></div>
      <div class="animals">${ANIMALS.ORDER.map(k => `<button class="animal ${profile.animal === k ? 'on' : ''}" data-act="animal" data-v="${k}">${av(k)}<span>${ANIMALS.info(k).zh}</span></button>`).join('')}</div>
      ${!isHost ? `<div class="orn"><span>遊戲 PIN 碼</span></div><div class="field"><input id="pin" class="pin" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="${esc(ui.pin ?? (savedClient && savedClient.pin) ?? '')}" placeholder="0000" aria-label="遊戲 PIN 碼"></div>` : ''}
      ${ui.err ? `<p class="err">${esc(ui.err)}</p>` : ''}
      <div class="cta">
        ${isHost
          ? `<button class="btn block huge lux" data-act="create" ${ui.connecting ? 'disabled' : ''}>${ui.connecting ? '建立中…' : '建立新遊戲'}</button>
             ${saved && saved.phase !== 'ended' ? `<button class="btn block ghost" data-act="resume" ${ui.connecting ? 'disabled' : ''}>繼續主持上一局（PIN ${esc(saved.pin)}）</button>` : ''}`
          : `<button class="btn block huge lux" data-act="join" ${ui.connecting ? 'disabled' : ''}>${ui.connecting ? '連線中…' : '加入遊戲'}</button>`}
      </div>
      <div class="colophon">DÉMARCHE　◆　外交危機${LOCAL ? '<br>本機測試模式（同一瀏覽器多分頁）' : ''}</div>
    </main>`;
  }

  function hostScreen() {
    const r = G.round; const ph = G.phase;
    const players = G.order.map(id => ({ ...G.players[id], on: G.players[id].connected }));
    let body = '', dk = '';
    if (ph === 'lobby') {
      body = `<div class="pinbox"><img src="img/logo-emblem.svg" alt="" class="pinlogo"><div class="lb">請外交官打開本網址，輸入以下 PIN 碼加入</div><div class="pin">${G.pin}</div><div class="lb">${esc(location.origin + location.pathname)}</div></div>
        <div class="section-t">已加入的外交官 <small>${players.length} 位</small></div>${playersHTML(players)}`;
      dk = dock(`<button class="btn huge" data-act="h_start" ${players.length ? '' : 'disabled'}>${UI['player-play']} 開始遊戲</button>`);
    } else if (ph === 'idle') {
      body = `<div class="waiting"><div class="big">準備下一回合</div>點選下方按鈕抽取外交情境卡，所有外交官會同步看到。</div>
        <div class="section-t">外交官與得分</div>${playersHTML(players)}`;
      dk = dock(`<button class="btn huge wine" data-act="h_draw">抽取外交情境卡</button>`);
    } else if (ph === 'reading' || ph === 'picking') {
      body = sitHTML(r.sit, { hidden: true }) + (r.special ? specHTML(r.special) : '') +
        `<div class="section-t">選牌狀況 <small>已選 ${Object.keys(r.picks).length} / ${players.length}</small></div>` + playersHTML(players, p => r.picks[p.cid]);
      const t = r.special ? G.settings.tSpecial : G.settings.tNormal;
      dk = ph === 'reading'
        ? dock(`<button class="btn huge ${r.special ? 'gold' : ''}" data-act="h_pick">${UI.clock} 開始選牌（${t} 秒）</button>`, '朗讀情境後按下開始，外交官需在時限內選出策略卡')
        : dock(`<div class="center" style="font-weight:900;color:var(--wine);font-size:1.2rem;padding:12px 0">選牌中…時間到將自動同時出牌</div>`);
    } else if (ph === 'reveal') {
      const cards = r.reveal.map((x, i) => cardHTML(x.card, { tap: 'h_sel', i, sel: ui.sel === i }));
      body = sitHTML(r.sit, { compact: true, hidden: true }) + (r.special ? specHTML(r.special) : '') +
        `<div class="section-t">本回合出牌 <small>${cards.length} 張・出牌者匿名・點選卡牌後按確認</small></div>` + (cards.length ? rail('rev', cards) : '<div class="waiting">本回合沒有人出牌</div>');
      dk = cards.length
        ? dock(`<button class="btn huge wine" data-act="h_confirm" ${ui.sel === null ? 'disabled' : ''}>${UI.check} 確認選擇${ui.sel !== null ? `：${esc(STRAT[r.reveal[ui.sel].card].name)}` : ''}</button>`)
        : dock(`<button class="btn huge" data-act="h_confirm">繼續</button>`);
    } else if (ph === 'result') {
      body = sitHTML(r.sit, { compact: true }) + (r.special ? specHTML(r.special) : '') + resultRail(r.reveal.map(x => ({ card: x.card, owner: ownerInfo(x.owner) })), r.chosen, r.special ? 2 : 1);
      dk = dock(`<button class="btn huge" data-act="h_next">${UI['arrow-right']} 下一局</button><button class="btn huge gold" data-act="h_special">${UI.bolt} 發動特殊事件</button>`);
    } else if (ph === 'ended') {
      return finalScreen(finalData(), true);
    }
    return body + dk;
  }
  function resultRail(list, chosen, gain) {
    const order = list.map((x, i) => i); if (chosen !== null && chosen !== undefined) { order.splice(order.indexOf(chosen), 1); order.unshift(chosen); }
    const w = chosen !== null && chosen !== undefined ? list[chosen] : null;
    return `<div class="section-t">評選結果 <small>${w ? `${esc(w.owner.name)} 獲得 +${gain} 分` : '本回合無人得分'}</small></div>` +
      (list.length ? rail('res', order.map(i => cardHTML(list[i].card, { owner: list[i].owner, win: i === chosen, gain, mine: list[i].mine }))) : '');
  }

  function playerScreen() {
    if (!S) return `<div class="waiting"><div class="spin"></div><div class="big">連線中…</div></div>`;
    const r = S.round; const ph = S.phase;
    const hand = S.me ? S.me.hand : [];
    const fresh = (S.me && S.me.fresh) || [];
    const handRail = (pickable) => rail('hand', hand.map(id => cardHTML(id, {
      sel: S.me.pick === id, fresh: fresh.includes(id),
      btn: pickable ? (S.me.pick === id ? `<button class="btn wine" data-act="p_pick" data-v="">${UI.check} 已選擇（點此取消）</button>` : `<button class="btn" data-act="p_pick" data-v="${id}">選這張</button>`) : '',
    })));
    if (ph === 'lobby') {
      return `<div class="waiting"><div class="spin"></div><div class="big">已加入遊戲</div>等待主持人開始…</div><div class="section-t">本局外交官 <small>${S.roster.length} 位</small></div>${playersHTML(S.roster)}`;
    }
    if (ph === 'idle') {
      return `<div class="waiting"><div class="big">等待主持人抽取情境卡</div>可以先瀏覽你的手牌</div><div class="section-t">我的手牌 <small>左右滑動瀏覽 5 張</small></div>${handRail(false)}`;
    }
    if (ph === 'reading' || ph === 'picking') {
      const picked = S.me && S.me.pick ? STRAT[S.me.pick] : null;
      return `<div class="sitbox" data-keep="sitbox">${sitHTML(r.sit)}${r.special ? specHTML(r.special) : ''}<div class="sitfade">↕ 情境內容可上下捲動</div></div>` +
        `<div class="section-t" style="margin-top:10px">我的手牌 <small>左右滑動，點「選這張」</small></div>${handRail(true)}` +
        dock('', ph === 'reading'
          ? `閱讀情境中，可先選好策略卡。${picked ? `目前選擇：<b>${esc(picked.name)}</b>` : ''}`
          : (picked ? `已選擇：<b style="color:var(--wine)">${esc(picked.name)}</b>　時間到自動出牌` : '<b style="color:var(--wine)">尚未選擇！時間到未選者本回合不出牌</b>'));
    }
    if (ph === 'reveal') {
      const cards = r.reveal.map(x => cardHTML(x.card, { mine: x.mine }));
      return sitHTML(r.sit, { compact: true }) + (r.special ? specHTML(r.special) : '') +
        `<div class="section-t">本回合出牌 <small>${cards.length} 張・出牌者匿名</small></div>` + (cards.length ? rail('rev', cards) : '<div class="waiting">本回合沒有人出牌</div>') +
        dock('', '主持人評選中…');
    }
    if (ph === 'result') {
      return sitHTML(r.sit, { compact: true }) + (r.special ? specHTML(r.special) : '') + resultRail(r.reveal, r.chosen, r.gain) +
        `<div class="section-t">我的手牌 <small>已補滿 5 張，新牌在最左邊</small></div>${handRail(false)}`;
    }
    if (ph === 'ended') return finalScreen(S.final, false);
    return '';
  }

  function finalScreen(f, isHost) {
    let rank = 0, last = null;
    const rows = f.ranking.map((p, i) => { if (p.score !== last) { rank = i + 1; last = p.score; } return `<div class="rank ${rank === 1 ? 'first' : ''}"><div class="no">${rank === 1 ? UI.crown : rank}</div>${av(p.animal)}<div class="n">${esc(p.name)}</div><div class="s">${p.score} 分</div></div>`; }).join('');
    const hist = f.history.map(h => {
      const c = SITS[h.sit]; const x = h.special ? SPEC[h.special] : null;
      return `<div class="hist"><div class="hh"><span class="pill">${'第 ' + h.n + ' 回合'}</span>${x ? `<span class="pill gold">特殊事件・${esc(x.name)}</span>` : ''}<span class="pill wine">${c.id}</span></div>
        <details><summary style="font-weight:900;color:var(--wine);font-family:'Noto Serif TC',serif;font-size:1.15rem">${esc(c.name)}</summary>
        <div style="margin-top:6px">${esc(c.bg)}</div><div class="muted" style="margin-top:4px">外交問題：${esc(c.prob)}</div>${x ? `<div style="margin-top:4px;color:#6B4E10"><b>特殊事件：</b>${esc(x.ev)}</div>` : ''}</details>
        <div class="core"><small>核心問題</small><b>${esc(c.core)}</b></div>
        <div class="section-t" style="font-size:1rem">被選擇的外交策略</div>
        ${h.chosen ? cardHTML(h.chosen.card, { owner: h.chosen, win: true, gain: h.gain }) : '<div class="muted">本回合無人得分</div>'}
      </div>`;
    }).join('');
    return `<div class="center"><img src="img/logo-emblem.svg" alt="" class="pinlogo"></div><div class="section-t" style="font-size:1.4rem">${UI.trophy} 得分總結</div><div class="podium">${rows || '<div class="muted">沒有外交官</div>'}</div>
      <div class="section-t" style="font-size:1.3rem;margin-top:28px">本局情境回顧 <small>${f.history.length} 回合</small></div>${hist || '<div class="muted">本局尚未進行任何回合</div>'}
      <div style="margin:24px 0"><button class="btn block ghost" data-act="home">${UI.home} 回到首頁</button></div>`;
  }

  // ---------- overlays ----------
  function settingsHTML() {
    const isHost = ui.role === 'host';
    return `<div class="overlay"><div class="settings"><h2>設定</h2>
      <div class="setrow"><h3>字體大小</h3><div class="seg">${['小', '標準', '大', '特大'].map((t, i) => `<button class="${prefs.fs == i + 1 ? 'on' : ''}" data-act="fs" data-v="${i + 1}">${t}</button>`).join('')}</div></div>
      ${isHost && G ? `
      <div class="setrow"><h3>一般回合選牌時間</h3><div class="stepper"><button data-act="tset" data-k="tNormal" data-d="-5">−</button><span class="v">${G.settings.tNormal} 秒</span><button data-act="tset" data-k="tNormal" data-d="5">＋</button></div></div>
      <div class="setrow"><h3>特殊事件回合選牌時間</h3><div class="stepper"><button data-act="tset" data-k="tSpecial" data-d="-5">−</button><span class="v">${G.settings.tSpecial} 秒</span><button data-act="tset" data-k="tSpecial" data-d="5">＋</button></div></div>
      <div class="setrow"><h3>遊戲資訊</h3>PIN 碼：<b style="font-size:1.3rem;color:var(--wine)">${G.pin}</b><br><span class="muted">網址：${esc(location.origin + location.pathname)}</span></div>
      ${G.phase !== 'ended' ? `<button class="btn block huge wine" data-act="endask">${UI['door-exit']} 結束遊戲並統計分數</button>` : ''}` : ''}
      ${!isHost && S && S.settings ? `<div class="setrow"><h3>本局規則</h3>一般回合選牌 ${S.settings.tNormal} 秒、特殊事件回合 ${S.settings.tSpecial} 秒<br>一般回合得 1 分、特殊事件回合得 2 分</div>` : ''}
    </div></div>`;
  }
  function mapHTML() {
    return `<div class="overlay mapwrap" id="mapwrap"><div class="stage" id="stage">${D.MAP}</div></div>
      <div class="maphint">雙指縮放・拖曳移動</div>
      <div class="mapctl"><button data-act="mz" data-v="1.4" aria-label="放大">${UI.plus}</button><button data-act="mz" data-v="0.714" aria-label="縮小">${UI.minus}</button><button data-act="mz" data-v="0" aria-label="重設">${UI['zoom-reset']}</button></div>`;
  }

  // ---------- map pan/zoom ----------
  const mz = { s: 1, x: 0, y: 0 };
  function mapApply() { const st = document.getElementById('stage'); if (st) st.style.transform = `translate(${mz.x}px,${mz.y}px) scale(${mz.s})`; }
  function mapClamp() {
    const w = document.getElementById('mapwrap'), st = document.getElementById('stage'); if (!w || !st) return;
    const W = w.clientWidth, Hh = w.clientHeight, cw = st.offsetWidth * mz.s, ch = st.offsetHeight * mz.s;
    mz.x = cw <= W ? (W - cw) / 2 : Math.min(0, Math.max(W - cw, mz.x));
    mz.y = ch <= Hh ? (Hh - ch) / 2 : Math.min(0, Math.max(Hh - ch, mz.y));
  }
  function mapZoom(f, cx, cy) {
    const w = document.getElementById('mapwrap'); if (!w) return;
    if (cx === undefined) { cx = w.clientWidth / 2; cy = w.clientHeight / 2; }
    const ns = Math.min(8, Math.max(1, mz.s * f)); const k = ns / mz.s;
    mz.x = cx - (cx - mz.x) * k; mz.y = cy - (cy - mz.y) * k; mz.s = ns; mapClamp(); mapApply();
  }
  function mapInit() {
    const w = document.getElementById('mapwrap'); if (!w) return;
    const st = document.getElementById('stage');
    // 直式手機：預設讓地圖高度填滿約 70% 畫面
    st.style.width = w.clientWidth + 'px';
    if (!mz.init) { mz.s = 1; mz.x = 0; mz.y = 0; mz.init = true; if (w.clientHeight > w.clientWidth) { mz.s = Math.min(4, w.clientHeight / st.offsetHeight); mz.x = w.clientWidth / 2 - st.offsetWidth * mz.s * 0.44; } }
    mapClamp(); mapApply();
    const pts = new Map(); let last = null;
    w.addEventListener('pointerdown', e => { w.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = null; });
    w.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const r = w.getBoundingClientRect();
      if (pts.size === 1) { mz.x += e.clientX - prev.x; mz.y += e.clientY - prev.y; mapClamp(); mapApply(); }
      else if (pts.size === 2) {
        const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); const cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
        if (last) { mz.x += cx - last.cx; mz.y += cy - last.cy; mapZoom(d / last.d, cx, cy); }
        last = { d, cx, cy };
      }
    });
    const up = e => { pts.delete(e.pointerId); last = null; };
    w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
    w.addEventListener('wheel', e => { e.preventDefault(); const r = w.getBoundingClientRect(); mapZoom(e.deltaY < 0 ? 1.15 : 0.87, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    w.addEventListener('dblclick', e => { const r = w.getBoundingClientRect(); mapZoom(1.8, e.clientX - r.left, e.clientY - r.top); });
  }

  // ===================================================================
  //  RENDER
  // ===================================================================
  function render() {
    // remember rail scroll positions
    document.querySelectorAll('[data-rail]').forEach(el => ui.rail[el.dataset.rail] = el.scrollLeft);
    const sb = document.querySelector('[data-keep=sitbox]'); if (sb) ui.sbTop = sb.scrollTop; else ui.sbTop = 0;
    const y = window.scrollY;
    let html;
    if (ui.screen === 'landing') html = landing();
    else if (ui.role === 'host' && G) html = headerHTML() + `<main>${hostScreen()}</main>`;
    else html = headerHTML() + `<main>${playerScreen()}</main>`;
    if (ui.screen !== 'landing') {
      if (ui.mapOpen) html += mapHTML();
      else if (ui.setOpen) html += settingsHTML();
    }
    $app.innerHTML = html;
    // header height var
    const hdr = document.querySelector('.hdr'); if (hdr) document.documentElement.style.setProperty('--hdr', hdr.offsetHeight + 'px');
    document.querySelectorAll('[data-rail]').forEach(el => {
      const k = el.dataset.rail; if (ui.rail[k]) el.scrollLeft = ui.rail[k];
      const dots = document.querySelector(`[data-dots="${k}"]`);
      const upd = () => { if (!dots) return; const ch = el.children; let best = 0, bd = 1e9; const mid = el.scrollLeft + el.clientWidth / 2; for (let i = 0; i < ch.length; i++) { const c = ch[i]; const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } } [...dots.children].forEach((d, i) => d.classList.toggle('on', i === best)); };
      el.addEventListener('scroll', upd, { passive: true }); upd();
    });
    window.scrollTo(0, y);
    const sb2 = document.querySelector('[data-keep=sitbox]'); if (sb2 && ui.sbTop) sb2.scrollTop = ui.sbTop;
    if (ui.mapOpen) mapInit();
    tick();
  }
  function tick() {
    const el = document.getElementById('timer'); if (!el) return;
    let dl = null;
    if (ui.role === 'host' && G && G.phase === 'picking') dl = G.round.deadline;
    else if (ui.role !== 'host' && S && S.phase === 'picking') dl = localDeadline;
    if (!dl) { el.textContent = ''; el.className = 'timer'; return; }
    const s = Math.max(0, Math.ceil((dl - Date.now()) / 1000));
    el.textContent = '⏱ ' + s; el.className = 'timer' + (s <= 3 ? ' urgent' : '');
  }
  setInterval(tick, 200);

  // ===================================================================
  //  EVENTS
  // ===================================================================
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, v = b.dataset.v;
    const readForm = () => { const n = document.getElementById('nm'); if (n) profile.name = n.value.trim(); ls.set('dm_profile', profile); };
    switch (a) {
      case 'role': readForm(); ui.role = v; profile.role = v; ls.set('dm_profile', profile); ui.err = ''; render(); break;
      case 'animal': readForm(); profile.animal = v; ls.set('dm_profile', profile); render(); break;
      case 'create': case 'resume': {
        readForm(); if (!profile.name) { ui.err = '請輸入你的名字'; return render(); }
        ui.role = 'host';
        if (a === 'resume') { const sv = ls.get('dm_host_game', null); sv.host = { name: profile.name, animal: profile.animal }; startHosting(sv); }
        else startHosting(null);
        break;
      }
      case 'join': {
        readForm(); const pin = (document.getElementById('pin').value || '').replace(/\D/g, '');
        if (!profile.name) { ui.err = '請輸入你的名字'; return render(); }
        if (pin.length !== 4) { ui.err = '請輸入 4 位數 PIN 碼'; return render(); }
        const old = ls.get('dm_client', null);
        me = { cid: old && old.pin === pin ? old.cid : rid(), pin, name: profile.name, animal: profile.animal };
        joinGame(pin); break;
      }
      case 'settings': ui.setOpen = !ui.setOpen; ui.mapOpen = false; render(); break;
      case 'map': ui.mapOpen = !ui.mapOpen; ui.setOpen = false; mz.init = false; render(); break;
      case 'mz': if (+v === 0) { mz.init = false; mapInit(); } else mapZoom(+v); break;
      case 'fs': prefs.fs = +v; ls.set('dm_prefs', prefs); document.documentElement.dataset.fs = prefs.fs; render(); break;
      case 'tset': { const k = b.dataset.k; G.settings[k] = Math.max(5, Math.min(180, G.settings[k] + (+b.dataset.d))); hostSync(); break; }
      case 'endask':
        modal(`<h3>確定要結束遊戲嗎？</h3><p>結束後會統計所有人的分數並顯示本局回顧，<b>無法再繼續這一局</b>。</p><div class="acts"><button class="btn ghost" data-close>取消</button><button class="btn wine" data-endok>確定結束</button></div>`, m => {
          m.querySelector('[data-close]').onclick = () => m.remove();
          m.querySelector('[data-endok]').onclick = () => { m.remove(); H.end(); };
        }); break;
      case 'sitToggle': ui.sitOpen = !ui.sitOpen; render(); break;
      case 'hiddenToggle': ui.showHidden = !ui.showHidden; render(); break;
      case 'h_start': H.start(); break;
      case 'h_draw': H.draw(); break;
      case 'h_pick': H.startPick(); break;
      case 'h_sel': ui.sel = +b.dataset.i; render(); break;
      case 'h_confirm': H.confirm(); break;
      case 'h_next': H.next(); break;
      case 'h_special':
        modal(`<h3>${UI.bolt} 發動特殊事件</h3><p class="muted" style="margin-top:0">針對同一張情境卡進行特殊回合，被選中者得 2 分。</p><div class="speclist">${D.SPECIALS.map(x => `<button class="specopt" data-x="${x.id}" ${G.usedSpecials.includes(x.id) ? 'disabled' : ''}><b>${esc(x.name)}${G.usedSpecials.includes(x.id) ? '（已使用）' : ''}</b><span>${esc(x.ev)}</span></button>`).join('')}</div><div class="acts"><button class="btn ghost" data-close>取消</button></div>`, m => {
          m.querySelector('[data-close]').onclick = () => m.remove();
          m.querySelectorAll('[data-x]').forEach(btn => btn.onclick = () => { m.remove(); H.special(btn.dataset.x); });
        }); break;
      case 'p_pick': if (S && (S.phase === 'reading' || S.phase === 'picking')) { S.me.pick = v || null; sendPick(v || null); render(); } break;
      case 'home':
        try { NET && NET.close(); } catch (er) { } NET = null;
        if (ui.role === 'host') ls.del('dm_host_game'); else ls.del('dm_client');
        G = null; S = null; ui.screen = 'landing'; ui.setOpen = ui.mapOpen = false; render(); break;
    }
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'nm') { profile.name = e.target.value.trim(); ls.set('dm_profile', profile); }
    if (e.target.id === 'pin') ui.pin = e.target.value.replace(/\D/g, '').slice(0, 4);
  });
  window.addEventListener('resize', () => { if (ui.mapOpen) { mz.init = false; render(); } else { const hdr = document.querySelector('.hdr'); if (hdr) document.documentElement.style.setProperty('--hdr', hdr.offsetHeight + 'px'); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wakeLock = null; if (ui.screen === 'game') keepAwake(); if (ui.role === 'player' && me && ui.screen === 'game' && (!S || S.phase !== 'ended') && Date.now() - lastMsgAt > 5000) { ui.lost = true; render(); joinGame(me.pin, true); } } });

  // ---------- boot ----------
  const savedClient = ls.get('dm_client', null);
  if (profile.role === 'player' && savedClient && savedClient.pin && savedClient.cid && new URLSearchParams(location.search).get('pin') !== 'new') {
    // 重新整理後自動回到原本的遊戲
    me = savedClient; ui.screen = 'game'; ui.role = 'player'; render();
    joinGame(savedClient.pin, false).then(() => { if (ui.err) { ui.screen = 'landing'; render(); } });
  } else render();
  window.__dm = { get G() { return G; }, get S() { return S; }, ui };
})();
