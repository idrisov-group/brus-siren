import { blankState, CATALOG, findRooms, openingAt, roomKey, FLOOR_RISE } from "./constructor-core.mjs";

const site = "https://idrisov-group.ru/";

// Sizes are proportions for the editor's 16 × 12 m lot based on public photos.
// Layout family, floor division and room use are design suggestions.
export const archiveLayouts = [
  { id:"dk107-kaluga", name:"ДК-107 · Калужская область", photo:"01-001", size:[9,8], profile:"porch", siding:"#87928d", roof:"#565752", description:"Светлый фасад и широкое крыльцо под двухскатной крышей." },
  { id:"dk2-moscow", name:"ДК-2 · Московская область", photo:"02-001", size:[9.5,8.5], profile:"corner", siding:"#706760", roof:"#504640", description:"Тёмный фасад и угловая терраса с деревянными стойками." },
  { id:"dk65", name:"ДК-65 · Московская область", photo:"03-001", size:[7,8], profile:"attic", siding:"#c7a36f", roof:"#746252", description:"Деревянный фасад, высокий фронтон и мансарда." },
  { id:"dbh1", name:"Барнхаус ДБХ-1", photo:"04-001", size:[6,9.5], profile:"barn", siding:"#bd8144", roof:"#51484b", description:"Высокое остекление со стороны входа и широкие ступени." },
  { id:"dk117", name:"ДК-117 · Московская область", photo:"05-001", size:[10,7], profile:"corner", siding:"#936342", roof:"#605a59", description:"Деревянная обшивка и боковая крытая терраса." },
  { id:"dk13", name:"ДК-13 · Московская область", photo:"06-012", size:[10,8], profile:"attic-porch", siding:"#757d80", roof:"#585b62", description:"Серый фасад, высокие фронтоны и просторное крыльцо." },
  { id:"m0825", name:"М-08-25", photo:"07-014", size:[13,7], profile:"wide", siding:"#9aabb4", roof:"#4f5560", description:"Широкий голубой фасад и центральное остекление гостиной." },
  { id:"m1125", name:"М-11-25", photo:"08-001", size:[11,7.5], profile:"porch", siding:"#a16a45", roof:"#575258", description:"Деревянный фасад и открытая терраса на стойках." },
  { id:"dk2-vyritsa", name:"ДК-2 · Вырица", photo:"10-001", size:[8,10], profile:"corner", siding:"#a1a9a8", roof:"#494d53", description:"Светлый одноэтажный дом с крытым входом у угла." },
  { id:"dk15", name:"ДК-15", photo:"11-001", size:[11,7], profile:"shed", siding:"#b47946", roof:"#5c5348", description:"Тёплая деревянная отделка, длинный фасад и односкатная крыша." },
  { id:"dk106", name:"ДК-106", photo:"12-001", size:[10,8], profile:"porch", siding:"#c2a078", roof:"#625748", description:"Светлая древесина, фронтон и крыльцо с ограждением." },
  { id:"s0725", name:"С-07-25", photo:"13-003", size:[8.5,7], profile:"hip", siding:"#c1a782", roof:"#514f4d", description:"Низкая четырёхскатная крыша и компактный контур по кадрам стройки." },
  { id:"s0825", name:"С-08-25", photo:"14-013", size:[7,7], profile:"sauna", siding:"#adb4b6", roof:"#515661", description:"Компактная баня с мансардой и крытым входом." },
  { id:"dk107-terraces", name:"ДК-107 · Две террасы", photo:"15-001", size:[10,7], profile:"double", siding:"#d5c5a8", roof:"#746760", description:"Одноэтажный дом с площадками для отдыха с двух сторон." },
].map(item => ({
  ...item,
  href: site + item.id + ".html",
  image: site + "media/projects/" + item.photo + ".jpg",
  levels: ["attic", "attic-porch", "sauna"].includes(item.profile) ? 2 : 1,
}));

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
    for (const [kind,t] of fixtures) {
      const opening = openingAt(wall,kind,{x:x1+(x2-x1)*t,z:z1+(z2-z1)*t});
      if (opening) wall.openings.push({ ...opening, id:uid() });
    }
    floor.walls.push(wall);
  }
  for (let level = 0; level < levels; level++) {
    const floor = state.floors[level];
    const x = width/2, front = depth/2 - 1, back = front - depth;
    const glazing = profile === "barn" || profile === "wide";
    const entry = profile === "corner" ? .23 : .5;
    const frontOpenings = level ? [["window",.30],["window",.70]] : glazing ?
      [["door",.5],["window",.2],["window",.8]] :
      [["door",entry],["window",entry < .3 ? .68 : .22]];
    partition(floor,-x,front,x,front,frontOpenings);
    partition(floor,x,front,x,back,[["window",.32],["window",.73]]);
    partition(floor,x,back,-x,back,[["window",.25],["window",.75]]);
    partition(floor,-x,back,-x,front,[["window",.45]]);
    const divider = profile === "barn" ? -x*.40 : profile === "wide" ? x*.32 : x*.20;
    partition(floor,divider,front,divider,back,[["door",.48]]);
    if (!level && ["wide","attic-porch","sauna","double","corner","hip"].includes(profile)) {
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
    if (!level && ["porch","corner","attic-porch","barn","double","sauna"].includes(profile)) {
      const left = profile === "corner";
      const w = Math.min(6,width*(left ? .47 : .74));
      item(floor,"terrace",left ? -x+w/2 : 0,front+.8,{w,d:1.6});
      if (profile === "double") item(floor,"terrace",x+1.15,front-2,{w:2.3,d:3});
    }
  }
  return state;
}
