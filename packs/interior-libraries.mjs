// Каталог мебели поверх эскизных коробок.
// Polyfork грузится как GLB. Sweet Home 3D лежит рядом как OBJ.
// Дома Ladybug остаются на jsDelivr: файлы слишком большие, чтобы копировать их в репозиторий.
// Кадр: Y вверх. Родительский yaw предмета — единственный поворот. Модель внутрь него
// ставится ногами на пол и вписывается в ширину, высоту и глубину.

import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import polyfork from "./polyfork-interior.js";
import sweethome from "./sweethome.js";

const STARTERS = [
  "flat-screen-television-97b1f3",
  "bed-6e10e8",
  "sofa-9c0e7e",
  "dining-table-7af83a",
  "dining-chair-530532",
  "armchair-980c7c",
  "wardrobe-f3b2f2",
  "arc-floor-lamp-fa0b5f",
  "bedside-table-3f2b80",
  "banana-plant-978d7f",
  "area-rug-5c56e2",
  "bath-fad968",
  "toilet-2edbd9",
];

const RU = [
  [/телев|телик|^тв$|^tv$|^теле$/i, "television"],
  [/холод/i,"fridge"], [/плит/i,"stove"], [/микров/i,"microwave"],
  [/компьют/i,"computer"], [/монитор/i,"monitor"], [/ноут/i,"laptop"],
  [/кух/i,"kitchen"], [/душ/i,"shower"], [/зеркал/i,"mirror"],
  [/книж/i,"book"], [/окн/i,"window"], [/двер/i,"door"], [/авто|машин/i,"car"],
  [/картин/i,"painting"], [/дерев/i,"tree"], [/полк/i,"shelf"],
  [/кроват/i, "bed"],
  [/диван/i, "sofa"],
  [/кресл/i, "armchair"],
  [/стул/i, "chair"],
  [/стол/i, "table"],
  [/шкаф/i, "wardrobe"],
  [/ламп|свет|торшер/i, "lamp"],
  [/раст|кашпо/i, "plant"],
  [/ков[её]р/i, "rug"],
  [/ванн/i, "bath"],
  [/унитаз/i, "toilet"],
];

// Просмотрщик Ladybug открывает дом Энгеля с rx=-90: экспорт Rhino, ось Z вверх.
// Поворот −90° вокруг X переводит его +Z в +Y. У виллы ось Y уже высота: габарит по Y
// много меньше плана, нижняя точка почти на нуле. Ей поворот не нужен.
const LADYBUG = [
  {
    id: "engel-house",
    name: "Дом Энгеля",
    url: "https://cdn.jsdelivr.net/gh/ladybug-tools/3d-models@master/obj/engel-house/AngelHouse_Bauhaus-in-Israel-r2.obj",
    up: "z",
    w: 10,
    d: 8,
    h: 4,
    note: "Целый дом, около 2,4 МБ. На участке 16×12 м он уменьшен.",
  },
  {
    id: "seaside-villa",
    name: "Вилла у моря",
    url: "https://cdn.jsdelivr.net/gh/ladybug-tools/3d-models@master/obj/seaside-villa-obj/seaside-villa.obj",
    up: "y",
    w: 10,
    d: 8,
    h: 4,
    note: "Целый дом, около 6 МБ. На участке он уменьшен.",
  },
];

const WOOD = [0xe7c48a, 0xc4a06a, 0xf7d2ea, 0x8d62ff];
const cache = new Map();
let placed=new Set();
export function retainModels(items,catalog){
  placed=new Set(items.map(item=>catalog[item.kind]?.url).filter(Boolean));
}
const inflight = new Set();


