/* Аккаунт и синхронизация (Supabase).
   Принцип: данные сначала сохраняются на устройстве и работают без интернета.
   Когда есть сеть и выполнен вход — изменения уходят в облако, а чужие (с других устройств) приходят сюда.
   В облаке одна таблица records: (kind, key) → data. Каждый пользователь видит только свои строки (RLS). */

const SB_URL = 'https://zbwxqdzqnbmraezrxiib.supabase.co';
const SB_KEY = 'sb_publishable_uoCZMfv5hVLM7MdheOyOGg_OKlMdJ6h';   // публичный ключ: доступ ограничен правилами базы

const sb = (window.supabase && location.protocol !== 'file:')
  ? supabase.createClient(SB_URL, SB_KEY, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'tracker.auth'}})
  : null;

const Sync = (() => {
  let session = null, timer = null, running = null, again = false;
  const state = {status: 'idle', last: null, error: null};   // idle | syncing | offline | error

  // ---------- вспомогательное ----------
  const stable = v => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']'
    : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'
    : JSON.stringify(v ?? null);
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); };
  const uid = () => session?.user?.id;
  const metaKey = () => 'tracker.sync.' + uid();
  const loadMeta = () => { try { return JSON.parse(localStorage.getItem(metaKey())) || {synced:{}, cursor:null}; } catch(e){ return {synced:{}, cursor:null}; } };
  const saveMeta = m => localStorage.setItem(metaKey(), JSON.stringify(m));
  const libKey = name => name.trim().toLowerCase().slice(0, 200);

  // текущее состояние устройства → набор записей
  function localRecords(){
    const out = new Map();
    if (S.profile) out.set('profile|me', {profile: S.profile, adjLog: S.adjLog || [], training: S.training || null});
    for (const [d, D] of Object.entries(S.days)){
      const {foods, ...rest} = D;
      out.set('day|' + d, rest);
      for (const f of foods || []) out.set('food|' + f.id, {...f, day: d});
    }
    for (const l of S.library || []) out.set('lib|' + libKey(l.name), l);
    for (const r of S.recipes || []) out.set('recipe|' + r.id, r);
    return out;
  }
  function photoIds(){
    const ids = new Set();
    for (const D of Object.values(S.days)) for (const f of D.foods || []) if (f.photo) ids.add(f.photo);
    return ids;
  }

  // ---------- применение записи из облака ----------
  async function apply(row){
    const {kind, key, data, deleted} = row;
    if (kind === 'profile'){
      if (deleted) return;
      S.profile = data.profile; S.adjLog = data.adjLog || []; S.training = data.training || null;
    } else if (kind === 'day'){
      const D = day(key), foods = D.foods;
      for (const k of Object.keys(D)) if (k !== 'foods') delete D[k];
      if (!deleted) Object.assign(D, data);
      D.foods = foods; D.water ??= 0; D.steps ??= 0; D.burned ??= 0;
    } else if (kind === 'food'){
      for (const D of Object.values(S.days)) D.foods = (D.foods || []).filter(f => f.id !== key);
      if (!deleted){ const {day: d, ...f} = data; day(d).foods.push(f); }
    } else if (kind === 'lib'){
      S.library = (S.library || []).filter(l => libKey(l.name) !== key);
      if (!deleted) S.library.push(data);
    } else if (kind === 'recipe'){
      S.recipes = (S.recipes || []).filter(r => r.id !== key);
      if (!deleted) S.recipes.push(data);
    } else if (kind === 'photo'){
      if (deleted) await Photos.del(key).catch(() => {});
      else if (data.src) await Photos.put(key, data.src).catch(() => {});
    }
  }

  // ---------- один проход: отправить своё → забрать чужое ----------
  async function pass(){
    let meta = loadMeta();
    const cur = localRecords(), up = [];
    // защита: на устройстве пусто, а по отметкам «всё было» — это не удаление, а новое/очищенное устройство.
    // Ничего не удаляем в облаке, просто скачиваем заново.
    if (cur.size === 0 && Object.keys(meta.synced).length > 0){ meta = {synced: {}, cursor: null}; saveMeta(meta); }
    // 1) отправка
    for (const [k, data] of cur){
      const h = hash(stable(data));
      if (meta.synced[k] !== h){ const [kind, key] = k.split(/\|(.*)/s); up.push({kind, key, data, deleted: false, _k: k, _h: h}); }
    }
    for (const k of Object.keys(meta.synced)){
      if (k.startsWith('photo|')) continue;
      if (!cur.has(k)){ const [kind, key] = k.split(/\|(.*)/s); up.push({kind, key, data: {}, deleted: true, _k: k, _h: null}); }
    }
    // фото: новые — загружаем, удалённые — помечаем
    const pids = photoIds();
    for (const id of pids) if (!meta.synced['photo|' + id]){
      const src = await Photos.get(id).catch(() => null);
      if (src) up.push({kind: 'photo', key: id, data: {src}, deleted: false, _k: 'photo|' + id, _h: 'p'});
    }
    for (const k of Object.keys(meta.synced)) if (k.startsWith('photo|') && !pids.has(k.slice(6)))
      up.push({kind: 'photo', key: k.slice(6), data: {}, deleted: true, _k: k, _h: null});

    for (let i = 0; i < up.length; i += 100){
      const chunk = up.slice(i, i + 100);
      const {error} = await sb.from('records').upsert(chunk.map(({_k, _h, ...r}) => r), {onConflict: 'user_id,kind,key'});
      if (error) throw error;
      for (const r of chunk){ if (r._h) meta.synced[r._k] = r._h; else delete meta.synced[r._k]; }
      saveMeta(meta);
    }

    // 2) получение (с запасом 10 сек назад: время ставит сервер, транзакции могут завершаться не по порядку)
    let changed = false, from = meta.cursor ? new Date(new Date(meta.cursor).getTime() - 10000).toISOString() : null;
    for (;;){
      let q = sb.from('records').select('kind,key,data,deleted,updated_at').order('updated_at', {ascending: true}).limit(500);
      if (from) q = q.gt('updated_at', from);
      const {data: rows, error} = await q;
      if (error) throw error;
      for (const r of rows){
        const k = r.kind + '|' + r.key;
        const h = r.kind === 'photo' ? 'p' : hash(stable(r.data));
        if (r.deleted ? (k in meta.synced) : meta.synced[k] !== h){
          await apply(r); changed = true;
        }
        if (r.deleted) delete meta.synced[k]; else meta.synced[k] = h;
        meta.cursor = r.updated_at;
      }
      saveMeta(meta);
      if (rows.length < 500) break;
      from = rows[rows.length - 1].updated_at;
    }
    if (changed){ migrate(); persist(); render(); }
  }

  function persist(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }

  async function run(){
    if (!sb || !session) return;
    if (running){ again = true; return running; }
    if (!navigator.onLine){ state.status = 'offline'; refreshCard(); return; }
    state.status = 'syncing'; state.error = null; refreshCard();
    running = (async () => {
      try { do { again = false; await pass(); } while (again); state.status = 'idle'; state.last = Date.now();
            if (typeof Notify !== 'undefined') Notify.pushTargets().catch(() => {});
            if (typeof Social !== 'undefined') Social.afterSync().catch(() => {}); }
      catch(e){ console.warn('sync', e); state.status = navigator.onLine ? 'error' : 'offline'; state.error = e.message || String(e); }
      finally { running = null; refreshCard(); }
    })();
    return running;
  }
  function schedule(){ if (!session) return; clearTimeout(timer); timer = setTimeout(run, 2500); }

  function refreshCard(){
    const el = document.getElementById('syncStatus');
    if (el) el.innerHTML = statusText();
  }
  function statusText(){
    if (state.status === 'syncing') return '<span class="spin" style="display:inline-block;width:12px;height:12px;vertical-align:-1px"></span> Синхронизация…';
    if (state.status === 'offline') return 'Нет интернета — изменения сохранены на телефоне и уйдут в облако позже';
    if (state.status === 'error') return `<span style="color:var(--red)">Не удалось синхронизировать</span> · ${esc(translate(state.error))}`;
    if (state.last){ const m = Math.round((Date.now() - state.last) / 60000); return '✓ Всё сохранено в облаке' + (m ? ` · ${m} мин назад` : ''); }
    return '—';
  }

  // есть ли у этого устройства данные, которые ещё не были в этом аккаунте
  const hasLocalData = () => !!S.profile || Object.keys(S.days).length > 0;

  async function afterSignIn(){
    const meta = loadMeta();
    if (!meta.cursor && hasLocalData()){
      // первый вход на этом устройстве, а тут уже есть записи
      const {count} = await sb.from('records').select('key', {count: 'exact', head: true});
      if (count > 0){
        const merge = confirm('В аккаунте уже есть данные, и на этом устройстве тоже.\n\nОК — объединить (записи отсюда добавятся в аккаунт; если один и тот же день есть в обоих местах, останется версия с этого устройства).\nОтмена — заменить данные на этом устройстве данными из аккаунта.');
        if (!merge) await wipeLocal();
      }
    }
    await run();
    // имя из аккаунта, если в профиле его нет (например, профиль заполнили до регистрации)
    const metaName = session?.user?.user_metadata?.name;
    if (S.profile && !S.profile.name && metaName){ S.profile.name = metaName; save(); }
    if (!S.profile && metaName) S.pendingName ||= metaName;
  }

  async function wipeLocal(){
    localStorage.removeItem(KEY);
    // вместе с данными забываем, что уже скачано, — иначе после входа ничего не загрузится заново
    for (const k of Object.keys(localStorage)) if (k.startsWith('tracker.sync.')) localStorage.removeItem(k);
    localStorage.removeItem('tracker.sumSeen');
    await Photos.clear().catch(() => {});
    S = load(); migrate();
  }

  function init(){
    if (!sb) return;
    sb.auth.getSession().then(({data}) => {
      session = data.session;
      if (session){ if (tab === 'auth') afterAuthTab(); run(); }
      render();
    });
    sb.auth.onAuthStateChange((ev, s) => {
      session = s;
      if (ev === 'PASSWORD_RECOVERY') setTimeout(openNewPassword, 300);
      if (ev === 'TOKEN_REFRESHED' || ev === 'SIGNED_OUT') refreshCard();
    });
    addEventListener('online', () => run());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(); });
    setInterval(() => { if (document.visibilityState === 'visible') run(); }, 60000);
  }

  return {init, run, schedule, afterSignIn, wipeLocal, statusText, get session(){ return session; }, get state(){ return state; }};
})();

