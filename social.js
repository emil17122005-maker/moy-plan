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
  const st = {loaded: false, loading: false, me: null, friends: [], reactions: [], sentToday: new Set(), challenges: [], joints: [], unread: {}, err: ''};
  let lastStats = '', lastName = '', lastTraining = '';
  const uid = () => Sync.session?.user?.id;
  const cacheKey = () => 'tracker.social.' + uid();
  const saveCache = () => { try { localStorage.setItem(cacheKey(), JSON.stringify({me: st.me, friends: st.friends, reactions: st.reactions, challenges: st.challenges, joints: st.joints})); } catch(e){} };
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
  // план тренировок для друзей: дни −6…+14, названия и упражнения (без анкеты и медицинских данных)
  function myTraining(){
    const t = typeof TR === 'function' && TR();
    if (!t) return {none: true};
    if (t.shareFriends === false) return {off: true};
    const days = [];
    for (let i = -6; i <= 14; i++){
      const d = addDays(todayISO(), i), s = sessionFor(d); if (!s) continue;
      const w = S.days[d]?.workout;
      days.push({d, k: s.key, t: s.title, p: s.place, j: s.joint ? 1 : 0, ex: s.ex.map(x => [x.id, x.sets, x.reps]), done: w?.done ? 1 : 0, sd: w?.setsDone || 0});
    }
    return {goals: typeof goalsLine === 'function' ? goalsLine(trNorm(t)) : '', len: t.len, days};
  }
  // история тренировок: выполненные подходы за 60 дней, только изменившиеся дни
  const fwKey = () => 'tracker.fw.' + uid();
  function workoutCard(d){
    const w = S.days[d]?.workout; if (!w || !w.sets) return null;
    const ex = Object.entries(w.sets).map(([id, sets]) => [id, sets.filter(x => x.done).map(x => [+x.kg || 0, +x.r || 0])]).filter(([, v]) => v.length);
    if (!ex.length) return null;
    return {t: w.title || 'Тренировка', p: w.place || 'gym', j: w.key === 'joint' ? 1 : 0, done: w.done ? 1 : 0, min: w.min || 0, kcal: w.kcal || 0, ex};
  }
  async function pushWorkouts(){
    const t = typeof TR === 'function' && TR();
    let sent = {}; try { sent = JSON.parse(localStorage.getItem(fwKey())) || {}; } catch(e){}
    if (!t || t.shareFriends === false){
      if (Object.keys(sent).length){ const {error} = await sb.from('friend_workouts').delete().eq('user_id', uid()); if (!error) localStorage.removeItem(fwKey()); }
      return;
    }
    const rows = [];
    for (let i = 0; i <= 60; i++){
      const d = addDays(todayISO(), -i), data = workoutCard(d); if (!data) continue;
      const h = JSON.stringify(data); if (sent[d] === h) continue;
      rows.push({user_id: uid(), day: d, data, updated_at: new Date().toISOString()}); sent[d] = h;
    }
    if (!rows.length) return;
    const {error} = await sb.from('friend_workouts').upsert(rows, {onConflict: 'user_id,day'});
    if (!error) localStorage.setItem(fwKey(), JSON.stringify(sent));
  }
  async function friendWorkouts(fid, before){
    let q = sb.from('friend_workouts').select('day,data').eq('user_id', fid).order('day', {ascending: false}).limit(10);
    if (before) q = q.lt('day', before);
    const {data, error} = await q; if (error) throw error; return data || [];
  }

  async function pushTraining(){
    const data = myTraining(), key = JSON.stringify(data); if (key === lastTraining) return;
    const {error} = await sb.from('friend_training').upsert({user_id: uid(), data, updated_at: new Date().toISOString()}, {onConflict: 'user_id'});
    if (!error) lastTraining = key;
  }

  // ---------- совместные тренировки ----------
  async function loadJoints(){
    const me = uid(), since = addDays(todayISO(), -14);
    const {data: mine, error} = await sb.from('joint_members').select('joint_id').eq('user_id', me);
    if (error) throw error;
    const jids = (mine || []).map(m => m.joint_id);
    if (!jids.length){ st.joints = []; return; }
    const [jw, jm] = await Promise.all([
      sb.from('joint_workouts').select('*').in('id', jids).gte('day', since),
      sb.from('joint_members').select('joint_id,user_id,status,progress,updated_at').in('joint_id', jids)
    ]);
    const names = Object.fromEntries(st.friends.map(f => [f.id, f.name]));
    const nameOf = u => u === me ? 'Вы' : (names[u] || 'Участник');
    st.joints = (jw.data || []).map(j => ({...j, members: (jm.data || []).filter(m => m.joint_id === j.id).map(m => ({...m, name: nameOf(m.user_id)}))}))
      .sort((a, b) => a.day.localeCompare(b.day));
  }
  async function refreshJoint(jid){
    const {data} = await sb.from('joint_members').select('joint_id,user_id,status,progress,updated_at').eq('joint_id', jid);
    const j = st.joints.find(x => x.id === jid); if (!j || !data) return j;
    const prev = Object.fromEntries(j.members.map(m => [m.user_id, m.name]));
    j.members = data.map(m => ({...m, name: prev[m.user_id] || 'Участник'})); saveCache(); return j;
  }
  async function createJoint(day, sess, members){
    const plan = {key: sess.key, place: sess.place, ex: sess.ex.map(x => ({id: x.id, sets: x.sets, reps: x.reps, rest: x.rest || ''}))};
    if (sess.auto) plan.auto = 1;
    const title = sess.title.replace(/^🤝\s*/, '');
    const {data: jid, error} = await sb.rpc('create_joint', {p_day: day, p_title: title, p_plan: plan, p_members: members});
    if (error) throw error;
    sb.functions.invoke('notify', {body: {type: 'joint_invite', joint_id: jid}}).catch(() => {});
    await loadJoints(); saveCache(); return jid;
  }
  async function respondJoint(jid, status){
    const {error} = await sb.from('joint_members').update({status, updated_at: new Date().toISOString()}).eq('joint_id', jid).eq('user_id', uid());
    if (error) throw error;
    const m = st.joints.find(x => x.id === jid)?.members.find(x => x.user_id === uid()); if (m) m.status = status;
    saveCache();
  }
  async function cancelJoint(jid){
    const j = st.joints.find(x => x.id === jid); if (!j) return;
    const q = j.creator === uid() ? sb.from('joint_workouts').delete().eq('id', jid) : sb.from('joint_members').delete().eq('joint_id', jid).eq('user_id', uid());
    const {error} = await q; if (error) throw error;
    st.joints = st.joints.filter(x => x.id !== jid); saveCache();
  }
  // отозвать приглашение (только создатель); если звать больше некого — тренировка отменяется
  async function revokeMember(jid, who){
    const j = st.joints.find(x => x.id === jid); if (!j || j.creator !== uid()) return;
    const {error} = await sb.from('joint_members').delete().eq('joint_id', jid).eq('user_id', who); if (error) throw error;
    j.members = j.members.filter(m => m.user_id !== who);
    if (!j.members.some(m => m.user_id !== uid())){ await sb.from('joint_workouts').delete().eq('id', jid); st.joints = st.joints.filter(x => x.id !== jid); }
    saveCache();
  }
  // ---------- сообщения ----------
  let rt = null, rtUid = null;
  const msgListeners = new Set();
  async function loadUnread(){
    const {data, error} = await sb.from('messages').select('from_user').eq('to_user', uid()).is('read_at', null).limit(500);
    if (error) return;
    st.unread = {}; for (const m of data || []) st.unread[m.from_user] = (st.unread[m.from_user] || 0) + 1;
    updateBadge();
  }
  function listen(){
    if (!uid() || (rt && rtUid === uid())) return;
    try { if (rt) sb.removeChannel(rt); } catch(e){}
    rtUid = uid();
    rt = sb.channel('msg-' + rtUid).on('postgres_changes', {event: 'INSERT', schema: 'public', table: 'messages', filter: `to_user=eq.${rtUid}`}, p => {
      const m = p.new; if (!m) return;
      let handled = false; msgListeners.forEach(fn => { if (fn(m)) handled = true; });
      if (!handled){ st.unread[m.from_user] = (st.unread[m.from_user] || 0) + 1; updateBadge(); if (tab === 'friends' && !document.getElementById('modal').open) render(); }
    }).subscribe();
  }
  async function chatPage(fid, before){
    const me = uid();
    let q = sb.from('messages').select('id,from_user,to_user,body,created_at,read_at')
      .or(`and(from_user.eq.${me},to_user.eq.${fid}),and(from_user.eq.${fid},to_user.eq.${me})`).order('created_at', {ascending: false}).limit(40);
    if (before) q = q.lt('created_at', before);
    const {data, error} = await q; if (error) throw error; return (data || []).reverse();
  }
  async function sendMessage(fid, body){
    const text = String(body).trim().slice(0, 1000); if (!text) return null;
    const {data, error} = await sb.from('messages').insert({to_user: fid, body: text}).select('id,from_user,to_user,body,created_at,read_at').single();
    if (error) throw new Error(/too many/.test(error.message) ? 'Слишком много сообщений подряд — подождите минуту.' : /row-level|policy/.test(error.message) ? 'Писать можно только друзьям.' : translate(error.message));
    sb.functions.invoke('notify', {body: {type: 'message', message_id: data.id}}).catch(() => {});
    return data;
  }
  async function markChatRead(fid){
    if (!st.unread[fid]) return;
    await sb.from('messages').update({read_at: new Date().toISOString()}).eq('to_user', uid()).eq('from_user', fid).is('read_at', null);
    delete st.unread[fid]; updateBadge();
  }
  const unreadMsgs = () => Object.values(st.unread || {}).reduce((a, b) => a + b, 0);

  const progTimers = {};
  function pushJointProgress(jid, progress){
    const m = st.joints.find(x => x.id === jid)?.members.find(x => x.user_id === uid()); if (m) m.progress = progress;
    clearTimeout(progTimers[jid]);
    progTimers[jid] = setTimeout(() => {
      sb.from('joint_members').update({progress, updated_at: new Date().toISOString()}).eq('joint_id', jid).eq('user_id', uid()).then(() => saveCache(), () => {});
    }, 800);
  }
  // совместная тренировка, на которую я согласился, в этот день
  const jointFor = d => uid() ? st.joints.find(j => j.day === d && j.members.some(m => m.user_id === uid() && m.status === 'joined')) : null;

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
      const since0 = Object.fromEntries((fr.data || []).map(f => [f.friend_id, f.created_at]));
      const cids = (mem.data || []).map(m => m.challenge_id);
      const [pp, fs, ft, ch, cm] = await Promise.all([
        ids.length ? sb.from('public_profiles').select('user_id,name,avatar').in('user_id', ids) : {data: []},
        ids.length ? sb.from('friend_stats').select('user_id,data,updated_at').in('user_id', ids) : {data: []},
        ids.length ? sb.from('friend_training').select('user_id,data,updated_at').in('user_id', ids) : {data: []},
        cids.length ? sb.from('challenges').select('*').in('id', cids) : {data: []},
        cids.length ? sb.from('challenge_members').select('challenge_id,user_id,done_dates,completed_at').in('challenge_id', cids) : {data: []}
      ]);
      const names = Object.fromEntries((pp.data || []).map(p => [p.user_id, p.name]));
      const avatars = Object.fromEntries((pp.data || []).map(p => [p.user_id, p.avatar]));
      const stats = Object.fromEntries((fs.data || []).map(s => [s.user_id, {...s.data, updated_at: s.updated_at}]));
      const trains = Object.fromEntries((ft.data || []).map(s => [s.user_id, {...s.data, updated_at: s.updated_at}]));
      st.friends = ids.map(id => ({id, name: names[id] || 'Друг', avatar: avatars[id] || null, stats: stats[id] || null, training: trains[id] || null, since: since0[id] || null}))
        .sort((a, b) => (b.stats?.streak || 0) - (a.stats?.streak || 0));
      st.reactions = rx.data || [];
      st.sentToday = new Set(st.reactions.filter(r => r.from_user === me && r.day === todayISO()).map(r => r.to_user + ':' + r.kind));
      const nameOf = u => u === me ? 'Вы' : (names[u] || 'Участник');
      st.challenges = (ch.data || []).map(c => ({...c, members: (cm.data || []).filter(m => m.challenge_id === c.id).map(m => ({...m, name: nameOf(m.user_id)}))}))
        .sort((a, b) => b.start_date.localeCompare(a.start_date));
      await loadJoints().catch(() => {});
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
    b.classList.toggle('dot', !!uid() && (unseen() > 0 || unreadMsgs() > 0));
    if (typeof updateBell === 'function') updateBell();
  }

  // вызывается после каждой синхронизации
  async function afterSync(){
    if (!uid()) return;
    try {
      listen(); loadUnread().catch(() => {});
      if (!st.loaded && !st.loading) await load();
      else if (st.loaded) { await loadJoints().catch(() => {}); saveCache(); }
      await pushStats(); await ensureProfile(); await updateProgress(); await pushTraining().catch(() => {}); await pushWorkouts().catch(() => {}); await tryPendingInvite();
      const pc = localStorage.getItem('tracker.pendingChat');
      if (pc){ localStorage.removeItem('tracker.pendingChat'); if (st.friends.some(f => f.id === pc)){ tab = 'friends'; render(); openChat(pc); } }
      updateBadge();
    } catch(e){}
  }
  return {st, load, accept, react, markSeen, createChallenge, leave, removeFriend, afterSync, myStats, unseen, updateBadge, endOf,
          loadJoints, refreshJoint, markSeenSoon: () => markSeen().catch(() => {}), createJoint, respondJoint, cancelJoint, revokeMember, chatPage, sendMessage, markChatRead, loadUnread, msgListeners, unreadMsgs, pushJointProgress, jointFor, pushTraining, pushWorkouts, friendWorkouts, uid,
          inviteUrl: () => st.me ? APP_URL + '?invite=' + st.me.invite_code : APP_URL, reset(){ try { if (rt) sb.removeChannel(rt); } catch(e){} rt = null; rtUid = null; Object.assign(st, {loaded: false, me: null, friends: [], reactions: [], challenges: [], joints: [], unread: {}}); lastStats = ''; lastName = ''; lastTraining = ''; }};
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