function guessSize(title) {
  const text = title.toLowerCase();
  if (/television/.test(text)) return { w:1.24,d:.25,h:.76,snap:true };
  if (/car$|truck$|van$/.test(text)) return {w:1.9,d:4.3,h:1.5,snap:false};
  if (/tree$/.test(text)) return {w:1.9,d:1.9,h:3,snap:false};
  if (/bedside/.test(text)) return { w: 0.5, d: 0.45, h: 0.5, snap: false };
  if (/bed/.test(text)) return { w: 1.6, d: 2.05, h: 0.6, snap: true };
  if (/sofa|couch/.test(text)) return { w: 2.1, d: 0.9, h: 0.8, snap: true };
  if (/wardrobe|closet|cabinet|shelf|bookcase/.test(text)) return { w: 1.2, d: 0.55, h: 1.8, snap: true };
  if (/chair|stool|armchair|seat/.test(text)) return { w: 0.55, d: 0.55, h: 0.9, snap: false };
  if (/table|desk/.test(text)) return { w: 1.4, d: 0.8, h: 0.75, snap: false };
  if (/lamp|lantern/.test(text)) return { w: 0.35, d: 0.35, h: 1.45, snap: false };
  if (/rug/.test(text)) return { w: 1.6, d: 1.1, h: 0.04, snap: false };
  if (/plant/.test(text)) return { w: 0.45, d: 0.45, h: 0.9, snap: false };
  if (/bath|toilet|sink|shower/.test(text)) return { w: 0.7, d: 0.5, h: 0.6, snap: true };
  return { w: 0.8, d: 0.6, h: 0.8, snap: false };
}

export function registerInteriorCatalog(catalog) {
  for (const item of polyfork) {
    const size = guessSize(item.title);
    catalog["pf:" + item.id] = {
      name: item.title, kit:item.kit,
      ...size,
      pack: "polyfork",
      url: item.glb,
      format: "glb",
      up: "y",
      credit: "Polyfork, CC BY 4.0",
    };
  }
  for (const item of sweethome) {
    catalog["sh:" + item.id] = {
      name: item.name,
      w: item.w,
      d: item.d,
      h: Math.min(3.1, item.h),
      snap: item.h > 1.2 || /шкаф|тумб|диван/i.test(item.name),
      pack: "sweethome",
      url: "./packs/sh3d/" + item.file,
      format: "obj",
      up: "y",
      credit: "CC0, " + item.creator,
    };
  }
  for (const item of LADYBUG) {
    catalog["lb:" + item.id] = {
      name: item.name,
      w: item.w,
      d: item.d,
      h: item.h,
      snap: false,
      pack: "ladybug",
      url: item.url,
      format: "obj",
      up: item.up,
      credit: "ladybug-tools/3d-models",
      note: item.note,
    };
  }
}

function paintObj(root, THREE, url) {
  let hash = 0;
  for (const char of url) hash = (hash + char.charCodeAt(0)) % WOOD.length;
  const material = new THREE.MeshStandardMaterial({
    color: WOOD[hash],
    roughness: 0.72,
    metalness: 0.02,
    // У части OBJ нормали смотрят внутрь. DoubleSide оставляет оболочку видимой.
    side: THREE.DoubleSide,
  });
  root.traverse((child) => {
    if (child.isMesh) child.material = material;
  });
}

function loadSpec(spec, THREE) {
  if (spec.format === "glb") return new GLTFLoader().loadAsync(spec.url).then((gltf) => gltf.scene);
  return new OBJLoader().loadAsync(spec.url).then((root) => {
    paintObj(root, THREE, spec.url);
    return root;
  });
}

function markShared(object) {
  object.traverse((child) => {
    child.userData.libraryShared = true;
  });
}

function fitClone(template, item, spec, THREE) {
  const clone = template.clone(true);
  const orient = new THREE.Group();
  orient.add(clone);
  if (spec.up === "z") orient.rotation.x = -Math.PI / 2;
  orient.updateMatrixWorld(true);
  const measured = new THREE.Box3().setFromObject(orient);
  const size = measured.getSize(new THREE.Vector3());
  const root = new THREE.Group();
  root.add(orient);
  root.scale.set(
    size.x > 1e-4 ? item.w / size.x : 1,
    size.y > 1e-4 ? item.h / size.y : 1,
    size.z > 1e-4 ? item.d / size.z : 1,
  );
  root.updateMatrixWorld(true);
  const fitted = new THREE.Box3().setFromObject(root);
  const center = fitted.getCenter(new THREE.Vector3());
  root.position.set(-center.x, -fitted.min.y, -center.z);
  markShared(root);
  return root;
}

