/* Этап 3: «Вместе с друзьями».
   Друзья видят только имя и проценты: прогресс к цели, серию, дни в норме, прогресс в челленджах.
   Вес, еда и остальные записи остаются личными. */

const CH_TEMPLATES = [
  {k: 'norm',  emoji: '🎯', t: 'В норме калорий',      d: 'съедено 70–105% дневной нормы', target: 0},
  {k: 'steps', emoji: '🚶', t: '10 000 шагов',          d: 'по записанным шагам',            target: 10000},
  {k: 'water', emoji: '💧', t: '2 литра воды',          d: 'по отметкам воды',               target: 2000},
  {k: 'log',   emoji: '📝', t: 'Записывать еду',        d: 'хотя бы одна запись за день',    target: 0}
];
const REACTS = {like: '👍', fire: '🔥', clap: '👏'};

const Social = (() => {
  const st = {loaded: false, loading: false, me: null, friends: [], reactions: [], sentToday: new Set(), challenges: [], err: ''};
  let lastStats = '', lastName = '';
  const uid = () => Sync.session?.user?.id;
  const cacheKey = () => 'tracker.social.' + uid();
  const saveCache = () => { try { localStorage.setItem(cacheKey(), JSON.stringify({me: st.me, friends: st.friends, reactions: st.reactions, challenges: st.challenges})); } catch(e){} };
  const loadCache = () => { try { Object.assign(st, JSON.parse(localStorage.getItem(cacheKey())) || {}); } catch(e){} };

  // ---------- что видят друзья ----------
  function myStats(){
    if (!S.profile) return null;
    const c = calc(), log = weightLog();
    const start = log.length ? log[0].w : S.profile.weight;
    const span = S.profile.goal - start;
    let pct = null;
    if (Math.abs(span) >= 0.3) pct = Math.max(0, Math.min(100, Math.round((c.w - start) / span * 100)));
    let norm7 = 0, logged7 = 0;
    for (let i = 1; i <= 7; i++){ const d = addDays(todayISO(), -i); if (inNorm(d, c)) norm7++; if (S.days[d]?.foods?.length) logged7++; }
    const lastLog = Object.keys(S.days).filter(d => S.days[d].foods?.length).sort().pop() || null;
    return {pct, dir: c.dir, streak: streak(c), norm7, logged7, lastLog, today: !!S.days[todayISO()]?.foods?.length};
  }
  async function pushStats(){
    const data = myStats(); if (!data) return;
    const key = JSON.stringify(data); if (key === lastStats) return;
    const {error} = await sb.from('friend_stats').upsert({user_id: uid(), data, updated_at: new Date().toISOString()}, {onConflict: 'user_id'});
    if (!error) lastStats = key;
  }
  async function ensureProfile(){
    const name = userName(), avatar = S.profile?.avatarSmall || null, key = name + '|' + (avatar || '').length + (avatar || '').slice(-24);
    if (st.me && st.me.user_id === uid() && key === lastName) return;
    const {error} = await sb.from('public_profiles').upsert({user_id: uid(), name, avatar, updated_at: new Date().toISOString()}, {onConflict: 'user_id'});
    if (error) throw error;
    const {data} = await sb.from('public_profiles').select('user_id,name,invite_code').eq('user_id', uid()).maybeSingle();
    st.me = data; lastName = key;
  }

  // ---------- загрузка ----------
  async function load(){
    if (!uid() || st.loading) return;
    st.loading = true; st.err = '';
    try {
      await ensureProfile();
      const me = uid(), since = addDays(todayISO(), -14);
      const [fr, rx, mem] = await Promise.all([
        sb.from('friends').select('friend_id,created_at').eq('user_id', me),
        sb.from('reactions').select('id,from_user,to_user,kind,day,seen,created_at').or(`to_user.eq.${me},from_user.eq.${me}`).gte('day', since).order('created_at', {ascending: false}).limit(100),
        sb.from('challenge_members').select('challenge_id').eq('user_id', me)
      ]);
      if (fr.error) throw fr.error;
      const ids = (fr.data || []).map(f => f.friend_id);
      const cids = (mem.data || []).map(m => m.challenge_id);
      const [pp, fs, ch, cm] = await Promise.all([
        ids.length ? sb.from('public_profiles').select('user_id,name,avatar').in('user_id', ids) : {data: []},
        ids.length ? sb.from('friend_stats').select('user_id,data,updated_at').in('user_id', ids) : {data: []},
        cids.length ? sb.from('challenges').select('*').in('id', cids) : {data: []},
        cids.length ? sb.from('challenge_members').select('challenge_id,user_id,done_dates,completed_at').in('challenge_id', cids) : {data: []}
      ]);
      const names = Object.fromEntries((pp.data || []).map(p => [p.user_id, p.name]));
      const avatars = Object.fromEntries((pp.data || []).map(p => [p.user_id, p.avatar]));
      const stats = Object.fromEntries((fs.data || []).map(s => [s.user_id, {...s.data, updated_at: s.updated_at}]));
      st.friends = ids.map(id => ({id, name: names[id] || 'Друг', avatar: avatars[id] || null, stats: stats[id] || null}))
        .sort((a, b) => (b.stats?.streak || 0) - (a.stats?.streak || 0));
      st.reactions = rx.data || [];
      st.sentToday = new Set(st.reactions.filter(r => r.from_user === me && r.day === todayISO()).map(r => r.to_user + ':' + r.kind));
      const nameOf = u => u === me ? 'Вы' : (names[u] || 'Участник');
      st.challenges = (ch.data || []).map(c => ({...c, members: (cm.data || []).filter(m => m.challenge_id === c.id).map(m => ({...m, name: nameOf(m.user_id)}))}))
        .sort((a, b) => b.start_date.localeCompare(a.start_date));
      st.loaded = true; saveCache();
    } catch(e){ st.err = translate(e.message || String(e)); if (!st.loaded) loadCache(); }
    finally { st.loading = false; }
  }

  // ---------- челленджи: свой прогресс ----------
  const endOf = c => addDays(c.start_date, c.days - 1);
  function doneFor(c, d){
    const D = S.days[d]; if (!D) return false;
    if (c.kind === 'norm') return inNorm(d, calc());
    if (c.kind === 'steps') return (D.steps || 0) >= c.target;
    if (c.kind === 'water') return (D.water || 0) >= c.target;
    if (c.kind === 'log') return (D.foods || []).length > 0;
    return false;
  }
  async function updateProgress(){
    const me = uid(), today = todayISO();
    for (const c of st.challenges){
      if (c.start_date > today) continue;
      const m = c.members.find(x => x.user_id === me); if (!m || m.completed_at) continue;
      const last = endOf(c) < today ? endOf(c) : today, dates = [];
      for (let d = c.start_date; d <= last; d = addDays(d, 1)) if (doneFor(c, d)) dates.push(d);
      const complete = dates.length >= c.need;
      if (JSON.stringify(dates) === JSON.stringify(m.done_dates) && !complete) continue;
      const patch = {done_dates: dates}; if (complete) patch.completed_at = new Date().toISOString();
      const {error} = await sb.from('challenge_members').update(patch).eq('challenge_id', c.id).eq('user_id', me);
      if (error) continue;
      Object.assign(m, patch);
      if (complete) sb.functions.invoke('notify', {body: {type: 'challenge_done', challenge_id: c.id}}).catch(() => {});
    }
    saveCache();
  }

  // ---------- приглашения ----------
  async function accept(code){
    const {data, error} = await sb.rpc('accept_invite', {code: String(code).trim()});
    if (error) throw new Error(/not found/.test(error.message) ? 'Код не найден. Проверьте его ещё раз.' : /own invite/.test(error.message) ? 'Это ваш собственный код 🙂' : translate(error.message));
    await load(); return data || 'друг';
  }
  async function tryPendingInvite(){
    const code = localStorage.getItem('tracker.pendingInvite'); if (!code || !uid()) return;
    localStorage.removeItem('tracker.pendingInvite');
    try { const nm = await accept(code); alert(`Готово! Вы теперь друзья с ${nm}.`); if (S.profile){ tab = 'friends'; render(); } }
    catch(e){ alert(e.message); }
  }

  async function react(to, kind){
    const {error} = await sb.from('reactions').insert({to_user: to, kind});
    if (error && !/duplicate/.test(error.message)) throw error;
    st.sentToday.add(to + ':' + kind);
    sb.functions.invoke('notify', {body: {type: 'reaction', to, kind}}).catch(() => {});
  }
  async function markSeen(){
    const ids = st.reactions.filter(r => r.to_user === uid() && !r.seen).map(r => r.id);
    if (!ids.length) return;
    await sb.from('reactions').update({seen: true}).in('id', ids);
    st.reactions.forEach(r => { if (ids.includes(r.id)) r.seen = true; });
    updateBadge();
  }
  async function createChallenge(tpl, days, need, members){
    const title = `${tpl.t} · ${need === days ? days + ' ' + plural(days) : need + ' из ' + days + ' дней'}`;
    const {data: cid, error} = await sb.rpc('create_challenge', {p_kind: tpl.k, p_target: tpl.target, p_days: days, p_need: need, p_start: todayISO(), p_title: title, p_members: members});
    if (error) throw error;
    if (members.length) sb.functions.invoke('notify', {body: {type: 'challenge_invite', challenge_id: cid}}).catch(() => {});
    await load(); await updateProgress();
  }
  async function leave(cid){ await sb.from('challenge_members').delete().eq('challenge_id', cid).eq('user_id', uid()); await load(); }
  async function removeFriend(fid){ await sb.rpc('remove_friend', {other: fid}); await load(); }

  function unseen(){ return st.reactions.filter(r => r.to_user === uid() && !r.seen).length; }
  function updateBadge(){
    const b = document.querySelector('.tabbar [data-tab="friends"]'); if (!b) return;
    b.classList.toggle('dot', !!uid() && unseen() > 0);
  }

  // вызывается после каждой синхронизации
  async function afterSync(){
    if (!uid()) return;
    try {
      if (!st.loaded && !st.loading) await load();
      await pushStats(); await ensureProfile(); await updateProgress(); await tryPendingInvite();
      updateBadge();
    } catch(e){}
  }
  return {st, load, accept, react, markSeen, createChallenge, leave, removeFriend, afterSync, myStats, unseen, updateBadge, endOf,
          inviteUrl: () => st.me ? APP_URL + '?invite=' + st.me.invite_code : APP_URL, reset(){ Object.assign(st, {loaded: false, me: null, friends: [], reactions: [], challenges: []}); lastStats = ''; lastName = ''; }};
})();

