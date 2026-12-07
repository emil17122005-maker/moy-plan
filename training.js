/* Раздел «Тренировки»: анкета → план по дням → журнал подходов → активность и нагрузка по мышцам.
   План — общий ориентир, не медицинская рекомендация. При ограничениях по здоровью рискованные упражнения
   заменяются щадящими, а нагрузку нужно согласовать с врачом. */

/* ---------- справочники ---------- */
const MUSCLES = {chest:'Грудь', back:'Спина', shoulders:'Плечи', biceps:'Бицепс', triceps:'Трицепс', quads:'Квадрицепс', hams:'Бицепс бедра', glutes:'Ягодицы', calves:'Икры', adductors:'Приводящие бедра', core:'Пресс', cardio:'Кардио'};
const EQUIP = {
  legpress:'Жим ногами', hack:'Гакк-машина', legext:'Разгибание ног', legcurl:'Сгибание ног', hipthrust:'Ягодичный мост (тренажёр)', abductor:'Отведение ног',
  calf:'Икры (тренажёр)', latpull:'Верхний блок', lowrow:'Нижний блок', leverrow:'Рычажная тяга', chestpress:'Жим от груди (тренажёр)', pecdeck:'«Бабочка»',
  shoulderpress:'Жим на плечи (тренажёр)', cable:'Кроссовер / блок', smith:'Машина Смита', barbell:'Штанга', dumbbells:'Гантели', bench:'Скамья',
  pullup:'Турник', dips:'Брусья', hyperext:'Гиперэкстензия', bands:'Резинки', mat:'Коврик', abcrunch:'Тренажёр для пресса', calfseat:'Икры сидя (тренажёр)', adductor:'Сведение ног (тренажёр)', tbar:'Т-гриф', gravitron:'Гравитрон', curlmachine:'Тренажёр для бицепса', preacher:'Скамья Скотта', dipmachine:'Тренажёр для трицепса', elliptical:'Эллипсоид', stairs:'Степпер / лестница', treadmill:'Беговая дорожка', bike:'Велотренажёр', rower:'Гребной тренажёр', bw:'Свой вес'
};
const GYM_EQUIP = ['legpress','hack','legext','legcurl','hipthrust','abductor','calf','latpull','lowrow','leverrow','chestpress','pecdeck','shoulderpress','cable','smith','barbell','dumbbells','bench','pullup','dips','hyperext','abcrunch','calfseat','adductor','tbar','gravitron','curlmachine','preacher','dipmachine','treadmill','bike','rower','elliptical','stairs'];
// тренажёры, добавленные позже: у тех, кто уже заполнил анкету, включаем их один раз
const NEW_GYM_EQUIP = ['calfseat','adductor','tbar','gravitron','curlmachine','preacher','dipmachine','elliptical','stairs'];
const HOME_EQUIP = ['dumbbells','bands','mat','pullup','bench'];
// [id, название, основная мышца, доп. мышцы, оборудование, тип, риски, подсказка]
const EXERCISES = [
 ['bench_press','Жим штанги лёжа','chest',['triceps','shoulders'],'barbell','c',['shoulder'],'Лопатки сведены, штанга к нижней части груди'],
 ['chest_machine','Жим от груди в тренажёре','chest',['triceps'],'chestpress','c',[],'Ручки на уровне середины груди'],
 ['db_press','Жим гантелей лёжа','chest',['triceps','shoulders'],'dumbbells','c',[],'Опускайте гантели до уровня груди, без рывков'],
 ['incline_db','Жим гантелей на наклонной скамье','chest',['shoulders'],'dumbbells','c',[],'Наклон скамьи 30°'],
 ['smith_incline','Жим в Смите на наклонной','chest',['shoulders','triceps'],'smith','c',['shoulder'],'Наклон 30°, гриф к верху груди'],
 ['pec_deck','Сведения в «бабочке»','chest',[],'pecdeck','i',[],'Локти слегка согнуты, пауза в сведении'],
 ['cable_fly','Сведение рук в кроссовере','chest',[],'cable','i',[],'Тяните руками по дуге, корпус неподвижен'],
 ['pushups','Отжимания от пола','chest',['triceps','core'],'bw','c',[],'Корпус прямой; можно с колен'],
 ['dips','Отжимания на брусьях','chest',['triceps'],'dips','c',['shoulder'],'Не опускайтесь ниже 90° в локтях'],
 ['lat_pulldown','Тяга верхнего блока к груди','back',['biceps'],'latpull','c',[],'Только к груди, не за голову'],
 ['pullups','Подтягивания','back',['biceps'],'pullup','c',[],'Можно в гравитроне или с резинкой'],
 ['seated_row','Горизонтальная тяга в блоке','back',['biceps'],'lowrow','c',[],'Спина ровная, тяните локти назад'],
 ['lever_row','Тяга в рычажном тренажёре','back',['biceps'],'leverrow','c',[],'Грудь прижата к упору — бережёт поясницу'],
 ['db_row','Тяга гантели одной рукой','back',['biceps'],'dumbbells','c',[],'Опора рукой и коленом о скамью'],
 ['band_row','Тяга резинки к поясу','back',['biceps'],'bands','c',[],'Сидя, ноги вперёд, спина прямая'],
 ['straight_pulldown','Пуловер на верхнем блоке','back',[],'cable','i',[],'Руки почти прямые, тяните к бёдрам'],
 ['hyperext','Гиперэкстензия без веса','back',['glutes','hams'],'hyperext','i',['back'],'Без переразгибания, плавно'],
 ['deadlift','Становая тяга','back',['hams','glutes'],'barbell','c',['back','neck'],'Только с хорошей техникой'],
 ['ohp','Жим штанги стоя','shoulders',['triceps'],'barbell','c',['neck','back','shoulder'],''],
 ['machine_shoulder','Жим в тренажёре на плечи','shoulders',['triceps'],'shoulderpress','c',['neck'],'Спина прижата, без рывков'],
 ['db_shoulder','Жим гантелей сидя','shoulders',['triceps'],'dumbbells','c',['neck','shoulder'],'Спинка скамьи вертикальна'],
 ['lateral','Махи гантелями в стороны','shoulders',[],'dumbbells','i',[],'До уровня плеч, лёгкий вес'],
 ['cable_lateral','Отведение руки в кроссовере','shoulders',[],'cable','i',[],'По одной руке, плавно'],
 ['band_lateral','Махи с резинкой в стороны','shoulders',[],'bands','i',[],''],
 ['rear_delt','Обратные разведения в «бабочке»','shoulders',['back'],'pecdeck','i',[],'Задняя дельта, лёгкий вес'],
 ['face_pull','Тяга каната к лицу','shoulders',['back'],'cable','i',[],'Локти высоко, полезно для осанки'],
 ['band_pullapart','Разведение резинки перед грудью','shoulders',['back'],'bands','i',[],''],
 ['db_curl','Сгибания рук с гантелями','biceps',[],'dumbbells','i',[],'Локти прижаты'],
 ['cable_curl','Сгибания рук на нижнем блоке','biceps',[],'cable','i',[],''],
 ['band_curl','Сгибания рук с резинкой','biceps',[],'bands','i',[],''],
 ['pushdown','Разгибания рук на верхнем блоке','triceps',[],'cable','i',[],'Локти неподвижны'],
 ['db_kickback','Разгибание руки с гантелью в наклоне','triceps',[],'dumbbells','i',[],''],
 ['overhead_ext','Французский жим из-за головы','triceps',[],'dumbbells','i',['neck','shoulder'],''],
 ['close_pushups','Отжимания узким хватом','triceps',['chest'],'bw','i',[],'Можно с колен'],
 ['leg_press','Жим ногами в тренажёре','quads',['glutes'],'legpress','c',[],'Поясница прижата, колени не сводите'],
 ['squat','Приседания со штангой','quads',['glutes','core'],'barbell','c',['neck','back','knee'],''],
 ['hack','Гакк-приседания','quads',['glutes'],'hack','c',['knee','back'],'Неглубоко, если беспокоят колени'],
 ['goblet','Гоблет-присед с гантелью','quads',['glutes'],'dumbbells','c',['knee'],'Гантель у груди, спина ровная'],
 ['bw_squat','Приседания с собственным весом','quads',['glutes'],'bw','c',['knee'],'До комфортной глубины'],
 ['leg_ext','Разгибания ног в тренажёре','quads',[],'legext','i',['knee'],'Без рывков в верхней точке'],
 ['split_squat','Болгарские выпады','quads',['glutes'],'dumbbells','c',['knee'],'Задняя нога на скамье'],
 ['lunges','Выпады назад','quads',['glutes'],'bw','c',['knee'],''],
 ['leg_curl','Сгибания ног в тренажёре','hams',[],'legcurl','i',[],''],
 ['rdl','Румынская тяга с гантелями','hams',['glutes','back'],'dumbbells','c',['back'],'Спина прямая, таз назад'],
 ['band_leg_curl','Сгибание ноги с резинкой лёжа','hams',[],'bands','i',[],''],
 ['hip_thrust','Ягодичный мост в тренажёре','glutes',['hams'],'hipthrust','c',[],'Пауза вверху 1 секунду'],
 ['bb_hip_thrust','Ягодичный мост со штангой','glutes',['hams'],'barbell','c',[],'Лопатки на скамье'],
 ['glute_bridge','Ягодичный мост на полу','glutes',['hams'],'bw','c',[],'Можно с гантелью на тазу'],
 ['abductor','Отведение ног в тренажёре','glutes',[],'abductor','i',[],'Корпус слегка наклонён вперёд'],
 ['band_walk','Шаги в сторону с резинкой','glutes',[],'bands','i',[],''],
 ['calf_machine','Подъёмы на носки в тренажёре','calves',[],'calf','i',[],''],
 ['calf_bw','Подъёмы на носки стоя','calves',[],'bw','i',[],'На ступеньке для амплитуды'],
 ['plank','Планка на локтях','core',[],'bw','i',[],'Тело прямое, дышите ровно'],
 ['dead_bug','«Мёртвый жук»','core',[],'bw','i',[],'Поясница прижата к полу'],
 ['pallof','Жим Паллофа','core',[],'cable','i',[],'Корпус не поворачивается'],
 ['cable_crunch','Скручивания на верхнем блоке','core',[],'cable','i',['neck'],''],
 ['crunch','Скручивания на полу','core',[],'bw','i',['neck'],''],
 ['smith_squat','Приседания в Смите','quads',['glutes','hams'],'smith','c',['back','knee'],'Стопы чуть впереди грифа'],
 ['smith_bench','Жим лёжа в Смите','chest',['triceps','shoulders'],'smith','c',['shoulder'],'Гриф опускайте к нижней части груди'],
 ['smith_ohp','Жим в Смите сидя','shoulders',['triceps'],'smith','c',['shoulder','neck'],'Гриф перед лицом, не за голову'],
 ['tbar_row','Тяга Т-грифа с упором грудью','back',['biceps','shoulders'],'tbar','c',[],'Грудь прижата к опоре, спина не работает рывком'],
 ['assisted_pullup','Подтягивания в гравитроне','back',['biceps'],'gravitron','c',['shoulder'],'Чем больше вес противовеса, тем легче'],
 ['seated_leg_curl','Сгибания ног сидя','hams',[],'legcurl','i',[],'Валик над пятками, бёдра прижаты'],
 ['cable_kickback','Отведение ноги назад в кроссовере','glutes',['hams'],'cable','i',[],'Корпус неподвижен, поясница не прогибается'],
 ['adductor_machine','Сведение ног в тренажёре','adductors',[],'adductor','i',[],'Сводите плавно, без удара'],
 ['cable_adduction','Приведение ноги в кроссовере','adductors',[],'cable','i',[],'Держитесь за стойку, корпус ровно'],
 ['band_adduction','Приведение ноги с резинкой','adductors',[],'bands','i',[],'Резинка закреплена сбоку на уровне щиколотки'],
 ['seated_calf','Подъёмы на носки сидя','calves',[],'calfseat','i',[],'Пауза вверху и полная растяжка внизу'],
 ['machine_curl','Сгибания рук в тренажёре','biceps',[],'curlmachine','i',[],'Локти на подушке, плечи не поднимаются'],
 ['preacher_curl','Сгибания на скамье Скотта','biceps',[],'preacher','i',[],'Не разгибайте руки до конца с рывком'],
 ['dip_machine','Отжимания в тренажёре сидя','triceps',['chest'],'dipmachine','c',['shoulder'],'Локти назад, плечи опущены'],
 ['hanging_leg_raise','Подъём ног в висе','core',[],'pullup','i',['back','shoulder'],'Без раскачки; можно согнуть колени'],
 ['machine_crunch','Скручивания в тренажёре сидя','core',[],'abcrunch','i',['back'],'Скручивайтесь прессом, руки только держат'],
 ['incline_walk','Ходьба в горку на дорожке','cardio',[],'treadmill','k',[],'Пульс — можно говорить, но не петь'],
 ['bike','Велотренажёр','cardio',[],'bike','k',[],'Ровный темп'],
 ['rower','Гребной тренажёр','cardio',[],'rower','k',['back'],''],
 ['brisk_walk','Быстрая ходьба на улице','cardio',[],'bw','k',[],'Засчитается в шаги'],
 ['march_knees','Шаг на месте с высоким подъёмом колен','cardio',[],'bw','k',[],'Без прыжков — бережно для коленей'],
 ['shadow_box','Бой с тенью','cardio',['shoulders'],'bw','k',[],'Лёгкие удары, всё время в движении'],
 ['elliptical','Эллипсоид','cardio',[],'elliptical','k',[],'Ровный темп, руки тоже работают'],
 ['stairmaster','Степпер / лестница','cardio',['glutes'],'stairs','k',['knee'],'Не опирайтесь всем весом на поручни'],
 ['jumping_jacks','Прыжки «звёздочка»','cardio',[],'bw','k',['knee'],'Приземляйтесь мягко, на носки']
].map(([id, name, m, sec, eq, type, risk, tip]) => ({id, name, m, sec, eq, type, risk, tip}));
const EX = Object.fromEntries(EXERCISES.map(e => [e.id, e]));