/* ---------- тексты ошибок по-русски ---------- */
function translate(msg){
  const m = String(msg || '');
  if (/Invalid login credentials/i.test(m)) return 'Неверная почта или пароль';
  if (/already registered|already exists/i.test(m)) return 'Аккаунт с этой почтой уже есть — нажмите «Войти»';
  if (/Password should be at least|weak/i.test(m)) return 'Пароль слишком простой: нужно не меньше 8 символов';
  if (/valid email|invalid format|Unable to validate email/i.test(m)) return 'Проверьте адрес почты';
  if (/rate limit|too many|security purposes/i.test(m)) return 'Слишком много попыток. Подождите минуту и попробуйте снова';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Нет связи с сервером. Проверьте интернет';
  if (/Email not confirmed/i.test(m)) return 'Почта не подтверждена';
  return m;
}

/* ---------- карточка «Аккаунт» в профиле ---------- */
function accountCard(){
  if (!sb) return '';
  const s = Sync.session;
  if (!s) return `
  <h2>Аккаунт</h2>
  <div class="card">
    <div class="row"><div class="ico">☁️</div><div class="grow"><div class="t">Сохраните данные в облаке</div>
    <div class="m">Войдите, чтобы записи не пропали при удалении приложения или смене телефона, и чтобы вести их на нескольких устройствах.</div></div></div>
    <button class="btn" id="accLogin" style="margin-top:12px">Создать аккаунт или войти</button>
    <button class="add" id="accPrivacy" style="margin-top:6px">Что и где хранится</button>
  </div>`;
  return `
  <h2>Аккаунт</h2>
  <div class="card">
    <div class="row"><div class="ico">☁️</div><div class="grow"><div class="t">${esc(s.user.email)}</div>
    <div class="m" id="syncStatus" style="font-size:14px">${Sync.statusText()}</div></div></div>
    <div class="btns" style="margin-top:12px">
      <button class="btn sec sm" id="accSync">Синхронизировать</button>
      <button class="btn ghost sm" id="accLogout">Выйти</button>
    </div>
    <div class="btns" style="margin-top:6px">
      <button class="add" id="accPrivacy">Что и где хранится</button>
      <button class="add" id="accDelete" style="color:var(--red)">Удалить аккаунт</button>
    </div>
  </div>`;
}
function bindAccount(){
  const $ = id => document.getElementById(id);
  if ($('accLogin')) $('accLogin').onclick = () => openLogin('up');
  if ($('accLoginIn')) $('accLoginIn').onclick = () => openLogin('in');
  if ($('accPrivacy')) $('accPrivacy').onclick = openPrivacy;
  if ($('accSync')) $('accSync').onclick = () => Sync.run();
  bindNotify();
  if ($('accLogout')) $('accLogout').onclick = async () => {
    await Sync.run();
    const st = Sync.state.status;
    const msg = st === 'idle'
      ? 'Выйти из аккаунта?\n\nВсё сохранено в облаке. Данные на этом устройстве будут удалены — после входа они загрузятся снова.'
      : 'Внимание: последние изменения ещё НЕ сохранены в облаке (нет связи). Если выйти сейчас, они пропадут.\n\nВсё равно выйти?';
    if (!confirm(msg)) return;
    await Notify.disable().catch(() => {});   // этот телефон больше не получает чужие итоги
    Notify.st.loaded = false;
    Health.st.loaded = false; Health.st.row = null;
    if (typeof Social !== 'undefined') Social.reset();
    await sb.auth.signOut({scope: 'local'}).catch(() => {});
    await Sync.wipeLocal(); localStorage.removeItem('tracker.authSkipped'); openLogin('in');
  };
  if ($('accDelete')) $('accDelete').onclick = async () => {
    if (!confirm('Удалить аккаунт и ВСЕ данные в облаке?\n\nЭто нельзя отменить. Записи на этом устройстве тоже будут удалены.')) return;
    if (prompt('Чтобы подтвердить, напишите: удалить')?.trim().toLowerCase() !== 'удалить') return;
    const {error} = await sb.rpc('delete_my_account');
    if (error) return alert('Не получилось удалить: ' + translate(error.message));
    await sb.auth.signOut({scope: 'local'}).catch(() => {});
    await Sync.wipeLocal(); localStorage.removeItem('tracker.authSkipped'); openLogin('up');
    alert('Аккаунт и все данные удалены.');
  };
}

