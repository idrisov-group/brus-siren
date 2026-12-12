(function () {
  var sketches = {
    fog: { name: "Туман", length: 16, lamella: 42, glass: "треть", glassPct: 0.34 },
    peony: { name: "Пион", length: 10, lamella: 36, glass: "половина", glassPct: 0.52 },
    ink: { name: "Чернила", length: 8, lamella: 30, glass: "четверть", glassPct: 0.25 }
  };
  var current = "fog";
  var lengthCircle = 97.4;

  function setOffset(node, ratio) {
    node.style.strokeDashoffset = String(lengthCircle * (1 - ratio));
  }

  var autoNote = "";
  function paint() {
    var note=document.querySelector('[name="note"]');
    if(autoNote && note.value===autoNote && current!==selected) note.value="";
    var item = sketches[current];
    var link = document.getElementById("start-model");
    link.href = "constructor.html?model=" + current;
    link.textContent = "Открыть «" + item.name + "» в 3D ↗";
    document.getElementById("n-length").textContent = item.length + " м";
    document.getElementById("n-lamella").textContent = item.lamella + " мм";
    document.getElementById("n-glass").textContent = item.glass;
    document.getElementById("ring-caption").textContent = item.name + ". Длина дома, толщина ламели и доля остекления по эскизу.";
    setOffset(document.getElementById("ring-length"), item.length / 16);
    setOffset(document.getElementById("ring-lamella"), item.lamella / 42);
    setOffset(document.getElementById("ring-glass"), item.glassPct);
    var select = document.querySelector("#letter select");
    if (select) select.value = item.name;
  }

  document.querySelectorAll("[data-sketch]").forEach(function (button) {
    button.addEventListener("click", function () {
      current = button.dataset.sketch;
      document.querySelectorAll("[data-sketch]").forEach(function (other) {
        other.setAttribute("aria-pressed", other === button ? "true" : "false");
      });
      paint();
    });
  });
  paint();

  document.querySelectorAll(".marginalia button").forEach(function (button) {
    button.addEventListener("click", function () {
      var fold = document.getElementById(button.getAttribute("aria-controls"));
      var open = button.getAttribute("aria-expanded") === "true";
      button.setAttribute("aria-expanded", open ? "false" : "true");
      fold.classList.toggle("open", !open);
    });
  });

  var chapters = Array.prototype.slice.call(document.querySelectorAll(".chapter"));
  var links = Array.prototype.slice.call(document.querySelectorAll(".film nav a"));
  function markChapter() {
    var mark = chapters[0].id;
    chapters.forEach(function (chapter) {
      if (chapter.getBoundingClientRect().top < 140) mark = chapter.id;
    });
    links.forEach(function (link) {
      link.setAttribute("aria-current", link.getAttribute("href") === "#" + mark ? "true" : "false");
    });
  }
  function growStem() {
    var blossom = document.getElementById("blossom");
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var ratio = max > 0 ? window.scrollY / max : 0;
    blossom.style.top = "calc(" + (ratio * 100) + "% - 8px)";
  }
  window.addEventListener("scroll", function () {
    markChapter();
    growStem();
  }, { passive: true });
  var params = new URLSearchParams(location.search);
  var selected = params.get("model");
  var picker = document.querySelector("#letter select");
  picker.addEventListener("change",function(){
    var preset=document.querySelectorAll("[data-sketch]")[picker.selectedIndex];
    if(preset) preset.click();
    else if(document.querySelector('[name="note"]').value===autoNote) document.querySelector('[name="note"]').value="";
  });
  if(Object.prototype.hasOwnProperty.call(sketches,selected)){
    document.querySelector('[data-sketch="'+selected+'"]').click();
    var area = Number(params.get("area")), rooms = Number(params.get("rooms"));
    if(area>0 && area<=576 && Number.isInteger(rooms) && rooms>0) {
      document.querySelector('[name="note"]').value=autoNote="Мой вариант «"+(params.get("archive")?.slice(0,80) || sketches[selected].name)+"» в 3D. Площадь комнат "+area.toLocaleString("ru-RU")+" м², комнат — "+rooms+". Прошу рассчитать стоимость.";
    }
  }
  var project=params.get("project") || params.get("archive");
  if(project) for(const opt of picker.options) if(opt.value===project || opt.text===project) picker.value=opt.value;
  markChapter();
  growStem();

  document.getElementById("letter").addEventListener("submit", function (event) {
    event.preventDefault();
    var data = new FormData(event.currentTarget);
    var item = sketches[current];
    var text = [
      "Прошу рассчитать стоимость дома.",
      "Имя: " + data.get("name"),
      "Проект: " + picker.selectedOptions[0].text,
      ...(picker.selectedIndex < 3 ? [
      "Длина базового эскиза: " + item.length + " м",
      "Ламель базового эскиза: " + item.lamella + " мм"] : []),
      "Участок: " + (data.get("place") || "не указан"),
      "Заметка: " + (data.get("note") || "нет")
    ].join("\n");
    var status = document.getElementById("letter-status");
    var fallback = document.getElementById("letter-fallback");
    function showFallback() {
      fallback.hidden = false;
      fallback.value = text;
      fallback.focus();
      fallback.select();
      status.textContent = "Буфер недоступен. Письмо в поле ниже.";
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        status.textContent = "Письмо скопировано. Вставьте его в свою почту.";
      }).catch(showFallback);
    } else showFallback();
  });
})();

(() => {
  const film=document.querySelector('.cinema video');
  const listen=document.querySelector('.listen');
  let visible=false, stopped=false;
  listen.hidden=false;
  film.addEventListener('volumechange',()=>listen.hidden=!film.muted);
  film.addEventListener('play',()=>stopped=false);
  film.addEventListener('pause',()=>{if(visible)stopped=true});
  listen.onclick=()=>{
    film.muted=false;
    film.currentTime=0;
    film.play().catch(()=>film.controls=true);
  };
  if('IntersectionObserver' in window) new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting && entry.intersectionRatio>=.16;
    if(!visible) film.pause();
    else if(!stopped && !matchMedia('(prefers-reduced-motion: reduce)').matches) film.play().catch(()=>film.controls=true);
  },{threshold:[0,.16]}).observe(film);
})();