function plural(n, forms = ['день', 'дня', 'дней']){ return n % 10 === 1 && n % 100 !== 11 ? forms[0] : [2,3,4].includes(n % 10) && ![12,13,14].includes(n % 100) ? forms[1] : forms[2]; }
function ago(d){
  if (!d) return 'пока без записей';
  const n = diffDays(d, todayISO());
  return n <= 0 ? 'записи сегодня' : n === 1 ? 'записи вчера' : `записи ${n} ${plural(n)} назад`;
}
function statLine(s){
  if (!s) return 'ещё не открывал(а) приложение после добавления';
  const parts = [];
  if (s.streak) parts.push(`🔥 ${s.streak} ${plural(s.streak)}`);
  parts.push(`в норме ${s.norm7}/7`);
  if (s.pct != null) parts.push(`${s.pct}% пути`); else if (s.dir === 0) parts.push('держит вес');
  return parts.join(' · ');
}

/* ---------- вкладка «Друзья» ---------- */
function viewFriends(){
  const st = Social.st, nm = userName();
  if (typeof sb === 'undefined' || !sb || !Sync.session) return `
    <h1>Друзья</h1>
    <div class="card"><div class="row"><div class="ico">👥</div><div class="grow"><div class="t">Худеть вместе веселее</div>
    <div class="m">Друзья, челленджи и поддержка доступны с аккаунтом. Друзья видят только проценты и серии — не ваш вес и не еду.</div></div></div>
    <button class="btn" id="fLogin" style="margin-top:12px">Создать аккаунт или войти</button></div>`;
  if (!st.loaded){ Social.load().then(() => { if (tab === 'friends') render(); }); return `<h1>Друзья</h1><div class="card"><div class="status"><div class="spin"></div>Загружаю…</div></div>`; }
  const me = Social.myStats(), today = todayISO();
  const got = st.reactions.filter(r => r.to_user === Sync.session.user.id);
  const byFriend = Object.fromEntries(st.friends.map(f => [f.id, f.name]));
  const active = st.challenges.filter(c => Social.endOf(c) >= today), done = st.challenges.filter(c => Social.endOf(c) < today).slice(0, 5);
  const chCard = c => {
    const end = Social.endOf(c), tpl = CH_TEMPLATES.find(t => t.k === c.kind) || {emoji: '🏁'};
    const mem = c.members.slice().sort((a, b) => b.done_dates.length - a.done_dates.length);
    return `<div class="card">
      <div class="row"><div class="ico">${tpl.emoji}</div><div class="grow"><div class="t">${esc(c.title)}</div>
      <div class="m" style="font-size:13px">${end >= today ? `до ${fmtDate(end)} · осталось ${diffDays(today, end) + 1} ${plural(diffDays(today, end) + 1)}` : `завершён ${fmtDate(end)}`}</div></div></div>
      ${mem.map(m => `<div style="margin:10px 0 0">
        <div class="kv" style="padding:0"><span style="color:var(--text)">${esc(m.name)}${m.completed_at || m.done_dates.length >= c.need ? ' ✅' : ''}</span><span>${m.done_dates.length} из ${c.need}</span></div>
        <div class="bar"><i style="width:${Math.min(100, m.done_dates.length / c.need * 100)}%"></i></div></div>`).join('')}
      ${end >= today ? `<button class="add" data-leave="${c.id}" style="color:var(--muted);font-weight:400;margin-top:6px">Покинуть</button>` : ''}
    </div>`;
  };
  return `
  <h1>Друзья</h1>
  ${st.err ? `<div class="note">Нет связи — показываю последние данные. ${esc(st.err)}</div>` : ''}
  <div class="card" style="background:var(--green-soft);border-color:#dcecc9"><div class="row">
    ${avatarHtml(nm, S.profile?.avatar, 48)}
    <div class="grow"><div class="t">${nm ? esc(nm) : 'Вы'}</div><div class="m" style="font-size:14px">${me ? statLine(me) : ''}</div></div></div>
    ${got.length ? `<div class="m" style="margin-top:10px;font-size:14px">${got.slice(0, 6).map(r => `${REACTS[r.kind]} ${esc(byFriend[r.from_user] || 'друг')}`).join(' · ')}</div>` : ''}
  </div>

  <div class="row" style="justify-content:space-between;margin-top:22px"><h2 style="margin:0">Друзья${st.friends.length ? ' · ' + st.friends.length : ''}</h2>
    <button class="btn sm" id="fInvite">+ Пригласить</button></div>
  ${st.friends.length ? st.friends.map(f => {
    const s = f.stats;
    return `<div class="card"><div class="row">
      ${avatarHtml(f.name, f.avatar && /^data:image\/jpeg;base64,/.test(f.avatar) ? f.avatar : null, 44)}
      <div class="grow"><div class="t">${esc(f.name)}</div><div class="m" style="font-size:13px">${statLine(s)}</div>
      <div class="m" style="font-size:12px">${s ? ago(s.lastLog) : ''}</div></div>
      <button class="x" data-unfriend="${f.id}" aria-label="Удалить из друзей" style="border:0;background:none;color:var(--muted);font-size:18px;cursor:pointer">⋯</button></div>
      <div class="btns" style="margin-top:10px">${Object.entries(REACTS).map(([k, e]) => {
        const sent = Social.st.sentToday.has(f.id + ':' + k);
        return `<button class="btn ${sent ? 'ghost' : 'sec'} sm" data-react="${f.id}:${k}" ${sent ? 'disabled' : ''} style="min-width:56px">${e}${sent ? ' ✓' : ''}</button>`;
      }).join('')}</div></div>`;
  }).join('') : `<div class="card"><div class="m">Пока никого. Пригласите друзей — увидите серии и прогресс друг друга, сможете устраивать челленджи и подбадривать реакциями. Вес и еда остаются личными.</div></div>`}
  <div class="card soft"><div class="t" style="font-size:15px">Добавить по коду</div>
    <div class="row" style="margin-top:8px"><input id="fCode" placeholder="Например, 7F3A9C21" autocapitalize="characters" maxlength="12"><button class="btn sm" id="fAdd">Добавить</button></div>
    ${st.me ? `<div class="m" style="font-size:13px;margin-top:8px">Ваш код: <b style="letter-spacing:1px">${esc(st.me.invite_code)}</b></div>` : ''}</div>

  <div class="row" style="justify-content:space-between;margin-top:22px"><h2 style="margin:0">Челленджи</h2>
    <button class="btn sm" id="fNewCh" ${st.friends.length ? '' : 'disabled style="opacity:.5"'}>+ Новый</button></div>
  ${active.length ? active.map(chCard).join('') : `<div class="card"><div class="m">${st.friends.length ? 'Бросьте вызов друзьям: 7 дней в норме калорий, 10 000 шагов или 2 литра воды.' : 'Добавьте друга, чтобы начать челлендж.'}</div></div>`}
  ${done.length ? `<h2>Завершённые</h2>${done.map(chCard).join('')}` : ''}`;
}

