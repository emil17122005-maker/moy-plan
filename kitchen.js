/* Этап 4: справочник продуктов, поиск, рецепты, конструктор блюд, штрихкоды. */

const ING = Object.fromEntries(INGREDIENTS.map(([key, name, cat, kcal, p, f, c, fb, unit, ug]) => [key, {key, name, cat, kcal, p, f, c, fb, unit, ug}]));
const CAT_EMOJI = {'Завтраки':'🍳','Супы':'🍲','Горячее':'🍗','Гарниры':'🍚','Салаты':'🥗','Перекусы':'🥜','Десерты':'🍰','Напитки':'🥤'};
const R_CATS = ['Все', ...Object.keys(CAT_EMOJI)];
const R_FILTERS = [['k400','до 400 ккал'],['prot','Много белка'],['fast','Быстро'],['veg','Без мяса'],['fit','Под мой остаток']];

/* ---------- расчёты ---------- */
const N0 = () => ({kcal: 0, p: 0, f: 0, c: 0, fb: 0});
const r1 = x => Math.round(x * 10) / 10;
function per100Of(it){ return it.key ? ING[it.key] : it; }
function recipeTotals(r){
  const t = N0(); let g = 0;
  for (const it of r.items){ const x = per100Of(it); if (!x) continue; for (const k of Object.keys(t)) t[k] += (x[k] || 0) * it.g / 100; g += it.g; }
  return {t, rawG: g};
}
// рецепт → «продукт»: КБЖУ на 100 г готового блюда и вес порции
function recipeAsFood(r){
  const {t, rawG} = recipeTotals(r);
  const total = r.cooked || rawG || 1, per100 = {};
  for (const k of Object.keys(t)) per100[k] = t[k] / total * 100;
  const portion = {}; for (const k of Object.keys(t)) portion[k] = t[k] / r.s;
  return {name: r.name, per100, portionG: Math.round(total / r.s), unit: 'порция', portion, src: 'recipe'};
}
const isVeg = r => r.items.every(it => !it.key || !['Мясо', 'Рыба'].includes(ING[it.key]?.cat));
const catalog = () => RECIPES.map((r, idx) => ({id: 'c' + idx, name: r.n, base: r.base, cat: r.cat, t: r.t, s: r.s, steps: r.st, items: r.i.map(([key, g]) => ({key, g})), catalog: true}));
let CATALOG = null;
const getCatalog = () => CATALOG ||= catalog();
const myRecipes = () => (S.recipes ||= []);

/* ---------- единый поиск по всем источникам ---------- */
function searchAll(q){
  q = q.trim().toLowerCase(); if (q.length < 2) return [];
  const has = s => s.toLowerCase().includes(q), out = [];
  for (const r of myRecipes()) if (has(r.name)) out.push({type: 'Мой рецепт', food: recipeAsFood(r)});
  for (const l of S.library || []) if (has(l.name)) out.push({type: l.code ? 'Штрихкод' : 'Мои продукты', food: libAsFood(l)});
  for (const r of getCatalog()) if (has(r.name)) out.push({type: 'Рецепт', food: recipeAsFood(r), recipe: r});
  for (const x of INGREDIENTS) if (has(x[1])) { const i = ING[x[0]]; out.push({type: 'Продукт', food: {name: i.name, per100: i, portionG: i.ug || 100, unit: i.unit, src: 'ingredient'}}); }
  for (const d of FOOD_DB) if (has(d[1])) out.push({type: 'Блюдо', food: {name: d[1], per100: {kcal: d[3], p: d[4], f: d[5], c: d[6], fb: d[7]}, portionG: d[2], unit: 'порция', src: 'db'}});
  // сначала названия, которые начинаются с запроса, потом продукты и блюда, потом рецепты
  const rank = r => (r.food.name.toLowerCase().startsWith(q) ? 0 : 10) + ({'Мои продукты': 0, 'Штрихкод': 0, 'Мой рецепт': 1, 'Продукт': 2, 'Блюдо': 3, 'Рецепт': 4}[r.type] ?? 5);
  return out.map((r, i) => [r, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]).slice(0, 40);
}
function libAsFood(l){
  if (l.g) return {name: l.name, per100: {kcal: l.kcal / l.g * 100, p: l.p / l.g * 100, f: l.f / l.g * 100, c: l.c / l.g * 100, fb: (l.fb || 0) / l.g * 100}, portionG: l.g, unit: 'порция', src: l.code ? 'barcode' : 'library'};
  return {name: l.name, portion: {kcal: l.kcal, p: l.p, f: l.f, c: l.c, fb: l.fb || 0}, unit: 'порция', src: 'library'};
}

