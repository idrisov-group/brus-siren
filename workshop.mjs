// Dimensions in metres. Stable indices are part of saved projects.
const types=[
 ['Диван','Диваны',2.1,.93,.88],['Банкетка','Диваны',1.3,.52,.54],['Садовая скамья','Сад',1.7,.6,.86],['Кресло','Стулья',.83,.81,.98],
 ['Кровать','Спальня',1.6,2.1,1.12],['Детская кровать','Спальня',.97,1.82,.89],['Кушетка','Диваны',1.96,.83,.83],['Пуф','Стулья',.65,.56,.46],
 ['Обеденный стол','Столы',1.68,.9,.76],['Журнальный стол','Столы',1.05,.64,.43],['Письменный стол','Столы',1.45,.71,.76],['Консоль','Столы',1.16,.38,.81],
 ['Кухонный остров','Кухня',1.76,.92,.92],['Барный стол','Кухня',1.4,.56,1.09],['Садовый стол','Сад',1.84,.91,.76],['Туалетный стол','Спальня',1.18,.5,.75],
 ['Книжный шкаф','Хранение',1.23,.37,2.08],['Комод','Хранение',1.24,.51,.87],['Шкаф для одежды','Хранение',1.65,.61,2.3],['Тумбочка','Спальня',.54,.42,.54],
 ['Телевизор с тумбой','Техника',1.86,.48,1.53],['Буфет','Кухня',1.47,.49,1.72],['Тумба с раковиной','Ванная',1.13,.58,.92],['Стеллаж','Хранение',1.33,.42,1.58]
];
const styles=[
 ['Сканди',0xd0a273,0xeee4d4,0x849b96],['Лофт',0x90583c,0x272935,0x986149],
 ['Прованс',0xefe2c4,0xa3b29a,0xa2849f],['Минимализм',0xe6ddd5,0x59596a,0xbdb9b6],
 ['Арт-деко',0x533433,0xc49755,0x236361],['Джапанди',0xaa7952,0x554337,0xcebc9e]
];
export function workshop(catalog){
 for(let size=0;size<5;size++)for(let plan=0;plan<6;plan++)for(let style=0;style<6;style++)types.forEach(([type,category,width,d,h],t)=>{
  const s=(style+t)%6,p=(plan+t)%6,w=Math.round(width*[1,.9,1.1,.8,1.2][size]*100)/100;
  const series=styles[s][0];
  catalog['sr:'+ [t,s,p,size].join('-')]={type,category,series,t,s,p,w,d,h,snap:t>=16||[0,4,5,6,10,11,15].includes(t),
   name:type+' · '+series+' '+(p+1)+' · '+Math.round(w*100)+' см'};
 });
}
export function construct(spec,g,item,{addBox,cushion,mat,timber}){
 const {t,s,p,w,d,h}=spec,[,oak,frame,cloth]=styles[s];
 const wood=mat(oak,{map:timber||null}),leg=mat(frame,{metalness:s===4?.65:.12,roughness:.43}),soft=mat(cloth,{roughness:.95}),linen=mat(0xfff4e1);
 const b=(x,y,z,a,l,c,m=wood,r=0)=>(r?cushion:addBox)(g,a,l,c,x,y,z,m,r);
 const foot=t>=8&&t<16?h-.065:t>=16?.105:.15;
 const thick=[.047,.034,.07,.09,.039,.065][s];
 for(const side of [-1,1]){
  const x=side*(w*.5-(s===5?.19:.085)*w);
  if(s===3||s===5)b(x,foot/2,0,thick,foot,d*(s===3?.9:.67),leg);
  else{
   for(const j of [-1,1])b(x,foot/2,j*d*.37,thick,foot,thick,leg).rotation.z=side*[.11,0,.04,0,-.09][s];
   if(s===1||s===4)b(x,.018,0,thick,.036,d*.8,leg);
  }
 }
 if(t<8){
  const bed=t===4||t===5,low=t===1||t===7,seat=low?h:bed?.48:.46;
  b(0,.21,0,w,.14,d,wood,.035);
  const n=1+p%3;
  if(bed){
   b(0,.38,0,w,.2,d-.08,linen,.07);
   b(0,.495,-d*.16,w*.99,.09,d*.66,soft,.04);
   for(let i=0;i<n;i++)b(((i+.5)/n-.5)*w,.55,d*.29,w*.9/n,.14,.39,linen,.064);
  }else{
   for(let i=0;i<n;i++)b(((i+.5)/n-.5)*w,(seat+.28)/2,0,w/n-.012,seat-.28,d,soft,.064);
  }
  if(!low){
   const m=p<3?1:4;
   for(let i=0;i<m;i++)b(((i+.5)/m-.5)*w,(h+.25)/2,d/2-.072,w/m-.01,h-.25,.144,t===2?wood:soft,.047);
   if(!bed&&t!==2)for(const side of [-1,1])if(t!==6||side<0)b(side*(w/2-.054),.47,0,.108,.37,d*.92,soft,.045);
  }else if(p>=3)for(const j of [-1,1])b(j*(w/2-.045),.27,0,.09,h-.12,d,leg,.04);
 }else if(t<16){
  const top=t===14?7:1;
  for(let i=0;i<top;i++)b(0,h-.0325,((i+.5)/top-.5)*d,w,.065,d/top-.005,wood,s%2?.007:.025);
  const n=1+p%3;
  if(p>=3)b(0,foot*.31,0,w*.88,.034,d*.66,leg);
  if(t===12||t===10||t===15){
   const width=t===12?w*.78:w*.34,high=t===12?foot*.91:foot*.65,x=t===12?0:-w*.22;
   b(x,foot-high/2,0,width,high,d*.74);
   for(let i=0;i<n;i++)b(x,foot-high*(i+.5)/n,-d*.38,width-.02,high/n-.013,.02,leg,.006);
  }else for(let i=0;i<n;i++){
   const x=((i+.5)/n-.5)*w*.77;
   b(x,foot-.06,0,w*.77/n-.012,.12,d*.75,leg,.012);
   b(x,foot-.06,-d*.39,.09,.017,.025,wood);
  }
 }else{
  const H=t===20?.5:t===22?h-.15:h, high=H-foot-.08;
  for(const y of [foot+.02,H-.02])b(0,y,0,w,.04,d);
  b(0,(H+foot)/2,d/2-.014,w,H-foot,.028,leg);
  const n=1+p%3;
  for(let i=0;i<=n;i++)b((i/n-.5)*(w-.032),(H+foot)/2,0,.032,high,d);
  const shelves=t===16||t===23||t===21,rows=shelves?(p<3?4:6):p<3?1:2;
  for(let j=0;j<rows;j++){
   const y=foot+.04+(j+.5)*high/rows;
   if(j)b(0,y-high/rows/2,0,w,.022,d);
   if(!shelves||j===0&&t!==23)for(let i=0;i<n;i++){
    const x=((i+.5)/n-.5)*(w-.032);
    b(x,y,-d*.5,(w-.032)/n-.012,high/rows-.013,.027,s===2?leg:wood,.008);
    b(x,y,-d*.55,.084,.02,.045,s===2?wood:leg);
   }
  }
  if(t===20){
   b(0,H+.065,0,w*.35,.13,.09,leg);
   b(0,(h+H+.13)/2,0,Math.min(w*.95,1.62),h-H-.13,.07,mat(0x14151c),.028);
   b(0,(h+H+.13)/2,-.037,Math.min(w*.95,1.62)-.04,h-H-.17,.008,mat(0x29374b,{roughness:.17}));
  }
  if(t===22){
   b(0,H+.066,0,w*.65,.132,d*.73,linen,.065);
   b(0,H+.135,0,w*.55,.009,d*.54,mat(0xb7ccd2));
   b(0,H+.074,d*.41,.034,.148,.034,leg);b(0,H+.135,d*.29,.034,.03,d*.26,leg);
  }
 }
 g.scale.set(item.w/w,item.h/h,item.d/d);
}