function bindFriends(){
  const $ = id => document.getElementById(id);
  if ($('fLogin')) return $('fLogin').onclick = () => openLogin('up');
  Social.markSeen().catch(() => {});
  document.querySelectorAll('[data-react]').forEach(b => b.onclick = async () => {
    const [to, kind] = b.dataset.react.split(':');
    b.disabled = true;
    try { await Social.react(to, kind); render(); } catch(e){ b.disabled = false; alert('Не получилось: ' + translate(e.message)); }
  });
  document.querySelectorAll('[data-unfriend]').forEach(b => b.onclick = async () => {
    const f = Social.st.friends.find(x => x.id === b.dataset.unfriend);
    if (confirm(`Удалить ${f ? f.name : 'друга'} из друзей? Вы перестанете видеть прогресс друг друга.`)){ await Social.removeFriend(b.dataset.unfriend); render(); }
  });
  document.querySelectorAll('[data-leave]').forEach(b => b.onclick = async () => {
    if (confirm('Покинуть челлендж?')){ await Social.leave(b.dataset.leave); render(); }
  });
  if ($('fAdd')) $('fAdd').onclick = async () => {
    const code = $('fCode').value.trim(); if (!code) return $('fCode').focus();
    $('fAdd').disabled = true;
    try { const nm = await Social.accept(code); alert(`Готово! Вы теперь друзья с ${nm}.`); render(); }
    catch(e){ alert(e.message); $('fAdd').disabled = false; }
  };
  if ($('fInvite')) $('fInvite').onclick = async () => {
    const url = Social.inviteUrl(), code = Social.st.me?.invite_code || '', nm = userName();
    const text = `${nm ? nm + ' зовёт' : 'Зову'} тебя в «Мой план» — будем вместе следить за питанием и поддерживать друг друга. Открой ссылку или введи код ${code} во вкладке «Друзья».`;
    try { if (navigator.share) return await navigator.share({title: 'Мой план', text, url}); } catch(e){ if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text + ' ' + url); alert('Приглашение скопировано — отправьте его другу.'); } catch(e){ prompt('Скопируйте приглашение:', text + ' ' + url); }
  };
  if ($('fNewCh')) $('fNewCh').onclick = openNewChallenge;
}

