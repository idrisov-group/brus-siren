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
const inflight = new Set();
const failed = new Set();

function guessSize(title) {
  const text = title.toLowerCase();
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
      name: item.title,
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
  if (inflight.has(spec.url) || failed.has(spec.url)) return;
  inflight.add(spec.url);
  loadSpec(spec, THREE).then((root) => {
    cache.set(spec.url, root);
    inflight.delete(spec.url);
    rebuild();
  }).catch(() => {
    inflight.delete(spec.url);
    failed.add(spec.url);
    setStatus("Модель не открылась. На её месте остаётся объём того же размера.");
  });
}

function matches(item, query) {
  if (!query) return true;
  const hay = ((item.title || item.name || "") + " " + (item.en || "") + " " + item.id).toLowerCase();
  if (hay.includes(query)) return true;
  const extra = RU.find(([pattern]) => pattern.test(query));
  return Boolean(extra && hay.includes(extra[1]));
}

function rowsFor(pack, query) {
  if (pack === "sweethome") return sweethome.filter((item) => matches(item, query)).slice(0, 24);
  if (pack === "ladybug") return LADYBUG.filter((item) => matches({ ...item, title: item.name }, query));
  if (!query) {
    return STARTERS.map((id) => polyfork.find((item) => item.id === id)).filter(Boolean);
  }
  return polyfork.filter((item) => matches(item, query)).slice(0, 24);
}

function prefix(pack) {
  if (pack === "sweethome") return "sh:";
  if (pack === "ladybug") return "lb:";
  return "pf:";
}

export function mountInteriorLibraries({ catalog, stage, setStatus, arm }) {
  const open = document.createElement("button");
  open.type = "button";
  open.textContent = "Мебель и модели";
  open.className = "library-open";
  open.title = "Polyfork, Sweet Home 3D и дома Ladybug";
  open.setAttribute("aria-expanded", "false");
  catalog.before(open);
  open.insertAdjacentHTML("afterbegin",'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="m12 2 10 5v10l-10 5-10-5V7Zm0 10L2 7m10 5 10-5M12 12v10"/></svg>');

  const sheet = document.createElement("div");
  sheet.className = "lib-sheet";
  sheet.hidden = true;
  sheet.setAttribute("role", "region");
  sheet.setAttribute("aria-label", "Библиотеки моделей");
  stage.append(sheet);

  const tabs = document.createElement("div");
  tabs.className = "lib-tabs";
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Поиск: кровать, стул, lamp";
  search.setAttribute("aria-label", "Поиск модели");
  const results = document.createElement("div");
  results.className = "lib-results";
  const foot = document.createElement("p");
  foot.className = "note";
  const heading = document.createElement("h2");
  heading.textContent = "Каталог мебели и моделей";
  const instructions = document.createElement("p");
  instructions.className = "note";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Закрыть";
  sheet.append(heading, instructions, tabs, search, results, foot, close);
  let choose = arm;

  let pack = "polyfork";
  const tabButtons = [
    ["polyfork", "Polyfork"],
    ["sweethome", "Sweet Home"],
    ["ladybug", "Дома"],
  ].map(([id, label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => {
      pack = id;
      draw();
    });
    tabs.append(button);
    return [id, button];
  });

  function draw() {
    for (const [id, button] of tabButtons) button.setAttribute("aria-pressed", id === pack ? "true" : "false");
    results.replaceChildren();
    const query = search.value.trim().toLowerCase();
    const rows = rowsFor(pack, query);
    foot.textContent = pack === "polyfork" && !query
      ? "Сначала частые предметы дома. В поиске ещё " + polyfork.length + " моделей Polyfork. Подписи у них английские."
      : pack === "ladybug"
        ? "Это целые дома из каталога Ladybug, не мебель. Файл качается при постановке."
        : "Показано " + rows.length + ". Sweet Home 3D: общественное достояние CC0, на сайте только компактные предметы.";
    for (const item of rows) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.title || item.name;
      const spec = item.note || item.creator || "Polyfork";
      button.title = spec;
      button.addEventListener("click", () => {
        hide();
        choose(prefix(pack) + item.id);
        if (choose === arm) setStatus((item.title || item.name) + ". Щёлкните по полу, чтобы поставить.");
      });
      results.append(button);
    }
    if (!rows.length) {
      const empty = document.createElement("p");
      empty.className = "note";
      empty.textContent = "Ничего не нашлось.";
      results.append(empty);
    }
  }

  function show(kind, onChoose = arm) {
    choose = onChoose;
    const currentPack = kind?.split(":")[0];
    pack = {pf:"polyfork",sh:"sweethome",lb:"ladybug"}[currentPack] || "sweethome";
    search.value = "";
    instructions.textContent = choose === arm ?
      "Выберите модель, затем нажмите на пол. Щелчок по поставленному предмету открывает его размеры и поворот." :
      "Выберите новую модель для этого предмета. Его место и поворот сохранятся.";
    sheet.hidden = false;
    open.setAttribute("aria-expanded","true");
    draw();
    search.focus();
  }
  function hide() {
    sheet.hidden = true;
    open.setAttribute("aria-expanded","false");
    open.focus();
  }
  open.addEventListener("click", () => show());
  close.addEventListener("click", hide);
  search.addEventListener("input", draw);
  sheet.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      hide();
    }
  });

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
