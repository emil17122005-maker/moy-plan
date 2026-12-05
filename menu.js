/* Рецепты 1000.menu (с разрешения сайта): каталог с фото в Supabase, фото — через наш адрес /m-img/. */

const MENU = {q: '', cat: '', items: [], loading: false, done: false, err: '', cats: [], key: ''};
const MENU_COLS = 'id,url,name,image,cat,kcal,p,f,c,portion_g,servings,time_min,rating,votes';

function menuImg(m, size = 380){
  if (!m.image) return '';
  return m.image.replace(/\/res\/\d+\//, `/res/${size}/`);   // напрямую с 1000.menu (с разрешения сайта)
}
const menuPortion = m => { const g = m.portion_g || 100, k = g / 100; return {g, kcal: (m.kcal || 0) * k, p: (m.p || 0) * k, f: (m.f || 0) * k, c: (m.c || 0) * k}; };
function menuFood(m){
  return {name: m.name, per100: {kcal: +m.kcal || 0, p: +m.p || 0, f: +m.f || 0, c: +m.c || 0, fb: 0}, portionG: m.portion_g || 100, unit: 'порция', src: '1000menu'};
}

/* Снимок популярных рецептов (menu-top.json, лежит на сайте): первый экран и категории открываются сразу,
   без запросов к Supabase — в России он работает через Cloudflare и иногда отвечает очень долго. */
let MENU_SNAP = null, MENU_SNAP_ROWS = null;
function menuSnap(){
  return MENU_SNAP ||= fetch('menu-top.json').then(r => r.ok ? r.json() : null).then(d => d && d.rows.map(r => ({
    id: r[0], url: 'https://1000.menu/' + r[1], name: r[2], image: r[3] ? (/^https?:/.test(r[3]) ? r[3] : 'https://static.1000.menu/res/380/' + r[3]) : '',
    cat: d.cats[r[4]] || '', kcal: r[5], p: r[6], f: r[7], c: r[8], portion_g: r[9], servings: r[10], time_min: r[11], rating: r[12], votes: r[13]
  }))).then(rows => (MENU_SNAP_ROWS = rows)).catch(() => { MENU_SNAP = null; return null; });
}
const menuWords = q => q.trim().toLowerCase().split(/\s+/).filter(w => w.length > 1);
const yo = s => s.replace(/ё/g, 'е');
function snapFind(rows, q, cat){
  const ws = menuWords(q).map(yo);
  return rows.filter(m => (!cat || m.cat === cat) && ws.every(w => yo(m.name.toLowerCase()).includes(w)));
}
// запрос к Supabase с ограничением по времени и одной повторной попыткой
async function sbTimed(build, ms = 8000, tries = 2){
  let last;
  for (let i = 0; i < tries; i++){
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms);
    try { const {data, error} = await build().abortSignal(ctl.signal); if (error) throw error; return data; }
    catch(e){ last = ctl.signal.aborted ? new Error('timeout') : e; }
    finally { clearTimeout(tm); }
  }
  throw last;
}
async function menuLoad(reset){
  const key = MENU.q + '|' + MENU.cat;
  if (reset || key !== MENU.key){ MENU.items = []; MENU.done = false; MENU.key = key; MENU.local = false; }
  if (MENU.done || (MENU.loading && MENU.loadingKey === key)) return;   // запрос сменился — старый ответ просто отбросим
  MENU.loading = true; MENU.loadingKey = key; MENU.err = '';
  // поиск: сразу показываем совпадения среди сохранённых рецептов, ответ сервера заменит их полным списком
  let prelim = false;
  if (MENU.q.trim() && !MENU.items.length && MENU_SNAP_ROWS){ MENU.items = snapFind(MENU_SNAP_ROWS, MENU.q, MENU.cat).slice(0, 40); prelim = true; }
  try {
    // первая страница «Популярного» и категорий — из снимка на сайте
    if (!MENU.items.length && !MENU.q.trim()){
      const snap = await menuSnap();
      if (key !== MENU.key) return;
      const list = snap && (MENU.cat ? snap.filter(m => m.cat === MENU.cat) : snap.slice(0, 40));
      if (list && list.length){ MENU.items.push(...list.slice(0, 40)); if (list.length < 40) MENU.done = true; return; }
    }
    if (typeof sb === 'undefined' || !sb) throw new Error('offline');
    const data = await sbTimed(() => {
      let q = sb.from('menu_recipes').select(MENU_COLS).not('kcal', 'is', null).order('score', {ascending: false}).range(MENU.items.length, MENU.items.length + 39);
      for (const w of menuWords(MENU.q)) q = q.ilike('name', `%${w}%`);
      if (MENU.cat) q = q.eq('cat', MENU.cat);
      return q;
    });
    if (key !== MENU.key) return;           // пока грузили, запрос поменялся
    if (prelim) MENU.items = [];
    const have = new Set(MENU.items.map(m => m.id));
    MENU.items.push(...data.filter(m => !have.has(m.id)));
    if (data.length < 40) MENU.done = true;
  } catch(e){
    if (key !== MENU.key) return;
    // сеть не ответила — ищем среди сохранённых популярных рецептов
    if (prelim) MENU.items = [];
    const snap = MENU.q.trim() && !MENU.items.length ? await menuSnap() : null;
    const found = snap ? snapFind(snap, MENU.q, MENU.cat) : [];
    if (found.length){ MENU.items = found.slice(0, 60); MENU.done = true; MENU.local = true; MENU.err = 'Сеть отвечает медленно — показываю совпадения среди популярных рецептов. Попробуйте ещё раз чуть позже, чтобы искать по всему каталогу.'; }
    else MENU.err = !navigator.onLine ? 'Нет интернета — каталог 1000.menu загрузится, когда появится связь. Пока доступны «Наши» рецепты.'
      : /timeout|abort|fetch|network/i.test(e.message || '') ? 'Сеть отвечает медленно — не получилось загрузить рецепты. Нажмите «Повторить».' : 'Не удалось загрузить рецепты: ' + translate(e.message || String(e));
  }
  finally { if (MENU.loadingKey === key) MENU.loading = false; }
}
async function menuCats(){
  if (MENU.cats.length) return;
  try { const r = await fetch('menu-cats.json'); if (r.ok) MENU.cats = await r.json(); } catch(e){}
}