// слоты тренировок: список подходящих упражнений по порядку предпочтения
const SLOTS = {
  q_main: ['leg_press','squat','hack','goblet','bw_squat'],  q_iso: ['leg_ext','split_squat','lunges','goblet','bw_squat'],
  hams:   ['leg_curl','rdl','band_leg_curl','glute_bridge'],   glutes: ['hip_thrust','bb_hip_thrust','glute_bridge'],
  glutes2:['abductor','cable_kickback','band_walk','glute_bridge'],   adduct: ['adductor_machine','cable_adduction','band_adduction'],             calves: ['calf_machine','calf_bw'],
  ch_main:['chest_machine','bench_press','db_press','pushups'], ch_inc: ['incline_db','smith_incline','pushups'],
  ch_iso: ['pec_deck','cable_fly','pushups'],
  b_vert: ['lat_pulldown','pullups','band_row'],                b_row:  ['lever_row','seated_row','db_row','band_row'],
  b_row2: ['seated_row','db_row','lever_row','band_row'],       b_iso:  ['straight_pulldown','face_pull','band_pullapart'],
  sh_press:['machine_shoulder','db_shoulder','ohp','pushups'], sh_lat: ['lateral','cable_lateral','band_lateral'],
  sh_rear:['rear_delt','face_pull','band_pullapart'],
  bi:     ['db_curl','cable_curl','band_curl'],                 tri:    ['pushdown','db_kickback','close_pushups'],
  core:   ['dead_bug','plank','machine_crunch','pallof','crunch'],               core2:  ['machine_crunch','pallof','plank','dead_bug','cable_crunch'],
  cardio: ['incline_walk','bike','elliptical','rower','stairmaster','brisk_walk','march_knees','shadow_box','jumping_jacks']
};
// один вид — одна тренировка: каждый раз упражнения меняются.
// slots: позиция-массив — варианты по очереди; первые fixed позиций (основные) на месте, остальные каждый раз меняются местами
const SESSIONS = {
  up: {t:'Верх тела', fixed: 2, slots:['ch_main','b_vert',['b_row','b_row2'],['ch_inc','sh_press'],['sh_lat','sh_rear'],'bi','tri']},
  lo: {t:'Низ тела', fixed: 2, slots:['q_main','glutes','hams',['q_iso','glutes2','adduct'],'calves',['core2','core']]},
  fb: {t:'Всё тело', fixed: 3, slots:['q_main',['ch_main','ch_inc'],['b_vert','b_row','b_row2'],['hams','glutes'],['sh_lat','sh_rear'],['bi','tri','ch_iso','q_iso'],['core','core2']]},
  cardio:{t:'Кардио', slots:[]}
};
// виды тренировки, которые можно выбрать на день: заменить запланированную или добавить свою
const KINDS = {
  up:    {l:'Верх тела', ic:'💪', d:'грудь, спина, плечи, руки', keys:['up']},
  lo:    {l:'Низ тела', ic:'🦵', d:'ноги, ягодицы, икры, пресс', keys:['lo']},
  fb:    {l:'Всё тело', ic:'🏋️', d:'все основные группы мышц', keys:['fb']},
  cardio:{l:'Кардио', ic:'🏃', d:'дорожка, велотренажёр, ходьба — без силовых', keys:['cardio']}
};
const kindOf = key => key === 'cardio' ? 'cardio' : /^up/.test(key) || key === 'push' || key === 'pull' ? 'up' : /^lo/.test(key) || key === 'legs' ? 'lo' : 'fb';
const SESS_SHORT = {joint:'Вместе', cardio:'Кардио', up:'Верх', lo:'Низ', fb:'Всё тело', fbA:'Тело А', fbB:'Тело Б', fbC:'Тело В', upA:'Верх А', upB:'Верх Б', loA:'Низ А', loB:'Низ Б', push:'Жимы', pull:'Тяги', legs:'Ноги'};
const SPLITS = {2: ['fb'], 3: {beg: ['fb'], adv: ['up','lo','fb']}, 4: ['up','lo'], 5: ['up','lo','fb','up','lo']};
const GOALS = {recomp:'Рекомпозиция: меньше жира, больше мышц', muscle:'Набор мышц', fat:'Снижение веса', strength:'Сила', endurance:'Выносливость', health:'Здоровье и самочувствие'};
const GOAL_SHORT = {recomp:'рекомпозиция', muscle:'набор мышц', fat:'снижение веса', strength:'сила', endurance:'выносливость', health:'здоровье'};
const LEVELS = {beg:'Новичок (до 6 месяцев)', mid:'Средний (6 мес. – 2 года)', adv:'Опытный (больше 2 лет)'};
const FLAGS = {
  neck: {l:'Шея / шейный отдел', re:/ше[йяию]|шейн|\bc[1-7]\b|с[1-7]\b/i},
  back: {l:'Спина / поясница', re:/поясниц|спин|позвон|грыж|протруз|сколиоз|радикулит/i},
  knee: {l:'Колени', re:/колен|мениск|связк[аи] колен|крестообраз/i},
  shoulder:{l:'Плечи', re:/плеч|ротатор|ключиц/i},
  breath:{l:'Дыхание / астма', re:/астм|бронх|дыхан|одышк/i},
  heart:{l:'Сердце / давление', re:/сердц|давлен|гипертон|аритм|инфаркт|тахикард/i},
  preg: {l:'Беременность', re:/беремен/i}
};
// своя цель: ключевые слова → акценты плана
const CUSTOM_KW = [
  [/подтя[гн]|турник/i,           {focus:['back','biceps'], prefer:['pullups'], label:'подтягивания'}],
  [/пресс|кубик|живот|тали/i,   {focus:['core'], label:'пресс'}],
  [/ягодиц|попа|бёдр|бедр/i,    {focus:['glutes','hams'], label:'ягодицы'}],
  [/груд/i,                     {focus:['chest'], label:'грудь'}],
  [/плеч|дельт/i,               {focus:['shoulders'], label:'плечи'}],
  [/спин|v-образ|широчайш/i,    {focus:['back'], label:'спина'}],
  [/рук|бицепс|трицепс/i,       {focus:['biceps','triceps'], label:'руки'}],
  [/ног|квадрицепс|присед/i,    {focus:['quads'], label:'ноги'}],
  [/бег|выносл|кардио|марафон/i,{goals:['endurance'], cardio:true, label:'выносливость'}],
  [/осанк|сутул/i,              {focus:['back','shoulders'], prefer:['face_pull','band_pullapart'], label:'осанка'}],
  [/сил[аыу]|рекорд|тяжел/i,    {goals:['strength'], label:'сила'}],
  [/похуд|сброс|жир|сушк/i,     {goals:['fat'], cardio:true, label:'снижение веса'}],
  [/масс|набра|объ[её]м/i,      {goals:['muscle'], label:'набор мышц'}]
];
function customParse(text){
  const r = {focus: new Set(), goals: new Set(), prefer: new Set(), cardio: false, labels: []};
  for (const [re, v] of CUSTOM_KW) if (re.test(text || '')){
    (v.focus || []).forEach(x => r.focus.add(x)); (v.goals || []).forEach(x => r.goals.add(x)); (v.prefer || []).forEach(x => r.prefer.add(x));
    if (v.cardio) r.cardio = true; r.labels.push(v.label);
  }
  return r;
}
const WEEKDAYS = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];

/* ---------- состояние ---------- */
const TR = () => (S.training ||= null);
// старый формат анкеты (одна цель, одно место) → новый
function trNorm(t){
  if (!t) return t;
  if (!t.goals) t.goals = [t.goal || 'recomp'];
  if (t.custom == null) t.custom = t.personal || '';
  if (!t.equipGym) t.equipGym = t.place === 'gym' && t.equip ? t.equip : GYM_EQUIP.slice();
  if (!t.equipHome) t.equipHome = t.place === 'home' && t.equip ? t.equip : ['dumbbells', 'mat'];
  if (t.style === 'ppl') t.style = 'auto';
  if (!t.split || t.split.some(k => !SESSIONS[k])) t.split = splitKeys(t);   // старые варианты (Верх А/Б, жимы/тяги/ноги) → один вид
  if (t.equipGym && !t.eq2){ if (!t.equipGym.includes('abcrunch')) t.equipGym.push('abcrunch'); t.eq2 = 1; }   // новый тренажёр для пресса
  if (t.equipGym && (t.eqv || 0) < 3){ for (const k of NEW_GYM_EQUIP) if (!t.equipGym.includes(k)) t.equipGym.push(k); t.eqv = 3; }
  return t;
}
function trGoals(t){ const g = new Set(t.goals || []); customParse(t.custom).goals.forEach(x => g.add(x)); return g; }
function trFocus(t){ const f = new Set(t.focus || []); customParse(t.custom).focus.forEach(x => f.add(x)); return f; }
function trFlags(t){
  const txt = `${t.medical || ''} ${t.doctor || ''}`;
  return Object.keys(FLAGS).filter(k => FLAGS[k].re.test(txt));
}
function trEquip(t, place){
  return new Set([...((place || t.place) === 'home' ? (t.equipHome || []) : (t.equipGym || GYM_EQUIP)), 'bw', 'mat']);
}
// какие риски сейчас исключаем: при флагах — все соответствующие, пока врач не разрешил силовые
function riskBlock(t){
  const f = new Set(trFlags(t));
  if (f.has('heart') || f.has('preg')) ['back','neck','knee','shoulder'].forEach(x => f.add(x));
  return f;
}
/* ---------- периодизация: план меняется со временем ----------
   Блоки по 4 недели: 3 недели нагрузка растёт, 4-я — разгрузочная. Каждый блок — своя фаза
   (диапазон повторов и отдых), набор фаз зависит от целей. Новичок через полгода считается «средним». */