function placeholder(item, THREE) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(item.w, item.h, item.d),
    new THREE.MeshStandardMaterial({ color: 0xe7c48a, roughness: 0.72, metalness: 0.02 }),
  );
  mesh.position.y = item.h / 2;
  return mesh;
}

export function attachLibraryModel(group, item, spec, THREE, rebuild, setStatus) {
  const ready = cache.get(spec.url);
  if (ready) {
    group.add(fitClone(ready, item, spec, THREE));
    return;
  }
  group.add(placeholder(item, THREE));
  if (inflight.has(spec.url)) return;
  inflight.add(spec.url);
  template(spec, THREE).then((root) => {
    cache.set(spec.url, root);
    inflight.delete(spec.url);
    rebuild();
  }).catch(() => {
    inflight.delete(spec.url);

    setStatus("Модель не открылась. На её месте остаётся объём того же размера.");
  });
}

function matches(item, query) {
  if (!query) return true;
  if(item.id==="tv"&&/^(тв|телик|tv|television)$/.test(query))return true;
  const hay = ((item.title || item.name || "") + " " + (item.en || "") + " " + item.id).toLowerCase();
  if (hay.includes(query)) return true;
  const extra = RU.find(([pattern]) => pattern.test(query));
  return Boolean(extra && hay.includes(extra[1]));
}

const groups = [
 ["Техника",/телевиз|television|\btv\b|computer|monitor|fridge|microwave|refrigerator|laptop|oven|washer|speaker|stereo|printer|console/i],
 ["Мягкая мебель",/sofa|chair|seat|stool|couch|bench|pouf|диван|стул|кресл|скам/i],
 ["Спальня",/bed|кроват|тумбоч/i],
 ["Столы",/desk|table|стол/i],
 ["Хранение",/shel|cabinet|wardrobe|dresser|bookcase|closet|шкаф|полк|комод/i],
 ["Свет",/light|lamp|lantern|торшер|люстр/i],
 ["Ванная",/bath|toilet|sink|shower|ванн|душ|унитаз/i],
 ["Сад",/tree|plant|flower|palm|bush|кашпо|растен/i],
 ["Строительство",/лестниц|террас|stair|roof|wall|door|window|дом |вилла/i]
];
const previews = new Map();
const downloads = new Map();
function template(spec, THREE) {
  if (cache.has(spec.url)) return Promise.resolve(cache.get(spec.url));
  if (!downloads.has(spec.url)) downloads.set(spec.url,loadSpec(spec,THREE).then(root=>{
    root.traverse(c=>{if(c.isMesh)c.castShadow=c.receiveShadow=true});
    cache.set(spec.url,root);
    if(cache.size>36+placed.size){
      for(const url of cache.keys()){
        if(!placed.has(url))cache.delete(url);
        if(cache.size<=36+placed.size)break;
      }
    }
    return root;
  }).finally(()=>downloads.delete(spec.url)));
  return downloads.get(spec.url);
}