/* ---------- окно «сколько добавить» ---------- */
function openAmount(food, meal, opts = {}){
  const M = document.getElementById('modal');
  M.onclose = null;
  const byGrams = !!food.per100;
  const st = {meal: meal || mealByTime(), qty: byGrams ? (food.portionG || 100) : 1};
  const calcQ = () => {
    const o = {};
    for (const k of ['kcal','p','f','c','fb']) o[k] = byGrams ? (food.per100[k] || 0) * st.qty / 100 : (food.portion[k] || 0) * st.qty;
    return o;
  };
  const quick = byGrams
    ? (food.unit && food.portionG ? [[0.5, '½ ' + food.unit], [1, '1 ' + food.unit], [2, '2 ' + (food.unit === 'порция' ? 'порции' : food.unit)]].map(([m, l]) => [Math.round(food.portionG * m), l]) : [[50,'50 г'],[100,'100 г'],[200,'200 г']])
    : [[0.5,'½'],[1,'1'],[1.5,'1,5'],[2,'2']];
  const draw = () => {
    const v = calcQ();
    M.innerHTML = `
      ${opts.top || ''}<h2 style="margin-top:0">${esc(food.name)}</h2>
      ${opts.note ? `<div class="m" style="font-size:13px;margin:-6px 0 8px">${opts.note}</div>` : ''}
      <label class="field"><span>${byGrams ? 'Сколько граммов' : 'Сколько порций'}</span>
        <div class="row" style="gap:8px"><input id="aQ" inputmode="decimal" value="${String(st.qty).replace('.', ',')}"></div></label>
      <div class="btns">${quick.map(([q, l]) => `<button class="btn ghost sm" data-q="${q}">${l}</button>`).join('')}</div>
      <div class="sum4"><div><b>${n0(v.kcal)}</b><span>ккал</span></div><div><b>${n1(v.p)}</b><span>белки</span></div><div><b>${n1(v.f)}</b><span>жиры</span></div><div><b>${n1(v.c)}</b><span>углев.</span></div></div>
      ${byGrams ? `<div class="m" style="font-size:13px">На 100 г: ${n0(food.per100.kcal)} ккал · Б ${n1(food.per100.p)} · Ж ${n1(food.per100.f)} · У ${n1(food.per100.c)}</div>` : ''}
      <div class="field"><span>Приём пищи</span><div class="seg" id="aMeal">${Object.entries(MEALS).map(([m, n]) => `<button data-v="${m}" class="${m === st.meal ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      ${opts.extra || ''}
      <div class="grid2" style="margin-top:12px"><button class="btn ghost" id="aCancel">Отмена</button><button class="btn" id="aAdd">В дневник</button></div>`;
    aQ.onchange = () => { st.qty = Math.max(0, num(aQ.value)); draw(); };
    M.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { st.qty = +b.dataset.q; draw(); });
    M.querySelectorAll('#aMeal button').forEach(b => b.onclick = () => { st.meal = b.dataset.v; draw(); });
    aCancel.onclick = () => M.close();
    aAdd.onclick = () => {
      if (!st.qty) return alert('Укажите количество');
      const v = calcQ();
      day(cur).foods.push({id: newId(), meal: st.meal, name: food.name, g: byGrams ? st.qty : (food.portionG ? Math.round(food.portionG * st.qty) : 0),
        kcal: Math.round(v.kcal), p: r1(v.p), f: r1(v.f), c: r1(v.c), fb: r1(v.fb), src: food.src || 'search'});
      save(); M.close(); if (tab !== 'today'){ tab = 'today'; } render();
    };
    if (opts.bind) opts.bind(M);
  };
  draw(); if (!M.open) M.showModal();
}

/* ---------- поиск ---------- */
function openSearch(meal){
  const M = document.getElementById('modal');
  M.onclose = null;
  M.innerHTML = `
    <h2 style="margin-top:0">Найти</h2>
    <input id="sQ" placeholder="гречка, борщ, творог, свой рецепт…" autocomplete="off" autocapitalize="off">
    <div class="m" style="font-size:13px;margin:6px 2px">Продукты, блюда, ${getCatalog().length} рецептов, ваши рецепты и товары по штрихкоду</div>
    <div class="sres" id="sRes" style="max-height:55vh"></div>
    <div class="grid2" style="margin-top:12px"><button class="btn ghost" id="sClose">Закрыть</button><button class="btn sec" id="sManual">Ввести вручную</button></div>`;
  M.showModal(); sQ.focus();
  let found = [];
  sQ.oninput = () => {
    found = searchAll(sQ.value);
    sRes.innerHTML = !sQ.value.trim() ? '' : found.length ? found.map((r, i) => {
      const v = r.food.per100 ? r.food.per100 : r.food.portion;
      return `<button data-i="${i}"><div>${esc(r.food.name)}</div><div class="m" style="font-size:13px">${r.type} · ${n0(v.kcal)} ккал${r.food.per100 ? ' / 100 г' : ' / порция'}</div></button>`;
    }).join('') : '<div class="m" style="padding:10px 4px">Ничего не нашлось. Добавьте вручную или отсканируйте штрихкод.</div>';
    const bind = () => sRes.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
      const r = found[+b.dataset.i];
      if (r.menu) return openMenuRecipe(r.menu, meal);
      if (r.recipe) return openRecipe(r.recipe, meal);
      openAmount(r.food, meal);
    });
    bind();
    const q = sQ.value;
    if (typeof menuSearch === 'function') menuSearch(q).then(list => {
      if (sQ.value !== q || !list.length) return;
      const start = found.length;
      found.push(...list.map(m => ({type: '1000.menu', food: menuFood(m), menu: m})));
      if (!start) sRes.innerHTML = '';
      sRes.insertAdjacentHTML('beforeend', list.map((m, i) => `<button data-i="${start + i}" class="row" style="gap:10px;display:flex">${m.image ? `<img src="${menuImg(m)}" alt="" style="width:44px;height:44px;border-radius:10px;object-fit:cover;flex:none">` : ''}<span class="grow"><div>${esc(m.name)}</div><div class="m" style="font-size:13px">1000.menu · ${n0(m.kcal)} ккал / 100 г</div></span></button>`).join(''));
      bind();
    });
  };
  sClose.onclick = () => M.close();
  sManual.onclick = () => openFood(meal || mealByTime());
}

/* ---------- экран «Рецепты» ---------- */
const RX = {mode: 'menu', q: '', cat: 'Все', f: new Set()};
function filterRecipes(){
  const c = calc(), D = day(todayISO());
  const eaten = D.foods.reduce((a, x) => ({kcal: a.kcal + x.kcal, p: a.p + x.p}), {kcal: 0, p: 0});
  const left = c.kcal + (D.burned || 0) - eaten.kcal, leftP = Math.max(0, c.protein - eaten.p);
  let list = RX.mode === 'mine' ? myRecipes().map(r => ({...r, mine: true})) : getCatalog();
  if (RX.cat !== 'Все' && RX.mode === 'cat') list = list.filter(r => r.cat === RX.cat);
  if (RX.q.trim()) list = list.filter(r => r.name.toLowerCase().includes(RX.q.trim().toLowerCase()));
  let rows = list.map(r => ({r, f: recipeAsFood(r)}));
  if (RX.f.has('k400')) rows = rows.filter(x => x.f.portion.kcal <= 400);
  if (RX.f.has('prot')) rows = rows.filter(x => x.f.portion.p >= 25);
  if (RX.f.has('fast')) rows = rows.filter(x => (x.r.t || 99) <= 20);
  if (RX.f.has('veg')) rows = rows.filter(x => isVeg(x.r));
  if (RX.f.has('fit')) rows = rows.filter(x => x.f.portion.kcal <= left && x.f.portion.kcal >= 100).sort((a, b) => b.f.portion.p / b.f.portion.kcal - a.f.portion.p / a.f.portion.kcal);
  return {rows, left, leftP};
}
let RX_ROWS = [];
function viewRecipes(){
  const {rows, left, leftP} = filterRecipes(); RX_ROWS = rows;
  return `
  <h1>Еда</h1>
  <p class="sub">Рецепты с КБЖУ на порцию, ваши блюда и поиск по всем продуктам.</p>
  <button class="btn sec" id="fSearch" style="margin-bottom:12px">🔎 Найти продукт, блюдо или товар</button>
  <div class="seg" id="rMode"><button data-v="menu" class="${RX.mode === 'menu' ? 'on' : ''}">1000.menu</button><button data-v="cat" class="${RX.mode === 'cat' ? 'on' : ''}">Наши · ${getCatalog().length}</button><button data-v="mine" class="${RX.mode === 'mine' ? 'on' : ''}">Мои · ${myRecipes().length}</button></div>
  <input id="rQ" placeholder="${RX.mode === 'menu' ? 'Поиск среди тысяч рецептов' : 'Поиск рецепта'}" value="${esc(RX.mode === 'menu' ? MENU.q : RX.q)}" style="margin-top:10px">
  ${RX.mode === 'cat' ? `<div class="lib" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px">${R_CATS.map(cn => `<button data-cat="${cn}" style="${RX.cat === cn ? 'background:var(--green);color:#fff;border-color:var(--green)' : ''};white-space:nowrap">${CAT_EMOJI[cn] || ''} ${cn}</button>`).join('')}</div>` : ''}
  <div class="lib" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px">${R_FILTERS.filter(([k]) => RX.mode !== 'menu' || ['k400','prot','fast'].includes(k)).map(([k, l]) => `<button data-f="${k}" style="${RX.f.has(k) ? 'background:var(--green-soft);border-color:var(--green);color:var(--green-d);font-weight:600' : ''};white-space:nowrap">${l}</button>`).join('')}</div>
  ${RX.f.has('fit') ? `<div class="note g">Осталось ${n0(Math.max(0, left))} ккал и ${n0(leftP)} г белка. Сверху — рецепты, где больше белка на калорию.</div>` : ''}
  ${RX.mode === 'mine' ? `<button class="btn" id="rNew" style="margin:10px 0">+ Новое блюдо из ингредиентов</button>` : ''}
  ${RX.mode === 'menu' ? viewMenuList() : rows.length ? rows.map(({r, f}, i) => `<div class="card" data-r="${i}" style="cursor:pointer;padding:14px 16px"><div class="row">
      <div class="ico">${CAT_EMOJI[r.cat] || '🍽'}</div>
      <div class="grow"><div class="t">${esc(r.name)}</div>
      <div class="m" style="font-size:13px">${n0(f.portion.kcal)} ккал · Б ${n0(f.portion.p)} · Ж ${n0(f.portion.f)} · У ${n0(f.portion.c)}${r.t ? ` · ${r.t} мин` : ''}</div></div></div></div>`).join('')
    : `<div class="empty">${RX.mode === 'mine' && !myRecipes().length ? 'Здесь будут ваши блюда. Соберите первое из ингредиентов — КБЖУ посчитается само.' : 'Ничего не нашлось — попробуйте убрать фильтры.'}</div>`}`;
}
function bindRecipes(){
  fSearch.onclick = () => openSearch();
  document.querySelectorAll('#rMode button').forEach(b => b.onclick = () => { RX.mode = b.dataset.v; render(); });
  let qt = null;
  rQ.oninput = () => {
    const pos = rQ.selectionStart, keep = () => { const n = document.getElementById('rQ'); if (n){ n.focus(); n.setSelectionRange(pos, pos); } };
    if (RX.mode === 'menu'){ MENU.q = rQ.value; clearTimeout(qt); qt = setTimeout(() => { menuLoad(true).then(() => { render(); keep(); }); render(); keep(); }, 350); return; }
    RX.q = rQ.value; render(); keep();
  };
  if (RX.mode === 'menu') bindMenuList();
  document.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { RX.cat = b.dataset.cat; render(); });
  document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { RX.f.has(b.dataset.f) ? RX.f.delete(b.dataset.f) : RX.f.add(b.dataset.f); render(); });
  if (document.getElementById('rNew')) rNew.onclick = () => openBuilder(null);
  document.querySelectorAll('[data-r]').forEach(el => el.onclick = () => openRecipe(RX_ROWS[+el.dataset.r].r));
}

/* ---------- карточка рецепта ---------- */
function openRecipe(r, meal){
  const food = recipeAsFood(r), {t, rawG} = recipeTotals(r);
  const ingList = r.items.map(it => {
    const x = per100Of(it), name = x ? x.name : it.name;
    const units = x && x.unit && x.ug && it.g >= x.ug * 0.5 && x.ug !== 100 ? ` (≈${String(Math.round(it.g / x.ug * 2) / 2).replace('.', ',')} ${x.unit})` : '';
    return `<div class="kv"><span style="color:var(--text)">${esc(name.replace(/ \(сух(ая|ой|ие)\)/, ''))}</span><span>${it.g >= 1000 ? n1(it.g / 1000) + ' кг' : n0(it.g) + ' г'}${units}</span></div>`;
  }).join('');
  const extra = `
    <details style="margin-top:12px"><summary class="t" style="cursor:pointer">Ингредиенты на ${r.s} ${plural(r.s, ['порцию','порции','порций'])}</summary><div style="margin-top:6px">${ingList}</div>
      <div class="m" style="font-size:13px;margin-top:6px">Всего: ${n0(t.kcal)} ккал${r.cooked ? `, готовое блюдо ${n0(r.cooked)} г` : `, сырой вес ${n0(rawG)} г`}</div></details>
    ${r.steps ? `<details style="margin-top:8px"><summary class="t" style="cursor:pointer">Как готовить${r.t ? ` · ${r.t} мин` : ''}</summary><ol style="padding-left:20px;margin:8px 0;line-height:1.5">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></details>` : ''}
    <div class="btns" style="margin-top:10px">${r.catalog ? '<button class="btn sec sm" id="rCopy">Изменить под себя</button>' : '<button class="btn sec sm" id="rEdit">Редактировать</button>'}
      <a class="btn ghost sm" style="text-decoration:none" target="_blank" rel="noopener" href="https://1000.menu/cooking/search?ms=1&str=${encodeURIComponent(r.base || r.name)}">Варианты на 1000.menu ↗</a></div>`;
  openAmount(food, meal, {
    note: `1 порция ≈ ${n0(food.portionG)} г · ${n0(food.portion.kcal)} ккал · Б ${n0(food.portion.p)} Ж ${n0(food.portion.f)} У ${n0(food.portion.c)}${isVeg(r) ? ' · 🌱 без мяса' : ''}`,
    extra,
    bind: M => {
      const cp = M.querySelector('#rCopy'), ed = M.querySelector('#rEdit');
      if (cp) cp.onclick = () => openBuilder({name: r.name, s: r.s, cooked: r.cooked || 0, items: r.items.map(i => ({...i})), steps: r.steps});
      if (ed) ed.onclick = () => openBuilder(myRecipes().find(x => x.id === r.id));
    }
  });
}

/* ---------- конструктор блюда ---------- */
function openBuilder(rec){
  const M = document.getElementById('modal');
  M.onclose = null;
  const isNew = !rec || !rec.id;
  const st = rec ? JSON.parse(JSON.stringify(rec)) : {name: '', s: 1, cooked: 0, items: []};
  st.items ||= [];
  const draw = () => {
    const {t, rawG} = recipeTotals(st), per = {}; for (const k of Object.keys(t)) per[k] = t[k] / (st.s || 1);
    M.innerHTML = `
      <h2 style="margin-top:0">${isNew ? 'Новое блюдо' : 'Моё блюдо'}</h2>
      <label class="field"><span>Название</span><input id="bName" value="${esc(st.name)}" placeholder="Например, Мой борщ"></label>
      <div class="t" style="margin:12px 0 4px">Ингредиенты</div>
      ${st.items.length ? st.items.map((it, i) => { const x = per100Of(it) || {}; return `<div class="row" style="gap:8px;padding:6px 0;border-bottom:1px solid var(--line)">
          <div class="grow" style="font-size:15px">${esc(x.name || it.name)}<div class="m" style="font-size:12px">${n0((x.kcal || 0) * it.g / 100)} ккал${x.unit && x.ug ? ` · 1 ${x.unit} = ${x.ug} г` : ''}</div></div>
          <input data-g="${i}" inputmode="decimal" value="${it.g}" style="width:78px;padding:8px 10px"><span class="m">г</span>
          <button class="x" data-del="${i}" style="border:0;background:#f4f4f0;border-radius:50%;width:30px;height:30px;cursor:pointer">✕</button></div>`; }).join('')
        : '<div class="m" style="padding:6px 0">Пока пусто — добавьте продукты.</div>'}
      <div class="btns" style="margin:10px 0"><button class="btn sec sm" id="bAdd">+ Продукт</button><button class="btn ghost sm" id="bScan">▦ По штрихкоду</button><button class="btn ghost sm" id="bCustom">Свой продукт</button></div>
      <div id="bPick"></div>
      <div class="grid2">
        <label class="field"><span>Порций</span><input id="bS" inputmode="numeric" value="${st.s}"></label>
        <label class="field"><span>Вес готового, г (необяз.)</span><input id="bC" inputmode="decimal" value="${st.cooked || ''}" placeholder="${n0(rawG)}"></label>
      </div>
      <div class="m" style="font-size:13px;margin-top:-4px">Взвесьте готовое блюдо, если хотите записывать его граммами: при варке крупа набирает воду, мясо теряет вес.</div>
      <div class="sum4"><div><b>${n0(per.kcal)}</b><span>ккал/порц.</span></div><div><b>${n1(per.p)}</b><span>белки</span></div><div><b>${n1(per.f)}</b><span>жиры</span></div><div><b>${n1(per.c)}</b><span>углев.</span></div></div>
      <div class="grid2" style="margin-top:12px"><button class="btn ghost" id="bCancel">${isNew ? 'Отмена' : 'Удалить'}</button><button class="btn" id="bSave">Сохранить</button></div>`;
    const sync = () => { st.name = bName.value; st.s = Math.max(1, Math.round(num(bS.value)) || 1); st.cooked = Math.max(0, num(bC.value)); };
    bName.oninput = () => st.name = bName.value;
    bS.onchange = () => { sync(); draw(); }; bC.onchange = () => { sync(); draw(); };
    M.querySelectorAll('[data-g]').forEach(i => i.onchange = () => { sync(); st.items[+i.dataset.g].g = Math.max(0, num(i.value)); draw(); });
    M.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { sync(); st.items.splice(+b.dataset.del, 1); draw(); });
    bAdd.onclick = () => {
      sync();
      bPick.innerHTML = `<input id="bQ" placeholder="Найти продукт: курица, рис, сметана…" autocomplete="off"><div class="sres" id="bRes"></div>`;
      bQ.focus();
      bQ.oninput = () => {
        const q = bQ.value.trim().toLowerCase();
        const ing = q.length < 2 ? [] : INGREDIENTS.filter(x => x[1].toLowerCase().includes(q)).slice(0, 15).map(x => ({key: x[0], name: x[1], kcal: x[3], ug: x[9]}));
        const lib = q.length < 2 ? [] : (S.library || []).filter(l => l.g && l.name.toLowerCase().includes(q)).slice(0, 8).map(l => ({lib: l, name: l.name, kcal: l.kcal / l.g * 100}));
        const all = [...ing, ...lib];
        bRes.innerHTML = all.map((x, i) => `<button data-p="${i}">${esc(x.name)} <span class="m">· ${n0(x.kcal)} ккал/100 г</span></button>`).join('') || (q.length >= 2 ? '<div class="m" style="padding:8px">Не нашлось — нажмите «Свой продукт».</div>' : '');
        bRes.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
          const x = all[+b.dataset.p];
          if (x.key) st.items.push({key: x.key, g: x.ug && x.ug !== 100 ? x.ug : 100});
          else { const l = x.lib; st.items.push({name: l.name, g: l.g, kcal: l.kcal / l.g * 100, p: l.p / l.g * 100, f: l.f / l.g * 100, c: l.c / l.g * 100, fb: (l.fb || 0) / l.g * 100}); }
          draw();
        });
      };
    };
    bScan.onclick = () => { sync(); const keep = JSON.parse(JSON.stringify(st)); openScanner(prod => {
      keep.items.push({name: prod.name, g: prod.serving_g || 100, kcal: prod.kcal, p: prod.p, f: prod.f, c: prod.c, fb: prod.fb || 0});
      openBuilder(Object.assign(keep, rec && rec.id ? {id: rec.id} : {}));
    }); };
    bCustom.onclick = () => {
      sync();
      bPick.innerHTML = `<div class="card soft" style="margin:0 0 10px"><div class="t" style="font-size:15px">Свой продукт, на 100 г</div>
        <input id="cN" placeholder="Название" style="margin-top:8px">
        <div class="grid4" style="margin-top:8px"><input id="cK" placeholder="ккал" inputmode="decimal"><input id="cP" placeholder="Б" inputmode="decimal"><input id="cF" placeholder="Ж" inputmode="decimal"><input id="cC" placeholder="У" inputmode="decimal"></div>
        <div class="row" style="margin-top:8px"><input id="cG" placeholder="Сколько граммов в блюде" inputmode="decimal"><button class="btn sm" id="cOk">Добавить</button></div></div>`;
      cOk.onclick = () => {
        const p = num(cP.value), f = num(cF.value), c = num(cC.value), kcal = num(cK.value) || Math.round(p*4 + f*9 + c*4);
        if (!cN.value.trim() || !kcal || !num(cG.value)) return alert('Заполните название, калории (или БЖУ) и граммы');
        st.items.push({name: cN.value.trim(), g: num(cG.value), kcal, p, f, c, fb: 0}); draw();
      };
    };
    bCancel.onclick = () => {
      if (!isNew){ if (!confirm('Удалить это блюдо?')) return; S.recipes = myRecipes().filter(x => x.id !== rec.id); save(); }
      M.close(); if (tab === 'food') render();
    };
    bSave.onclick = () => {
      sync();
      if (!st.name.trim()) return alert('Как назовём блюдо?');
      if (!st.items.length) return alert('Добавьте хотя бы один продукт');
      const obj = {id: rec && rec.id || newId(), name: st.name.trim().slice(0, 80), s: st.s, cooked: st.cooked || 0, items: st.items, steps: st.steps, updated: Date.now()};
      const list = myRecipes(), i = list.findIndex(x => x.id === obj.id);
      if (i >= 0) list[i] = obj; else list.push(obj);
      save(); M.close();
      RX.mode = 'mine'; tab = 'food'; render();
    };
  };
  draw(); if (!M.open) M.showModal();
}

/* ---------- штрихкоды ---------- */
let scanReader = null;
function stopScan(){ try { scanReader && scanReader.reset(); } catch(e){} scanReader = null; }
function openScanner(onProduct){
  const M = document.getElementById('modal');
  M.onclose = stopScan;
  M.innerHTML = `
    <h2 style="margin-top:0">Штрихкод</h2>
    <div style="position:relative;border-radius:18px;overflow:hidden;background:#111;aspect-ratio:4/3">
      <video id="scV" playsinline muted style="width:100%;height:100%;object-fit:cover"></video>
      <div style="position:absolute;left:12%;right:12%;top:42%;height:16%;border:2px solid rgba(255,255,255,.8);border-radius:12px"></div>
    </div>
    <div id="scS" class="m" style="margin:8px 2px">Наведите камеру на штрихкод…</div>
    <div class="row" style="margin-top:6px"><input id="scCode" inputmode="numeric" placeholder="Или введите цифры кода"><button class="btn sm" id="scGo">Найти</button></div>
    <button class="btn ghost" id="scClose" style="margin-top:12px">Закрыть</button>`;
  if (!M.open) M.showModal();
  scClose.onclick = () => M.close();
  const done = code => { stopScan(); lookupBarcode(code, onProduct); };
  scGo.onclick = () => { const c = scCode.value.replace(/\D/g, ''); if (c.length >= 8) done(c); else alert('В коде 8–14 цифр'); };
  if (!window.ZXing || !navigator.mediaDevices?.getUserMedia){ scS.textContent = 'Камера недоступна — введите цифры кода вручную.'; return; }
  try {
    const hints = new Map(); hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.UPC_E]);
    scanReader = new ZXing.BrowserMultiFormatReader(hints, 300);
    scanReader.decodeFromConstraints({video: {facingMode: 'environment'}}, scV, res => { if (res) { navigator.vibrate?.(60); done(res.getText()); } })
      .catch(e => { scS.textContent = /Permission|NotAllowed/i.test(e && e.name + e.message) ? 'Нет доступа к камере. Разрешите его в настройках или введите код вручную.' : 'Камера недоступна — введите код вручную.'; });
  } catch(e){ scS.textContent = 'Сканер не запустился — введите код вручную.'; }
}

async function lookupBarcode(code, onProduct){
  const M = document.getElementById('modal');
  M.innerHTML = `<h2 style="margin-top:0">Штрихкод ${esc(code)}</h2><div class="status"><div class="spin"></div>Ищу продукт…</div>`;
  const local = (S.library || []).find(l => l.code === code);
  let prod = local ? {code, name: local.name, brand: '', kcal: local.kcal / local.g * 100, p: local.p / local.g * 100, f: local.f / local.g * 100, c: local.c / local.g * 100, fb: (local.fb || 0) / local.g * 100, serving_g: local.g, source: 'local'} : null;
  const online = typeof sb !== 'undefined' && sb && Sync.session;
  if (!prod && online){
    const {data} = await sb.from('barcodes').select('*').eq('code', code).maybeSingle();
    if (data) prod = {...data, kcal: +data.kcal, p: +data.p, f: +data.f, c: +data.c, fb: +data.fb};
  }
  if (!prod){
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_ru,brands,nutriments,serving_quantity`);
      const j = await r.json(), p = j.product, n = p && p.nutriments;
      if (j.status === 1 && n){
        const kcal = n['energy-kcal_100g'] ?? (n.energy_100g ? n.energy_100g / 4.184 : null);
        if (kcal != null) prod = {code, name: (p.product_name_ru || p.product_name || 'Товар').trim().slice(0, 120), brand: (p.brands || '').split(',')[0].trim().slice(0, 80),
          kcal: +kcal, p: +(n.proteins_100g || 0), f: +(n.fat_100g || 0), c: +(n.carbohydrates_100g || 0), fb: +(n.fiber_100g || 0), serving_g: +p.serving_quantity || null, source: 'off'};
        if (prod && online) sb.from('barcodes').upsert({code, name: prod.name, brand: prod.brand, kcal: r1(prod.kcal), p: r1(prod.p), f: r1(prod.f), c: r1(prod.c), fb: r1(prod.fb), serving_g: prod.serving_g, source: 'off', created_by: Sync.session.user.id}, {onConflict: 'code', ignoreDuplicates: true}).then(() => {});
      }
    } catch(e){}
  }
  if (!prod) return barcodeForm(code, null, onProduct);
  rememberBarcode(prod);
  if (onProduct) return onProduct(prod);
  const src = prod.source === 'off' ? 'Данные: Open Food Facts (ODbL)' : prod.source === 'user' ? 'Добавлено пользователями «Мой план»' : '';
  openAmount({name: prod.brand && !prod.name.includes(prod.brand) ? `${prod.name} (${prod.brand})` : prod.name, per100: prod, portionG: prod.serving_g || 100, unit: prod.serving_g ? 'порция' : '', src: 'barcode'}, null, {
    note: src, extra: `<button class="add" id="bcFix" style="margin-top:6px">Цифры не совпадают с упаковкой? Исправить</button>`,
    bind: M => { M.querySelector('#bcFix').onclick = () => barcodeForm(code, prod, onProduct); }
  });
}
function rememberBarcode(prod){
  S.library ||= [];
  const g = prod.serving_g || 100, k = g / 100;
  const entry = {name: prod.name, code: prod.code, g, kcal: Math.round(prod.kcal * k), p: r1(prod.p * k), f: r1(prod.f * k), c: r1(prod.c * k), fb: r1((prod.fb || 0) * k), used: 1};
  const i = S.library.findIndex(l => l.code === prod.code || l.name.toLowerCase() === prod.name.toLowerCase());
  if (i >= 0) S.library[i] = {...S.library[i], ...entry, fav: S.library[i].fav}; else S.library.push(entry);
  save();
}
function barcodeForm(code, prod, onProduct){
  const M = document.getElementById('modal'), p = prod || {};
  M.innerHTML = `
    <h2 style="margin-top:0">${prod ? 'Исправить данные' : 'Новый товар'}</h2>
    <p class="m" style="margin-top:0">${prod ? 'Перепишите цифры с упаковки.' : 'Такого кода пока нет в базе. Перепишите данные с упаковки — один раз, и товар будет находиться у всех пользователей.'}</p>
    <label class="field"><span>Название</span><input id="fN" value="${esc(p.name || '')}" placeholder="Например, Творог 5% Простоквашино"></label>
    <div class="m" style="font-size:14px;margin:8px 4px 4px">Пищевая ценность на 100 г</div>
    <div class="grid4"><label class="field"><span>Ккал</span><input id="fK" inputmode="decimal" value="${p.kcal ? r1(p.kcal) : ''}"></label><label class="field"><span>Белки</span><input id="fP" inputmode="decimal" value="${p.p != null && prod ? r1(p.p) : ''}"></label>
      <label class="field"><span>Жиры</span><input id="fF" inputmode="decimal" value="${p.f != null && prod ? r1(p.f) : ''}"></label><label class="field"><span>Углев.</span><input id="fC" inputmode="decimal" value="${p.c != null && prod ? r1(p.c) : ''}"></label></div>
    <label class="field"><span>Вес упаковки или порции, г (необяз.)</span><input id="fS" inputmode="decimal" value="${p.serving_g || ''}"></label>
    <div class="grid2" style="margin-top:12px"><button class="btn ghost" id="fX">Отмена</button><button class="btn" id="fOk">Сохранить</button></div>`;
  if (!M.open) M.showModal();
  fX.onclick = () => M.close();
  fOk.onclick = async () => {
    const P = num(fP.value), F = num(fF.value), C = num(fC.value), K = num(fK.value) || Math.round(P*4 + F*9 + C*4);
    if (!fN.value.trim() || !K) return alert('Заполните название и калории (или БЖУ)');
    if (K > 950 || P > 100 || F > 100 || C > 100) return alert('Проверьте цифры — на 100 г не бывает больше 100 г белка, жира или углеводов');
    const np = {code, name: fN.value.trim().slice(0, 120), brand: p.brand || '', kcal: K, p: P, f: F, c: C, fb: p.fb || 0, serving_g: num(fS.value) || null, source: 'user'};
    if (typeof sb !== 'undefined' && sb && Sync.session){
      const {error} = await sb.from('barcodes').upsert({code, name: np.name, brand: np.brand, kcal: np.kcal, p: np.p, f: np.f, c: np.c, fb: np.fb, serving_g: np.serving_g, source: 'user', created_by: Sync.session.user.id, updated_at: new Date().toISOString()}, {onConflict: 'code'});
      if (error && !prod) console.warn('barcode save', error.message);   // чужую запись не перезаписать — сохраним у себя
    }
    rememberBarcode(np);
    if (onProduct) return onProduct(np);
    openAmount({name: np.name, per100: np, portionG: np.serving_g || 100, unit: np.serving_g ? 'порция' : '', src: 'barcode'});
  };
}
