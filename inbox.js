/* Центр уведомлений (колокольчик в «Дневнике»): приглашения, сообщения, реакции, челленджи и напоминания дня.
   Список собирается из того, что уже есть в приложении; «прочитано» и «скрыто» хранятся на устройстве. */

const INBOX_KEY = 'tracker.inbox';
function inboxState(){
  let s = {}; try { s = JSON.parse(localStorage.getItem(INBOX_KEY)) || {}; } catch(e){}
  s.seen ||= {}; s.hidden ||= {};
  return s;
}
function inboxSave(s){
  // старые отметки не копим: держим последние 300
  for (const k of ['seen', 'hidden']){ const e = Object.entries(s[k]); if (e.length > 300) s[k] = Object.fromEntries(e.sort((a, b) => b[1] - a[1]).slice(0, 300)); }
  try { localStorage.setItem(INBOX_KEY, JSON.stringify(s)); } catch(e){}
}
const hhmm = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const ago2 = iso => {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'только что'; if (m < 60) return `${m} мин назад`;
  const h = Math.round(m / 60); if (h < 24) return `${h} ч назад`;
  const d = Math.round(h / 24); return d === 1 ? 'вчера' : `${d} ${plural(d)} назад`;
};

// все актуальные уведомления: {id, ico, title, text, at, acts:[[label, fn, primary]]}
function inboxItems(){
  const out = [], today = todayISO(), now = new Date().toISOString(), D = S.days[today] || {};
  const so = typeof Social !== 'undefined' && Social.uid() ? Social : null, st = so && so.st;
  const nm = id => st?.friends.find(f => f.id === id)?.name || 'Друг';

  if (st){
    const me = so.uid();
    // приглашения на совместные тренировки
    for (const j of st.joints || []){
      const mine = j.members.find(m => m.user_id === me); if (!mine || j.day < today) continue;
      const when = j.day === today ? 'сегодня' : j.day === addDays(today, 1) ? 'завтра' : fmtDate(j.day);
      if (mine.status === 'invited') out.push({id: 'joint:' + j.id, ico: '🤝', at: j.created_at, kind: 'invite',
        title: `${nm(j.creator)} зовёт тренироваться вместе`, text: `«${j.title}» — ${when}`,
        acts: [['Присоединиться', async () => { await so.respondJoint(j.id, 'joined'); so.pushTraining().catch(() => {}); }, true],
               ['Не смогу', async () => { await so.respondJoint(j.id, 'declined'); }]]});
      else if (mine.status === 'joined' && j.day === today && !S.days[today]?.workout?.done) out.push({id: 'jtoday:' + j.id + ':' + today, ico: '🏋️', at: today + 'T06:00:00',
        title: 'Сегодня совместная тренировка', text: `«${j.title}» · ${j.members.filter(m => m.status === 'joined' && m.user_id !== me).map(m => m.name).join(', ') || 'ждём ответа друзей'}`,
        acts: [['Открыть', () => { closeInbox(); tab = 'training'; trDay = today; render(); scrollTo(0, 0); openWorkout(today); }, true]]});
    }
    // непрочитанные сообщения
    for (const [fid, n] of Object.entries(st.unread || {})) if (n > 0) out.push({id: `msg:${fid}:${n}`, ico: '💬', at: now, kind: 'msg',
      title: `${n} ${plural(n, ['новое сообщение', 'новых сообщения', 'новых сообщений'])}`, text: `от ${nm(fid)}`,
      acts: [['Ответить', () => { closeInbox(); tab = 'friends'; render(); openChat(fid); }, true]]});
    // реакции
    const rx = (st.reactions || []).filter(r => r.to_user === me && !r.seen);
    if (rx.length) out.push({id: 'react:' + rx[0].id, ico: REACTS[rx[0].kind] || '👍', at: rx[0].created_at,
      title: rx.length === 1 ? `${nm(rx[0].from_user)} поддерживает вас` : `${rx.length} ${plural(rx.length, ['реакция', 'реакции', 'реакций'])} от друзей`,
      text: rx.slice(0, 4).map(r => `${REACTS[r.kind]} ${nm(r.from_user)}`).join(' · '),
      acts: [['Посмотреть', () => { closeInbox(); tab = 'friends'; render(); }, true]]});
    // челленджи: позвали и скоро конец
    for (const c of st.challenges || []){
      const end = so.endOf(c), m = c.members.find(x => x.user_id === me);
      if (c.creator !== me && end >= today && (Date.now() - new Date(c.created_at)) < 7 * 864e5)
        out.push({id: 'ch:' + c.id, ico: '🏁', at: c.created_at, title: `${nm(c.creator)} позвал(а) в челлендж`, text: `«${c.title}»`,
          acts: [['Открыть', () => { closeInbox(); tab = 'friends'; render(); }, true]]});
      if (m && !m.completed_at && (end === today || end === addDays(today, 1)) && m.done_dates.length < c.need)
        out.push({id: `chend:${c.id}:${today}`, ico: '⏳', at: today + 'T09:00:00', title: `Челлендж заканчивается ${end === today ? 'сегодня' : 'завтра'}`,
          text: `«${c.title}» — у вас ${m.done_dates.length} из ${c.need}`, acts: [['Открыть', () => { closeInbox(); tab = 'friends'; render(); }, true]]});
    }
    // новые друзья
    for (const f of st.friends) if (f.since && Date.now() - new Date(f.since) < 3 * 864e5)
      out.push({id: 'friend:' + f.id, ico: '👋', at: f.since, title: `${f.name} теперь ваш друг`, text: 'Можно написать, позвать на тренировку или в челлендж',
        acts: [['Написать', () => { closeInbox(); tab = 'friends'; render(); openChat(f.id); }, true]]});
  }

  // напоминания на сегодня
  if (S.profile){
    const r = typeof remindPrefs === 'function' ? remindPrefs() : {weigh: 'weekly', weighAt: '08:00'}, t = hhmm();
    const monday = new Date().getDay() === 1;
    if ((r.weigh === 'daily' || (r.weigh === 'weekly' && monday)) && t >= r.weighAt && !D.weight)
      out.push({id: 'weigh:' + today, ico: '⚖️', at: today + 'T' + r.weighAt + ':00', kind: 'remind', title: 'Пора взвеситься', text: 'Натощак, после пробуждения — так точнее',
        acts: [['Записать вес', () => { closeInbox(); openSheet('weight'); }, true]]});
    const c = calc();
    if (t >= '15:00' && !(D.foods || []).length)
      out.push({id: 'food:' + today, ico: '🍽', at: today + 'T15:00:00', kind: 'remind', title: 'Сегодня ещё нет записей еды', text: 'Запишите, что ели, — займёт минуту',
        acts: [['Добавить еду', () => { closeInbox(); openFood(mealByTime()); }, true]]});
    if (t >= '18:00' && (D.water || 0) < c.water * 0.5)
      out.push({id: 'water:' + today, ico: '💧', at: today + 'T18:00:00', kind: 'remind', title: 'Мало воды сегодня', text: `${n0(D.water || 0)} из ${n0(c.water)} мл`,
        acts: [['+250 мл', () => { const d = day(today); d.water = (d.water || 0) + 250; save(); }, true]]});
    if (typeof sessionFor === 'function' && TR()){
      const s = sessionFor(today);
      if (s && !s.joint && !D.workout?.done) out.push({id: 'train:' + today, ico: '🏋️', at: today + 'T07:00:00', kind: 'remind', title: 'Сегодня тренировка', text: `«${s.title}» · ${s.ex.length} упражнений`,
        acts: [['Открыть', () => { closeInbox(); tab = 'training'; trDay = today; render(); scrollTo(0, 0); }, true]]});
    }
  }
  if (typeof updPending !== 'undefined' && updPending)
    out.push({id: 'upd', ico: '✨', at: now, title: 'Вышла новая версия приложения', text: 'Обновится за секунду, данные сохранятся',
      acts: [['Обновить', () => { sessionStorage.removeItem('upd.reloaded'); location.reload(); }, true]]});
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
function inboxCount(){
  const s = inboxState();
  return inboxItems().filter(i => !s.seen[i.id] && !s.hidden[i.id]).length;
}
function bellHtml(){
  const n = inboxCount();
  return `<button class="pill bell" id="bellBtn" aria-label="Уведомления${n ? ': ' + n : ''}">🔔${n ? `<span class="bellcnt" id="bellCnt">${n > 99 ? '99+' : n}</span>` : '<span class="bellcnt" id="bellCnt" hidden></span>'}</button>`;
}
function updateBell(){
  const el = document.getElementById('bellCnt'); if (!el) return;
  const n = inboxCount(); el.hidden = !n; el.textContent = n > 99 ? '99+' : n;
}
let inboxOpen = false;
function closeInbox(){ const M = document.getElementById('modal'); if (M.open) M.close(); }
function openInbox(){
  const M = document.getElementById('modal'); M.onclose = null; M._rebind = null;
  const st0 = inboxState(), fresh = new Set(inboxItems().filter(i => !st0.seen[i.id]).map(i => i.id));
  let showSettings = false;
  const draw = () => {
    const s = inboxState(), items = inboxItems().filter(i => !s.hidden[i.id]);
    const r = typeof remindPrefs === 'function' ? remindPrefs() : {weigh: 'weekly', weighAt: '08:00'};
    const card = i => `<div class="ibx ${fresh.has(i.id) ? 'new' : ''}">
      <div class="ibico">${i.ico}</div>
      <div class="grow"><div class="t" style="font-size:15px">${esc(i.title)}</div>${i.text ? `<div class="m" style="font-size:13px">${esc(i.text)}</div>` : ''}
        <div class="m" style="font-size:11px;margin-top:2px">${i.kind === 'remind' ? 'напоминание' : ago2(i.at)}</div>
        ${i.acts?.length ? `<div class="btns" style="margin-top:8px">${i.acts.map(([l, , pr], k) => `<button class="btn ${pr ? '' : 'ghost'} sm" data-ia="${esc(i.id)}|${k}">${esc(l)}</button>`).join('')}</div>` : ''}</div>
      <button class="ibx-x" data-ih="${esc(i.id)}" aria-label="Скрыть">✕</button></div>`;
    M.innerHTML = `<div class="sheethead"><button id="ibClose" aria-label="Закрыть">✕</button></div>
      <div class="row" style="justify-content:space-between"><h1 style="margin:0">Уведомления</h1><button class="pill" id="ibSet" style="cursor:pointer">⚙️ Напоминания</button></div>
      ${showSettings ? `<div class="card" style="margin-top:10px">
        <div class="row" style="gap:10px;flex-wrap:wrap"><div class="grow"><b>Взвешивание</b></div>
          <select id="ibWeigh" style="width:auto;padding:8px 12px">
            <option value="off" ${r.weigh === 'off' ? 'selected' : ''}>не напоминать</option>
            <option value="weekly" ${r.weigh === 'weekly' ? 'selected' : ''}>по понедельникам</option>
            <option value="daily" ${r.weigh === 'daily' ? 'selected' : ''}>каждый день</option></select>
          ${r.weigh !== 'off' ? `<span class="m">в</span>${weighTimeSelect('ibWeighAt', r.weighAt)}` : ''}</div>
        <div class="m" style="font-size:12px;margin-top:6px">Напоминание появится здесь${typeof Notify !== 'undefined' && Notify.st.subscribed ? ' и придёт пушем' : '. Чтобы оно приходило пушем, включите уведомления в профиле'}.</div>
      </div>` : ''}
      ${items.length ? `<div style="margin-top:10px">${items.map(card).join('')}</div>`
        : `<div class="empty" style="margin-top:20px">🔔<br>Пока ничего нового. Здесь появятся приглашения, сообщения, реакции друзей и напоминания дня.</div>`}
      ${items.length > 1 ? '<button class="btn ghost sm" id="ibClear" style="margin-top:6px">Скрыть все</button>' : ''}`;
    ibClose.onclick = () => M.close();
    ibSet.onclick = () => { showSettings = !showSettings; draw(); };
    const w = document.getElementById('ibWeigh'); if (w) w.onchange = () => { setRemind({weigh: w.value}); draw(); };
    const wa = document.getElementById('ibWeighAt'); if (wa) wa.onchange = () => { setRemind({weighAt: wa.value}); draw(); };
    M.querySelectorAll('[data-ih]').forEach(b => b.onclick = () => { const s = inboxState(); s.hidden[b.dataset.ih] = Date.now(); inboxSave(s); draw(); updateBell(); });
    const cl = document.getElementById('ibClear');
    if (cl) cl.onclick = () => { const s = inboxState(); for (const i of items) s.hidden[i.id] = Date.now(); inboxSave(s); draw(); updateBell(); };
    M.querySelectorAll('[data-ia]').forEach(b => b.onclick = async () => {
      const [id, k] = b.dataset.ia.split('|'), it = inboxItems().find(i => i.id === id); if (!it) return draw();
      b.disabled = true;
      try { await it.acts[+k][1](); } catch(e){ alert('Не получилось: ' + translate(e.message || String(e))); }
      if (M.open && !M.querySelector('.chat')) draw();
      updateBell(); if (tab === 'today' && !M.open) render();
    });
  };
  // открыли — всё текущее считается просмотренным (счётчик обнуляется), но остаётся в списке
  const s = inboxState(); for (const i of inboxItems()) s.seen[i.id] ||= Date.now(); inboxSave(s);
  if (typeof Social !== 'undefined' && Social.uid() && Social.st.reactions?.some(r => r.to_user === Social.uid() && !r.seen)) Social.markSeenSoon();
  draw(); if (!M.open) M.showModal();
  M.addEventListener('close', () => { updateBell(); if (tab === 'today') render(); }, {once: true});
}
// напоминания зависят от времени — раз в минуту пересчитываем счётчик
setInterval(updateBell, 60000);