const PHASES = {
  hyp:  {l:'Рост мышц',            c:'8–12', i:'10–15', rest:'90–120 с'},
  str:  {l:'Сила',                 c:'5–8',  i:'8–12',  rest:'2–3 мин'},
  peak: {l:'Пик силы',             c:'3–5',  i:'8–10',  rest:'3 мин'},
  met:  {l:'Объём и выносливость', c:'12–15', i:'15–20', rest:'45–60 с'},
  base: {l:'Базовая форма',        c:'10–12', i:'12–15', rest:'60–90 с'}
};
const MAIN_SLOTS = new Set(['q_main','ch_main','b_vert','sh_press','glutes']);
function cycleOf(t, d){
  const startMon = weekOf(t.start || todayISO())[0];
  const weeks = Math.max(0, Math.floor(diffDays(startMon, weekOf(d)[0]) / 7));
  const block = Math.floor(weeks / 4), wk = weeks % 4, g = trGoals(t);
  const seq = g.has('strength') ? ['hyp','str','hyp','peak']
    : (g.has('fat') || g.has('endurance')) && !g.has('muscle') && !g.has('strength') ? ['met','hyp','met','str']
    : ['hyp','str','hyp','met'];
  let phase = (g.size === 1 && g.has('health')) ? 'base' : seq[block % seq.length];
  if (riskBlock(t).size && !t.cleared) phase = 'base';
  const months = weeks / 4.35;
  const level = t.level === 'beg' && months >= 6 ? 'mid' : t.level === 'mid' && months >= 18 ? 'adv' : t.level;
  return {weeks, block, wk, deload: wk === 3, phase, level, months};
}
// все варианты для слота: сначала «родные», затем любые упражнения на ту же мышцу того же типа
function slotPool(slot){
  const base = SLOTS[slot], e0 = EX[base[0]];
  return [...base, ...EXERCISES.filter(e => e.m === e0.m && e.type === e0.type && !base.includes(e.id)).map(e => e.id)];
}
function exAllowed(t, place, id){
  const e = EX[id], eq = trEquip(t, place), block = riskBlock(t);
  if (!e || !eq.has(e.eq)) return false;
  return t.cleared ? !e.risk.some(r => block.has(r) && ['neck','back'].includes(r)) : !e.risk.some(r => block.has(r));
}
function pick(slot, t, used, place, rot = 0){
  const prefer = customParse(t.custom).prefer;
  let ok = slotPool(slot).filter(id => !used.has(id) && exAllowed(t, place, id));
  // в зале не ставим свой вес основным упражнением, если есть снаряды
  if (place !== 'home' && ok.filter(id => EX[id].eq !== 'bw').length >= 2) ok = ok.filter(id => EX[id].eq !== 'bw');
  if (!ok.length) return null;
  const pref = ok.find(id => prefer.has(id));
  if (pref && MAIN_SLOTS.has(slot)) return pref;
  return ok[rot % ok.length];
}
// чем заменить, если тренажёр занят: та же мышца, другой снаряд
function altsFor(id, t, place, exclude = new Set()){
  const e = EX[id];
  return EXERCISES.filter(a => a.id !== id && a.m === e.m && a.eq !== e.eq && !exclude.has(a.id) && exAllowed(t, place, a.id))
    .sort((a, b) => (a.type === e.type ? 0 : 1) - (b.type === e.type ? 0 : 1)).map(a => a.id);
}
function scheme(t, e, cyc){
  cyc ||= cycleOf(t, todayISO());
  const g = trGoals(t), focus = trFocus(t), flagged = riskBlock(t).size && !t.cleared, ph = PHASES[cyc.phase];
  if (e.type === 'k'){
    let min = (g.has('fat') || g.has('endurance') ? 15 : 10) + 5 * Math.min(cyc.block, 2) + (cyc.wk === 2 ? 5 : 0);
    if (cyc.deload) min = Math.max(10, min - 5);
    return {sets: 1, reps: `${min} мин`, rest: ''};
  }
  let sets = e.type === 'c' && (cyc.phase === 'str' || cyc.phase === 'peak') ? 4 : 3;
  let reps = e.type === 'c' ? ph.c : ph.i, rest = e.type === 'c' ? ph.rest : '60 с';
  if (cyc.phase === 'base') sets = 2;
  if (cyc.wk === 2 && !flagged) sets += 1;               // 3-я неделя блока — пиковый объём
  if (focus.has(e.m)) sets += 1;                          // приоритетная мышца
  if (cyc.level === 'beg') sets -= 1;
  if (cyc.level === 'adv' && e.type === 'c') sets += 1;
  sets = Math.max(2, Math.min(5, sets));
  if (cyc.deload) sets = Math.max(2, sets - 1);
  if (flagged){ sets = Math.min(sets, 2); reps = '12–15, лёгкий вес'; }
  return {sets, reps, rest};
}
// вид занятий: всё тело за тренировку или разные группы мышц в разные дни
const STYLES = {
  auto: {l:'Подобрать за меня', d:'по числу дней, опыту и ограничениям'},
  full: {l:'Всё тело', d:'каждая тренировка — на все группы мышц', split:['fb']},
  ul:   {l:'Верх / низ', d:'день на верх тела, день на ноги и ягодицы', split:['up','lo']}
};
function splitKeys(t){
  if (t.style && STYLES[t.style]?.split) return STYLES[t.style].split.slice();
  const n = (t.days || []).length, g = trGoals(t);
  if (n === 3) return (t.level === 'beg' || (g.size === 1 && g.has('health')) || riskBlock(t).size) ? SPLITS[3].beg : SPLITS[3].adv;
  return SPLITS[Math.min(5, Math.max(2, n))];
}
// occ — какой раз по счёту выпадает эта тренировка: подсобные упражнения меняются каждый раз,
// основные — раз в блок (4 недели), чтобы успевал расти рабочий вес
function buildSession(key, t, place, o = {}){
  if (key === 'cardio') return buildCardio(t, place, o);
  const s = SESSIONS[key], used = new Set(), list = [], g = trGoals(t), cyc = o.cyc || cycleOf(t, todayISO());
  const occ = o.occ || 0, swaps = o.swaps || {};
  const perMin = {30: 4, 45: 5, 60: 6, 75: 7}[t.len] || 6;
  const wantCardio = g.has('fat') || g.has('health') || g.has('recomp') || g.has('endurance') || customParse(t.custom).cardio || t.len >= 60;
  // варианты позиций по очереди; подсобные упражнения каждый раз меняются местами
  const res = s.slots.map(x => Array.isArray(x) ? x[occ % x.length] : x), fx = s.fixed || 0, tail = res.slice(fx), sh = tail.length ? occ % tail.length : 0;
  const slots = [...res.slice(0, fx), ...tail.slice(sh), ...tail.slice(0, sh)];
  if (wantCardio && !slots.includes('cardio')) slots.push('cardio');
  slots.forEach((slot, i) => {
    if (slot === 'cardio' && !wantCardio) return;
    const j = res.indexOf(slot), rot = MAIN_SLOTS.has(slot) ? cyc.block : occ + (j < 0 ? res.length : j);   // по исходной позиции, а не по новому порядку
    let id = pick(slot, t, used, place, rot); if (!id) return;
    const orig = id, sw = swaps[orig];
    if (sw && EX[sw] && !used.has(sw) && exAllowed(t, place, sw)) id = sw;
    used.add(id); list.push({id, orig, swapped: id !== orig, ...scheme(t, EX[id], cyc)});
  });
  const ex = list.filter(x => EX[x.id].m !== 'cardio').slice(0, perMin);
  const cardio = list.find(x => EX[x.id].m === 'cardio');
  if (cardio) ex.push(cardio);
  return {key, title: s.t, ex, place, cyc};
}
// кардио-день: 2–3 вида кардио по очереди и упражнение на пресс, всего на длительность тренировки
function buildCardio(t, place, o = {}){
  const cyc = o.cyc || cycleOf(t, todayISO()), occ = o.occ || 0, swaps = o.swaps || {}, used = new Set();
  let pool = slotPool('cardio').filter(id => exAllowed(t, place, id));
  if (place !== 'home' && pool.filter(id => EX[id].eq !== 'bw').length >= 2) pool = pool.filter(id => EX[id].eq !== 'bw' || id === 'brisk_walk');
  const n = Math.min(pool.length, t.len >= 60 ? 3 : 2), ex = [];
  let per = Math.max(10, Math.round((t.len - 8) / Math.max(1, n) / 5) * 5);
  if (cyc.deload) per = Math.max(10, per - 5);
  for (let i = 0; i < n; i++){
    const orig = pool[(occ + i) % pool.length]; let id = orig; const sw = swaps[orig];
    if (sw && EX[sw] && !used.has(sw) && exAllowed(t, place, sw)) id = sw;
    if (used.has(id)) continue;
    used.add(id); ex.push({id, orig, swapped: id !== orig, sets: 1, reps: `${id === 'jumping_jacks' ? Math.min(per, 5) : per} мин`, rest: ''});   // прыжки — короткий блок
  }
  const core = pick('core', t, used, place, occ);
  if (core) ex.push({id: core, orig: core, swapped: false, ...scheme(t, EX[core], cyc)});
  return {key: 'cardio', title: 'Кардио', ex, place, cyc};
}
const placeFor = d => (S.days[d] && S.days[d].trainPlace) || TR().place || 'gym';
// какая тренировка в день d (или null — отдых)
// анкета или, если её нет (позвали на совместную тренировку), — нейтральные настройки
const T_DEFAULT = {ack: true, goals: ['recomp'], custom: '', focus: [], level: 'mid', place: 'gym', days: [], len: 60, autoFood: true, swaps: true, split: ['fb']};
const trT = () => trNorm(TR()) || trNorm({...T_DEFAULT, start: todayISO()});
// совместная тренировка с друзьями: та же программа (упражнения, подходы, повторы) у всех участников
// plan.auto — программа подобрана на двоих: упражнения общие, подходы и повторы каждый считает по своей анкете,
// неподходящее (оборудование, ограничения) заменяется у себя, плюс одно упражнение на свою приоритетную мышцу
function jointSession(d){
  const j = typeof Social !== 'undefined' && Social.jointFor(d); if (!j) return null;
  const t = trT(), swaps = (S.days[d] && S.days[d].swaps) || {}, used = new Set(), auto = !!j.plan.auto;
  const place = j.plan.place || 'gym', cyc = cycleOf(t, d);
  const ex = (j.plan.ex || []).filter(x => EX[x.id]).map(x => {
    let id = x.id, adapted = false; const sw = swaps[x.id];
    if (sw && EX[sw] && !used.has(sw)) id = sw;
    else if (auto && !exAllowed(t, place, id)){ const a = altsFor(id, t, place, used)[0]; if (!a) return null; id = a; adapted = true; }
    used.add(id);
    const sc = auto ? scheme(t, EX[id], cyc) : {sets: +x.sets || 3, reps: String(x.reps || '10–12'), rest: x.rest || ''};
    return {id, orig: x.id, swapped: id !== x.id && !adapted, adapted, ...sc};
  }).filter(Boolean);
  if (auto){
    const fm = [...trFocus(t)].find(m => !ex.some(x => EX[x.id].m === m || EX[x.id].sec.includes(m)));
    const own = fm && (EXERCISES.find(e => e.m === fm && e.type === 'i' && !used.has(e.id) && exAllowed(t, place, e.id)) || EXERCISES.find(e => e.m === fm && !used.has(e.id) && exAllowed(t, place, e.id)));
    if (own){ const k = ex.findIndex(x => EX[x.id].type === 'k'); ex.splice(k < 0 ? ex.length : k, 0, {id: own.id, orig: own.id, own: true, ...scheme(t, own, cyc)}); }
  }
  return {key: 'joint', title: j.title, ex, place, cyc, joint: j, auto};
}
// подобрать совместную программу: тип тренировки, который меньше всего пересекается с тем, что участники качали в последние 3 дня
// lists: [[ids, вес]] — вчерашнее весит больше, чем три дня назад
function muscleLoad(lists){
  const r = {};
  for (const [ids, w] of lists) for (const id of ids){ const e = EX[id]; if (!e || e.m === 'cardio') continue; r[e.m] = (r[e.m] || 0) + w; for (const m of e.sec) r[m] = (r[m] || 0) + w * 0.5; }
  return r;
}
function jointCandidates(friends, d, place){
  const mine = [], theirs = [];
  for (let i = 1; i <= 3; i++){
    const x = addDays(d, -i), w = S.days[x]?.workout, k = [1, 0.6, 0.3][i - 1];
    if (w) mine.push([Object.entries(w.sets || {}).filter(([, v]) => v.some(s => s.done)).map(([id]) => id), k]);
    for (const f of friends) for (const y of (f.training?.days || [])) if (y.d === x && y.done) theirs.push([y.ex.map(e => e[0]), k]);
  }
  // завтрашние планы — вполсилы: не стоит качать то, что у кого-то по плану на следующий день
  const tomorrow = [], nx = addDays(d, 1), myNext = TR() ? sessionFor(nx) : null;
  if (myNext && !myNext.joint) tomorrow.push([myNext.ex.map(x => x.id), 0.5]);
  for (const f of friends) for (const y of (f.training?.days || [])) if (y.d === nx && !y.j) tomorrow.push([y.ex.map(e => e[0]), 0.5]);
  const load = muscleLoad([...mine, ...theirs]), soon = muscleLoad(tomorrow);
  for (const m in soon) load[m] = (load[m] || 0) + soon[m];
  const stub = trNorm({...T_DEFAULT, start: d, place});
  const keys = ['fb','up','lo'], dn = Math.floor(parseISO(d) / 864e5);
  return keys.map((key, i) => {
    const sess = buildSession(key, stub, place, {cyc: cycleOf(stub, d), occ: dn % 3});
    const ms = musclesOf(sess), score = sess.ex.reduce((a, x) => { const e = EX[x.id]; return a + (load[e.m] || 0) + e.sec.reduce((b, m) => b + (load[m] || 0) * 0.3, 0); }, 0) + ((i + dn) % keys.length) * 0.01;
    return {key, title: SESSIONS[key].t, place, auto: 1, ex: sess.ex.map(x => ({id: x.id, sets: x.sets, reps: x.reps, rest: x.rest})), muscles: ms, score,
      tired: Object.keys(load).filter(m => load[m] >= 1 && MUSCLES[m]).sort((a, b) => load[b] - load[a]).slice(0, 3)};
  }).sort((a, b) => a.score - b.score);
}
// сколько подходов и повторов на упражнение примерно у друга — по его ближайшему плану (тот же тип упражнения)
function friendScheme(f, id, d){
  const days = (f.training?.days || []).slice().sort((a, b) => Math.abs(diffDays(a.d, d)) - Math.abs(diffDays(b.d, d)));
  for (const x of days){ const e = x.ex.find(e => e[0] === id) || x.ex.find(e => EX[e[0]] && EX[e[0]].type === EX[id].type); if (e) return EX[id].type === 'k' ? String(e[2]) : `${e[1]} × ${e[2]}`; }
  return null;
}
const wdOf = d => (parseISO(d).getDay() + 6) % 7;
// сколько запланированных тренировок до дня d заменено другим видом или отдыхом:
// пропущенная тренировка переносится на следующий тренировочный день, и дальше план идёт по порядку
function shiftBefore(t, d){
  let n = 0;
  for (const x in S.days) if (x < d && (!t.start || x >= t.start) && S.days[x].tplan?.over && t.days.includes(wdOf(x))) n++;
  return n;
}
function sessionFor(d){
  const js = jointSession(d); if (js) return js;
  const t = trNorm(TR()); if (!t || !t.split) return null;
  const tp = S.days[d]?.tplan, swaps = (S.days[d] && S.days[d].swaps) || {};
  if (tp && tp.k === 'rest') return null;
  if (tp && KINDS[tp.k]){   // вид выбран вручную: замена запланированной или своя тренировка
    const ks = KINDS[tp.k].keys, dn = Math.floor(parseISO(d) / 864e5);
    return {...buildSession(ks[dn % ks.length], t, placeFor(d), {cyc: cycleOf(t, d), occ: dn, swaps}), mine: tp.extra ? 'extra' : 'over', was: tp.was};
  }
  if (t.start && d < t.start) return null;   // до начала плана тренировок не было
  const idx = t.days.indexOf(wdOf(d));
  if (idx < 0) return null;
  const cyc = cycleOf(t, d), L = t.split.length, n = cyc.weeks * t.days.length + idx - shiftBefore(t, d);   // номер тренировки с начала плана
  const pos = ((n % L) + L) % L, key = t.split[pos];
  // какой раз по счёту выпадает именно этот вид — чтобы два «Верха» в одном круге не совпадали
  const per = t.split.filter(k => k === key).length, before = t.split.slice(0, pos).filter(k => k === key).length;
  return buildSession(key, t, placeFor(d), {cyc, occ: Math.floor(Math.max(0, n) / L) * per + before, swaps});
}
// запланировано ли что-то в этот день без ручных изменений
function plannedSession(d){
  const D = S.days[d], tp = D && D.tplan; if (!tp) return sessionFor(d);
  delete D.tplan; try { return sessionFor(d); } finally { D.tplan = tp; }
}
// выбрать вид тренировки на день: mode 'over' — заменить запланированную, 'extra' — добавить в свободный день
function openKind(d){
  const M = document.getElementById('modal'); M.onclose = null; M._rebind = null;
  const D0 = S.days[d], tp = D0 && D0.tplan, base = plannedSession(d), mode = base && !base.joint ? 'over' : 'extra';
  const curKind = tp ? tp.k : base ? kindOf(base.key) : null;
  const row = (k, v) => `<button class="swrow ${curKind === k ? 'on' : ''}" data-kind="${k}"><span class="kic">${v.ic}</span>
      <span class="grow" style="text-align:left"><b>${v.l}</b>${curKind === k ? ' <span class="m">· сейчас</span>' : ''}<br><span class="m" style="font-size:13px">${v.d}</span></span></button>`;
  M.innerHTML = `<div class="sheethead"><button id="kClose" aria-label="Закрыть">✕</button></div>
    <h2 style="margin-top:0">${mode === 'over' ? 'Заменить вид тренировки' : 'Добавить тренировку'}</h2>
    <p class="sub">${d === todayISO() ? 'Сегодня' : fmtDate(d)}${mode === 'over' ? ` · по плану «${base.title}»` : ' · по плану отдых'}</p>
    ${Object.entries(KINDS).map(([k, v]) => row(k, v)).join('')}
    ${mode === 'over' ? `<button class="swrow ${curKind === 'rest' ? 'on' : ''}" data-kind="rest"><span class="kic">🌿</span><span class="grow" style="text-align:left"><b>Отдых</b><br><span class="m" style="font-size:13px">тренировка перенесётся на следующий тренировочный день</span></span></button>` : ''}
    ${tp ? `<button class="btn ghost" id="kReset" style="margin-top:10px">↩︎ ${mode === 'over' ? 'Вернуть по плану' : 'Убрать тренировку'}</button>` : ''}
    <div class="m" style="font-size:12px;margin-top:10px">${mode === 'over'
      ? 'Пропущенная тренировка не потеряется: она перенесётся на следующий тренировочный день, а дальше план пойдёт по порядку.'
      : 'Свои тренировки не сдвигают план — остальные дни останутся как были.'}</div>`;
  if (!M.open) M.showModal();
  const apply = v => {
    const D = day(d);
    if (D.workout && !Object.values(D.workout.sets || {}).flat().some(x => x.done)) delete D.workout;   // журнал ещё пустой — соберём заново
    if (v) D.tplan = v; else delete D.tplan;
    save(); M.close(); render();
    if (typeof Social !== 'undefined' && Social.uid && Social.uid()) Social.pushTraining().catch(() => {});
  };
  kClose.onclick = () => M.close();
  if (document.getElementById('kReset')) kReset.onclick = () => apply(null);
  M.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => {
    const k = b.dataset.kind;
    if (mode === 'over' && base && k !== 'rest' && k === kindOf(base.key)) return apply(null);   // выбрали то, что и так по плану
    apply(mode === 'over' ? {k, over: 1, was: kindOf(base.key)} : {k, extra: 1});
  });
}
// рекомендуемый вес: от лучшего подхода в прошлый раз (оценка 1ПМ по Эпли) под нужные сегодня повторы
const KG_STEP = {dumbbells: 1, barbell: 2.5, smith: 2.5};
function suggestKg(t, id, d, x, cyc){
  const e = EX[id]; if (e.type === 'k' || ['bw','bands','mat'].includes(e.eq)) return null;
  const prev = lastSets(id, d); if (!prev) return null;
  const done = prev.sets.filter(s => s.done && +s.kg > 0 && +s.r > 0); if (!done.length) return null;
  const orm = Math.max(...done.map(s => +s.kg * (1 + +s.r / 30)));
  const [lo, hi] = String(x.reps).match(/\d+/g)?.map(Number) || [10, 10], mid = (lo + (hi || lo)) / 2;
  let kg = orm / (1 + mid / 30);
  const ptop = +(String(prev.reps || '').match(/\d+/g) || [])[1];
  const allTop = ptop && prev.sets.every(s => s.done && +s.r >= ptop);
  const flagged = riskBlock(t).size && !t.cleared;
  if (allTop && !flagged) kg *= 1.025;                   // в прошлый раз всё на верхней границе — чуть тяжелее
  if (cyc.deload) kg *= 0.85;
  if (flagged) kg = Math.min(kg, Math.max(...done.map(s => +s.kg)));
  const step = KG_STEP[e.eq] || 2.5;
  kg = Math.max(step, Math.round(kg / step) * step);
  return {kg, up: allTop && !flagged && !cyc.deload};
}
const musclesOf = sess => [...new Set(sess.ex.map(x => EX[x.id].m).filter(m => m !== 'cardio'))];

