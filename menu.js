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

async function menuLoad(reset){
  if (typeof sb === 'undefined' || !sb) { MENU.err = 'Каталог 1000.menu доступен на сайте приложения'; return; }
  const key = MENU.q + '|' + MENU.cat;
  if (reset || key !== MENU.key){ MENU.items = []; MENU.done = false; MENU.key = key; }
  if (MENU.loading || MENU.done) return;
  MENU.loading = true; MENU.err = '';
  try {
    let q = sb.from('menu_recipes').select(MENU_COLS).not('kcal', 'is', null).order('score', {ascending: false}).range(MENU.items.length, MENU.items.length + 39);
    const words = MENU.q.trim().toLowerCase().split(/\s+/).filter(w => w.length > 1);
    for (const w of words) q = q.ilike('name', `%${w}%`);
    if (MENU.cat) q = q.eq('cat', MENU.cat);
    const {data, error} = await q;
    if (error) throw error;
    if (key !== MENU.key) return;           // пока грузили, запрос поменялся
    MENU.items.push(...data);
    if (data.length < 40) MENU.done = true;
  } catch(e){ MENU.err = navigator.onLine ? 'Не удалось загрузить рецепты: ' + translate(e.message || String(e)) : 'Нет интернета — каталог 1000.menu загрузится, когда появится связь. Пока доступны «Наши» рецепты.'; }
  finally { MENU.loading = false; }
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
  ${MENU.err ? `<div class="note">${esc(MENU.err)}</div>` : ''}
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
    const {data, error} = await sb.from('menu_recipes').select('*').eq('id', m.id).maybeSingle();
    if (error) throw error; if (data) full = data;
  } catch(e){}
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
  if (typeof sb === 'undefined' || !sb || q.trim().length < 3 || !navigator.onLine) return [];
  let qq = sb.from('menu_recipes').select(MENU_COLS).not('kcal', 'is', null).order('score', {ascending: false}).limit(15);
  for (const w of q.trim().toLowerCase().split(/\s+/).filter(w => w.length > 1)) qq = qq.ilike('name', `%${w}%`);
  try { const {data} = await qq; return data || []; } catch(e){ return []; }
}
