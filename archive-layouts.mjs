import { blankState, CATALOG, findRooms, openingAt, roomKey, FLOOR_RISE } from "./constructor-core.mjs";

const site = "https://idrisov-group.ru/";

// Sizes are proportions for the editor's 16 × 12 m lot based on public photos.
// Layout family, floor division and room use are design suggestions.
export const archiveLayouts = [
  { id:"dk107-kaluga", name:"ДК-107 · Калужская область", photo:"01-002-evening", size:[9,8], profile:"porch", siding:"#87928d", roof:"#565752", description:"Светлый фасад и широкое крыльцо под двухскатной крышей." },
  { id:"dk2-moscow", name:"ДК-2 · Московская область", photo:"02-005-evening", size:[9.5,8.5], profile:"corner", siding:"#706760", roof:"#504640", description:"Тёмный фасад и угловая терраса с деревянными стойками." },
  { id:"dk65", name:"ДК-65 · Московская область", photo:"03-015-evening", size:[7,8], profile:"attic", siding:"#c7a36f", roof:"#746252", description:"Деревянный фасад, высокий фронтон и мансарда." },
  { id:"dbh1", name:"Барнхаус ДБХ-1", photo:"04-001-evening", size:[6,9.5], profile:"barn", siding:"#bd8144", roof:"#51484b", description:"Высокое остекление со стороны входа и широкие ступени." },
  { id:"dk117", name:"ДК-117 · Московская область", photo:"05-003-evening", size:[10,7], profile:"corner", siding:"#936342", roof:"#605a59", description:"Деревянная обшивка и боковая крытая терраса." },
  { id:"dk13", name:"ДК-13 · Московская область", photo:"06-012-evening", size:[10,8], profile:"attic-porch", siding:"#757d80", roof:"#585b62", description:"Серый фасад, высокие фронтоны и просторное крыльцо." },
  { id:"m0825", name:"М-08-25", photo:"07-015-evening", size:[13,7], profile:"wide", siding:"#9aabb4", roof:"#4f5560", description:"Широкий голубой фасад и центральное остекление гостиной." },
  { id:"m1125", name:"М-11-25", photo:"08-002-evening", size:[11,7.5], profile:"porch", siding:"#a16a45", roof:"#575258", description:"Деревянный фасад и открытая терраса на стойках." },
  { id:"dk2-vyritsa", name:"ДК-2 · Вырица", photo:"10-002-evening", size:[8,10], profile:"corner", siding:"#a1a9a8", roof:"#494d53", description:"Светлый одноэтажный дом с крытым входом у угла." },
  { id:"dk15", name:"ДК-15", photo:"11-003-evening", size:[11,7], profile:"shed", siding:"#b47946", roof:"#5c5348", description:"Тёплая деревянная отделка, длинный фасад и односкатная крыша." },
  { id:"dk106", name:"ДК-106", photo:"12-003-evening", size:[10,8], profile:"porch", siding:"#c2a078", roof:"#625748", description:"Светлая древесина, фронтон и крыльцо с ограждением." },
  { id:"s0725", name:"С-07-25", photo:"13-003-evening", size:[8.5,7], profile:"hip", siding:"#c1a782", roof:"#514f4d", description:"Низкая четырёхскатная крыша и компактный контур по кадрам стройки." },
  { id:"s0825", name:"С-08-25", photo:"14-013-evening", size:[7,7], profile:"sauna", siding:"#adb4b6", roof:"#515661", description:"Компактная баня с мансардой и крытым входом." },
  { id:"dk107-terraces", name:"ДК-107 · Две террасы", photo:"15-001-evening", size:[11.1,9], profile:"double", siding:"#d5c5a8", roof:"#746760", description:"Одноэтажный дом с площадками для отдыха с двух сторон." },
].map(item => ({
  ...item,
  href: site + item.id + ".html",
  image: "./facade-"+item.photo.slice(0,2)+".webp",
  levels: ["attic", "attic-porch", "sauna","shed"].includes(item.profile) ? 2 : 1,
}));