/* ---------- окна: вход, новый пароль, конфиденциальность ---------- */
// экран регистрации/входа — первый экран приложения; после входа к нему не возвращаемся
let authMode = 'up';
function openLogin(mode){ if (mode) authMode = mode; const M = document.getElementById('modal'); if (M.open) M.close(); tab = 'auth'; render(); scrollTo(0, 0); }
function afterAuthTab(){ tab = S.profile ? 'today' : 'profile'; render(); scrollTo(0, 0); }
function viewAuth(){
  const up = authMode === 'up';
  return `
  ${localStorage.getItem('tracker.pendingInvite') ? `<div class="note g" style="text-align:center;margin-top:18px">👋 Вас пригласили в «Мой план». Зарегистрируйтесь — и вы сразу станете друзьями.</div>` : ''}
  <div style="text-align:center;margin:28px 0 18px">
    <img src="icons/icon-192.png" alt="" width="84" height="84" style="border-radius:22px;box-shadow:0 6px 18px rgba(110,170,60,.25)">
    <h1 style="margin:14px 0 4px">Мой план</h1>
    <p class="sub" style="margin:0">Калории, вес и еда по фото — с планом под вас</p>
  </div>
  <div class="card">
    <div class="seg" id="aMode"><button data-v="up" class="${up?'on':''}">Регистрация</button><button data-v="in" class="${up?'':'on'}">Вход</button></div>
    ${up ? `<label class="field" style="margin-top:14px"><span>Как к вам обращаться</span><input id="aName" placeholder="Имя" autocomplete="given-name" maxlength="30"></label>` : ''}
    <label class="field" ${up ? '' : 'style="margin-top:14px"'}><span>Почта</span><input id="aEmail" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"></label>
    <label class="field"><span>Пароль${up ? ' (не меньше 8 символов)' : ''}</span><input id="aPass" type="password" autocomplete="${up ? 'new-password' : 'current-password'}"></label>
    <div id="aMsg"></div>
    <button class="btn" id="aGo" style="margin-top:10px">${up ? 'Создать аккаунт' : 'Войти'}</button>
    ${up ? '' : '<button class="add" id="aForgot" style="display:block;margin:8px auto 0">Забыли пароль?</button>'}
  </div>
  <p class="m" style="text-align:center;font-size:14px;margin:14px 8px">Ваши записи сохраняются в аккаунте и не пропадут при смене телефона. Друзья их не видят.
    <button class="add" id="aPrivacy" style="padding:0;font-size:14px">Подробнее</button></p>
  <button class="add" id="aSkip" style="display:block;margin:18px auto 0;color:var(--muted);font-weight:400">Продолжить без аккаунта</button>`;
}
function bindAuth(){
  const msg = (t, ok) => aMsg.innerHTML = `<div class="note ${ok ? 'g' : ''}">${t}</div>`;
  const busy = on => { aGo.disabled = on; aGo.style.opacity = on ? .5 : 1; aGo.textContent = on ? 'Подождите…' : (authMode === 'up' ? 'Создать аккаунт' : 'Войти'); };
  document.querySelectorAll('#aMode button').forEach(b => b.onclick = () => { authMode = b.dataset.v; render(); });
  aPrivacy.onclick = openPrivacy;
  aSkip.onclick = () => { localStorage.setItem('tracker.authSkipped', '1'); afterAuthTab(); };
  [aEmail, aPass].forEach(i => i.onkeydown = e => { if (e.key === 'Enter') aGo.click(); });
  if (!navigator.onLine) msg('Нет интернета. Для регистрации нужна сеть — или продолжите без аккаунта и войдите позже в профиле.');
  aGo.onclick = async () => {
    const email = aEmail.value.trim(), password = aPass.value;
    if (authMode === 'up'){
      const nm = aName.value.trim().slice(0, 30);
      if (!nm) return msg('Как к вам обращаться? Напишите имя');
      if (!email || password.length < 8) return msg('Введите почту и пароль не короче 8 символов');
      busy(true);
      const {data, error} = await sb.auth.signUp({email, password, options: {data: {name: nm}}});
      busy(false);
      if (error) return msg(esc(translate(error.message)));
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0){ authMode = 'in'; render(); aEmail.value = email; return msg('Аккаунт с этой почтой уже есть — войдите'); }
      if (!data.session){ authMode = 'in'; render(); aEmail.value = email; return msg('Аккаунт создан. Теперь войдите.', true); }
      // имя — в профиль (если профиль уже есть на устройстве) или в черновик анкеты
      if (S.profile){ S.profile.name ||= nm; save(); } else { S.pendingName = nm; }
      await Sync.afterSignIn(); afterAuthTab();
    } else {
      if (!email || !password) return msg('Введите почту и пароль');
      busy(true);
      const {error} = await sb.auth.signInWithPassword({email, password});
      busy(false);
      if (error) return msg(esc(translate(error.message)));
      await Sync.afterSignIn(); afterAuthTab();
    }
  };
  const fg = document.getElementById('aForgot');
  if (fg) fg.onclick = async () => {
    const email = aEmail.value.trim(); if (!email) return msg('Сначала введите почту');
    const {error} = await sb.auth.resetPasswordForEmail(email, {redirectTo: APP_URL});
    if (error) return msg(esc(translate(error.message)));
    msg('Письмо со ссылкой отправлено. На iPhone ссылка откроется в Safari — там задайте новый пароль, а потом войдите с ним здесь. Если письма нет, проверьте «Спам».', true);
  };
}
function openNewPassword(){
  const M = document.getElementById('modal');
  M.onclose = null;
  M.innerHTML = `
    <h2 style="margin-top:0">Новый пароль</h2>
    <label class="field"><span>Придумайте новый пароль (не меньше 8 символов)</span><input id="npPass" type="password" autocomplete="new-password"></label>
    <div id="npMsg"></div>
    <button class="btn" id="npOk" style="margin-top:12px">Сохранить пароль</button>`;
  M.showModal();
  npOk.onclick = async () => {
    if (npPass.value.length < 8) return npMsg.innerHTML = '<div class="note">Нужно не меньше 8 символов</div>';
    const {error} = await sb.auth.updateUser({password: npPass.value});
    if (error) return npMsg.innerHTML = `<div class="note">${esc(translate(error.message))}</div>`;
    npMsg.innerHTML = '<div class="note g">Пароль изменён. Теперь войдите с ним в приложении на экране «Домой».</div>';
    npOk.textContent = 'Готово'; npOk.onclick = () => { M.close(); Sync.afterSignIn(); render(); };
    history.replaceState(null, '', location.pathname);
  };
}
function openPrivacy(){
  const M = document.getElementById('modal');
  M.onclose = null;
  M.innerHTML = `
    <h2 style="margin-top:0">Что и где хранится</h2>
    <div class="m" style="color:var(--text);line-height:1.5">
      <p><b>Без входа</b> все данные хранятся только на этом устройстве, в памяти браузера. Мы их не видим.</p>
      <p><b>После входа</b> копия ваших записей хранится в облачной базе Supabase (серверы в Ирландии, ЕС): профиль (пол, возраст, рост, вес, цель), записи о еде, вода, шаги, вес и маленькие миниатюры фото еды. Пароль хранится только в зашифрованном виде.</p>
      <p><b>Кто видит:</b> только вы. Правила базы не дают одному пользователю читать записи другого. Друзья ваших данных не видят.</p>
      <p><b>Фото профиля</b> хранится в аккаунте в маленьком размере; друзья видят его в разделе «Друзья».</p>
      <p><b>Удаление:</b> «Профиль → Аккаунт → Удалить аккаунт» стирает аккаунт и все записи в облаке без возможности восстановления.</p>
      <p>Это некоммерческий проект для друзей: без рекламы, без продажи данных, без аналитики.</p>
    </div>
    <button class="btn" id="pvOk" style="margin-top:8px">Понятно</button>`;
  M.showModal();
  pvOk.onclick = () => M.close();
}