/* ---------- тренировки друзей ---------- */
const placeIco = p => p === 'home' ? '🏠' : '🏋️';
function trainLine(tr){
  if (!tr || tr.none || tr.off || !tr.days) return '';
  const today = todayISO(), d = tr.days.find(x => x.d === today) || tr.days.find(x => x.d > today);
  if (!d) return '🌿 Тренировок на ближайшие дни нет';
  const when = d.d === today ? (d.done ? 'Сегодня ✓' : 'Сегодня') : `${WEEKDAYS[(parseISO(d.d).getDay() + 6) % 7]}, ${fmtDate(d.d)}`;
  return `${placeIco(d.p)} ${when}: ${esc(d.t)}`;
}
/* ---------- чат с другом ---------- */
function msgTime(iso){ const d = new Date(iso); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function msgDay(iso){ const d = isoOf(new Date(iso)), t = todayISO(); return d === t ? 'Сегодня' : d === addDays(t, -1) ? 'Вчера' : fmtDate(d); }
function openChat(fid){
  const f = Social.st.friends.find(x => x.id === fid); if (!f) return;
  const M = document.getElementById('modal'), me = Social.uid(); M.onclose = null; M._rebind = null;
  const C = {items: [], loading: true, more: true, err: '', sending: false};
  const bubbles = () => {
    let lastDay = '';
    return C.items.map(m => { const day = msgDay(m.created_at), sep = day !== lastDay ? `<div class="msep">${day}</div>` : ''; lastDay = day;
      const mine = m.from_user === me;
      return `${sep}<div class="mrow ${mine ? 'me' : ''}"><div class="mb ${m.pending ? 'pend' : ''}">${esc(m.body).replace(/\n/g, '<br>')}<span class="mt">${msgTime(m.created_at)}${mine ? (m.pending ? ' · ⏳' : m.read_at ? ' · ✓✓' : ' · ✓') : ''}</span></div></div>`; }).join('');
  };
  const list = () => document.getElementById('chatList');
  const paint = (keepBottom = true) => {
    const L = list(); if (!L) return;
    const atBottom = L.scrollHeight - L.scrollTop - L.clientHeight < 80;
    L.innerHTML = `${C.more && C.items.length >= 40 ? '<button class="btn ghost sm" id="chatMore" style="margin:4px auto 8px;display:block">Показать раньше</button>' : ''}
      ${C.loading ? '<div class="status"><div class="spin"></div>Загружаю…</div>' : ''}
      ${C.err ? `<div class="note">${esc(C.err)}</div>` : ''}
      ${!C.loading && !C.items.length ? `<div class="empty">Напишите ${esc(f.name)} первым 👋</div>` : ''}${bubbles()}`;
    if (keepBottom || atBottom) L.scrollTop = L.scrollHeight;
    const mb = document.getElementById('chatMore');
    if (mb) mb.onclick = async () => {
      mb.disabled = true; const h = L.scrollHeight;
      try { const older = await Social.chatPage(fid, C.items[0]?.created_at); if (older.length < 40) C.more = false; C.items = [...older, ...C.items]; } catch(e){}
      paint(false); L.scrollTop = L.scrollHeight - h;
    };
  };
  M.innerHTML = `<div class="chat">
    <div class="chathead">${avatarHtml(f.name, f.avatar && /^data:image\/jpeg;base64,/.test(f.avatar) ? f.avatar : null, 36)}
      <div class="grow"><div class="t" style="font-size:16px">${esc(f.name)}</div><div class="m" style="font-size:12px">${statLine(f.stats)}</div></div>
      <button id="chClose" aria-label="Закрыть" class="chx">✕</button></div>
    <div class="chatlist" id="chatList"></div>
    <div class="chatin"><textarea id="chatText" rows="1" maxlength="1000" placeholder="Сообщение"></textarea><button class="btn sm" id="chatSend" aria-label="Отправить">➤</button></div>
  </div>`;
  M.classList.add('chatmodal');
  if (!M.open) M.showModal();
  const close = () => { Social.msgListeners.delete(onMsg); clearInterval(poll); M.classList.remove('chatmodal'); };
  M.addEventListener('close', close, {once: true});
  chClose.onclick = () => { M.close(); render(); };
  const ta = document.getElementById('chatText');
  ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; };
  ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)){ e.preventDefault(); send(); } };
  const send = async () => {
    const text = ta.value.trim(); if (!text || C.sending) return;
    C.sending = true; ta.value = ''; ta.oninput();
    const tmp = {id: 'tmp' + Date.now(), from_user: me, to_user: fid, body: text, created_at: new Date().toISOString(), pending: true};
    C.items.push(tmp); paint();
    try { const m = await Social.sendMessage(fid, text); C.items = C.items.map(x => x === tmp ? m : x); }
    catch(e){ C.items = C.items.filter(x => x !== tmp); ta.value = text; alert(e.message); }
    C.sending = false; paint(); ta.focus();
  };
  chatSend.onclick = send;
  // новые сообщения: мгновенно через realtime, а на всякий случай — раз в 10 секунд
  const onMsg = m => { if (m.from_user !== fid) return false; if (!C.items.some(x => x.id === m.id)){ C.items.push(m); paint(false); } Social.st.unread[fid] = 1; Social.markChatRead(fid).catch(() => {}); return true; };
  Social.msgListeners.add(onMsg);
  const refresh = async () => {
    try {
      const fresh = await Social.chatPage(fid);
      const known = new Set(C.items.map(x => x.id)), add = fresh.filter(x => !known.has(x.id));
      const upd = Object.fromEntries(fresh.map(x => [x.id, x]));
      C.items = C.items.map(x => upd[x.id] || x);   // галочки «прочитано»
      if (add.length){ C.items = [...C.items.filter(x => !x.pending), ...add, ...C.items.filter(x => x.pending)].sort((a, b) => a.created_at.localeCompare(b.created_at)); }
      if (fresh.some(x => x.from_user === fid && !x.read_at)){ Social.st.unread[fid] = 1; Social.markChatRead(fid).catch(() => {}); }
      paint(false);
    } catch(e){}
  };
  const poll = setInterval(() => { if (M.open && document.getElementById('chatList')) refresh(); }, 10000);
  paint();
  Social.chatPage(fid).then(items => { C.items = items; C.more = items.length >= 40; }).catch(e => { C.err = 'Не удалось загрузить сообщения: ' + translate(e.message || String(e)); })
    .finally(() => { C.loading = false; paint(); Social.st.unread[fid] = 1; Social.markChatRead(fid).catch(() => {}); });
}