/* ---------- карточка упражнения: фото, мышцы, техника ---------- */
function openExercise(id){
  const e = EX[id], m = (window.EX_MEDIA || {})[id] || {}, t = TR();
  const M = document.getElementById('modal'), back = M.open && typeof M._rebind === 'function' ? M._rebind : null, prevScroll = M.scrollTop;
  const img0 = window.fedbImg && fedbImg(id, 0), img1 = window.fedbImg && fedbImg(id, 1);
  const risky = t && e.risk.some(r => riskBlock(t).has(r));
  const html = `<div class="sheethead"><button id="exClose" aria-label="Закрыть">✕</button></div>
    <h1 style="margin-top:0">${e.name}</h1>
    <p class="sub">🏋 ${EQUIP[e.eq]}${e.type === 'c' ? ' · базовое' : e.type === 'i' ? ' · изолирующее' : ' · кардио'}</p>
    ${img0 ? `<div class="exph"><figure><img src="${img0}" alt="Начало движения" loading="lazy"><figcaption>Начало</figcaption></figure>
      <figure><img src="${img1}" alt="Конец движения" loading="lazy"><figcaption>Конец</figcaption></figure></div>
      ${m.similar ? '<div class="m" style="font-size:12px;margin-top:-4px">На фото похожее движение с другим снарядом.</div>' : ''}` : ''}
    ${e.m !== 'cardio' ? `<div class="card" style="padding:12px 14px"><div class="t" style="font-size:15px;margin-bottom:6px">Какие мышцы работают</div>
      ${window.muscleMap ? muscleMap([e.m], e.sec) : ''}
      <div class="m" style="font-size:14px;margin-top:6px"><b style="color:#c4473a">Основные:</b> ${MUSCLES[e.m]}${e.sec.length ? ` · <b style="color:#d9806f">Вспомогательные:</b> ${e.sec.map(x => MUSCLES[x]).join(', ')}` : ''}</div></div>` : ''}
    <div class="card" style="padding:12px 14px"><div class="t" style="font-size:15px">Как выполнять</div>
      <ol style="padding-left:20px;margin:8px 0;line-height:1.5">${(m.st || []).map(x => `<li>${x}</li>`).join('')}</ol>
      ${e.tip ? `<div class="note g" style="padding:8px 10px;font-size:14px">💡 ${e.tip}</div>` : ''}
      ${risky ? `<div class="note" style="padding:8px 10px;font-size:14px">⚕️ Упражнение нагружает зону из ваших ограничений — выполняйте только после допуска врача, с лёгким весом.</div>` : ''}</div>
    ${img0 ? '<div class="m" style="font-size:11px">Фото: free-exercise-db (общественное достояние)</div>' : ''}
    ${back ? '<button class="btn ghost" id="exBack" style="margin-top:10px">← Назад</button>' : ''}`;
  if (!back) M.onclose = null;
  M.innerHTML = html; M.scrollTop = 0;
  if (!M.open) M.showModal();
  exClose.onclick = () => M.close();
  const b = document.getElementById('exBack');
  if (b) b.onclick = () => { back(); M.scrollTop = prevScroll; };
}