Sync.init();

/* ================= Уведомления (этап 2) ================= */
const VAPID_PUBLIC = 'BIXG_5vAQkvD0BGCbddB5gVylIvWueuSEQCN1JKgXXSGs1BmxbFZ6KUU2shP5mTpd9Y2ps3cjHwOBC684pqhklM';   // публичный ключ: им сервер подписывает пуши
const Notify = (() => {
  const st = {prefs: null, subscribed: false, loaded: false, busy: false, msg: ''};
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Moscow'; } catch(e){ return 'Europe/Moscow'; } };
  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
  let lastTargets = '';

  // нормы и имя для текста уведомлений — сервер сам ничего не считает
  function targets(){
    if (!S.profile) return null;
    const c = calc();
    return {name: userName(), kcal: c.kcal, protein: c.protein, water: c.water, steps: c.steps};
  }
  async function pushTargets(force){
    if (!Sync.session || !S.profile) return;
    const t = targets(), key = JSON.stringify(t) + tz();
    if (!force && key === lastTargets) return;
    const {error} = await sb.from('notify_prefs').upsert({user_id: Sync.session.user.id, targets: t, tz: tz(), updated_at: new Date().toISOString()}, {onConflict: 'user_id'});
    if (!error) lastTargets = key;
  }
  async function load(){
    if (!Sync.session) return;
    const {data} = await sb.from('notify_prefs').select('summary_at,summary,weekly,nolog,weigh,weigh_at,social').eq('user_id', Sync.session.user.id).maybeSingle();
    const r0 = (S.profile && S.profile.remind) || {};
    const defaults = {summary_at: '21:00', summary: true, weekly: true, nolog: true, weigh: r0.weigh || 'weekly', weigh_at: r0.weighAt || '08:00', social: true};
    st.prefs = {...defaults};
    for (const k of Object.keys(defaults)) if (data && data[k] != null) st.prefs[k] = data[k];
    // напоминание о взвешивании видно и в центре уведомлений — держим копию в профиле
    if (S.profile && data && (r0.weigh !== st.prefs.weigh || r0.weighAt !== st.prefs.weigh_at)){ S.profile.remind = {...r0, weigh: st.prefs.weigh, weighAt: st.prefs.weigh_at}; save(); }
    if (supported()){
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      st.subscribed = !!sub && Notification.permission === 'granted';
    }
    // подписка есть, а настроек на сервере нет (их раньше не удавалось сохранить) — создаём
    if (st.subscribed && !data){ await savePrefs({}).catch(() => {}); await pushTargets(true).catch(() => {}); }
    st.loaded = true;
  }
  async function enable(){
    if (!supported()) throw new Error('unsupported');
    const perm = await Notification.requestPermission();      // вызывается по нажатию кнопки — так требует iPhone
    if (perm !== 'granted') throw new Error('denied');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64(VAPID_PUBLIC)});
    const j = sub.toJSON();
    const {error} = await sb.from('push_subscriptions').upsert({endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: Sync.session.user.id}, {onConflict: 'endpoint'});
    if (error) throw error;
    await savePrefs({});
    await pushTargets(true);
    st.subscribed = true;
  }
  async function disable(){
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub){ await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe().catch(() => {}); }
    st.subscribed = false;
  }
  async function savePrefs(patch){
    Object.assign(st.prefs, patch);
    const {error} = await sb.from('notify_prefs').upsert({user_id: Sync.session.user.id, ...st.prefs, tz: tz(), updated_at: new Date().toISOString()}, {onConflict: 'user_id'});
    if (error) throw error;
  }
  async function test(){
    const {data, error} = await sb.functions.invoke('notify', {body: {type: 'test'}});
    if (error) throw error;
    return data;
  }
  return {st, supported, load, enable, disable, savePrefs, test, pushTargets};
})();