function openNewChallenge(){
  const M = document.getElementById('modal'), st = Social.st;
  const sel = {tpl: CH_TEMPLATES[0], days: 7, all: true, members: new Set(st.friends.map(f => f.id))};
  M.onclose = null;
  const draw = () => {
    const need = sel.all ? sel.days : sel.days - 2;
    M.innerHTML = `
      <h2 style="margin-top:0">Новый челлендж</h2>
      <div class="lvls">${CH_TEMPLATES.map(t => `<button class="lvl ${t.k === sel.tpl.k ? 'on' : ''}" data-tpl="${t.k}"><div class="ico" style="width:40px;height:40px;font-size:20px">${t.emoji}</div>
        <div class="grow"><div class="t">${t.t}</div><div class="m" style="font-size:13px">${t.d}</div></div></button>`).join('')}</div>
      <div class="field"><span>Длительность</span><div class="seg" id="chDays"><button data-v="7" class="${sel.days === 7 ? 'on' : ''}">7 дней</button><button data-v="14" class="${sel.days === 14 ? 'on' : ''}">14 дней</button></div></div>
      <div class="field"><span>Сколько дней нужно</span><div class="seg" id="chAll"><button data-v="1" class="${sel.all ? 'on' : ''}">Все ${sel.days}</button><button data-v="0" class="${sel.all ? '' : 'on'}">${sel.days - 2} из ${sel.days}</button></div></div>
      <div class="field"><span>Кого позвать</span>${st.friends.map(f => `<label class="row" style="gap:10px;padding:6px 0"><input type="checkbox" data-mem="${f.id}" ${sel.members.has(f.id) ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--green)"> ${esc(f.name)}</label>`).join('')}</div>
      <div class="note g">«${sel.tpl.t} · ${need === sel.days ? sel.days + ' ' + plural(sel.days) : need + ' из ' + sel.days + ' дней'}» — старт сегодня. Друзья получат уведомление.</div>
      <div class="grid2" style="margin-top:12px"><button class="btn ghost" id="chCancel">Отмена</button><button class="btn" id="chGo">Начать</button></div>`;
    M.querySelectorAll('[data-tpl]').forEach(b => b.onclick = () => { sel.tpl = CH_TEMPLATES.find(t => t.k === b.dataset.tpl); draw(); });
    M.querySelectorAll('#chDays button').forEach(b => b.onclick = () => { sel.days = +b.dataset.v; draw(); });
    M.querySelectorAll('#chAll button').forEach(b => b.onclick = () => { sel.all = b.dataset.v === '1'; draw(); });
    M.querySelectorAll('[data-mem]').forEach(i => i.onchange = () => { i.checked ? sel.members.add(i.dataset.mem) : sel.members.delete(i.dataset.mem); });
    chCancel.onclick = () => M.close();
    chGo.onclick = async () => {
      if (!sel.members.size) return alert('Выберите хотя бы одного друга');
      chGo.disabled = true; chGo.textContent = 'Создаю…';
      try { await Social.createChallenge(sel.tpl, sel.days, need, [...sel.members]); M.close(); render(); }
      catch(e){ chGo.disabled = false; chGo.textContent = 'Начать'; alert('Не получилось: ' + translate(e.message)); }
    };
  };
  draw(); M.showModal();
}

// ссылка-приглашение: ?invite=КОД → запоминаем и принимаем после входа
(() => {
  const p = new URLSearchParams(location.search), code = p.get('invite');
  if (code && /^[A-Za-z0-9]{4,12}$/.test(code)){
    localStorage.setItem('tracker.pendingInvite', code.toUpperCase());
    history.replaceState(null, '', location.pathname);
  }
})();

// первая синхронизация могла завершиться раньше, чем загрузился этот файл, — догоняем
addEventListener('load', () => { if (Sync.session) Social.afterSync().catch(() => {}); });