/* ---------- анкета ---------- */
function openTrainingWizard(){
  const M = document.getElementById('modal'); M.onclose = null;
  const t0 = trNorm(TR()) || {};
  const st = {step: 0, a: {
    medical: t0.medical || '', doctor: t0.doctor || '', ack: !!t0.ack, cleared: !!t0.cleared,
    goals: new Set(t0.goals || ['recomp']), focus: new Set(t0.focus || []), custom: t0.custom || '',
    level: t0.level || 'beg', place: t0.place || 'gym',
    equipGym: new Set(t0.equipGym || GYM_EQUIP), equipHome: new Set(t0.equipHome || ['dumbbells','mat']),
    days: new Set(t0.days || [0, 2, 4]), len: t0.len || 60, style: t0.style || 'auto',
    autoFood: t0.autoFood !== false, progress: !!t0.progress, swaps: t0.swaps !== false, waist: t0.waist || '', chest: t0.chest || ''
  }};
  const A = st.a, steps = ['Здоровье и ограничения', 'Цели', 'Опыт, место и график', 'Умный тренер'];
  const chip = (attr, v, l, on) => `<button class="tchip ${on ? 'on' : ''}" data-${attr}="${v}">${l}</button>`;
  const kwLine = () => { const r = customParse(A.custom); return r.labels.length ? `Учтём: <b>${r.labels.join(', ')}</b>` : 'Напишите своими словами — найдём ключевые слова (подтягивания, пресс, осанка, бег…)'; };
  const draw = () => {
    const flags = trFlags(A);
    let body = '';
    if (st.step === 0) body = `
      <label class="field"><span>Медицинские особенности, которые вы знаете</span><textarea id="wMed" rows="3" placeholder="Например: шейный отдел, астма, болят колени после бега">${esc(A.medical)}</textarea></label>
      <label class="field"><span>Что врач запретил или разрешил</span><textarea id="wDoc" rows="3" placeholder="Например: избегать осевой нагрузки на позвоночник; разрешена ходьба">${esc(A.doctor)}</textarea></label>
      ${flags.length ? `<div class="note"><b>Упоминания, требующие осторожности:</b> ${flags.map(f => FLAGS[f].l).join(', ')}. Это ключевые слова, а не диагноз. Упражнения с нагрузкой на эти зоны мы заменим щадящими.</div>` : ''}
      <label class="tcheck"><input type="checkbox" id="wCleared" ${A.cleared ? 'checked' : ''}><span><b>Врач / специалист ЛФК разрешил силовые упражнения</b><br><span class="m">Отмечайте только после реального согласования ваших ограничений.</span></span></label>
      <label class="tcheck"><input type="checkbox" id="wAck" ${A.ack ? 'checked' : ''}><span><b>Я понимаю, что план — общий ориентир</b><br><span class="m">Он не заменяет допуск врача. При боли, головокружении или одышке тренировку нужно прекратить.</span></span></label>`;
    if (st.step === 1) body = `
      <div class="field"><span>Цели — можно выбрать несколько</span><div class="lvls">${Object.entries(GOALS).map(([k, l]) => `<button class="lvl ${A.goals.has(k) ? 'on' : ''}" data-goal="${k}"><span class="gchk">${A.goals.has(k) ? '✓' : ''}</span><div class="grow"><div class="t" style="font-size:15px">${l}</div></div></button>`).join('')}</div></div>
      <label class="field"><span>Своя цель</span><textarea id="wCustom" rows="3" placeholder="Например: подтянуться 10 раз, пресс и ровная осанка">${esc(A.custom)}</textarea></label>
      <div class="m" id="wKw" style="font-size:13px;margin:-4px 4px 8px">${kwLine()}</div>
      <div class="field"><span>Что хочется подтянуть в первую очередь</span><div class="tchips">${['chest','back','shoulders','biceps','triceps','core','glutes','quads','hams'].map(m => chip('focus', m, MUSCLES[m], A.focus.has(m))).join('')}</div></div>`;
    if (st.step === 2) body = `
      <div class="field"><span>Опыт тренировок</span><div class="lvls">${Object.entries(LEVELS).map(([k, l]) => `<button class="lvl ${A.level === k ? 'on' : ''}" data-level="${k}"><div class="grow"><div class="t" style="font-size:15px">${l}</div></div></button>`).join('')}</div></div>
      <div class="field"><span>Где обычно занимаетесь (можно менять в любой день)</span><div class="seg" id="wPlace"><button data-v="gym" class="${A.place === 'gym' ? 'on' : ''}">🏋️ В зале</button><button data-v="home" class="${A.place === 'home' ? 'on' : ''}">🏠 Дома</button></div></div>
      <div class="field"><span>Что есть в вашем зале</span><div class="tchips">${GYM_EQUIP.map(k => chip('eqg', k, EQUIP[k], A.equipGym.has(k))).join('')}</div></div>
      <div class="field"><span>Что есть дома</span><div class="tchips">${HOME_EQUIP.map(k => chip('eqh', k, EQUIP[k], A.equipHome.has(k))).join('')}</div>
        <div class="m" style="font-size:12px;margin:4px">Упражнения с собственным весом доступны всегда.</div></div>
      <div class="field"><span>В какие дни тренируетесь</span><div class="tchips">${WEEKDAYS.map((d, i) => chip('day', i, d, A.days.has(i))).join('')}</div>
        <div class="m" style="font-size:12px;margin:4px">Оптимально 3–4 дня с днём отдыха между тренировками.</div></div>
      <div class="field"><span>Как удобнее заниматься</span><div class="lvls">${Object.entries(STYLES).map(([k, v]) => `<button class="lvl ${A.style === k ? 'on' : ''}" data-style="${k}"><div class="grow"><div class="t" style="font-size:15px">${v.l}</div><div class="m" style="font-size:13px">${v.d}</div></div></button>`).join('')}</div>
        <div class="m" style="font-size:12px;margin:4px">Можно поменять в любой момент в «⚙️ План».</div></div>
      <div class="field"><span>Длительность тренировки</span><div class="seg" id="wLen">${[30, 45, 60, 75].map(v => `<button data-v="${v}" class="${A.len === v ? 'on' : ''}">${v} мин</button>`).join('')}</div></div>`;
    if (st.step === 3) body = `
      <div class="grid2"><label class="field"><span>Целевая талия, см (необяз.)</span><input id="wWaist" inputmode="decimal" placeholder="Указать позже" value="${esc(A.waist)}"></label>
        <label class="field"><span>Желаемый обхват груди, см (необяз.)</span><input id="wChest" inputmode="decimal" placeholder="Указать позже" value="${esc(A.chest)}"></label></div>
      <label class="tcheck"><input type="checkbox" id="wAuto" ${A.autoFood ? 'checked' : ''}><span><b>Добавлять калории тренировки к норме дня</b><br><span class="m">После завершения тренировки расход попадёт в «Дневник».</span></span></label>
      <label class="tcheck"><input type="checkbox" id="wProg" ${A.progress ? 'checked' : ''}><span><b>Плавная прогрессия повторений</b><br><span class="m">Когда все подходы выполнены на верхней границе, подскажем добавить повтор. Вес сами не меняем.${riskBlock(A).size ? ' При ограничениях — только после допуска врача.' : ''}</span></span></label>
      <label class="tcheck"><input type="checkbox" id="wSwap" ${A.swaps ? 'checked' : ''}><span><b>Показывать замены тренажёров</b><br><span class="m">Если тренажёр занят — подскажем, чем заменить.</span></span></label>`;
    M.innerHTML = `<div class="sheethead"><button id="wClose" aria-label="Закрыть">✕</button></div>
      <div class="m" style="font-size:13px;margin-bottom:4px">Шаг ${st.step + 1} из ${steps.length}</div>
      <div class="wdots">${steps.map((_, i) => `<i class="${i <= st.step ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row" style="gap:12px;margin:8px 0 12px"><span class="wnum">0${st.step + 1}</span><div><h2 style="margin:0">${steps[st.step]}</h2>
        <div class="m" style="font-size:13px">${['Учтём при выборе упражнений и нагрузки','Подберём схему подходов и акценты под ваши цели','Подберём упражнения под зал, дом и ваш график','Как приложение будет подстраиваться'][st.step]}</div></div></div>
      ${body}
      <div class="grid2" style="margin-top:14px"><button class="btn ghost" id="wBack">${st.step ? 'Назад' : 'Отмена'}</button><button class="btn" id="wNext">${st.step < steps.length - 1 ? 'Далее' : 'Составить план'}</button></div>`;
    const $ = id => document.getElementById(id);
    const keep = () => {
      if ($('wMed')){ A.medical = wMed.value; A.doctor = wDoc.value; A.cleared = wCleared.checked; A.ack = wAck.checked; }
      if ($('wCustom')) A.custom = wCustom.value;
      if ($('wWaist')){ A.waist = wWaist.value; A.chest = wChest.value; A.autoFood = wAuto.checked; A.progress = wProg.checked; A.swaps = wSwap.checked; }
    };
    if ($('wMed')) [wMed, wDoc].forEach(x => x.onchange = () => { keep(); draw(); });
    if ($('wCustom')) wCustom.oninput = () => { A.custom = wCustom.value; wKw.innerHTML = kwLine(); };
    const tog = (set, v) => set.has(v) ? set.delete(v) : set.add(v);
    M.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => { keep(); tog(A.goals, b.dataset.goal); draw(); });
    M.querySelectorAll('[data-level]').forEach(b => b.onclick = () => { keep(); A.level = b.dataset.level; draw(); });
    M.querySelectorAll('[data-focus]').forEach(b => b.onclick = () => { keep(); tog(A.focus, b.dataset.focus); draw(); });
    M.querySelectorAll('[data-eqg]').forEach(b => b.onclick = () => { keep(); tog(A.equipGym, b.dataset.eqg); draw(); });
    M.querySelectorAll('[data-eqh]').forEach(b => b.onclick = () => { keep(); tog(A.equipHome, b.dataset.eqh); draw(); });
    M.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { keep(); const d = +b.dataset.day; A.days.has(d) ? A.days.delete(d) : A.days.add(d); draw(); });
    M.querySelectorAll('#wPlace button').forEach(b => b.onclick = () => { keep(); A.place = b.dataset.v; draw(); });
    M.querySelectorAll('#wLen button').forEach(b => b.onclick = () => { keep(); A.len = +b.dataset.v; draw(); });
    M.querySelectorAll('[data-style]').forEach(b => b.onclick = () => { keep(); A.style = b.dataset.style; draw(); });
    wClose.onclick = () => M.close();
    wBack.onclick = () => { keep(); if (!st.step) return M.close(); st.step--; draw(); M.scrollTop = 0; };
    wNext.onclick = () => {
      keep();
      if (st.step === 0 && !A.ack) return alert('Отметьте, что понимаете: план не заменяет допуск врача.');
      if (st.step === 1 && !A.goals.size && !customParse(A.custom).labels.length) return alert('Выберите хотя бы одну цель или напишите свою');
      if (st.step === 2 && A.days.size < 2) return alert('Выберите хотя бы 2 дня в неделю');
      if (st.step === 2 && A.days.size > 5) return alert('Не больше 5 тренировочных дней — мышцам нужен отдых');
      if (st.step < steps.length - 1){ st.step++; draw(); M.scrollTop = 0; return; }
      const t = {medical: A.medical.trim().slice(0, 600), doctor: A.doctor.trim().slice(0, 600), ack: A.ack, cleared: A.cleared,
        goals: [...A.goals], custom: A.custom.trim().slice(0, 400), focus: [...A.focus], level: A.level, place: A.place,
        equipGym: [...A.equipGym], equipHome: [...A.equipHome],
        days: [...A.days].sort((a, b) => a - b), len: A.len, style: A.style, autoFood: A.autoFood, progress: A.progress, swaps: A.swaps,
        waist: A.waist, chest: A.chest, start: (TR() && TR().start) || todayISO(), shareFriends: TR() ? TR().shareFriends : undefined, updated: Date.now()};
      t.split = splitKeys(t);
      S.training = t; save(); M.close(); trDay = todayISO(); tab = 'training'; render(); scrollTo(0, 0);
    };
  };
  draw(); if (!M.open) M.showModal();
}

/* ---------- вкладка «Тренировки» ---------- */
let trDay = null;
function weekSets(d){
  const res = {}, wk = weekOf(d);
  for (const x of wk){
    const w = S.days[x]?.workout; if (!w) continue;
    for (const [id, sets] of Object.entries(w.sets || {})){
      const e = EX[id]; if (!e || e.m === 'cardio') continue;
      const n = sets.filter(s => s.done).length;
      res[e.m] = (res[e.m] || 0) + n;
      for (const m of e.sec) res[m] = (res[m] || 0) + n * 0.5;
    }
  }
  return res;
}
function goalsLine(t){
  const g = (t.goals || []).map(k => GOAL_SHORT[k]), c = customParse(t.custom).labels.filter(l => !g.includes(l));
  const s = [...g, ...c].join(', ');
  return s ? s[0].toUpperCase() + s.slice(1) : 'Свой план';
}
function viewTraining(){
  const t = trNorm(TR()), today = todayISO();
  if (!t) return `
    <h1>Тренировки</h1>
    <p class="sub">План по дням, упражнения на тренажёрах вашего зала, журнал подходов и активность.</p>
    <div class="card" style="text-align:center;padding:26px 20px">
      <div style="font-size:52px">🏋️</div>
      <div class="t" style="margin:8px 0 6px">Составим план под вас</div>
      <div class="m">4 коротких шага: здоровье и ограничения, цели, опыт и оборудование, настройки умного тренера.</div>
      <button class="btn" id="trStart" style="margin-top:16px">Заполнить анкету</button>
    </div>${jointsNoPlan()}`;
  trDay ||= today;
  const sess = sessionFor(trDay), D = S.days[trDay] || {}, w = D.workout, c = calc();
  const flags = riskBlock(t), vol = weekSets(trDay);
  const wk = weekOf(trDay);
  const doneWeek = wk.filter(d => S.days[d]?.workout?.done).length, planWeek = wk.filter(d => sessionFor(d)).length;
  const stepsWeek = wk.filter(d => d <= today).map(d => S.days[d]?.steps || 0), avgSteps = stepsWeek.length ? stepsWeek.reduce((a, b) => a + b, 0) / stepsWeek.length : 0;
  const exRow = (x, i) => {
    const e = EX[x.id], alts = t.swaps ? altsFor(x.orig, t, sess.place, new Set(sess.ex.map(y => y.id))) : [];
    return `<div class="trex" data-exi="${x.id}" role="button"><div class="trn">${i + 1}</div><div class="grow">
      <div class="t" style="font-size:15px">${e.name} <span class="exinfo">ⓘ</span></div>
      <div class="m" style="font-size:13px">${x.sets > 1 || e.type !== 'k' ? `${x.sets} × ${x.reps}` : x.reps}${x.rest ? ` · отдых ${x.rest}` : ''}</div>
      <div class="treq">🏋 ${EQUIP[e.eq]}${e.tip ? ` · ${e.tip}` : ''}</div>
      ${x.swapped ? `<div class="m" style="font-size:12px">⇄ Замена для «${EX[x.orig].name}»</div>` : ''}
      ${x.own ? '<div class="m" style="font-size:12px">⭐ Только у вас — ваша приоритетная мышца</div>' : x.adapted ? `<div class="m" style="font-size:12px">⇄ У вас вместо «${EX[x.orig].name}» — под ваше оборудование и ограничения</div>` : ''}
      ${alts.length && trDay >= today && !(w && w.sets?.[x.id]?.some(z => z.done)) ? `<button class="exbusy" data-busy="${x.id}">⇄ Тренажёр занят? Заменить</button>` : ''}
    </div>${window.EX_MEDIA && EX_MEDIA[x.id] && EX_MEDIA[x.id].img ? `<img class="exthumb" src="${fedbImg(x.id, 0)}" alt="" loading="lazy">` : ''}</div>`;
  };
  return `
  <div class="dhead"><h1 style="margin:0">Тренировки</h1><button class="pill" id="trSettings" style="cursor:pointer">⚙️ План</button></div>
  <p class="sub" style="margin:2px 0 8px">${goalsLine(t)} · ${t.days.length} ${plural(t.days.length, ['день','дня','дней'])} в неделю · ${t.len} мин</p>
  ${flags.size && !t.cleared ? `<div class="note" style="margin-bottom:10px">⚕️ Учтены ограничения: ${[...trFlags(t)].map(f => FLAGS[f].l.toLowerCase()).join(', ')}. Рискованные упражнения заменены, вес лёгкий. Согласуйте программу с врачом и отметьте допуск в анкете.</div>` : ''}
  <button class="monthbtn" id="tMonth">${MONTHS_NOM[parseISO(trDay).getMonth()]} ${parseISO(trDay).getFullYear()} <span>▾</span></button>
  <div class="week">
    <button class="wnav" id="tPrev" aria-label="Прошлая неделя"><svg width="12" height="12" viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
    ${wk.map((d, i) => { const s = sessionFor(d), done = S.days[d]?.workout?.done;
      return `<button class="wd trwd ${d === trDay ? 'sel' : ''} ${d === today ? 'today' : ''} ${done ? 'ok' : s && d < today ? 'off' : ''}" data-tday="${d}">
        <span>${WEEKDAYS[i]}</span><b>${done ? '✓' : parseISO(d).getDate()}</b><em>${s ? SESS_SHORT[s.key] : 'отдых'}</em></button>`; }).join('')}
    <button class="wnav" id="tNext" aria-label="Следующая неделя"><svg width="12" height="12" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  </div>

  ${sess ? `<div class="card hero">
    <div class="label">${trDay === today ? 'Сегодня' : fmtDate(trDay)} · ${sess.ex.length} упражнений · ~${t.len} мин</div>
    ${sess.joint ? `<div class="m" style="font-size:12px;margin-top:2px">🤝 Совместная тренировка: ${sess.joint.members.filter(m => m.status === 'joined').map(m => m.user_id === Social.uid() ? 'вы' : esc(m.name)).join(', ')}</div>` : `<div class="m" style="font-size:12px;margin-top:2px">${cycLine(sess.cyc)}</div>`}
    <div class="row" style="gap:10px;align-items:center;margin:6px 0 8px"><div class="t grow" style="font-size:22px">${sess.joint ? '🤝 ' + esc(sess.title) : sess.title}</div>
      ${!sess.joint && !(w && Object.values(w.sets || {}).flat().some(x => x.done)) ? `<button class="kindbtn" id="trKind">⇄ ${sess.mine === 'extra' ? 'Изменить' : 'Заменить вид'}</button>` : ''}</div>
    ${sess.mine === 'over' ? `<div class="m" style="font-size:12px;margin:-4px 0 8px">Вы заменили «${KINDS[sess.was]?.l || 'тренировку по плану'}» — она перенесётся на следующий тренировочный день</div>` : sess.mine === 'extra' ? '<div class="m" style="font-size:12px;margin:-4px 0 8px">Ваша тренировка — вне плана, остальные дни не меняются</div>' : ''}
    ${sess.joint ? `<div class="m" style="font-size:13px;margin-bottom:8px">${sess.place === 'home' ? '🏠 Дома' : '🏋️ В зале'} · ${sess.auto ? 'упражнения общие, подходы и повторы — ваши' : 'программа общая для всех участников'}</div>` : w && Object.values(w.sets || {}).flat().some(x => x.done) ? `<div class="m" style="font-size:13px;margin-bottom:8px">${sess.place === 'home' ? '🏠 Дома' : '🏋️ В зале'}</div>` :
      `<div class="seg" id="trPlace" style="margin-bottom:10px"><button data-v="gym" class="${sess.place === 'gym' ? 'on' : ''}">🏋️ В зале</button><button data-v="home" class="${sess.place === 'home' ? 'on' : ''}">🏠 Дома</button></div>`}
    <div class="tchips">${sess.key === 'cardio' ? '<span class="tchip on" style="cursor:default">Кардио</span>' : ''}${musclesOf(sess).map(m => `<span class="tchip on" style="cursor:default">${MUSCLES[m]}</span>`).join('')}</div>
    ${w && w.done ? `<div class="note g" style="margin-top:10px">✓ Выполнено: ${w.setsDone} подходов${w.kcal ? ` · ~${n0(w.kcal)} ккал` : ''}${w.min ? ` · ${w.min} мин` : ''}</div>` : ''}
    <div style="margin-top:8px">${sess.ex.map(exRow).join('')}</div>
    ${!sess.joint && trDay >= today && typeof Social !== 'undefined' && Social.uid() && Social.st.friends.length ? `<button class="btn ghost" id="trInvite" style="margin-top:12px">🤝 Позвать друзей на эту тренировку</button>` : ''}
    ${sess.joint && trDay >= today && !(w && w.done) ? `<button class="btn ghost" data-jmanage="${sess.joint.id}" style="margin-top:12px">🤝 ${sess.joint.creator === Social.uid() ? 'Участники · отозвать приглашение' : 'Участники · выйти'}</button>` : ''}
    ${trDay <= today ? `<button class="btn" id="trGo" style="margin-top:12px">${w && w.done ? 'Открыть журнал' : w ? 'Продолжить тренировку' : 'Начать тренировку'}</button>` : `<div class="m" style="margin-top:10px;font-size:13px">Тренировка запланирована — журнал откроется в этот день.</div>`}
  </div>` : `<div class="card hero" style="text-align:center"><div style="font-size:40px">🌿</div><div class="t">День отдыха</div>
    <div class="m">${D.tplan?.k === 'rest' ? 'Вы перенесли тренировку — она будет в следующий тренировочный день.' : `Восстановление — часть прогресса. Цель на сегодня — ${n0(c.steps)} шагов и прогулка.`}</div>
    <button class="btn ${D.tplan?.k === 'rest' ? 'ghost' : 'sec'}" id="trKind" style="margin-top:12px">${D.tplan?.k === 'rest' ? '↩︎ Вернуть тренировку' : '＋ Добавить тренировку'}</button>
    ${D.tplan?.k === 'rest' ? '' : '<div class="m" style="font-size:12px;margin-top:6px">Верх, низ, всё тело или кардио — например, если договорились с друзьями</div>'}</div>`}

  <h2 style="margin-top:18px">Активность</h2>
  <div class="tiles">
    <button class="tile" id="trSteps"><div class="row"><span class="m">Шаги ${trDay === today ? 'сегодня' : fmtDate(trDay)}${D.healthAt ? ' · ❤️' : ''}</span><span style="margin-left:auto">🚶</span></div>
      <div class="tv"><b>${n0(D.steps || 0)}</b><span>/${n0(c.steps)}</span></div>
      <div class="tb"><i style="width:${Math.min(100, (D.steps || 0) / c.steps * 100)}%;background:#1f2a1a"></i></div></button>
    <div class="tile"><div class="row"><span class="m">За неделю</span><span style="margin-left:auto">🏋️</span></div>
      <div class="tv"><b>${doneWeek}</b><span>/${planWeek} тренировок</span></div>
      <div class="m" style="font-size:12px">Шагов в среднем: ${n0(avgSteps)}</div></div>
  </div>

  <h2 style="margin-top:18px">Нагрузка на мышцы за неделю</h2>
  <div class="card">
    ${['chest','back','shoulders','biceps','triceps','quads','hams','glutes','core'].map(m => { const v = vol[m] || 0, focus = trFocus(t).has(m), goal = focus ? 14 : 10;
      return `<div class="bal" style="margin:8px 0"><div class="lbl"><b style="font-weight:600">${MUSCLES[m]}${focus ? ' ⭐' : ''}</b><span class="m">${String(Math.round(v * 2) / 2).replace('.', ',')} из ~${goal} подходов</span></div>
        <div class="tb" style="height:8px"><i style="width:${Math.min(100, v / goal * 100)}%;background:${v >= goal ? 'var(--green)' : 'var(--cc)'}"></i></div></div>`; }).join('')}
    <div class="m" style="font-size:12px;margin-top:6px">Ориентир для роста мышц — 10–20 рабочих подходов на группу в неделю. ⭐ — ваш приоритет. Вспомогательные мышцы считаются за половину подхода.</div>
  </div>`;
}
function jointsNoPlan(){
  if (typeof Social === 'undefined' || !Social.uid()) return '';
  const today = todayISO(), js = Social.st.joints.filter(j => j.day >= today && j.members.some(m => m.user_id === Social.uid() && m.status === 'joined'));
  if (!js.length) return '';
  return `<h2 style="margin-top:18px">Совместные тренировки</h2>${js.map(j => `<div class="card"><div class="t">🤝 ${esc(j.title)}</div>
    <div class="m" style="font-size:13px">${j.day === today ? 'Сегодня' : fmtDate(j.day)} · ${(j.plan.ex || []).length} упражнений</div>
    ${j.day <= today ? `<button class="btn" data-jopen="${j.day}" style="margin-top:10px">Начать тренировку</button>` : ''}</div>`).join('')}
    <div class="m" style="font-size:13px">Анкета не обязательна для совместной тренировки — вес подберётся по вашим прошлым подходам.</div>`;
}
// позвать друзей на тренировку этого дня
function openJointInvite(d){
  const M = document.getElementById('modal'), sess = sessionFor(d), fr = Social.st.friends; if (!sess) return;
  M.onclose = null; M._rebind = null;
  const sel = new Set();
  M.innerHTML = `<div class="sheethead"><button id="jiClose" aria-label="Закрыть">✕</button></div>
    <h2 style="margin-top:0">Тренироваться вместе</h2>
    <p class="sub">«${sess.title}» · ${d === todayISO() ? 'сегодня' : fmtDate(d)} · ${sess.place === 'home' ? 'дома' : 'в зале'}</p>
    <div class="m" style="font-size:14px;margin-bottom:8px">У всех будет одна программа: ${sess.ex.map(x => EX[x.id].name).join(', ')}. Вес каждый подбирает свой, прогресс друг друга видно во время тренировки.</div>
    <div class="field"><span>Кого позвать</span>${fr.map(f => `<label class="row" style="gap:10px;padding:6px 0"><input type="checkbox" data-jf="${f.id}" style="width:22px;height:22px;accent-color:var(--green)"> ${esc(f.name)}</label>`).join('')}</div>
    <button class="btn" id="jiGo">Позвать</button>`;
  if (!M.open) M.showModal();
  jiClose.onclick = () => M.close();
  M.querySelectorAll('[data-jf]').forEach(i => i.onchange = () => i.checked ? sel.add(i.dataset.jf) : sel.delete(i.dataset.jf));
  jiGo.onclick = async () => {
    if (!sel.size) return alert('Выберите хотя бы одного друга');
    jiGo.disabled = true; jiGo.textContent = 'Отправляю…';
    try { await Social.createJoint(d, sess, [...sel]); M.close(); render(); alert('Приглашение отправлено. Когда друг согласится, вы увидите его прогресс прямо в тренировке.'); }
    catch(e){ jiGo.disabled = false; jiGo.textContent = 'Позвать'; alert('Не получилось: ' + translate(e.message || String(e))); }
  };
}
function bindTraining(){
  const $ = id => document.getElementById(id);
  document.querySelectorAll('[data-jopen]').forEach(b => b.onclick = () => openWorkout(b.dataset.jopen));
  if ($('trStart')) return trStart.onclick = openTrainingWizard;
  if ($('trInvite')) trInvite.onclick = () => openJointInvite(trDay);
  if ($('trKind')) trKind.onclick = () => { const D = S.days[trDay]; if (D?.tplan?.k === 'rest' && !sessionFor(trDay)){ delete D.tplan; save(); render(); typeof Social !== 'undefined' && Social.uid() && Social.pushTraining().catch(() => {}); } else openKind(trDay); };
  document.querySelectorAll('[data-jmanage]').forEach(b => b.onclick = () => openJointManage(b.dataset.jmanage));
  trSettings.onclick = openTrainingSettings;
  document.querySelectorAll('[data-tday]').forEach(b => b.onclick = () => { trDay = b.dataset.tday; render(); });
  tPrev.onclick = () => { trDay = addDays(trDay, -7); render(); };
  tMonth.onclick = openMonthPicker;
  document.querySelectorAll('[data-busy]').forEach(b => b.onclick = ev => { ev.stopPropagation(); openSwap(trDay, sessionFor(trDay).ex.find(x => x.id === b.dataset.busy)); });
  tNext.onclick = () => { trDay = addDays(trDay, 7); render(); };
  if ($('trGo')) trGo.onclick = () => openWorkout(trDay);
  document.querySelectorAll('#trPlace button').forEach(b => b.onclick = () => {
    const D = day(trDay); D.trainPlace = b.dataset.v;
    if (D.workout && !D.workout.done) delete D.workout;   // ни одного подхода ещё не отмечено — собираем заново
    save(); render();
  });
  document.querySelectorAll('[data-exi]').forEach(el => el.onclick = ev => { ev.stopPropagation(); openExercise(el.dataset.exi); });
  if ($('trSteps')) trSteps.onclick = () => { if (trDay > todayISO()) return; cur = trDay; openActivity(); };
}
function openTrainingSettings(){
  const M = document.getElementById('modal'), t = trNorm(TR()); M.onclose = null; M._rebind = null;
  let place = t.place || 'gym';
  const draw = () => {
  M.innerHTML = `<div class="sheethead"><button id="tsClose" aria-label="Закрыть">✕</button></div>
    <h1 style="margin-top:0">Мой план тренировок</h1>
    <p class="sub">${goalsLine(t)} · ${LEVELS[t.level]} · ${t.days.map(d => WEEKDAYS[d]).join(', ')}</p>
    <div class="field" style="margin-bottom:6px"><span>Вид занятий</span><div class="tchips">${Object.entries(STYLES).map(([k, v]) => `<button class="tchip ${(t.style || 'auto') === k ? 'on' : ''}" data-tst="${k}">${v.l}</button>`).join('')}</div>
      <div class="m" style="font-size:12px;margin:4px">${STYLES[t.style || 'auto'].d}</div></div>
    <div class="seg" id="tsPlace" style="margin-bottom:10px"><button data-v="gym" class="${place === 'gym' ? 'on' : ''}">🏋️ В зале</button><button data-v="home" class="${place === 'home' ? 'on' : ''}">🏠 Дома</button></div>
    ${[...new Set(t.split)].map(k => buildSession(k, t, place, {cyc: cycleOf(t, todayISO())})).map(s => `<div class="card"><div class="t">${s.title}</div><div class="m" style="font-size:13px;margin-top:4px">${s.ex.map(x => `<a class="exalt" data-exi="${x.id}">${EX[x.id].name}</a>`).join(' · ')}</div></div>`).join('')}
    <div class="card"><div class="t" style="font-size:15px">Как план меняется со временем</div>
      <div class="m" style="font-size:13px;margin:6px 0;line-height:1.45">Подсобные упражнения меняются каждую тренировку, основные — раз в 4 недели. Каждый блок — своя фаза: меняются повторы, подходы и отдых. 3 недели нагрузка растёт, 4-я — разгрузочная. Вес подбирается по вашим прошлым подходам${t.level === 'beg' ? '; через полгода план станет как для среднего уровня' : ''}.</div>
      ${[0, 1, 2, 3].map(i => { const c = cycleOf(t, addDays(weekOf(todayISO())[0], i * 28)), ph = PHASES[c.phase];
        return `<div class="kv"><span style="color:var(--text)">${i ? `Блок ${c.block + 1}` : `Сейчас · блок ${c.block + 1}`}: ${ph.l}</span><span>${ph.c} повт.</span></div>`; }).join('')}</div>
    ${t.custom ? `<div class="card soft"><div class="label">Своя цель</div><div style="margin-top:4px">${esc(t.custom)}</div></div>` : ''}
    <div class="grid2"><button class="btn sec" id="tsEdit">Изменить анкету</button><button class="btn ghost" id="tsRebuild">Пересобрать план</button></div>
    <div class="m" style="font-size:12px;margin-top:10px">План — общий ориентир и не заменяет консультацию врача или тренера. При боли, головокружении или одышке прекратите упражнение.</div>`;
  tsClose.onclick = () => M.close();
  tsEdit.onclick = openTrainingWizard;
  tsRebuild.onclick = () => { t.split = splitKeys(t); t.updated = Date.now(); save(); M.close(); render(); };
  M.querySelectorAll('#tsPlace button').forEach(b => b.onclick = () => { place = b.dataset.v; draw(); });
  M.querySelectorAll('[data-tst]').forEach(b => b.onclick = () => { t.style = b.dataset.tst; t.split = splitKeys(t); t.updated = Date.now(); save(); render(); draw(); });
  M.querySelectorAll('[data-exi]').forEach(a => a.onclick = () => { M._rebind = draw; openExercise(a.dataset.exi); });
  };
  draw(); if (!M.open) M.showModal();
}

/* ---------- выбор месяца ---------- */
const MONTHS_NOM = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
function openMonthPicker(){
  const M = document.getElementById('modal'); M.onclose = null; M._rebind = null;
  const d0 = parseISO(trDay); let y = d0.getFullYear(), m = d0.getMonth();
  const today = todayISO();
  const draw = () => {
    const first = new Date(y, m, 1), shift = (first.getDay() + 6) % 7, nDays = new Date(y, m + 1, 0).getDate();
    const cells = Array(shift).fill('').concat(Array.from({length: nDays}, (_, i) => isoOf(new Date(y, m, i + 1))));
    let plan = 0, done = 0;
    const cell = d => { if (!d) return '<span></span>';
      const s = sessionFor(d), ok = S.days[d]?.workout?.done; if (s) plan++; if (ok) done++;
      return `<button class="mcal ${d === today ? 'today' : ''} ${d === trDay ? 'sel' : ''} ${ok ? 'ok' : s && d < today ? 'off' : s ? 'pl' : ''}" data-md="${d}">
        <b>${parseISO(d).getDate()}</b><em>${ok ? '✓' : s ? SESS_SHORT[s.key] : ''}</em></button>`; };
    const grid = cells.map(cell).join('');
    M.innerHTML = `<div class="sheethead"><button id="mpClose" aria-label="Закрыть">✕</button></div>
      <div class="row" style="justify-content:space-between;margin-bottom:8px"><button class="wnav" id="yPrev" aria-label="Прошлый год"><svg width="12" height="12" viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
        <h2 style="margin:0">${y}</h2><button class="wnav" id="yNext" aria-label="Следующий год"><svg width="12" height="12" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>
      <div class="mchips">${MONTHS_NOM.map((n, i) => `<button class="tchip ${i === m ? 'on' : ''}" data-mm="${i}">${n.slice(0, 3)}</button>`).join('')}</div>
      <div class="row" style="justify-content:space-between;margin:12px 0 6px"><b style="font-size:18px">${MONTHS_NOM[m]} ${y}</b><span class="m" style="font-size:13px">${done ? `${done} из ${plan} выполнено` : `${plan} ${plural(plan, ['тренировка','тренировки','тренировок'])}`}</span></div>
      <div class="mgridcal">${WEEKDAYS.map(w => `<span class="m">${w}</span>`).join('')}${grid}</div>
      <button class="btn ghost" id="mpToday" style="margin-top:12px">К сегодняшнему дню</button>`;
    mpClose.onclick = () => M.close();
    yPrev.onclick = () => { y--; draw(); }; yNext.onclick = () => { y++; draw(); };
    M.querySelectorAll('[data-mm]').forEach(b => b.onclick = () => { m = +b.dataset.mm; draw(); });
    M.querySelectorAll('[data-md]').forEach(b => b.onclick = () => { trDay = b.dataset.md; M.close(); render(); });
    mpToday.onclick = () => { trDay = today; M.close(); render(); };
  };
  draw(); if (!M.open) M.showModal();
}

/* ---------- журнал тренировки ---------- */
function lastSets(id, before){
  for (const d of Object.keys(S.days).filter(x => x < before).sort().reverse()){
    const w = S.days[d]?.workout, s = w?.sets?.[id]; if (s && s.some(x => x.done)) return {sets: s, reps: w.tg?.[id] || '', d};
  }
  return null;
}
function cycLine(c){ return `Блок ${c.block + 1} · неделя ${c.wk + 1} из 4 · ${PHASES[c.phase].l}${c.deload ? ' · разгрузка' : ''}`; }
// «Тренажёр занят» — выбрать замену на ту же мышцу
function openSwap(d, x){
  const M = document.getElementById('modal'), t = trT(), back = M.open && typeof M._rebind === 'function' ? M._rebind : null;
  const sess = sessionFor(d), inSess = new Set(sess.ex.map(y => y.id));
  const alts = altsFor(x.orig, t, sess.place, inSess);
  if (!back) M.onclose = null;
  const row = id => `<button class="swrow" data-sw="${id}">${window.EX_MEDIA?.[id]?.img ? `<img class="exthumb" src="${fedbImg(id, 0)}" alt="" loading="lazy">` : '<span class="exthumb"></span>'}
      <span class="grow" style="text-align:left"><b>${EX[id].name}</b><br><span class="m" style="font-size:13px">🏋 ${EQUIP[EX[id].eq]}${EX[id].sec.length ? ` · ещё ${EX[id].sec.map(m => MUSCLES[m].toLowerCase()).join(', ')}` : ''}</span></span></button>`;
  M.innerHTML = `<div class="sheethead"><button id="swClose" aria-label="Закрыть">✕</button></div>
    <h2 style="margin-top:0">Чем заменить</h2>
    <p class="sub">«${EX[x.id].name}» — ${MUSCLES[EX[x.id].m].toLowerCase()}. Варианты на ту же мышцу с другим снарядом:</p>
    ${x.swapped ? `<div class="card soft" style="padding:10px 12px"><button class="swrow" data-sw="${x.orig}" style="border:0;padding:0">↩︎ <span class="grow" style="text-align:left">Вернуть «${EX[x.orig].name}»</span></button></div>` : ''}
    ${alts.length ? alts.map(row).join('') : '<div class="empty">Для этой мышцы нет других вариантов с вашим оборудованием.</div>'}
    <div class="m" style="font-size:12px;margin-top:8px">Замена действует только на этот день. Нажмите ⓘ в плане, чтобы посмотреть технику.</div>
    ${back ? '<button class="btn ghost" id="swBack" style="margin-top:10px">← Назад к тренировке</button>' : ''}`;
  M.scrollTop = 0; if (!M.open) M.showModal();
  swClose.onclick = () => { M.close(); render(); };
  if (back) swBack.onclick = back;
  M.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => {
    const D = day(d); D.swaps ||= {};
    if (b.dataset.sw === x.orig) delete D.swaps[x.orig]; else D.swaps[x.orig] = b.dataset.sw;
    const W = D.workout;   // подходы заменённого упражнения убираем, если ни один не отмечен
    if (W && W.sets[x.id] && !W.sets[x.id].some(s => s.done)) delete W.sets[x.id];
    save();
    if (back) back(); else { M.close(); render(); }
  });
}
function jointProgress(W, list){
  const ex = {}; let done = 0, total = 0;
  for (const x of list){ const sets = W.sets[x.id] || []; total += sets.length; const n = sets.filter(s => s.done).length; done += n; if (n) ex[x.orig || x.id] = n; }
  return {done, total, fin: W.done ? 1 : 0, ex};
}
function jointBar(j){
  if (!j) return '';
  const me = Social.uid();
  return `<div class="jbar" id="jointBar">${j.members.filter(m => m.status !== 'declined').map(m => { const p = m.progress || {}, pct = p.total ? Math.round(p.done / p.total * 100) : 0;
    return `<div class="jm"><div class="kv" style="padding:0"><span style="color:var(--text)">${m.user_id === me ? 'Вы' : esc(m.name)}${p.fin ? ' ✅' : m.status === 'invited' ? ' · ждём ответа' : ''}</span><span>${p.total ? `${p.done}/${p.total}` : '—'}</span></div>
      <div class="bar"><i style="width:${pct}%"></i></div></div>`; }).join('')}</div>`;
}
function openWorkout(d){
  const M = document.getElementById('modal'), t = trT(); if (!sessionFor(d)) return;
  M.onclose = null;
  const D = day(d);
  const draw = () => {
    const sess = sessionFor(d), cyc = sess.cyc;
    D.workout ||= {key: sess.key, title: sess.title, place: sess.place, sets: {}, tg: {}, started: Date.now(), done: false};
    const W = D.workout; W.tg ||= {};
    for (const x of sess.ex){
      W.tg[x.id] = x.reps;
      if (W.sets[x.id]) continue;
      const n = EX[x.id].type === 'k' ? 1 : x.sets, sg = suggestKg(t, x.id, d, x, cyc);
      W.sets[x.id] = Array.from({length: n}, () => ({r: '', kg: sg ? String(sg.kg) : '', done: false}));
    }
    // уже отмеченные подходы упражнений, которых нет в сегодняшнем плане, тоже показываем
    const list = [...sess.ex, ...Object.keys(W.sets).filter(id => EX[id] && !sess.ex.some(x => x.id === id) && W.sets[id].some(s => s.done))
      .map(id => ({id, orig: id, ...scheme(t, EX[id], cyc)}))];
    for (const id of Object.keys(W.sets)) if (!list.some(x => x.id === id)) delete W.sets[id];
    const all = list.flatMap(x => W.sets[x.id]), total = all.length, done = all.filter(s => s.done).length;
    M.innerHTML = `<div class="sheethead"><button id="woClose" aria-label="Закрыть">✕</button></div>
      <h1 style="margin-top:0">${sess.title}</h1>
      <p class="sub">${fmtDate(d)} · ${sess.place === 'home' ? '🏠 дома' : '🏋️ в зале'} · выполнено ${done} из ${total} подходов</p>
      ${sess.joint ? `<div class="m" style="font-size:13px;margin:-4px 0 8px">🤝 Совместная тренировка — ${sess.auto ? 'упражнения общие, подходы и повторы по вашему плану' : 'одна программа на всех, вес у каждого свой'}</div>${jointBar(sess.joint)}` : `<div class="m" style="font-size:13px;margin:-4px 0 8px">${cycLine(cyc)}</div>`}
      ${cyc.deload && !sess.joint ? '<div class="note g" style="padding:8px 10px;font-size:13px">Разгрузочная неделя: вес примерно на 15% легче и на подход меньше — мышцы восстанавливаются и растут.</div>' : ''}
      ${sess.joint ? '' : `<div class="tb" style="height:8px;margin-bottom:12px"><i style="width:${total ? done / total * 100 : 0}%;background:var(--green)"></i></div>`}
      ${list.map(x => { const e = EX[x.id], sets = W.sets[x.id], prev = lastSets(x.id, d), sg = suggestKg(t, x.id, d, x, cyc), started = sets.some(s => s.done);
        return `<div class="card" style="padding:14px">
          <div class="row" style="gap:6px"><div class="t grow" style="font-size:16px">${e.name}</div>
            <button class="pill exhow" data-exi="${x.id}">Как делать</button>
            ${!started && x.orig ? `<button class="pill exhow" data-busy="${x.id}">⇄ Занято</button>` : ''}</div>
          <div class="m" style="font-size:13px">${e.type === 'k' ? x.reps : `${x.sets} × ${x.reps}`}${x.rest ? ` · отдых ${x.rest}` : ''} · 🏋 ${EQUIP[e.eq]}</div>
          ${x.own ? '<div class="m" style="font-size:12px">⭐ Только у вас — ваша приоритетная мышца</div>' : x.adapted ? `<div class="m" style="font-size:12px">⇄ У вас вместо «${EX[x.orig].name}»</div>` : ''}
          ${prev && e.type !== 'k' ? `<div class="m" style="font-size:13px">Прошлый раз (${fmtDate(prev.d)}): ${prev.sets.filter(s => s.done).map(s => `${s.kg ? s.kg + '×' : ''}${s.r}`).join(', ')}</div>` : ''}
          ${sg ? `<div class="note g" style="padding:6px 10px;font-size:13px;margin-top:6px">${sg.up ? '📈 В прошлый раз всё на верхней границе — ' : ''}Рекомендуемый вес: <b>${String(sg.kg).replace('.', ',')} кг</b>${cyc.deload ? ' (разгрузка)' : ''}</div>` : ''}
          ${sets.map((s, i) => `<div class="setrow ${s.done ? 'done' : ''}"><span class="m">${i + 1}</span>
            ${e.type === 'k' ? `<input inputmode="numeric" data-s="${x.id}:${i}:r" value="${s.r}" placeholder="${parseInt(x.reps) || 'мин'}"><span class="m">мин</span>` :
              `<input inputmode="decimal" data-s="${x.id}:${i}:kg" value="${s.kg}" placeholder="кг"><span class="m">кг ×</span><input inputmode="numeric" data-s="${x.id}:${i}:r" value="${s.r}" placeholder="${x.reps.split(',')[0]}"><span class="m">раз</span>`}
            <button class="setok" data-ok="${x.id}:${i}" aria-label="Подход выполнен">${s.done ? '✓' : ''}</button></div>`).join('')}
        </div>`; }).join('')}
      <button class="btn" id="woFinish">${W.done ? 'Сохранить' : 'Завершить тренировку'}</button>
      <div class="m" style="font-size:12px;margin-top:8px">Повторы — сколько получилось на самом деле: по ним приложение подберёт вес в следующий раз. При боли, головокружении или затруднённом дыхании остановитесь.${trFlags(t).includes('breath') ? ' Держите при себе назначенное лекарство.' : ''}</div>`;
    M._rebind = draw;
    if (sess.joint) Social.pushJointProgress(sess.joint.id, jointProgress(W, list));
    woClose.onclick = () => { save(); M._rebind = null; M.close(); render(); };
    M.querySelectorAll('[data-exi]').forEach(b => b.onclick = () => { save(); openExercise(b.dataset.exi); });
    M.querySelectorAll('[data-busy]').forEach(b => b.onclick = () => { save(); openSwap(d, list.find(x => x.id === b.dataset.busy)); });
    M.querySelectorAll('[data-s]').forEach(i => i.onchange = () => { const [id, n, k] = i.dataset.s.split(':'); W.sets[id][+n][k] = i.value.replace(',', '.'); save(); });
    M.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => {
      const [id, n] = b.dataset.ok.split(':'), s = W.sets[id][+n];
      M.querySelectorAll(`[data-s^="${id}:${n}:"]`).forEach(i => s[i.dataset.s.split(':')[2]] = i.value.replace(',', '.'));
      if (!s.done && !s.r) s.r = String(parseInt(W.tg[id]) || '');   // не ввели — считаем нижнюю границу плана
      s.done = !s.done; save(); const y = M.scrollTop; draw(); M.scrollTop = y;
    });
    woFinish.onclick = () => {
      const sets = Object.entries(W.sets), doneN = sets.flatMap(([, v]) => v).filter(s => s.done).length;
      if (!doneN) return alert('Отметьте ✓ выполненные подходы');
      // длительность: ~2,5 мин на силовой подход (с отдыхом) + минуты кардио
      const cardioMin = sets.filter(([id]) => EX[id]?.type === 'k').flatMap(([, v]) => v).filter(s => s.done).reduce((a, s) => a + (+s.r || 10), 0);
      const strengthSets = sets.filter(([id]) => EX[id]?.type !== 'k').flatMap(([, v]) => v).filter(s => s.done).length;
      const min = Math.round(strengthSets * 2.5 + cardioMin), w = calc().w;
      const kcal = Math.round((5 * w * strengthSets * 2.5 + 6 * w * cardioMin) / 60);   // MET: силовая ≈5, кардио ≈6
      if (t.autoFood){ D.burned = Math.max(0, (D.burned || 0) - (W.kcalAdded || 0) + kcal); W.kcalAdded = kcal; }
      Object.assign(W, {done: true, setsDone: doneN, min, kcal, finished: Date.now()});
      save(); M._rebind = null; M.close(); render();
      if (typeof Social !== 'undefined' && Social.uid()){ Social.pushWorkouts().catch(() => {}); Social.pushTraining().catch(() => {}); }
    };
  };
  draw(); if (!M.open) M.showModal();
  // совместная: раз в 15 секунд обновляем прогресс друзей (только полосу, чтобы не сбить ввод)
  const js = sessionFor(d).joint;
  if (js){
    const timer = setInterval(async () => {
      if (!M.open || M._rebind !== draw){ clearInterval(timer); return; }
      const j = await Social.refreshJoint(js.id).catch(() => null), bar = document.getElementById('jointBar');
      if (j && bar) bar.outerHTML = jointBar(j);
    }, 15000);
  }
}

// диалог закрыли любым способом — «назад» больше некуда
document.getElementById('modal')?.addEventListener('close', e => { e.target._rebind = null; });