function notifyCard(){
  if (!sb || !Sync.session) return '';
  const st = Notify.st, nm = userName();
  if (!st.loaded){ Notify.load().then(() => { if (tab === 'profile') render(); }); return `<h2>Уведомления</h2><div class="card"><div class="m">Загрузка…</div></div>`; }
  const head = `<h2>Уведомления</h2>`;
  if (IS_IOS && !STANDALONE) return head + `<div class="card"><div class="row"><div class="ico">🔔</div><div class="grow">
    <div class="t">Сначала установите приложение</div>
    <div class="m">На iPhone уведомления работают только в приложении на экране «Домой»: Safari → Поделиться ⬆︎ → На экран «Домой». Откройте его оттуда и включите уведомления здесь.</div></div></div></div>`;
  if (!Notify.supported()) return head + `<div class="card"><div class="m">Этот браузер не поддерживает уведомления.</div></div>`;
  if (Notification.permission === 'denied') return head + `<div class="card"><div class="m">Уведомления запрещены в настройках. Разрешите их: Настройки iPhone → Уведомления → «Мой план».</div></div>`;
  if (!st.subscribed) return head + `<div class="card">
    <div class="row"><div class="ico">🔔</div><div class="grow"><div class="t">${nm ? esc(nm) + ', п' : 'П'}рисылать итоги дня?</div>
    <div class="m">Вечером — коротко, как прошёл день: калории, белок, вода. По воскресеньям — итоги недели.</div></div></div>
    <button class="btn" id="nOn" style="margin-top:12px">Включить уведомления</button>
    ${st.msg ? `<div class="note">${st.msg}</div>` : ''}</div>`;
  const p = st.prefs, times = [];
  for (let h = 18; h <= 23; h++) for (const m of ['00', '30']) times.push(String(h).padStart(2, '0') + ':' + m);
  const chk = (id, on, label, sub) => `<label class="row" style="gap:12px;padding:8px 0;cursor:pointer"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--green)">
    <div class="grow"><div>${label}</div>${sub ? `<div class="m" style="font-size:13px">${sub}</div>` : ''}</div></label>`;
  return head + `<div class="card">
    <div class="m" style="margin-bottom:6px;font-size:14px">✓ Включены на этом устройстве</div>
    ${chk('nSum', p.summary, 'Итоги дня', 'калории, белок, вода и шаги')}
    <div class="row" style="gap:10px;padding:0 0 6px 34px"><span class="m">в</span><select id="nTime" style="width:auto;padding:8px 12px">${times.map(t => `<option ${t === p.summary_at ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    ${chk('nWeek', p.weekly, 'Итоги недели', 'по воскресеньям вместо итогов дня')}
    ${chk('nNolog', p.nolog, 'Напоминание в 15:00', 'если за день ещё ничего не записано')}
    ${chk('nSocial', p.social, 'От друзей', 'реакции, приглашения и завершённые челленджи')}
    <div class="row" style="gap:10px;padding:8px 0;flex-wrap:wrap"><div class="grow">Взвеситься</div>
      <select id="nWeigh" style="width:auto;padding:8px 12px">
        <option value="off" ${p.weigh === 'off' ? 'selected' : ''}>не напоминать</option>
        <option value="weekly" ${p.weigh === 'weekly' ? 'selected' : ''}>по понедельникам</option>
        <option value="daily" ${p.weigh === 'daily' ? 'selected' : ''}>каждый день</option></select>
      ${p.weigh !== 'off' ? `<span class="m">в</span>${weighTimeSelect('nWeighAt', p.weigh_at || '08:00')}` : ''}</div>
    ${st.msg ? `<div class="note g">${st.msg}</div>` : ''}
    <div class="btns" style="margin-top:10px"><button class="btn sec sm" id="nTest">Прислать пример</button><button class="btn ghost sm" id="nOff">Выключить</button></div>
  </div>`;
}
function bindNotify(){
  const $ = id => document.getElementById(id), st = Notify.st;
  const fail = e => { st.msg = e.message === 'denied' ? 'Вы не разрешили уведомления. Это можно изменить в Настройках iPhone → Уведомления.' : 'Не получилось: ' + esc(translate(e.message)); render(); };
  if ($('nOn')) $('nOn').onclick = async () => { $('nOn').disabled = true; $('nOn').textContent = 'Подключаю…'; st.msg = ''; try { await Notify.enable(); st.msg = 'Готово! Нажмите «Прислать пример», чтобы проверить.'; render(); } catch(e){ fail(e); } };
  if ($('nOff')) $('nOff').onclick = async () => { await Notify.disable().catch(() => {}); st.msg = ''; render(); };
  const save = patch => Notify.savePrefs(patch).catch(fail);
  if ($('nSum')) $('nSum').onchange = e => save({summary: e.target.checked});
  if ($('nTime')) $('nTime').onchange = e => save({summary_at: e.target.value});
  if ($('nWeek')) $('nWeek').onchange = e => save({weekly: e.target.checked});
  if ($('nNolog')) $('nNolog').onchange = e => save({nolog: e.target.checked});
  if ($('nSocial')) $('nSocial').onchange = e => save({social: e.target.checked});
  if ($('nWeigh')) $('nWeigh').onchange = e => { setRemind({weigh: e.target.value}); render(); };
  if ($('nWeighAt')) $('nWeighAt').onchange = e => setRemind({weighAt: e.target.value});
  if ($('nTest')) $('nTest').onclick = async () => {
    $('nTest').disabled = true; $('nTest').textContent = 'Отправляю…';
    try {
      await Notify.pushTargets(true);
      const r = await Notify.test();
      st.msg = r.sent ? 'Отправлено — уведомление придёт через пару секунд.' : 'Сервер не нашёл подписку этого устройства. Выключите и включите уведомления снова.';
    } catch(e){ st.msg = 'Не получилось: ' + esc(translate(e.message)); }
    render();
  };
}

/* ================= Apple «Здоровье» через «Команды» ================= */
const HEALTH_URL = SB_URL + '/functions/v1/health';
const Health = {st: {loaded: false, row: null}};
async function healthLoad(){
  if (!Sync.session) return;
  const {data} = await sb.from('health_tokens').select('created_at,last_used,last_data').eq('user_id', Sync.session.user.id).maybeSingle();
  Health.st.row = data || null; Health.st.loaded = true;
}
function healthCard(){
  if (typeof sb === 'undefined' || !sb) return '';
  const head = '<h2>Apple «Здоровье»</h2>';
  if (!Sync.session) return head + `<div class="card"><div class="m">Синхронизация со «Здоровьем» работает через аккаунт — войдите в профиле.</div></div>`;
  if (!Health.st.loaded){ healthLoad().then(() => { if (tab === 'profile') render(); }); return head + `<div class="card"><div class="m">Загрузка…</div></div>`; }
  const r = Health.st.row;
  if (!r) return head + `<div class="card"><div class="row"><div class="ico">❤️</div><div class="grow"><div class="t">Шаги и вес из «Здоровья»</div>
    <div class="m">Команда iPhone раз в день передаст шаги и вес в «Мой план». Настройка — 3 минуты.</div></div></div>
    <button class="btn" id="hConnect" style="margin-top:12px">Подключить</button></div>`;
  const d = r.last_data;
  return head + `<div class="card"><div class="row"><div class="ico">❤️</div><div class="grow"><div class="t">Подключено</div>
    <div class="m" style="font-size:14px">${r.last_used ? `Последняя передача: ${new Date(r.last_used).toLocaleString('ru-RU', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'})}${d ? ` · ${[d.steps != null ? n0(d.steps) + ' шагов' : '', d.weight != null ? n1(d.weight) + ' кг' : ''].filter(Boolean).join(', ')}` : ''}` : 'Данных пока не было — запустите команду на iPhone.'}</div></div></div>
    <div class="btns" style="margin-top:12px"><button class="btn sec sm" id="hGuide">Инструкция</button><button class="btn ghost sm" id="hOff">Отключить</button></div></div>`;
}
function bindHealth(){
  const $ = id => document.getElementById(id);
  if ($('hConnect')) $('hConnect').onclick = async () => {
    const raw = crypto.getRandomValues(new Uint8Array(24)), token = btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))].map(b => b.toString(16).padStart(2, '0')).join('');
    const {error} = await sb.from('health_tokens').upsert({user_id: Sync.session.user.id, token_hash: hash}, {onConflict: 'user_id'});
    if (error) return alert('Не получилось: ' + translate(error.message));
    try { localStorage.setItem('tracker.healthToken', token); } catch(e){}
    await healthLoad(); render(); openHealthGuide(token);
  };
  if ($('hGuide')) $('hGuide').onclick = () => {
    const tk = localStorage.getItem('tracker.healthToken');
    if (tk) return openHealthGuide(tk);
    if (confirm('Ключ хранится только на устройстве, где вы подключали «Здоровье». Создать новый ключ? Старая команда перестанет работать — в ней нужно будет заменить ключ.')) { Health.st.row = null; render(); setTimeout(() => document.getElementById('hConnect')?.click(), 50); }
  };
  if ($('hOff')) $('hOff').onclick = async () => {
    if (!confirm('Отключить «Здоровье»? Команда на iPhone перестанет передавать данные. Уже полученные шаги и вес останутся.')) return;
    await sb.from('health_tokens').delete().eq('user_id', Sync.session.user.id);
    try { localStorage.removeItem('tracker.healthToken'); } catch(e){}
    Health.st.row = null; render();
  };
}
function openHealthGuide(token){
  const M = document.getElementById('modal'); M.onclose = null;
  const copy = async (txt, btn) => { try { await navigator.clipboard.writeText(txt); btn.textContent = 'Скопировано ✓'; } catch(e){ prompt('Скопируйте:', txt); } };
  const step = (n, html) => `<div class="hstep"><span class="trn">${n}</span><div class="grow">${html}</div></div>`;
  M.innerHTML = `<div class="sheethead"><button id="hgClose" aria-label="Закрыть">✕</button></div>
    <h1 style="margin-top:0">❤️ Подключение «Здоровья»</h1>
    <p class="sub">Сделаем команду в приложении «Команды» на iPhone. Она возьмёт шаги и вес из «Здоровья» и отправит их сюда.</p>
    <div class="card">
      <div class="label">Ваш личный ключ</div>
      <div class="hkey">${esc(token)}</div>
      <button class="btn sec sm" id="hgCopyKey">Скопировать ключ</button>
      <div class="m" style="font-size:12px;margin-top:6px">Никому не пересылайте: по ключу можно записать шаги в ваш дневник.</div>
    </div>
    <div class="card" style="border-color:var(--green)">
      <div class="label" style="color:var(--green-d)">iOS 27 — проще всего</div>
      ${step('★', `Скопируйте готовое описание команды — в нём уже ваш ключ:<div class="btns" style="margin-top:8px"><button class="btn sm" id="hgCopyRu">Описание по-русски</button><button class="btn ghost sm" id="hgCopyEn">In English</button></div>
        <div style="margin-top:8px">Откройте <b>«Команды»</b> → <b>＋</b> → выберите создание команды <b>по описанию</b> (поле «Опишите, что должна делать команда») → вставьте текст. Проверьте, что получились действия: <b>Найти образцы здоровья (Шаги, сегодня)</b> → <b>Вычислить статистику (Сумма)</b> → <b>Получить содержимое URL (POST)</b>.</div>
        <div style="margin-top:8px">Запуск каждый день: в настройках команды (ⓘ или «Детали») добавьте <b>условие запуска «Время суток» — 21:30, ежедневно</b>, без подтверждения. Если не нашли — пришлите скриншот.</div>`)}
    </div>
    <div class="label" style="margin:14px 4px 0">Вручную (iOS 26 и раньше, или если описание не сработало)</div>
    <div class="card">
      ${step(1, 'Откройте <b>«Команды»</b> → <b>＋</b> (новая команда). Вверху нажмите на название и назовите её <b>«Мой план — Здоровье»</b>.')}
      ${step(2, 'Нажмите <b>«Добавить действие»</b>, в поиске наберите <b>«образцы»</b> → <b>«Найти образцы здоровья»</b>. В действии нажмите на синее слово типа и выберите <b>«Шаги»</b>. Затем <b>«Добавить фильтр»</b> → <b>«Дата начала»</b> → <b>«сегодня»</b>.')}
      ${step(3, 'Ниже добавьте действие <b>«Вычислить статистику»</b> (поиск: «статистик»). Выберите <b>«Сумма»</b>.')}
      ${step(4, `Добавьте действие <b>«Текст»</b>. Нажмите в поле, удалите пример и вставьте ссылку:<button class="btn sec sm" id="hgCopyLink" style="margin-top:8px">Скопировать ссылку с ключом</button>
        <div style="margin-top:8px">Поставьте курсор <b>в самый конец</b> (после <b>steps=</b>) и над клавиатурой нажмите синюю кнопку <b>«Статистика»</b> — она встанет прямо после «steps=».</div>`)}
      ${step(5, 'Добавьте <b>«Получить содержимое URL»</b> — он сам возьмёт «Текст» как адрес. Нажмите <b>стрелку «›»</b> у действия → <b>Метод</b> → <b>POST</b>.')}
      ${step(6, 'По желанию добавьте <b>«Показать результат»</b> — будет видно ответ «шаги … сохранены».')}
      ${step(7, 'Нажмите <b>▶</b> внизу. iPhone спросит доступ к «Здоровью» — <b>разрешите шаги</b>. Должно появиться: «„Мой план“: шаги … сохранены».')}
      ${step(8, 'Вкладка <b>«Автоматизация»</b> → <b>＋</b> → <b>«Время суток»</b> → например <b>21:30</b>, <b>Ежедневно</b> → <b>«Запускать сразу»</b> → <b>Далее</b> → выберите команду «Мой план — Здоровье». Можно сделать вторую на 14:00.')}
    </div>
    <div class="m" style="font-size:12px">Данные появятся в «Дневнике» и «Тренировках» при следующем открытии приложения. Отключить можно в профиле.</div>
    <button class="btn" id="hgDone" style="margin-top:12px">Готово</button>`;
  M.showModal();
  hgClose.onclick = hgDone.onclick = () => M.close();
  hgCopyKey.onclick = () => copy(token, hgCopyKey);
  hgCopyLink.onclick = () => copy(HEALTH_URL + '?token=' + encodeURIComponent(token) + '&steps=', hgCopyLink);
  const link = HEALTH_URL + '?token=' + encodeURIComponent(token) + '&steps=';
  hgCopyRu.onclick = () => copy(`Назови команду «Мой план — Здоровье». Найди в приложении «Здоровье» все образцы типа «Шаги» с датой начала сегодня, вычисли их сумму. Затем отправь POST-запрос (действие «Получить содержимое URL», метод POST) на адрес, который состоит из текста ${link} и сразу после него — суммы шагов без пробелов. В конце покажи результат запроса.`, hgCopyRu);
  hgCopyEn.onclick = () => copy(`Name the shortcut "Moy Plan Health". Find all Health samples of type Steps where Start Date is today and calculate their sum. Then send a POST request (Get Contents of URL, method POST) to a URL made of the text ${link} immediately followed by the step sum, with no spaces. Finally show the result of the request.`, hgCopyEn);
}

// время напоминания «взвеситься»: шаг 15 минут (так работает расписание на сервере)
function weighTimeSelect(id, val){
  const opts = [];
  for (let h = 5; h <= 23; h++) for (const m of ['00', '15', '30', '45']) opts.push(String(h).padStart(2, '0') + ':' + m);
  return `<select id="${id}" style="width:auto;padding:8px 12px">${opts.map(t => `<option ${t === val ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
}
function remindPrefs(){
  const r = (S.profile && S.profile.remind) || {}, p = (typeof Notify !== 'undefined' && Notify.st.loaded && Notify.st.prefs) || null;
  return {weigh: r.weigh || p?.weigh || 'weekly', weighAt: r.weighAt || p?.weigh_at || '08:00'};
}
// меняем и в профиле (центр уведомлений), и на сервере (пуш-напоминание)
function setRemind(patch){
  if (!S.profile) return;
  S.profile.remind = {...remindPrefs(), ...patch}; save();
  if (typeof Notify !== 'undefined' && typeof sb !== 'undefined' && sb && Sync.session){
    const P = {weigh: S.profile.remind.weigh, weigh_at: S.profile.remind.weighAt};
    if (Notify.st.prefs) Object.assign(Notify.st.prefs, P);
    sb.from('notify_prefs').upsert({user_id: Sync.session.user.id, ...P, updated_at: new Date().toISOString()}, {onConflict: 'user_id'}).then(() => {}, () => {});
  }
  if (typeof updateBell === 'function') updateBell();
}
