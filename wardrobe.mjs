// Each tile is rendered with the same garment combination as its wearer.
const collections={
 'На каждый день':[
 ['Джинсовый день','tee jeans trainers none ece6d7 395b83 f4f3ed'],
 ['Кофейня','jumper chinos loafers beret a35743 c69a72 553127'],
 ['Прогулка','hood joggers trainers cap 447478 222c40 c6dddc'],
 ['Полоска','sailor jeans trainers none 263851 6989a4 ffffff']],
 'Вечер':[
 ['Бархат','gown long heels none 75234b 75234b 251a22'],
 ['Смокинг','tux formal loafers none 202134 181927 15131b'],
 ['Шампань','dress skirt heels beret e4c79e d4ad7a ddc398'],
 ['Премьера','jacket formal heels none 58355f 251b31 211422']],
 'Деловой':[
 ['Переговоры','jacket formal loafers none 27394b 27394b 422920'],
 ['Встреча','shirt chinos loafers none dce9f4 494d58 41251d'],
 ['Графит','turtle formal boots none 403e4a 262331 282327'],
 ['Офис','shirt skirt heels none ffeee2 414451 352b2a']],
 'Отдых':[
 ['Фестиваль','sailor shorts trainers bucket da633b 3c567e fff6e7'],
 ['Концерт','biker jeans boots none 28282f 434356 231e25'],
 ['Пикник','tee shorts slippers cap 8eae76 e6dbbe 926646'],
 ['Танцы','dress skirt heels none c23973 982d64 b6926a']],
 'Пижамы':[
 ['Лунный свет','pj sleep slippers night 788fc5 788fc5 c9d9e6'],
 ['Малина','pj sleep slippers none c67c94 c67c94 f9d2d2'],
 ['Облака','sailor sleep slippers night 98c6c1 7eb2ab f8efe5'],
 ['Звёзды','pj sleep slippers night 30345d 30345d c3ad87']],
 'Для дома':[
 ['У камина','robe sleep slippers none a57f90 604859 f6ebcb'],
 ['Утро','tee joggers slippers none ebdabb 938373 dab178'],
 ['За книгой','jumper sleep slippers none 668a79 b2c7ac ecdfc9']],
 'Спорт':[
 ['Бег','track joggers trainers cap 295fa5 243859 faf5ef'],
 ['Велопрогулка','tee shorts trainers none ef7943 292e3d e99156'],
 ['Тренировка','hood leggings trainers beanie 945994 352442 bca5cd'],
 ['Стадион','track shorts trainers cap 923b36 373238 f4e8cc']],
 'На улице':[
 ['Север','puffer jeans boots pom 355c61 263342 5a4033'],
 ['Осень','trench chinos boots beret c29263 463738 2f282c'],
 ['Горы','puffer cargo boots beanie da7335 353934 563d28'],
 ['Поход','hood cargo boots bucket 787e43 4c4938 5b4930']]
};
export const looks=Object.entries(collections).flatMap(([section,rows])=>rows.map(([name,code])=>{
 const [coat,lower,shoe,hat,c,b,s]=code.split(' ');
 return {name,section,patch:{coat,lower,shoe,hat,color:'#'+c,pants:'#'+b,shoes:'#'+s,hatColor:'#'+c}}
}));
export const wardrobe={'Образы':looks};
for(const [section,field,groups] of [
 ['Верх','coat',{'Лёгкий':'tee Футболка|sailor Тельняшка|shirt Рубашка','Трикотаж':'jumper Джемпер|turtle Водолазка|hood Худи','Нарядный':'jacket Пиджак|tux Смокинг|dress Платье|gown Вечернее платье','Дом':'pj Пижама|robe Халат','Спорт':'track Олимпийка'}],
 ['Верхняя одежда','coat',{'Куртки':'biker Косуха|puffer Пуховик','Пальто':'trench Тренч|coat Пальто|parka Парка'}],
 ['Брюки и юбки','lower',{'Брюки':'jeans Джинсы|formal Классика|chinos Чиносы|cargo Карго','Свободные':'joggers Джоггеры|leggings Легинсы|shorts Шорты|sleep Пижамные','Юбки':'skirt Миди|long Макси'}],
 ['Обувь','shoe',{'Все':'trainers Кроссовки|boots Ботинки|loafers Туфли|heels Каблуки|slippers Тапочки|high Сапоги'}],
 ['Головные уборы','hat',{'Все':'none Снять|cap Кепка|beret Берет|bucket Панама|beanie Шапка|pom С помпоном|night Колпак|brim Шляпа'}],
 ['Лицо','shape',{'Форма':'1 Овальное|1.13 Круглое|0.91 Узкое'}],
 ['Причёски','style',{'Все':'short02 Короткая|short04 С пробором|bob01 Каре|ponytail01 Хвост|none Без волос'}]
]){
 wardrobe[section]=Object.entries(groups).flatMap(([sub,choices])=>choices.split('|').map(str=>{
  const [key,...rest]=str.split(' ');const patch={[field]:key};
  if(field==='coat')patch.lower=['gown','dress'].includes(key)?'leggings':undefined;
  if(field==='style')patch.hat='none';
  return {name:rest.join(' '),section:sub,patch}
 }))
}
wardrobe['Лицо'].push(...[false,true].map(glasses=>({name:glasses?'Очки':'Без очков',section:'Очки',patch:{glasses}})));
export function applyChoice(p,choice){
 const next={...p};
 if(choice.patch.lower&&!choice.patch.coat&&['dress','gown','robe','trench','coat'].includes(p.coat))next.coat='jumper';
 for(const [k,v] of Object.entries(choice.patch))if(v!==undefined)next[k]=v;
 return next
}
