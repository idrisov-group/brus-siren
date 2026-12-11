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

  function paint() {
    var item = sketches[current];
    document.getElementById("n-length").textContent = item.length + " м";
    document.getElementById("n-lamella").textContent = item.lamella + " мм";
    document.getElementById("n-glass").textContent = item.glass;
    document.getElementById("ring-caption").textContent = item.name + ". Кольца показывают выбор на этой странице, не замер лаборатории.";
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
  markChapter();
  growStem();

  document.getElementById("letter").addEventListener("submit", function (event) {
    event.preventDefault();
    var data = new FormData(event.currentTarget);
    var item = sketches[current];
    var text = [
      "Письмо с витрины «Сирень».",
      "Имя: " + data.get("name"),
      "Эскиз: " + data.get("sketch"),
      "Длина в рисунке: " + item.length + " м",
      "Ламель в рисунке: " + item.lamella + " мм",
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