// профиль друга: план на 2 недели и история тренировок с подходами
const fmtKg = v => String(Math.round(v * 10) / 10).replace('.', ',');
function openFriendTraining(fid, view){
  const f = Social.st.friends.find(x => x.id === fid); if (!f) return;
  const tr = f.training && f.training.days ? f.training : null;
  const M = document.getElementById('modal'), today = todayISO(); M.onclose = null; M._rebind = null;
  const H = {view: view || (tr ? 'plan' : 'hist'), items: null, loading: false, done: false, err: ''};
  const myJoint = d => Social.st.joints.find(j => j.day === d && j.members.some(m => m.user_id === fid) && j.members.some(m => m.user_id === Social.uid()));
  const dayName = d => d === today ? 'Сегодня' : d === addDays(today, -1) ? 'Вчера' : `${WEEKDAYS[(parseISO(d).getDay() + 6) % 7]}, ${fmtDate(d)}`;
  const loadMore = async () => {
    if (H.loading || H.done) return; H.loading = true; H.err = '';
    try { const rows = await Social.friendWorkouts(fid, H.items?.length ? H.items[H.items.length - 1].day : null); H.items = [...(H.items || []), ...rows]; if (rows.length < 10) H.done = true; }
    catch(e){ H.err = translate(e.message || String(e)); H.items ||= []; }
    H.loading = false; if (M.open && M._rebind === draw) draw();
  };
  const planCard = x => { const ex = x.ex.filter(e => EX[e[0]]), jw = myJoint(x.d);
    return `<div class="card" style="padding:12px 14px">
      <div class="m" style="font-size:12px">${dayName(x.d)} · ${placeIco(x.p)} ${x.p === 'home' ? 'дома' : 'в зале'}</div>
      <div class="t" style="font-size:16px">${x.j ? '🤝 ' : ''}${esc(x.t)}${x.done ? ' ✅' : ''}</div>
      <div style="margin-top:6px">${ex.map(([id, sets, reps]) => `<div class="kv" style="padding:3px 0"><a class="exalt" data-exi="${id}">${EX[id].name}</a><span>${EX[id].type === 'k' ? esc(String(reps)) : `${sets} × ${esc(String(reps))}`}</span></div>`).join('')}</div>
      ${x.d >= today && !x.done ? (jw ? `<div class="note g" style="padding:6px 10px;font-size:13px;margin-top:8px">🤝 Вы тренируетесь вместе в этот день</div>`
        : `<button class="btn sec sm" data-jwith="${x.d}" style="margin-top:8px">🤝 Тренироваться вместе по этой программе</button>`) : ''}
    </div>`; };
  const histCard = ({day, data: w}) => {
    const ex = (w.ex || []).filter(e => EX[e[0]]);
    const sets = ex.reduce((a, [, v]) => a + v.length, 0), vol = ex.reduce((a, [, v]) => a + v.reduce((b, [kg, r]) => b + kg * r, 0), 0);
    return `<div class="card" style="padding:12px 14px">
      <div class="m" style="font-size:12px">${dayName(day)} · ${placeIco(w.p)} ${w.p === 'home' ? 'дома' : 'в зале'}${w.min ? ` · ${w.min} мин` : ''}</div>
      <div class="t" style="font-size:16px">${w.j ? '🤝 ' : ''}${esc(w.t)}${w.done ? ' ✅' : ' · не завершена'}</div>
      <div class="m" style="font-size:13px">${sets} ${plural(sets, ['подход','подхода','подходов'])}${vol ? ` · поднято ${n0(vol)} кг` : ''}${w.kcal ? ` · ~${n0(w.kcal)} ккал` : ''}</div>
      <div style="margin-top:6px">${ex.map(([id, v]) => `<div class="hrow"><a class="exalt" data-exi="${id}">${EX[id].name}</a>
        <div class="hsets">${v.map(([kg, r]) => `<span>${EX[id].type === 'k' ? `${r} мин` : kg ? `${fmtKg(kg)} кг × ${r}` : `${r} раз`}</span>`).join('')}</div></div>`).join('')}</div>
    </div>`; };
  function draw(){
    const next = tr ? tr.days.filter(x => x.d >= today) : [];
    M.innerHTML = `<div class="sheethead"><button id="ftClose" aria-label="Закрыть">✕</button></div>
      <div class="row" style="gap:12px">${avatarHtml(f.name, f.avatar && /^data:image\/jpeg;base64,/.test(f.avatar) ? f.avatar : null, 52)}
        <div class="grow"><h2 style="margin:0">${esc(f.name)}</h2><div class="m" style="font-size:13px">${statLine(f.stats)}</div>
        ${tr && tr.goals ? `<div class="m" style="font-size:13px">🏋️ ${esc(tr.goals)}${tr.len ? ` · ~${tr.len} мин` : ''}</div>` : ''}</div></div>
      <div class="grid2" style="margin-top:10px"><button class="btn sec sm" id="fpChat">💬 Написать</button><button class="btn sec sm" id="fpJoint">🤝 Тренироваться вместе</button></div>
      <div class="seg" id="fpSeg" style="margin:14px 0 10px"><button data-v="plan" class="${H.view === 'plan' ? 'on' : ''}">План</button><button data-v="hist" class="${H.view === 'hist' ? 'on' : ''}">История тренировок</button></div>
      ${H.view === 'plan' ? (tr ? (next.length ? next.map(planCard).join('') : '<div class="empty">На ближайшие две недели тренировок нет.</div>')
          : `<div class="empty">${esc(f.name)} пока не делится планом тренировок.</div>`)
        : `${H.err ? `<div class="note">${esc(H.err)}</div>` : ''}
          ${H.items ? (H.items.length ? H.items.map(histCard).join('') : `<div class="empty">Пока нет выполненных тренировок${tr ? '' : ' — или друг не делится ими'}.</div>`) : ''}
          ${H.loading ? '<div class="status"><div class="spin"></div>Загружаю…</div>' : ''}
          ${H.items && H.items.length && !H.done && !H.loading ? '<button class="btn ghost" id="fpMore">Показать раньше</button>' : ''}`}
      <div class="m" style="font-size:12px;margin-top:8px">Нажмите на упражнение, чтобы посмотреть технику.</div>`;
    M._rebind = draw;
    ftClose.onclick = () => M.close();
    fpChat.onclick = () => openChat(fid);
    fpJoint.onclick = () => openJointBuilder(fid);
    M.querySelectorAll('#fpSeg button').forEach(b => b.onclick = () => { H.view = b.dataset.v; if (H.view === 'hist' && !H.items) loadMore(); draw(); });
    if (document.getElementById('fpMore')) fpMore.onclick = () => { loadMore(); draw(); };
    M.querySelectorAll('[data-exi]').forEach(a => a.onclick = () => openExercise(a.dataset.exi));
    M.querySelectorAll('[data-jwith]').forEach(b => b.onclick = async () => {
      const x = tr.days.find(y => y.d === b.dataset.jwith);
      const sess = {key: x.k, title: x.t, place: x.p, ex: x.ex.filter(e => EX[e[0]]).map(([id, sets, reps]) => ({id, sets, reps}))};
      b.disabled = true; b.textContent = 'Отправляю…';
      try { await Social.createJoint(x.d, sess, [fid]); Social.pushTraining().catch(() => {}); draw(); alert(`Приглашение отправлено. Когда ${f.name} согласится, в этот день у вас обоих будет одна программа.`); }
      catch(e){ b.disabled = false; alert('Не получилось: ' + translate(e.message || String(e))); }
    });
  }
  if (H.view === 'hist') loadMore();
  draw(); if (!M.open) M.showModal();
}
// «Совместная тренировка»: выбираем друга, день и место — программа подбирается на двоих
function openJointBuilder(fid){
  const M = document.getElementById('modal'), st = Social.st, today = todayISO(); M.onclose = null; M._rebind = null;
  const t = trT();
  const S0 = {fids: new Set(fid ? [fid] : st.friends.length === 1 ? [st.friends[0].id] : []), day: today, place: t.place || 'gym', alt: 0};
  const days = Array.from({length: 7}, (_, i) => addDays(today, i));
  const draw = () => {
    const fr = st.friends.filter(f => S0.fids.has(f.id));
    const cands = fr.length ? jointCandidates(fr, S0.day, S0.place) : [];
    const plan = cands[S0.alt % (cands.length || 1)];
    const mineCyc = cycleOf(t, S0.day);
    const busy = fr.map(f => { const x = (f.training?.days || []).find(y => y.d === S0.day); return x ? `${esc(f.name)}: по плану «${esc(x.t)}»` : ''; }).filter(Boolean);
    const mineSess = TR() ? sessionFor(S0.day) : null;
    M.innerHTML = `<div class="sheethead"><button id="jbClose" aria-label="Закрыть">✕</button></div>
      <h2 style="margin-top:0">Совместная тренировка</h2>
      <div class="field"><span>С кем</span><div class="tchips">${st.friends.map(f => `<button class="tchip ${S0.fids.has(f.id) ? 'on' : ''}" data-jbf="${f.id}">${esc(f.name)}</button>`).join('')}</div></div>
      <div class="field"><span>Когда</span><div class="tchips">${days.map((d, i) => `<button class="tchip ${S0.day === d ? 'on' : ''}" data-jbd="${d}">${i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : `${WEEKDAYS[(parseISO(d).getDay() + 6) % 7]} ${parseISO(d).getDate()}`}</button>`).join('')}</div></div>
      <div class="field"><span>Где</span><div class="seg" id="jbPlace"><button data-v="gym" class="${S0.place === 'gym' ? 'on' : ''}">🏋️ В зале</button><button data-v="home" class="${S0.place === 'home' ? 'on' : ''}">🏠 Дома</button></div></div>
      ${!fr.length ? '<div class="empty">Выберите друга — подберём программу на двоих.</div>' : `
      <div class="card hero" style="padding:14px">
        <div class="label">Программа на ${fr.length + 1} · ${S0.day === today ? 'сегодня' : fmtDate(S0.day)}</div>
        <div class="t" style="font-size:20px;margin:4px 0">${esc(plan.title)}</div>
        <div class="m" style="font-size:13px">Работают: ${plan.muscles.map(m => MUSCLES[m].toLowerCase()).join(', ')}.${plan.tired.length ? ` Подобрано так, чтобы меньше пересекаться с тем, что вы недавно качали или качаете завтра: ${plan.tired.map(m => MUSCLES[m].toLowerCase()).join(', ')}.` : ''}</div>
        ${busy.length || mineSess ? `<div class="m" style="font-size:12px;margin-top:4px">В этот день вместо своих планов${mineSess ? ` (у вас «${esc(mineSess.title)}»)` : ''}${busy.length ? ' · ' + busy.join(' · ') : ''}.</div>` : ''}
        <div style="margin-top:8px">${plan.ex.map(x => { const e = EX[x.id], my = scheme(t, e, mineCyc);
          return `<div class="jbrow"><a class="exalt" data-exi="${x.id}">${e.name}</a>
            <div class="jbs"><span>Вы: <b>${e.type === 'k' ? my.reps : `${my.sets} × ${my.reps}`}</b></span>${fr.map(f => { const fs = friendScheme(f, x.id, S0.day); return `<span>${esc(f.name)}: <b>${fs ? '~' + esc(fs) : 'по своему плану'}</b></span>`; }).join('')}</div></div>`; }).join('')}</div>
        <div class="m" style="font-size:12px;margin-top:8px">Упражнения общие. Подходы и повторы каждый получит по своему плану и фазе, вес — по своим прошлым подходам. Если что-то не подходит по здоровью или оборудованию, у этого человека оно заменится, и у каждого добавится упражнение на его приоритетную мышцу.</div>
      </div>
      <div class="grid2"><button class="btn ghost" id="jbAlt">Другой вариант</button><button class="btn" id="jbGo">Позвать</button></div>`}`;
    M._rebind = draw;
    jbClose.onclick = () => M.close();
    M.querySelectorAll('[data-jbf]').forEach(b => b.onclick = () => { S0.fids.has(b.dataset.jbf) ? S0.fids.delete(b.dataset.jbf) : S0.fids.add(b.dataset.jbf); S0.alt = 0; draw(); });
    M.querySelectorAll('[data-jbd]').forEach(b => b.onclick = () => { S0.day = b.dataset.jbd; S0.alt = 0; draw(); });
    M.querySelectorAll('#jbPlace button').forEach(b => b.onclick = () => { S0.place = b.dataset.v; S0.alt = 0; draw(); });
    M.querySelectorAll('[data-exi]').forEach(a => a.onclick = () => openExercise(a.dataset.exi));
    if (document.getElementById('jbAlt')) jbAlt.onclick = () => { S0.alt++; draw(); };
    if (document.getElementById('jbGo')) jbGo.onclick = async () => {
      jbGo.disabled = true; jbGo.textContent = 'Отправляю…';
      try {
        await Social.createJoint(S0.day, plan, [...S0.fids]); Social.pushTraining().catch(() => {});
        M.close(); render(); alert(`Приглашение отправлено. Когда ${fr.map(f => f.name).join(', ')} ${fr.length > 1 ? 'согласятся' : 'согласится'}, тренировка появится у всех в «Тренировках».`);
      } catch(e){ jbGo.disabled = false; jbGo.textContent = 'Позвать'; alert('Не получилось: ' + translate(e.message || String(e))); }
    };
  };
  draw(); if (!M.open) M.showModal();
}
// участники совместной тренировки: отозвать приглашение, отменить для всех или выйти
function openJointManage(jid){
  const M = document.getElementById('modal'), me = Social.uid(); M.onclose = null; M._rebind = null;
  const st = {busy: false};
  const draw = () => {
    const j = Social.st.joints.find(x => x.id === jid);
    if (!j){ M.close(); render(); return; }
    const mine = j.creator === me, ST = {joined: 'идёт', invited: 'ждём ответа', declined: 'отказался(ась)'};
    M.innerHTML = `<div class="sheethead"><button id="jmClose" aria-label="Закрыть">✕</button></div>
      <h2 style="margin-top:0">🤝 ${esc(j.title)}</h2>
      <p class="sub">${j.day === todayISO() ? 'Сегодня' : fmtDate(j.day)} · ${placeIco(j.plan.place)} ${j.plan.place === 'home' ? 'дома' : 'в зале'}</p>
      ${j.members.map(m => `<div class="card" style="padding:10px 14px"><div class="row">
        <div class="grow"><div class="t" style="font-size:15px">${m.user_id === me ? 'Вы' : esc(m.name)}${m.user_id === j.creator ? ' · позвал(а)' : ''}</div>
          <div class="m" style="font-size:13px">${ST[m.status] || ''}${m.progress?.total ? ` · ${m.progress.done}/${m.progress.total} подходов` : ''}</div></div>
        ${mine && m.user_id !== me && !(m.progress?.done) ? `<button class="btn ghost sm" data-jrev="${m.user_id}">${m.status === 'invited' ? 'Отозвать' : 'Убрать'}</button>` : ''}
      </div></div>`).join('')}
      ${mine ? `<button class="btn ghost" id="jmCancel" style="margin-top:6px;color:var(--orange)">Отменить тренировку для всех</button>`
        : `<button class="btn ghost" id="jmLeave" style="margin-top:6px">Выйти из совместной тренировки</button>`}
      <div class="m" style="font-size:12px;margin-top:8px">${mine ? 'Отозвать можно, пока человек не начал тренировку. Если звать больше некого, тренировка отменится.' : 'После выхода в этот день вернётся ваш обычный план.'}</div>`;
    jmClose.onclick = () => { M.close(); render(); };
    M.querySelectorAll('[data-jrev]').forEach(b => b.onclick = async () => {
      const m = j.members.find(x => x.user_id === b.dataset.jrev);
      if (!confirm(`Отозвать приглашение для ${m ? m.name : 'друга'}?`)) return;
      b.disabled = true;
      try { await Social.revokeMember(jid, b.dataset.jrev); Social.pushTraining().catch(() => {}); draw(); } catch(e){ b.disabled = false; alert('Не получилось: ' + translate(e.message || String(e))); }
    });
    const act = async (btn, q) => {
      if (!confirm(q)) return; btn.disabled = true;
      try { await Social.cancelJoint(jid); Social.pushTraining().catch(() => {}); M.close(); render(); } catch(e){ btn.disabled = false; alert('Не получилось: ' + translate(e.message || String(e))); }
    };
    if (document.getElementById('jmCancel')) jmCancel.onclick = () => act(jmCancel, 'Отменить совместную тренировку для всех участников?');
    if (document.getElementById('jmLeave')) jmLeave.onclick = () => act(jmLeave, 'Выйти из совместной тренировки?');
  };
  draw(); if (!M.open) M.showModal();
}
function jointsSection(){
  const st = Social.st, me = Social.uid(), today = todayISO();
  const js = st.joints.filter(j => j.day >= addDays(today, -1) && !(j.members.find(m => m.user_id === me)?.status === 'declined'));
  if (!js.length && !st.friends.length) return '';
  return `<div class="row" style="justify-content:space-between;margin-top:22px"><h2 style="margin:0">Совместные тренировки</h2>
    <button class="btn sm" id="fNewJoint" ${st.friends.length ? '' : 'disabled style="opacity:.5"'}>+ Позвать</button></div>
    ${js.length ? '' : `<div class="card"><div class="m">Позовите друга потренироваться вместе — подберём программу на двоих: общие упражнения, а подходы и повторы у каждого по его плану.</div></div>`}
    ${js.map(j => {
    const mine = j.members.find(m => m.user_id === me), creator = j.members.find(m => m.user_id === j.creator);
    const exN = (j.plan.ex || []).filter(x => EX[x.id]);
    return `<div class="card">
      <div class="row"><div class="ico">🤝</div><div class="grow"><div class="t">${esc(j.title)}</div>
        <div class="m" style="font-size:13px">${j.day === today ? 'Сегодня' : fmtDate(j.day)} · ${placeIco(j.plan.place)} ${j.plan.place === 'home' ? 'дома' : 'в зале'} · зовёт ${j.creator === me ? 'вы' : esc(creator?.name || 'друг')}</div></div></div>
      <div class="m" style="font-size:13px;margin-top:6px">${exN.map(x => EX[x.id].name).join(' · ')}</div>
      ${j.plan.auto ? '<div class="m" style="font-size:12px;margin-top:2px">Подходы и повторы у каждого свои, по его плану</div>' : ''}
      <div style="margin-top:8px">${jointBar(j)}</div>
      ${mine?.status === 'invited' ? `<div class="grid2" style="margin-top:10px"><button class="btn ghost sm" data-jresp="${j.id}:declined">Не смогу</button><button class="btn sm" data-jresp="${j.id}:joined">Присоединиться</button></div>`
        : `<div class="grid2" style="margin-top:10px"><button class="btn ghost sm" data-jmanage="${j.id}">${j.creator === me ? 'Участники / отозвать' : 'Участники / выйти'}</button>
            ${j.day <= today ? `<button class="btn sm" data-jgo="${j.day}">Открыть тренировку</button>` : `<button class="btn sec sm" data-jsee="${j.day}">Посмотреть в плане</button>`}</div>`}
    </div>`; }).join('')}`;
}

