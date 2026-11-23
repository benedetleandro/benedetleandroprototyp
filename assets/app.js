/* Hagener Bürgerschützen — Banner, Menü. Absichtlich klein und ohne Abhängigkeiten. */
(function () {
  "use strict";

  /* ------------------------------------------------------------- Banner */
  var banner = document.querySelector(".banner");
  if (banner) {
    var slides = [].slice.call(banner.querySelectorAll(".slide"));
    var dots = [].slice.call(banner.querySelectorAll(".dot"));
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var index = 0;
    var timer = null;

    function load(slide) {
      var img = slide.querySelector("img[data-src]");
      if (img) {
        img.src = img.getAttribute("data-src");
        img.removeAttribute("data-src");
      }
    }

    function show(n) {
      if (!slides.length) return;
      index = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) { s.classList.toggle("is-active", i === index); });
      dots.forEach(function (d, i) { d.classList.toggle("is-active", i === index); });
      load(slides[index]);
      load(slides[(index + 1) % slides.length]); // pré-carrega a próxima
    }

    function play() {
      if (reduced || timer) return;
      timer = window.setInterval(function () { show(index + 1); }, 6500);
    }
    function pause() {
      window.clearInterval(timer);
      timer = null;
    }

    dots.forEach(function (d, i) {
      d.addEventListener("click", function () { show(i); pause(); play(); });
    });
    [].forEach.call(banner.querySelectorAll(".arrow"), function (btn) {
      btn.addEventListener("click", function () {
        show(index + Number(btn.getAttribute("data-dir")));
        pause(); play();
      });
    });
    banner.addEventListener("mouseenter", pause);
    banner.addEventListener("mouseleave", play);
    banner.addEventListener("focusin", pause);
    banner.addEventListener("focusout", play);
    document.addEventListener("visibilitychange", function () {
      document.hidden ? pause() : play();
    });

    load(slides[0]);
    load(slides[1 % slides.length]);

    var alvo = location.search.match(/[?&]slide=(\d+)/);
    if (alvo) {
      // link direto para um slide: troca sem animação
      banner.classList.add("no-anim");
      show(Math.max(0, Math.min(slides.length - 1, parseInt(alvo[1], 10) - 1)));
    } else {
      play();
    }
  }

  /* --------------------------------------------------------------- Menü */
  var burger = document.querySelector(".burger");
  var menu = document.getElementById("menu");
  if (burger && menu) {
    burger.addEventListener("click", function () {
      var open = menu.classList.toggle("is-open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  /* Submenü per Klick auf kleinen Bildschirmen */
  [].forEach.call(document.querySelectorAll(".mainnav .has-sub > a"), function (link) {
    link.addEventListener("click", function (e) {
      if (window.matchMedia("(max-width: 900px)").matches) {
        var li = link.parentElement;
        if (!li.classList.contains("is-open")) {
          e.preventDefault();
          li.classList.add("is-open");
        }
      }
    });
  });
})();

/* ---------------------------------------------------- Visualizador de fotos */
(function () {
  "use strict";

  var links = [].slice.call(document.querySelectorAll(".gallery .ph"));
  if (!links.length) return;

  var lb = document.createElement("div");
  lb.className = "lb";
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.setAttribute("aria-label", "Bildergalerie");
  lb.innerHTML =
    '<button class="lb__close" type="button" aria-label="Schließen">×</button>' +
    '<button class="lb__prev" type="button" aria-label="Vorheriges Bild">‹</button>' +
    '<button class="lb__next" type="button" aria-label="Nächstes Bild">›</button>' +
    '<figure class="lb__stage"><img alt=""><figcaption></figcaption></figure>';
  document.body.appendChild(lb);

  var img = lb.querySelector("img");
  var cap = lb.querySelector("figcaption");
  var atual = 0;
  var total = links.length;

  function mostra(i) {
    atual = (i + total) % total;
    var link = links[atual];
    img.classList.remove("is-error");
    img.alt = link.getAttribute("data-alt") || "Bild " + (atual + 1);
    img.src = link.getAttribute("href");
    cap.textContent = (atual + 1) + " von " + total;
    var seguinte = links[(atual + 1) % total];
    if (seguinte) { var pre = new Image(); pre.src = seguinte.getAttribute("href"); }
  }

  function abre(i) {
    mostra(i);
    lb.classList.add("is-open");
    document.body.classList.add("lb-open");
    lb.querySelector(".lb__close").focus();
    if (history.replaceState) {
      history.replaceState(null, "", location.pathname + location.search + "#foto-" + (atual + 1));
    }
  }

  function fecha() {
    lb.classList.remove("is-open");
    document.body.classList.remove("lb-open");
    img.removeAttribute("src");
    if (history.replaceState) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  links.forEach(function (link, i) {
    // guarda o texto alternativo para o visualizador
    var filho = link.querySelector("img");
    if (filho) { link.setAttribute("data-alt", filho.getAttribute("alt") || ""); }
    link.addEventListener("click", function (e) {
      e.preventDefault();
      abre(i);
    });
  });

  lb.querySelector(".lb__close").addEventListener("click", fecha);
  lb.querySelector(".lb__prev").addEventListener("click", function () { mostra(atual - 1); });
  lb.querySelector(".lb__next").addEventListener("click", function () { mostra(atual + 1); });

  lb.addEventListener("click", function (e) {
    if (e.target === lb) { fecha(); }
  });

  document.addEventListener("keydown", function (e) {
    if (!lb.classList.contains("is-open")) return;
    if (e.key === "Escape") { fecha(); }
    else if (e.key === "ArrowLeft") { mostra(atual - 1); }
    else if (e.key === "ArrowRight") { mostra(atual + 1); }
  });

  // deslizar no celular
  var x0 = null;
  lb.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) { mostra(atual + (dx < 0 ? 1 : -1)); }
    x0 = null;
  }, { passive: true });

  img.addEventListener("error", function () {
    img.classList.add("is-error");
    cap.textContent = "Bild " + (atual + 1) + " von " + total + " — konnte nicht geladen werden";
  });

  // abre direto por link: ?foto=13 ou #foto-13
  var m = (location.search.match(/foto=(\d+)/) || location.hash.match(/foto-(\d+)/));
  if (m) {
    var n = parseInt(m[1], 10);
    if (n >= 1 && n <= total) { abre(n - 1); }
  }
})();