/* ---------- список (вкладка «Еда», режим 1000.menu) ---------- */
function viewMenuList(){
  let rows = MENU.items.map(m => ({m, pp: menuPortion(m)}));
  if (RX.f.has('k400')) rows = rows.filter(x => x.pp.kcal <= 400);
  if (RX.f.has('prot')) rows = rows.filter(x => x.pp.p >= 25);
  if (RX.f.has('fast')) rows = rows.filter(x => (x.m.time_min || 999) <= 20);
  MENU_ROWS = rows.map(x => x.m);
  return `
  ${MENU.cats.length ? `<div class="lib" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px">
    <button data-mcat="" style="${!MENU.cat ? 'background:var(--green);color:#fff;border-color:var(--green)' : ''};white-space:nowrap">Популярное</button>
    ${MENU.cats.map(c => `<button data-mcat="${esc(c)}" style="${MENU.cat === c ? 'background:var(--green);color:#fff;border-color:var(--green)' : ''};white-space:nowrap">${esc(c)}</button>`).join('')}</div>` : ''}
  ${MENU.err ? `<div class="note">${esc(MENU.err)}${!MENU.local ? ' <button class="btn ghost sm" id="mRetry" style="margin-top:8px">Повторить</button>' : ''}</div>` : ''}
  <div class="mgrid">${rows.map(({m, pp}, i) => `<div class="mcard" data-mr="${i}">
      <div class="mimg">${m.image ? `<img loading="lazy" src="${menuImg(m)}" alt="">` : ''}</div>
      <div class="mbody"><div class="mt">${esc(m.name)}</div>
      <div class="m" style="font-size:12px">${n0(pp.kcal)} ккал · Б ${n0(pp.p)} Ж ${n0(pp.f)} У ${n0(pp.c)}</div>
      <div class="m" style="font-size:12px">${m.time_min ? `⏱ ${m.time_min >= 60 ? Math.floor(m.time_min / 60) + ' ч ' + (m.time_min % 60 ? m.time_min % 60 + ' мин' : '') : m.time_min + ' мин'}` : ''}${m.rating ? ` · ★ ${String(m.rating).replace('.', ',')}` : ''}</div></div>
    </div>`).join('')}</div>
  ${MENU.loading ? '<div class="status"><div class="spin"></div>Загружаю…</div>' : ''}
  ${!MENU.loading && !rows.length && !MENU.err ? '<div class="empty">Ничего не нашлось — попробуйте другое слово.</div>' : ''}
  ${!MENU.done && MENU.items.length && !MENU.loading ? '<button class="btn ghost" id="mMore" style="margin:6px 0 10px">Показать ещё</button>' : ''}
  <div class="m" style="font-size:12px;text-align:center;margin:10px 0">Рецепты и фото — <a href="https://1000.menu" target="_blank" rel="noopener" style="color:var(--green-d)">1000.menu</a></div>`;
}
let MENU_ROWS = [];
function bindMenuList(){
  document.querySelectorAll('[data-mcat]').forEach(b => b.onclick = () => { MENU.cat = b.dataset.mcat; menuLoad(true).then(render); render(); });
  document.querySelectorAll('[data-mr]').forEach(el => el.onclick = () => openMenuRecipe(MENU_ROWS[+el.dataset.mr]));
  const rt = document.getElementById('mRetry');
  if (rt) rt.onclick = () => { MENU.err = ''; menuLoad().then(render); render(); };
  const more = document.getElementById('mMore');
  if (more) more.onclick = () => { menuLoad().then(render); render(); };
  if (!MENU.items.length && !MENU.loading && !MENU.err && !MENU.done) menuLoad().then(() => { if (tab === 'food') render(); });
  if (!MENU.cats.length) menuCats().then(() => { if (tab === 'food' && MENU.cats.length) render(); });
}