/* ---------- вкладка «Друзья» ---------- */
function viewFriends(){
  const st = Social.st, nm = userName();
  if (typeof sb === 'undefined' || !sb || !Sync.session) return `
    <h1>Друзья</h1>
    <div class="card"><div class="row"><div class="ico">👥</div><div class="grow"><div class="t">Худеть вместе веселее</div>
    <div class="m">Друзья, челленджи, совместные тренировки и поддержка доступны с аккаунтом. Друзья видят проценты, серии и (если разрешите) план тренировок — не ваш вес и не еду.</div></div></div>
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
  ${st.friends.length ? st.friends.slice().sort((a, b) => (st.unread[b.id] || 0) - (st.unread[a.id] || 0)).map(f => {
    const s = f.stats;
    return `<div class="card"><div class="row">
      ${avatarHtml(f.name, f.avatar && /^data:image\/jpeg;base64,/.test(f.avatar) ? f.avatar : null, 44)}
      <div class="grow"><div class="t fprof" data-fprof="${f.id}">${esc(f.name)} <span class="m" style="font-size:13px">профиль ›</span></div><div class="m" style="font-size:13px">${statLine(s)}</div>
      <div class="m" style="font-size:12px">${s ? ago(s.lastLog) : ''}</div>
      ${trainLine(f.training) ? `<button class="ftr" data-ftrain="${f.id}">${trainLine(f.training)} ›</button>` : ''}</div>
      <button class="x" data-unfriend="${f.id}" aria-label="Удалить из друзей" style="border:0;background:none;color:var(--muted);font-size:18px;cursor:pointer">⋯</button></div>
      <div class="btns" style="margin-top:10px">${Object.entries(REACTS).map(([k, e]) => {
        const sent = Social.st.sentToday.has(f.id + ':' + k);
        return `<button class="btn ${sent ? 'ghost' : 'sec'} sm" data-react="${f.id}:${k}" ${sent ? 'disabled' : ''} style="min-width:56px">${e}${sent ? ' ✓' : ''}</button>`;
      }).join('')}<button class="btn sec sm" data-jnew="${f.id}">🤝 Вместе</button>
      <button class="btn ${st.unread[f.id] ? '' : 'sec'} sm" data-chat="${f.id}">💬${st.unread[f.id] ? ' ' + st.unread[f.id] : ' Написать'}</button></div></div>`;
  }).join('') : `<div class="card"><div class="m">Пока никого. Пригласите друзей — увидите серии и прогресс друг друга, сможете устраивать челленджи и подбадривать реакциями. Вес и еда остаются личными.</div></div>`}
  <div class="card soft"><div class="t" style="font-size:15px">Добавить по коду</div>
    <div class="row" style="margin-top:8px"><input id="fCode" placeholder="Например, 7F3A9C21" autocapitalize="characters" maxlength="12"><button class="btn sm" id="fAdd">Добавить</button></div>
    ${st.me ? `<div class="m" style="font-size:13px;margin-top:8px">Ваш код: <b style="letter-spacing:1px">${esc(st.me.invite_code)}</b></div>` : ''}</div>
  ${S.training ? `<label class="tcheck"><input type="checkbox" id="fShareTr" ${S.training.shareFriends === false ? '' : 'checked'}><span><b>Показывать друзьям мои тренировки</b><br><span class="m">План, а также выполненные тренировки с подходами, весом и повторами. Анкета и ограничения по здоровью остаются личными.</span></span></label>` : ''}

  ${jointsSection()}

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
  document.querySelectorAll('[data-ftrain]').forEach(b => b.onclick = () => openFriendTraining(b.dataset.ftrain));
  if ($('fNewJoint')) $('fNewJoint').onclick = () => openJointBuilder();
  document.querySelectorAll('[data-jnew]').forEach(b => b.onclick = () => openJointBuilder(b.dataset.jnew));
  document.querySelectorAll('[data-chat]').forEach(b => b.onclick = () => openChat(b.dataset.chat));
  document.querySelectorAll('[data-fprof]').forEach(b => b.onclick = () => openFriendTraining(b.dataset.fprof, 'hist'));
  if ($('fShareTr')) $('fShareTr').onchange = () => { S.training.shareFriends = $('fShareTr').checked; save(); Social.pushTraining().catch(() => {}); Social.pushWorkouts().catch(() => {}); };
  document.querySelectorAll('[data-jresp]').forEach(b => b.onclick = async () => {
    const [jid, status] = b.dataset.jresp.split(':'); b.disabled = true;
    try { await Social.respondJoint(jid, status); Social.pushTraining().catch(() => {}); render(); } catch(e){ b.disabled = false; alert('Не получилось: ' + translate(e.message)); }
  });
  document.querySelectorAll('[data-jmanage]').forEach(b => b.onclick = () => openJointManage(b.dataset.jmanage));
  document.querySelectorAll('[data-jcancel]').forEach(b => b.onclick = async () => {
    const j = Social.st.joints.find(x => x.id === b.dataset.jcancel); if (!j) return;
    if (!confirm(j.creator === Social.uid() ? 'Отменить совместную тренировку для всех?' : 'Выйти из совместной тренировки? В этот день вернётся ваш обычный план.')) return;
    try { await Social.cancelJoint(j.id); Social.pushTraining().catch(() => {}); render(); } catch(e){ alert('Не получилось: ' + translate(e.message)); }
  });
  document.querySelectorAll('[data-jgo]').forEach(b => b.onclick = () => { tab = 'training'; trDay = b.dataset.jgo; render(); scrollTo(0, 0); openWorkout(b.dataset.jgo); });
  document.querySelectorAll('[data-jsee]').forEach(b => b.onclick = () => { tab = 'training'; trDay = b.dataset.jsee; render(); scrollTo(0, 0); });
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

// ссылка-приглашение: ?invite=КОД → запоминаем и принимаем после входа; ?chat=ID — открыть чат из уведомления
(() => {
  const p = new URLSearchParams(location.search), code = p.get('invite'), chat = p.get('chat');
  if (chat && /^[0-9a-f-]{36}$/.test(chat)){ localStorage.setItem('tracker.pendingChat', chat); history.replaceState(null, '', location.pathname); }
  if (code && /^[A-Za-z0-9]{4,12}$/.test(code)){
    localStorage.setItem('tracker.pendingInvite', code.toUpperCase());
    history.replaceState(null, '', location.pathname);
  }
})();

// нажали на уведомление, когда приложение уже открыто
navigator.serviceWorker?.addEventListener('message', e => {
  if (e.data?.type !== 'open') return;
  const chat = new URL(e.data.url, location.href).searchParams.get('chat');
  if (chat && Social.st.friends.some(f => f.id === chat)){ tab = 'friends'; render(); openChat(chat); }
});

// первая синхронизация могла завершиться раньше, чем загрузился этот файл, — догоняем
addEventListener('load', () => { if (Sync.session) Social.afterSync().catch(() => {}); });