/* ------------------------------------------------ Aviso de cookies (DSGVO) */
(function () {
  "use strict";

  if (/[?&]noconsent=1/.test(location.search)) return;

  var CHAVE = "hbs-consent";
  var forcar = /[?&]cookies=1/.test(location.search);
  var salvo = null;
  try { salvo = window.localStorage.getItem(CHAVE); } catch (e) { /* modo privado */ }
  if (salvo && !forcar) return;

  function linkDatenschutz() {
    var a = document.querySelector('footer a[href$="datenschutz/index.html"]');
    return a ? a.getAttribute("href") : "datenschutz/index.html";
  }

  var caixa = document.createElement("div");
  caixa.className = "consent";
  caixa.setAttribute("role", "dialog");
  caixa.setAttribute("aria-label", "Datenschutz und Cookies");
  caixa.innerHTML =
    '<div class="consent__inner">' +
      '<div class="consent__text">' +
        '<h2>Datenschutz und Cookies</h2>' +
        '<p class="consent__lang">Diese Website setzt <strong>keine Cookies zur Analyse oder ' +
        'Werbung</strong> ein und überträgt keine Daten an Dritte. Gespeichert wird ' +
        'ausschließlich Ihre Auswahl in diesem Hinweis — lokal in Ihrem Browser. Details in der ' +
        '<a href="' + linkDatenschutz() + '">Datenschutzerklärung</a>.</p>' +
        '<p class="consent__kurz">Keine Cookies zu Analyse- oder Werbezwecken, keine Daten an ' +
        'Dritte. Nur Ihre Auswahl wird lokal gespeichert. ' +
        '<a href="' + linkDatenschutz() + '">Details</a></p>' +
      '</div>' +
      '<div class="consent__actions">' +
        '<button type="button" class="btn btn--ghost" data-consent="necessary">Nur notwendige</button>' +
        '<button type="button" class="btn" data-consent="all">Alle akzeptieren</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(caixa);
  document.body.classList.add("has-consent");

  function fecha(escolha) {
    try { window.localStorage.setItem(CHAVE, escolha); } catch (e) { /* ignora */ }
    caixa.remove();
    document.body.classList.remove("has-consent");
  }

  caixa.addEventListener("click", function (e) {
    var b = e.target.closest("[data-consent]");
    if (b) { fecha(b.getAttribute("data-consent")); }
  });
})();