/* ---------- карточка рецепта 1000.menu ---------- */
async function openMenuRecipe(m, meal){
  const M = document.getElementById('modal');
  M.onclose = null;
  M.innerHTML = `<h2 style="margin-top:0">${esc(m.name)}</h2><div class="status"><div class="spin"></div>Загружаю рецепт…</div>`;
  if (!M.open) M.showModal();
  let full = m;
  try {
    const data = await sbTimed(() => sb.from('menu_recipes').select('*').eq('id', m.id).maybeSingle(), 7000);
    if (data) full = data;
  } catch(e){}   // сеть медленная — покажем то, что уже есть в списке, и ссылку на полный рецепт
  const pp = menuPortion(full), food = menuFood(full);
  const steps = (full.steps || []), ings = (full.ingredients || []);
  const short = steps.slice(0, 6).map(s => s.length > 240 ? s.slice(0, 237).replace(/\s+\S*$/, '') + '…' : s);
  openAmount(food, meal, {
    top: full.image ? `<img src="${menuImg(full, 640)}" alt="" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:18px;margin-bottom:12px;background:#eee">` : '',
    note: `1 порция ≈ ${n0(pp.g)} г · ${n0(pp.kcal)} ккал · Б ${n0(pp.p)} Ж ${n0(pp.f)} У ${n0(pp.c)}${full.servings ? ` · ${full.servings} ${plural(full.servings, ['порция','порции','порций'])}` : ''}${full.time_min ? ` · ${full.time_min} мин` : ''}`,
    extra: `
      ${ings.length ? `<details open style="margin-top:12px"><summary class="t" style="cursor:pointer">Ингредиенты</summary><div style="margin-top:6px">${ings.map(x => {
        const [n, q] = x.split(/\s+-\s+(?=[^-]*$)/); return `<div class="kv"><span style="color:var(--text)">${esc(n)}</span><span>${esc(q || '')}</span></div>`; }).join('')}</div></details>` : ''}
      ${short.length ? `<details style="margin-top:8px"><summary class="t" style="cursor:pointer">Как готовить коротко</summary><ol style="padding-left:20px;margin:8px 0;line-height:1.5">${short.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
        ${steps.length > 6 ? `<div class="m" style="font-size:13px">Ещё ${steps.length - 6} ${plural(steps.length - 6, ['шаг','шага','шагов'])} — в полном рецепте.</div>` : ''}</details>` : ''}
      <a class="btn ghost" style="display:block;text-align:center;text-decoration:none;margin-top:12px" href="${esc(full.url)}" target="_blank" rel="noopener">Полный рецепт с фото шагов на 1000.menu ↗</a>
      <div class="m" style="font-size:12px;margin-top:6px">Рецепт, фото и КБЖУ — 1000.menu. КБЖУ указаны на 100 г готового блюда по данным сайта.</div>`
  });
}

/* ---------- в общий поиск: результаты 1000.menu подгружаются следом ---------- */
async function menuSearch(q){
  if (q.trim().length < 3) return [];
  const local = async () => { const s = await menuSnap(); return s ? snapFind(s, q).slice(0, 15) : []; };
  if (typeof sb === 'undefined' || !sb || !navigator.onLine) return local();
  try {
    return await sbTimed(() => {
      let qq = sb.from('menu_recipes').select(MENU_COLS).not('kcal', 'is', null).order('score', {ascending: false}).limit(15);
      for (const w of menuWords(q)) qq = qq.ilike('name', `%${w}%`);
      return qq;
    }, 6000, 1);
  } catch(e){ return local(); }
}