export function mountInteriorLibraries({catalog,setStatus,arm,specs,THREE,build,dispose}) {
  const open=document.createElement("button");
  open.className="library-open";
  open.textContent="Библиотека предметов";
  catalog.before(open);
  const sheet=document.createElement("dialog");
  sheet.className="lib-sheet";
  sheet.setAttribute("aria-label","Библиотека предметов");
  document.body.append(sheet);
  sheet.innerHTML=`
    <div class="lib-head"><h2>Библиотека предметов</h2><button aria-label="Закрыть библиотеку">✕</button></div>
    <div class="lib-filters">
      <input type="search" placeholder="Телевизор, диван, стол…" aria-label="Поиск модели">
      <select aria-label="Категория"><option value="">Все категории</option></select>
    </div>
    <div class="lib-tabs"></div>
    <select aria-label="Набор Polyfork" hidden style="flex:none;padding:8px;border:1px solid #e8dbe2;border-radius:12px;background:white;color:inherit"><option value="">Все наборы Polyfork</option></select>
    <div class="lib-results"></div>
    <div class="lib-pages"><button aria-label="Предыдущая страница">←</button><span aria-live="polite"></span><button aria-label="Следующая страница">→</button></div>
    <p class="note"></p>`;
  const $=q=>sheet.querySelector(q);
  const search=$("input"), select=$("select"), grid=$(".lib-results");
  for(const name of [...groups.map(g=>g[0]),"Прочее"])select.add(new Option(name,name));
  const kits=$("[aria-label='Набор Polyfork']");
  for(const name of [...new Set(polyfork.map(i=>i.kit))].sort())kits.add(new Option(name,name));
  const tabs=[["all","Все"],["liked","♥ Избранное"],["basic","Сирень"],["sweethome","Sweet Home"],["polyfork","Polyfork"],["ladybug","Дома"]];
  let likes=new Set(),page=0,pack="all",choose=arm,version=0,renderer;
  try{likes=new Set(JSON.parse(localStorage.getItem("siren-favorites")||"[]"))}catch{}
  const keys=[...new Set(["tv",...Object.keys(specs).filter(k=>!specs[k].pack||k.startsWith("sh:")),...STARTERS.map(id=>"pf:"+id),...Object.keys(specs)])].filter(k=>specs[k]);
  const entries=keys.map(k=>{
    const spec=specs[k], en=sweethome.find(m=>"sh:"+m.id===k)?.en||"";
    const category=groups.find(([,r])=>r.test(spec.name+" "+en))?.[0]||"Прочее";
    return {k,spec,en,category};
  });
  function renderPreview(obj) {
    if(!renderer){
      renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
      renderer.setSize(300,206,false);
      renderer.toneMapping=THREE.ACESFilmicToneMapping;
    }
    const scene=new THREE.Scene(), light=new THREE.DirectionalLight(0xffefdf,2.35);
    light.position.set(3,6,-4);
    scene.add(obj,light,new THREE.HemisphereLight(0xfffafa,0xc6aecf,1.85));
    const bounds=new THREE.Box3().setFromObject(obj),center=bounds.getCenter(new THREE.Vector3());
    const cam=new THREE.OrthographicCamera(-1,1,1,-1,.01,200);
    cam.position.copy(center).add(new THREE.Vector3(-5,4,-8).normalize().multiplyScalar(40));
    cam.lookAt(center);cam.updateMatrixWorld();
    const size=bounds.applyMatrix4(cam.matrixWorldInverse).getSize(new THREE.Vector3());
    const height=Math.max(size.x*206/300,size.y,.01)*.57;
    cam.top=height;cam.bottom=-height;cam.right=height*300/206;cam.left=-cam.right;cam.updateProjectionMatrix();
    renderer.render(scene,cam);
    const url=renderer.domElement.toDataURL("image/webp",.9);
    scene.remove(obj);
    return url;
  }
  let active=0,queue=[];
  function pump(){
    while(active<3 && queue.length){
      const job=queue.shift();active++;
      job().finally(()=>{active--;pump()});
    }
  }
  function draw(){
    const token=++version;
    queue=[];
    for(const b of $(".lib-tabs").children)b.setAttribute("aria-pressed",String(b.dataset.pack===pack));
    kits.hidden=pack!=="polyfork";
    const q=search.value.trim().toLowerCase();
    const found=entries.filter(({k,spec,en,category})=>
      (pack==="all"||(pack==="liked"?likes.has(k):(spec.pack||"basic")===pack))&&
      (kits.hidden||!kits.value||kits.value===spec.kit)&&(!select.value||category===select.value)&&matches({...spec,id:k,en},q));
    const total=Math.max(1,Math.ceil(found.length/12));
    page=Math.max(0,Math.min(page,total-1));
    $(".lib-pages span").textContent=found.length+" "+(found.length%100>=11&&found.length%100<=14?"моделей":({1:"модель",2:"модели",3:"модели",4:"модели"}[found.length%10]||"моделей"))+" · "+(page+1)+" / "+total;
    $(".lib-pages button").disabled=!page;
    $(".lib-pages button:last-child").disabled=page===total-1;
    $(".note").textContent=choose===arm?"Выберите предмет и нажмите на пол. Сердце сохраняет модель в избранном.":"Выберите замену. Место и поворот сохранятся.";
    grid.replaceChildren();grid.scrollTop=0;
    if(!found.length)grid.textContent=pack==="liked"&&!likes.size?"Добавляйте любимые предметы сердечком на карточке.":"Нет совпадений. Измените запрос или категорию.";
    for(const {k,spec} of found.slice(page*12,page*12+12)){
      const card=document.createElement("article");
      card.innerHTML='<button class="lib-pick"><span class="lib-photo">Загрузка…</span><strong></strong><small></small></button><button class="lib-like">♥</button>';
      const pick=card.firstChild,like=card.lastChild,photo=pick.firstChild;
      pick.querySelector("strong").textContent=spec.name;
      pick.lastChild.textContent=[spec.w,spec.d,spec.h].map(x=>Math.round(x*100)).join(" × ")+" см";
      pick.title=spec.credit||spec.name;
      like.setAttribute("aria-label","В избранное · "+spec.name);
      like.setAttribute("aria-pressed",String(likes.has(k)));
      like.onclick=()=>{
        likes.has(k)?likes.delete(k):likes.add(k);
        try{localStorage.setItem("siren-favorites",JSON.stringify([...likes]))}catch{}
        like.setAttribute("aria-pressed",String(likes.has(k)));
        if(pack==="liked")draw();
      };
      pick.onclick=()=>{
        sheet.close();choose(k);
        if(choose===arm)setStatus(spec.name+" · нажмите на пол для установки");
      };
      grid.append(card);
      queue.push(async()=>{
        let obj;
        try{
          if(!previews.has(k)){
            if(spec.pack){
              const original=await template(spec,THREE);
              if(token!==version)return;
              obj=fitClone(original,spec,spec,THREE);
            }else obj=build({...spec,kind:k,x:0,z:0,yaw:0,id:"sample"},0,true);
            previews.set(k,renderPreview(obj));
            if(previews.size>96)previews.delete(previews.keys().next().value);
          }
          const img=new Image();img.alt="";img.src=previews.get(k);photo.replaceChildren(img);
        }catch{
          photo.textContent="Нет превью";
        }finally{if(obj&&!spec.pack)dispose(obj)}
      });
    }
    pump();
  }
  for(const [key,title] of tabs){
    const b=document.createElement("button");b.dataset.pack=key;b.textContent=title;
    b.onclick=()=>{pack=key;page=0;draw()};$(".lib-tabs").append(b);
  }
  function show(kind,onChoose=arm){
    choose=onChoose;
    if(kind){pack="all";page=0;kits.value=select.value=search.value=""}
    sheet.showModal();draw();$(".lib-head button").focus();
  }
  open.onclick=()=>show();
  document.getElementById("items-open").onclick=()=>show();
  $(".lib-head button").onclick=()=>sheet.close();
  sheet.onclose=()=>{version++;queue=[];choose=arm};
  sheet.onkeydown=e=>e.stopPropagation();
  search.oninput=kits.onchange=select.onchange=()=>{page=0;draw()};
  $(".lib-pages button").onclick=()=>{page--;draw()};
  $(".lib-pages button:last-child").onclick=()=>{page++;draw()};
  const legal = document.querySelector(".legal");
  if (legal && !legal.dataset.libraries) {
    legal.dataset.libraries = "1";
    legal.append(document.createTextNode(" Модели: "));
    const links = [
      ["Polyfork, CC BY 4.0", "https://polyfork.dev/licensing"],
      ["Sweet Home 3D, CC0", "https://github.com/YoannDev90/SweetHome3D-Packs"],
      ["Ladybug Tools", "https://github.com/ladybug-tools/3d-models"],
    ];
    links.forEach(([label, href], index) => {
      if (index) legal.append(document.createTextNode(", "));
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      legal.append(link);
    });
    legal.append(document.createTextNode(". Знаки The Sims не используются."));
  }
  return { button:open, open:show };
}