const wideHome=archiveLayouts.find(m=>m.id==='m0825');
archiveLayouts.push({...wideHome,id:'m0825-chalet',levels:2,name:'М-08-25 · Шале',description:'Вариант с антресолью и панорамой в два уровня по мотивам М-08-25.'});
export function makeArchiveLayout(id) {
  const model = archiveLayouts.find(item => item.id === id);
  if (!model) return null;
  const state = blankState();
  const { profile, levels } = model;
  const [width, depth] = model.size;
  state.archive = model.id;
  state.roof = ["shed", "hip"].includes(profile) ? profile : "gable";
  state.cutaway = true;
  const uid = () => "n" + (++state.nextId);
  const item = (floor, kind, x, z, overrides = {}) => {
    const { w,d,h,snap } = CATALOG[kind];
    floor.furniture.push({ id:uid(), kind, x,z,w,d,h,snap,yaw:0,...overrides });
  };
  function partition(floor,x1,z1,x2,z2,fixtures = []) {
    const wall = { id:uid(), x1,z1,x2,z2, openings:[] };
    for (const [kind,t,type] of fixtures) {
      const opening = openingAt(wall,kind,{x:x1+(x2-x1)*t,z:z1+(z2-z1)*t},type);
      if (opening) wall.openings.push({ ...opening, id:uid() });
    }
    floor.walls.push(wall);
  }
  if (profile === "double") {
    const floor = state.floors[0];
    // Album drawings 15-020 and 15-045…056, reduced to fit the game lot.
    partition(floor,-6,4.5,5.1,4.5,[["window",.22,"slim"],["window",.55,"slim"],["window",.86,"slim"]]);
    partition(floor,5.1,4.5,5.1,-4.5,[["door",.44],["window",.73]]);
    partition(floor,5.1,-4.5,-6,-4.5,[["window",.14],["window",.44],["window",.72]]);
    partition(floor,-6,-4.5,-6,4.5,[["door",.50],["window",.84]]);
    partition(floor,-4.15,-4.5,-4.15,4.5,[["door",.51]]);
    partition(floor,-6,-.9,1.2,-.9,[["door",.15],["door",.43],["door",.83]]);
    partition(floor,-1.65,-4.5,-1.65,-.9);
    partition(floor,1.2,-4.5,1.2,-.9);
    partition(floor,-6,.95,2,.95,[["door",.14],["door",.4],["door",.75]]);
    partition(floor,-2.15,.95,-2.15,4.5);
    partition(floor,2,.95,2,4.5);
    const zones = [
      [-3,-2.4,"Спальня 3"],[-.3,-2.4,"Спальня 2"],[.2,2.7,"Спальня 1"],
      [3.55,0,"Холл и кухня-гостиная"],[-3,2.7,"Санузел"],[-5.1,.05,"Тамбур"],
      [-5.1,-2.5,"Хозблок"],[-5.1,2.7,"Гардеробная и котельная"],
    ];
    for (const room of findRooms(floor.walls)) {
      const nearest = zones.slice().sort((a,b) =>
        Math.hypot(room.cx-a[0],room.cz-a[1])-Math.hypot(room.cx-b[0],room.cz-b[1]))[0];
      state.names[roomKey(0,room)] = nearest[2];
    }
    item(floor,"bed",-3.06,-2.75);
    item(floor,"bed",-.2,-2.75);
    item(floor,"bed",0,2.85);
    item(floor,"cabinet",4.5,-2.85,{yaw:Math.PI/2});
    item(floor,"table",3.5,-1.7);
    item(floor,"sofa",3.85,2.4,{yaw:Math.PI});
    item(floor,"bath",-3.03,2.9);
    for (const [x,w] of [[-6.85,1.7],[6.4,2.6]]) {
      item(floor,"terrace",x,-2.25,{w,d:4.5});
      item(floor,"terrace",x,2.25,{w,d:4.5});
    }
    return state;
  }
  for (let level = 0; level < levels; level++) {
    const floor = state.floors[level];
    const x = width/2, front = depth/2 - 1, back = front - depth;
    const D=t=>['door',t], W=(t,type='classic')=>['window',t,type];
    const attic=[W(.39,'rise'),W(.61,'fall')];
    const panorama=[W(.5-2.31/width,'edgeL'),W(.5-1.08/width,'loftL'),D(.5),W(.5+1.08/width,'loftR'),W(.5+2.31/width,'edgeR')];
    const fronts={
      'dk107-kaluga':[W(.23),D(.5),W(.77)],
      'dk2-moscow':[D(.2),W(.59,'tall'),W(.82,'tall')],
      dk65:level?attic:[W(.34)],
      dbh1:panorama, dk117:panorama, m1125:panorama,
      dk13:level?attic:[D(.19),W(.43,'tall'),W(.6,'tall'),W(.82,'tall')],
      m0825:[W(.1,'tall'),D(.25),W(.405,'hallL'),W(.595,'hallR'),W(.77,'tall'),D(.91)],
      'dk2-vyritsa':[W(.27,'trim'),W(.51,'trim'),D(.78)],
      dk15:[D(.19),W(.46,'shed'),W(.62,'shed'),W(.78,'shed')],
      dk106:[W(.33,'slim'),D(.46),W(.59,'slim'),W(.82,'triple')],
      s0725:[W(.22,'tall'),D(.49),W(.78,'tall')],
      s0825:level?[W(.5)]:[D(.55)]
    };
    const chalet=id==='m0825-chalet'||id==='dk15';
    const frontOpenings=id==='m0825-chalet'?
      (level?[W(.405,'crownL'),W(.595,'crownR')]:[W(.1,'tall'),D(.25),W(.405,'baseGlass'),W(.595,'baseGlass'),W(.77,'tall'),D(.91)]):
      id==='dk15'?(level?[W(.46,'crownHigh'),W(.62,'crownMid'),W(.78,'crownLow')]:[D(.19),W(.46,'baseBlack'),W(.62,'baseBlack'),W(.78,'baseBlack')]):fronts[id];
    partition(floor,-x,front,x,front,frontOpenings);
    partition(floor,x,front,x,back,[["window",.32],["window",.73]]);
    partition(floor,x,back,-x,back,[["window",.25],["window",.75]]);
    partition(floor,-x,back,-x,front,id==="dk65"&&!level?[D(.65),W(.29)]:[W(.45)]);
    if(chalet&&level){
      item(floor,"bed",-x+1.3,back+1.4);
      continue
    }
    const divider = chalet?-x*.32:profile === "barn" ? -x*.40 : profile === "wide" ? x*.32 : x*.20;
    partition(floor,divider,front,divider,back,[["door",.48]]);
    if (!level && ["wide","attic-porch","sauna","corner","hip"].includes(profile)) {
      const z = back + depth*.42;
      partition(floor,-x,z,divider,z,[["door",.55]]);
    }
    for (const room of findRooms(floor.walls)) {
      state.names[roomKey(level,room)] = level ? (room.cx > divider ? "Спальня" : "Холл") :
        room.cx > divider ? "Кухня-гостиная" : profile === "sauna" ? (room.cz < 0 ? "Парная" : "Предбанник") :
          (room.cz < -1.6 ? "Спальня" : "Прихожая");
    }
    item(floor,"bed",-x+1.15,back+1.3);
    item(floor,"sofa",x-1.55,back+1.1);
    item(floor,"table",x-1.45,front-1.65);
    item(floor,"plant",x-.55,front-.55);
    if (!level && levels>1) item(floor,"stairs",Math.max(-x+.65,divider-.85),front-2,{h:FLOOR_RISE});
    if (!level && ["porch","corner","attic-porch","barn","sauna"].includes(profile)) {
      const left = profile === "corner" && id!=="dk117" && id!=="dk2-vyritsa";
      const w = Math.min(6,width*(left ? .47 : .74));
      item(floor,"terrace",left ? -x+w/2 : id==="dk2-vyritsa"?x-w/2:0,front+.8,{w,d:1.6});
    }
  }
  return state;
}
