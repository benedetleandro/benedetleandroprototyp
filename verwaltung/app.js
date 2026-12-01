/* Admin HBS — interface. Sem framework: o suficiente para banners, galerias e publicar. */
"use strict";

const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => Array.from(raiz.querySelectorAll(sel));

let TAM_BANNER = { w: 2000, h: 667 };
let LIMITE_FOTO = 500 * 1024;

// Modo demonstração: a página estática (_build/demo_admin.py) define HBS_DEMO antes
// deste script e troca a API por dados embutidos.
const DEMO = window.HBS_DEMO === true;
const ORIGINAIS_DEMO = window.HBS_ORIGINAIS || {};
const CHAVE_DEMO = "hbs-demo-estado";

/* Na demo o estado vive no browser: o site publicado não tem onde gravar.
   Ficam antes do `let DADOS` porque é ele que as chama. */
function lerDemo() {
  try {
    const bruto = localStorage.getItem(CHAVE_DEMO);
    return bruto ? JSON.parse(bruto) : null;
  } catch {
    return null;
  }
}

function gravarDemo() {
  try {
    localStorage.setItem(CHAVE_DEMO, JSON.stringify(DADOS));
  } catch {
    /* sem espaço ou modo privado: segue sem gravar */
  }
}

let DADOS = (window.HBS_DEMO && (lerDemo() || window.HBS_DADOS)) ||
            { banners: [], galerias: [], resumo: "" };

function achatado(rel) {
  return "img/" + rel.replace(/[^A-Za-z0-9]+/g, "_") + ".jpg";
}

// --------------------------------------------------------------------- util

function urlOriginal(rel) {
  if (DEMO) return ORIGINAIS_DEMO[rel] || "";
  return "/api/original/" + rel.split("/").map(encodeURIComponent).join("/");
}

function urlSite(rel) {
  if (DEMO) {
    const grande = (window.HBS_GRANDES || {})[rel];
    return grande ? grande.src : achatado(rel);
  }
  return "/site/" + rel.split("/").map(encodeURIComponent).join("/") + "?v=" + Date.now();
}

function dataHora(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ` +
         `${p(d.getHours())}:${p(d.getMinutes())}`;
}

function kb(bytes) {
  return Math.round(bytes / 1024) + " KB";
}

function aviso(texto, erro = false, ms = 6000) {
  const caixa = $("#aviso");
  caixa.className = "aviso" + (erro ? " erro" : "");
  caixa.innerHTML = texto;
  caixa.hidden = false;
  clearTimeout(aviso._t);
  aviso._t = setTimeout(() => { caixa.hidden = true; }, ms);
}

function atualizarResumo() {
  const nf = DADOS.galerias.reduce((s, g) => s + g.fotos.length, 0);
  DADOS.resumo = `${DADOS.banners.length} Banner · ${DADOS.galerias.length} Galerien · ${nf} Fotos`;
  $("#resumo").textContent = DADOS.resumo;
}

/* Na demonstração as "chamadas" mexem no estado da página, que fica no browser. */
function apiDemo(metodo, rota, corpo) {
  const resultado = apiDemoInterno(metodo, rota, corpo);
  if (metodo !== "GET" && DADOS) gravarDemo();
  return resultado;
}

function apiDemoInterno(metodo, rota, corpo) {
  const avisoDemo = () => aviso(
    "Statische Demo: hier wird nichts gespeichert. Im echten Admin würde die " +
    "Änderung gespeichert und die Website danach veröffentlicht.", false, 5000);

  if (rota === "/api/estado") return DADOS;

  let m = rota.match(/^\/api\/banner\/([^/]+)\/mover$/);
  if (m) {
    const i = DADOS.banners.findIndex((b) => b.id === m[1]);
    const j = Math.min(DADOS.banners.length - 1, Math.max(0, i + (corpo?.delta || 0)));
    if (i >= 0 && i !== j) DADOS.banners.splice(j, 0, DADOS.banners.splice(i, 1)[0]);
    atualizarResumo();
    return { ok: true };
  }

  m = rota.match(/^\/api\/banner\/([^/]+)$/);
  if (m && metodo === "DELETE") {
    DADOS.banners = DADOS.banners.filter((b) => b.id !== m[1]);
    atualizarResumo();
    avisoDemo();
    return { ok: true };
  }
  if (m && metodo === "PATCH") {
    const b = DADOS.banners.find((x) => x.id === m[1]);
    if (b) {
      if (corpo.legenda !== undefined) b.legenda = corpo.legenda;
      if (corpo.ativo !== undefined) b.ativo = corpo.ativo;
      if (corpo.crop) b.crop = corpo.crop;
    }
    return { ok: true, banner: b };
  }

  if (rota === "/api/galeria" && metodo === "POST") {
    const slug = (corpo.slug || `${corpo.data}-${corpo.titulo}`)
      .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    DADOS.galerias.unshift({
      slug, titulo: corpo.titulo, titulo_curto: corpo.titulo,
      data: corpo.data, extra: false, fotos: [],
    });
    atualizarResumo();
    avisoDemo();
    return { ok: true, galeria: DADOS.galerias[0] };
  }

  m = rota.match(/^\/api\/galeria\/([^/]+)$/);
  if (m && metodo === "DELETE") {
    DADOS.galerias = DADOS.galerias.filter((g) => g.slug !== m[1]);
    atualizarResumo();
    avisoDemo();
    return { ok: true };
  }

  if (rota.endsWith("/fotos") && metodo === "POST") {
    aviso("Statische Demo: kein Datei-Upload. Im echten Admin würde das Foto " +
          "verkleinert und mit Wasserzeichen versehen.", false, 6000);
    return { ok: true, resultados: [], galeria: null };
  }

  if (rota.endsWith("/marca/progresso")) {
    return { a_correr: false, feitas: 0, total: 0, marcadas: 0, ano: 2026,
             segundos: 0, fase: "demo", erros: [] };
  }
  if (rota.endsWith("/marca")) {
    return { iniciado: false, total: 0, demo: true };
  }
  if (rota === "/api/publicar") {
    aviso("Statische Demo: hier wird nichts veröffentlicht. Im echten Admin " +
          "würde die Website erzeugt und auf GitHub Pages geschoben.", false, 6000);
    return { ok: true, nada: true, log: "" };
  }

  avisoDemo();
  return { ok: true };
}

function bloquearAcoes(ligado) {
  document.querySelectorAll('[data-acao="marca"], [data-acao="enviar"], [data-acao="pasta"], [data-acao="apagar"]')
    .forEach((b) => { b.disabled = ligado || b.dataset.permanente === "1"; });
}

function ocupado(ligado, texto) {
  const el = $("#ocupado");
  if (el) {
    if (texto) el.textContent = texto;
    el.hidden = !ligado;
  }
  document.body.style.cursor = ligado ? "progress" : "";
}


// ------------------------------------------------------- modo GitHub (sem servidor)

function paraBase64(bytes) {
  let binario = "";
  const passo = 0x8000;
  for (let i = 0; i < bytes.length; i += passo) {
    binario += String.fromCharCode.apply(null, bytes.subarray(i, i + passo));
  }
  return btoa(binario);
}

let ESTADO_GH = null;

async function estadoGH() {
  if (!ESTADO_GH) ESTADO_GH = await window.HBS_GH.ghLerEstado();
  ESTADO_GH.galerias = ESTADO_GH.galerias || [];
  ESTADO_GH.banners = ESTADO_GH.banners || [];
  return ESTADO_GH;
}

function resumoGH(e) {
  const fotos = e.galerias.reduce((s, g) => s + g.fotos.length, 0);
  return `${e.banners.length} Banner · ${e.galerias.length} Galerien · ${fotos} Fotos`;
}

function slugGH(texto) {
  return texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

async function guardarGH(mensagem, ficheiros = []) {
  const e = await estadoGH();
  const bytes = new TextEncoder().encode(JSON.stringify(e, null, 2) + "\n");
  const lista = [{ caminho: "verwaltung/estado.json", base64: paraBase64(bytes) }]
    .concat(ficheiros);
  await window.HBS_GH.ghCommit(mensagem, lista);
}

async function apiGitHub(metodo, rota, corpo) {
  const e = await estadoGH();

  if (rota === "/api/estado") {
    return { ...e, resumo: resumoGH(e), banner_tamanho: [2000, 667],
             limite_foto: 500 * 1024 };
  }

  let m = rota.match(/^\/api\/galeria$/);
  if (m && metodo === "POST") {
    const slug = slugGH(corpo.slug || `${corpo.data}-${corpo.titulo}`);
    if (e.galerias.some((g) => g.slug === slug)) {
      throw new Error(`Es gibt bereits eine Galerie „${slug}“.`);
    }
    e.galerias.push({ slug, titulo: corpo.titulo,
                      titulo_curto: corpo.titulo.replace(/^Bilder vom\s+/, ""),
                      data: corpo.data, extra: false, fotos: [] });
    await guardarGH(`Galerie „${corpo.titulo}“ angelegt`);
    return { ok: true, galeria: e.galerias[e.galerias.length - 1] };
  }

  m = rota.match(/^\/api\/galeria\/([^/]+)$/);
  if (m && metodo === "DELETE") {
    e.galerias = e.galerias.filter((g) => g.slug !== m[1]);
    await guardarGH(`Galerie „${m[1]}“ entfernt`);
    return { ok: true };
  }

  m = rota.match(/^\/api\/galeria\/([^/]+)\/fotos$/);
  if (m && metodo === "POST") {
    const g = e.galerias.find((x) => x.slug === m[1]);
    if (!g) throw new Error("Galerie nicht gefunden.");
    const ano = Number((g.data || "").slice(0, 4)) || new Date().getFullYear();
    const ficheiros = (corpo.getAll ? corpo.getAll("arquivos") : []).filter(
      (f) => /\.(jpe?g|png|webp)$/i.test(f.name));

    const resultados = [];
    const entradas = [];
    for (const ficheiro of ficheiros) {
      const base = slugGH(ficheiro.name.replace(/\.[^.]+$/, "")) || "foto";
      const id = `f-${String(g.fotos.length + 1).padStart(4, "0")}-${base}`.slice(0, 60);
      const grande = `media/f/Bilder/${g.slug}/${base}.jpg`;
      const mini = `media/t/Bilder/${g.slug}/${base}.jpg`;
      const preparada = await window.HBS_GH.prepararFoto(ficheiro, ano);
      entradas.push({ caminho: grande, base64: preparada.grande });
      entradas.push({ caminho: mini, base64: preparada.miniatura });
      g.fotos.push({ id, original: grande, arquivo: grande, miniatura: mini,
                     largura: preparada.largura, altura: preparada.altura,
                     bytes: preparada.bytes, qualidade: preparada.qualidade,
                     ano_marca: ano,
                     adicionado: new Date().toISOString().slice(0, 16) });
      resultados.push({ arquivo: ficheiro.name, ok: true,
                        foto: g.fotos[g.fotos.length - 1] });
    }
    if (entradas.length) {
      await guardarGH(`${ficheiros.length} Fotos in „${g.slug}“`, entradas);
    }
    return { ok: true, resultados, galeria: g };
  }

  m = rota.match(/^\/api\/galeria\/([^/]+)\/fotos\/([^/]+)$/);
  if (m && metodo === "DELETE") {
    const g = e.galerias.find((x) => x.slug === m[1]);
    if (g) {
      g.fotos = g.fotos.filter((f) => f.id !== m[2]);
      await guardarGH("Foto entfernt");
    }
    return { ok: true };
  }

  if (rota === "/api/banner" && metodo === "POST") {
    const ficheiro = corpo.get("arquivo");
    const id = `b-${String(e.banners.length + 1).padStart(4, "0")}`;
    const nome = `media/banner/${id}-${slugGH(ficheiro.name.replace(/\.[^.]+$/, "")) || "foto"}.jpg`;
    const original = `media/originais/banner/${id}.jpg`;
    const base64Original = paraBase64(new Uint8Array(await ficheiro.arrayBuffer()));
    const crop = { zoom: 1, x: 0.5, y: 0.42 };
    const imagem = await window.HBS_GH.prepararBanner(ficheiro, crop);
    e.banners.push({ id, original, arquivo_site: nome,
                     legenda: ficheiro.name.replace(/\.[^.]+$/, "").replace(/_/g, " "),
                     crop, ativo: true,
                     adicionado: new Date().toISOString().slice(0, 16) });
    await guardarGH("Bannerfoto hinzugefügt", [
      { caminho: original, base64: base64Original },
      { caminho: nome, base64: imagem },
    ]);
    return { ok: true, banner: e.banners[e.banners.length - 1],
             dimensoes_originais: [], bytes: 0 };
  }

  m = rota.match(/^\/api\/banner\/([^/]+)$/);
  if (m && metodo === "PATCH") {
    const b = e.banners.find((x) => x.id === m[1]);
    if (!b) throw new Error("Banner nicht gefunden.");
    if (corpo.legenda !== undefined) b.legenda = corpo.legenda;
    if (corpo.ativo !== undefined) b.ativo = corpo.ativo;

    const entradas = [];
    if (corpo.crop) {
      b.crop = corpo.crop;
      const url = `https://raw.githubusercontent.com/${window.HBS_GH.GH.dono}/` +
                  `${window.HBS_GH.GH.repo}/${window.HBS_GH.GH.ramo}/${b.original}`;
      const resposta = await fetch(url);
      if (!resposta.ok) throw new Error("Originalfoto nicht gefunden.");
      const blob = await resposta.blob();
      const ficheiro = new File([blob], "original.jpg", { type: blob.type });
      const imagem = await window.HBS_GH.prepararBanner(ficheiro, b.crop);
      entradas.push({ caminho: b.arquivo_site, base64: imagem });
    }
    await guardarGH("Banner aktualisiert", entradas);
    return { ok: true, banner: b };
  }

  if (m && metodo === "DELETE") {
    e.banners = e.banners.filter((x) => x.id !== m[1]);
    await guardarGH("Bannerfoto entfernt");
    return { ok: true };
  }

  m = rota.match(/^\/api\/banner\/([^/]+)\/mover$/);
  if (m && metodo === "POST") {
    const i = e.banners.findIndex((b) => b.id === m[1]);
    const j = Math.min(e.banners.length - 1, Math.max(0, i + (corpo.delta || 0)));
    if (i >= 0 && i !== j) e.banners.splice(j, 0, e.banners.splice(i, 1)[0]);
    await guardarGH("Reihenfolge geändert");
    return { ok: true };
  }

  if (rota === "/api/publicar") {
    return { ok: true, nada: true, modificados: 0,
             url: `https://${window.HBS_GH.GH.dono}.github.io/${window.HBS_GH.GH.repo}/` };
  }

  throw new Error("Nicht unterstützt im GitHub-Modus: " + rota);
}

async function api(metodo, rota, corpo) {
  if (window.HBS_GH && window.HBS_GH.ativo()) return apiGitHub(metodo, rota, corpo);
  if (DEMO) return apiDemo(metodo, rota, corpo);
  const mutacao = metodo !== "GET";
  if (mutacao) ocupado(true, "speichern und Website erzeugen…");
  try {
    return await apiPedido(metodo, rota, corpo);
  } finally {
    if (mutacao) ocupado(false);
  }
}

async function apiPedido(metodo, rota, corpo) {
  const opcoes = { method: metodo, headers: {} };
  if (corpo instanceof FormData) {
    opcoes.body = corpo;
  } else if (corpo !== undefined) {
    opcoes.headers["Content-Type"] = "application/json";
    opcoes.body = JSON.stringify(corpo);
  }
  const resposta = await fetch(rota, opcoes);
  if (resposta.status === 401) {
    location.href = "/";
    throw new Error("Sitzung abgelaufen");
  }
  const tipo = resposta.headers.get("content-type") || "";
  const dados = tipo.includes("application/json") ? await resposta.json() : await resposta.text();
  if (!resposta.ok) {
    const detalhe = dados && dados.detail ? dados.detail : dados;
    const erro = new Error(typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe));
    erro.status = resposta.status;   // decidir pelo código, não pelo texto
    throw erro;
  }
  return dados;
}

// -------------------------------------------------------------------- estado

async function carregar() {
  const dados = await api("GET", "/api/estado");
  DADOS = dados;
  if (dados.banner_tamanho) {
    TAM_BANNER = { w: dados.banner_tamanho[0], h: dados.banner_tamanho[1] };
  }
  if (dados.limite_foto) LIMITE_FOTO = dados.limite_foto;
  $("#resumo").textContent = dados.resumo;
  renderBanners();
  renderGalerias();
}

// ------------------------------------------------------------------- banners

function renderBanners() {
  const lista = $("#listaBanners");
  lista.innerHTML = "";
  $("#vazioBanners").hidden = DADOS.banners.length > 0;

  DADOS.banners.forEach((b, i) => {
    const item = document.createElement("div");
    item.className = "item-banner" + (b.ativo ? "" : " inativo");
    item.dataset.id = b.id;
    item.innerHTML = `
      <div class="numero">${i + 1}</div>
      <img src="${urlSite(b.arquivo_site)}" alt="">
      <div class="legenda-campo">
        <input value="${(b.legenda || "").replace(/"/g, "&quot;")}" maxlength="120" placeholder="ohne Bildunterschrift" aria-label="Bildunterschrift">
        <span class="meta">
          <label><input type="checkbox" ${b.ativo ? "checked" : ""}> im Banner sichtbar</label>
          · Zoom ${(b.crop.zoom * 100).toFixed(0)} %
          · ${b.adicionado ? "hochgeladen am " + dataHora(b.adicionado) : "Hochgeladedatum unbekannt"}
        </span>
      </div>
      <div class="acoes">
        <button class="btn btn-mini" data-acao="enquadrar">Ausrichten</button>
        <button class="btn btn-mini" data-acao="subir" title="Subir">↑</button>
        <button class="btn btn-mini" data-acao="descer" title="Descer">↓</button>
        <button class="btn btn-mini btn-perigo" data-acao="apagar">Löschen</button>
      </div>`;

    item.querySelector("input[type=checkbox]").addEventListener("change", async (e) => {
      await api("PATCH", "/api/banner/" + b.id, { ativo: e.target.checked });
      await carregar();
    });

    const campo = item.querySelector(".legenda-campo input");
    campo.addEventListener("change", async () => {
      await api("PATCH", "/api/banner/" + b.id, { legenda: campo.value });
      b.legenda = campo.value;
      aviso("Bildunterschrift gespeichert.");
    });

    item.querySelector('[data-acao="enquadrar"]').addEventListener("click", () => abrirCrop(b));
    item.querySelector('[data-acao="subir"]').addEventListener("click", () => moverBanner(b.id, -1));
    item.querySelector('[data-acao="descer"]').addEventListener("click", () => moverBanner(b.id, 1));
    item.querySelector('[data-acao="apagar"]').addEventListener("click", async () => {
      if (!confirm("Dieses Foto aus dem Banner entfernen? Das Original bleibt gespeichert.")) return;
      await api("DELETE", "/api/banner/" + b.id);
      await carregar();
      aviso("Foto aus dem Banner entfernt. Das Original bleibt in <code>_arquivo/</code>.");
    });

    lista.appendChild(item);
  });
}

async function moverBanner(id, delta) {
  await api("POST", "/api/banner/" + id + "/mover", { delta });
  await carregar();
}

$("#entradaBanner").addEventListener("change", async (e) => {
  const ficheiro = e.target.files[0];
  e.target.value = "";
  if (!ficheiro) return;
  const dados = new FormData();
  dados.append("arquivo", ficheiro);
  aviso("Foto wird gesendet…");
  try {
    const r = await api("POST", "/api/banner", dados);
    await carregar();
    aviso("Foto zum Banner hinzugefügt. Richten Sie sie bei Bedarf aus.");
    const novo = DADOS.banners.find((b) => b.id === r.banner.id);
    if (novo) abrirCrop(novo);
  } catch (erro) {
    aviso("Fehlgeschlagen: " + erro.message, true);
  }
});

// ------------------------------------------------------- editor de moldura

let crop = { zoom: 1, x: 0.5, y: 0.42 };
let bannerEdit = null;
let natural = { w: 1, h: 1 };
const PONTEIRO = { x0: 0, y0: 0, k: 1, vw: 0, vh: 0 };
let arrastando = null;

function escalaBase() {
  return Math.max(TAM_BANNER.w / natural.w, TAM_BANNER.h / natural.h);
}

function limitar(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function renderCrop() {
  const moldura = $("#moldura");
  const largF = moldura.clientWidth;
  if (!largF) return;

  const escala = escalaBase() * crop.zoom;
  const k = escala * largF / TAM_BANNER.w;   // px de tela por px do original
  const vw = TAM_BANNER.w / escala;
  const vh = TAM_BANNER.h / escala;

  const x0 = limitar(crop.x * natural.w - vw / 2, 0, Math.max(0, natural.w - vw));
  const y0 = limitar(crop.y * natural.h - vh / 2, 0, Math.max(0, natural.h - vh));

  const img = $("#molduraImagem");
  img.style.width = natural.w * k + "px";
  img.style.height = natural.h * k + "px";
  img.style.left = -x0 * k + "px";
  img.style.top = -y0 * k + "px";

  PONTEIRO.x0 = x0;
  PONTEIRO.y0 = y0;
  PONTEIRO.k = k;
  PONTEIRO.vw = vw;
  PONTEIRO.vh = vh;
}

function atualizarZoom() {
  $("#zoomRange").value = crop.zoom;
  $("#zoomValor").textContent = Math.round(crop.zoom * 100) + "%";
}

async function abrirCrop(b) {
  bannerEdit = b;
  crop = { zoom: b.crop.zoom || 1, x: b.crop.x ?? 0.5, y: b.crop.y ?? 0.42 };
  $("#legendaInput").value = b.legenda || "";

  const img = $("#molduraImagem");
  const carregada = new Promise((ok, falha) => {
    img.onload = ok;
    img.onerror = falha;
    img.src = urlOriginal(b.original);
  });
  try {
    await carregada;
  } catch {
    aviso("Das Originalfoto konnte nicht geöffnet werden.", true);
    return;
  }
  natural = { w: img.naturalWidth, h: img.naturalHeight };
  $("#modal").hidden = false;
  atualizarZoom();
  requestAnimationFrame(renderCrop);
}

function fecharCrop() {
  $("#modal").hidden = true;
  bannerEdit = null;
}

$("#fecharModal").addEventListener("click", fecharCrop);
$("#cancelarCrop").addEventListener("click", fecharCrop);

$("#zoomRange").addEventListener("input", (e) => {
  crop.zoom = limitar(parseFloat(e.target.value), 1, 6);
  atualizarZoom();
  renderCrop();
});
$("#zoomMais").addEventListener("click", () => {
  crop.zoom = limitar(crop.zoom * 1.25, 1, 6);
  atualizarZoom();
  renderCrop();
});
$("#zoomMenos").addEventListener("click", () => {
  crop.zoom = limitar(crop.zoom / 1.25, 1, 6);
  atualizarZoom();
  renderCrop();
});
$("#centrar").addEventListener("click", () => {
  crop.x = 0.5;
  crop.y = 0.5;
  renderCrop();
});

const moldura = $("#moldura");

moldura.addEventListener("pointerdown", (e) => {
  arrastando = { x: e.clientX, y: e.clientY };
  moldura.setPointerCapture(e.pointerId);
});

moldura.addEventListener("pointermove", (e) => {
  if (!arrastando) return;
  const dx = e.clientX - arrastando.x;
  const dy = e.clientY - arrastando.y;
  arrastando = { x: e.clientX, y: e.clientY };

  const { k, vw, vh } = PONTEIRO;
  const x0 = limitar(PONTEIRO.x0 - dx / k, 0, Math.max(0, natural.w - vw));
  const y0 = limitar(PONTEIRO.y0 - dy / k, 0, Math.max(0, natural.h - vh));
  crop.x = (x0 + vw / 2) / natural.w;
  crop.y = (y0 + vh / 2) / natural.h;
  renderCrop();
});

const soltar = () => { arrastando = null; };
moldura.addEventListener("pointerup", soltar);
moldura.addEventListener("pointercancel", soltar);

$("#guardarCrop").addEventListener("click", async () => {
  if (!bannerEdit) return;
  const botao = $("#guardarCrop");
  botao.disabled = true;
  $("#estadoCrop").textContent = "Ausschnitt wird erzeugt…";
  try {
    await api("PATCH", "/api/banner/" + bannerEdit.id, {
      crop: { zoom: crop.zoom, x: crop.x, y: crop.y },
      legenda: $("#legendaInput").value,
    });
    await carregar();
    fecharCrop();
    aviso("Ausrichtung gespeichert, Bannerbild neu erzeugt.");
  } catch (erro) {
    aviso("Fehlgeschlagen: " + erro.message, true);
  } finally {
    botao.disabled = false;
    $("#estadoCrop").textContent = "Foto ziehen, um sie auszurichten";
  }
});

window.addEventListener("resize", () => {
  if (!$("#modal").hidden) renderCrop();
});

// ------------------------------------------------------------------ galerias

let abertas = new Set();     // galerias expandidas (sobrevive ao re-render)
let galeriaAlvo = null;      // galeria que pediu o upload (as entradas são globais)

function renderGalerias() {
  const lista = $("#listaGalerias");
  lista.innerHTML = "";

  if (!DADOS.galerias.length) {
    lista.innerHTML = '<p class="vazio">Noch keine Galerie — legen Sie oben die erste an.</p>';
    return;
  }

  DADOS.galerias.forEach((g) => {
    const detalhes = document.createElement("details");
    detalhes.className = "galeria";
    detalhes.dataset.slug = g.slug;
    detalhes.open = abertas.has(g.slug);

    const capa = g.fotos.length ? urlSite(g.fotos[Math.min(2, g.fotos.length - 1)].miniatura) : "";
    const marca = g.fotos.some((f) => f.ano_marca) ? "" : " · ohne Wasserzeichen";

    detalhes.innerHTML = `
      <summary>
        ${capa ? `<img src="${capa}" alt="">` : '<span></span>'}
        <span>
          <span class="titulo">${g.titulo}</span>
          <span class="sub">${g.data} · ${g.fotos.length} Fotos · /bilder/${g.slug}/${marca}</span>
        </span>
        <span class="acoes" onclick="event.stopPropagation()">
          <button class="btn btn-mini" data-acao="enviar">Fotos senden</button>
          <button class="btn btn-mini" data-acao="pasta">Ordner senden</button>
          <a class="btn btn-mini" href="/site/bilder/${g.slug}/index.html" target="_blank"
             rel="noopener" onclick="event.stopPropagation()">Auf der Website</a>
          ${g.fotos.length ? '<button class="btn btn-mini" data-acao="marca">Wasserzeichen</button>' : ""}
          <button class="btn btn-mini btn-perigo" data-acao="apagar">Ordner löschen</button>
        </span>
      </summary>
      <div class="galeria-corpo">
        <p class="status-upload"></p>
        <div class="grade-fotos"></div>
      </div>`;

    detalhes.addEventListener("toggle", () => {
      if (detalhes.open) abertas.add(g.slug);
      else abertas.delete(g.slug);
    });

    const grade = detalhes.querySelector(".grade-fotos");
    const status = detalhes.querySelector(".status-upload");

    g.fotos.forEach((f, indice) => {
      const celula = document.createElement("div");
      celula.className = "foto";
      celula.innerHTML = `
        <img src="${urlSite(f.miniatura)}" alt="" loading="lazy"
             title="Zum Vergrößern klicken">
        <button class="apagar" title="Foto löschen">×</button>
        <span class="tamanho">${kb(f.bytes)}</span>`;
      celula.querySelector("img").addEventListener("click", () => abrirVisualizador(g, indice));
      celula.querySelector(".apagar").addEventListener("click", async (evento) => {
        evento.stopPropagation();
        if (!confirm("Dieses Foto aus der Galerie löschen?")) return;
        await api("DELETE", `/api/galeria/${g.slug}/fotos/${f.id}`);
        await carregar();
      });
      grade.appendChild(celula);
    });

    const enviar = (modo) => {
      galeriaAlvo = g.slug;
      abertas.add(g.slug);
      detalhes.open = true;
      if (status) status.textContent = "";
      (modo === "pasta" ? $("#entradaPastaGaleria") : $("#entradaFotosGaleria")).click();
    };
    detalhes.querySelector('[data-acao="enviar"]').addEventListener("click", () => enviar("fotos"));
    detalhes.querySelector('[data-acao="pasta"]').addEventListener("click", () => enviar("pasta"));

    const botaoMarca = detalhes.querySelector('[data-acao="marca"]');
    if (botaoMarca) {
      botaoMarca.addEventListener("click", async () => {
        if (!confirm(`Wasserzeichen auf alle ${g.fotos.length} Fotos neu anwenden? ` +
                     "Der Fortschritt erscheint in dieser Zeile.")) return;
        await aplicarMarca(g, botaoMarca, status);
      });
    }

    detalhes.querySelector('[data-acao="apagar"]').addEventListener("click", async () => {
      if (!confirm(`Ordner "${g.slug}" mit ${g.fotos.length} Fotos löschen?`)) return;
      await api("DELETE", "/api/galeria/" + g.slug);
      abertas.delete(g.slug);
      await carregar();
      aviso("Ordner gelöscht.");
    });

    lista.appendChild(detalhes);
  });
}

/* Marca d'água: o servidor trabalha em segundo plano e nós perguntamos o andamento. */
async function aplicarMarca(g, botao, caixa) {
  const total = g.fotos.length;
  const partida = Date.now();
  const rotulo = botao ? botao.textContent : "";
  if (botao) {
    botao.disabled = true;
    botao.textContent = "wird angewendet…";
  }
  bloquearAcoes(true);
  if (caixa) {
    caixa.innerHTML = `<progress max="${total}" value="0"></progress>` +
                      `<span class="progresso-texto">0 / ${total}</span>`;
  }

  try {
    let inicio;
    try {
      inicio = await api("POST", `/api/galeria/${g.slug}/marca`);
    } catch (erro) {
      if (erro.status !== 409) throw erro;
      inicio = { iniciado: true, total };
    }
    if (inicio.demo || !inicio.total) {
      aviso("Statische Demo: hier wird nichts neu verarbeitet.", false, 6000);
      return;
    }
    const barra = caixa && caixa.querySelector("progress");
    const texto = caixa && caixa.querySelector(".progresso-texto");

    let p;
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 700));
      p = await api("GET", `/api/galeria/${g.slug}/marca/progresso`);
      if (barra) barra.value = p.feitas;
      if (botao) botao.textContent = `wird angewendet… ${p.feitas}/${p.total}`;
      if (texto) {
        const decorrido = (Date.now() - partida) / 1000;
        const restante = p.feitas ? Math.round(decorrido / p.feitas * (p.total - p.feitas)) : 0;
        if (p.fase === "site") {
          texto.textContent = `${p.feitas} / ${p.total} · Website wird erzeugt…`;
          if (botao) botao.textContent = "Website wird erzeugt…";
        } else if (p.a_correr) {
          texto.textContent = p.feitas
            ? `${p.feitas} / ${p.total} · ${p.atual} · noch ca. ${restante}s`
            : `${total} Fotos · wird vorbereitet…`;
        } else {
          texto.textContent = `${p.feitas} / ${p.total} in ${p.segundos}s`;
        }
      }
      if (!p.a_correr) break;
    }

    if (p.fase === "erro") {
      aviso("Fehlgeschlagen: " + (p.erro || "unbekannter Fehler"), true, 12000);
    } else {
      const falhas = p.erros.length ? ` · ${p.erros.length} fehlerhaft` : "";
      aviso(`Wasserzeichen auf ${p.marcadas} Fotos angewendet (© HBS ${p.ano})` +
            ` in ${p.segundos}s${falhas}.`);
    }
    await carregar();
  } catch (erro) {
    aviso("Fehlgeschlagen: " + erro.message, true, 12000);
  } finally {
    if (botao) {
      botao.disabled = false;
      botao.textContent = rotulo;
    }
    bloquearAcoes(false);
  }
}

/* As entradas de ficheiro são globais, fora de qualquer <details>: dentro de um
   details fechado o navegador pode ignorar o click programático. */
function ligarEntradasGlobais() {
  [["#entradaFotosGaleria", "fotos"], ["#entradaPastaGaleria", "pasta"]].forEach(([seletor]) => {
    $(seletor).addEventListener("change", (e) => {
      const ficheiros = Array.from(e.target.files);
      e.target.value = "";
      if (!galeriaAlvo || !ficheiros.length) return;
      const caixa = document.querySelector(
        `.galeria[data-slug="${CSS.escape(galeriaAlvo)}"] .status-upload`);
      enviarFotos(galeriaAlvo, ficheiros, caixa);
    });
  });
}

const LOTE = 8;

async function enviarFotos(slug, ficheiros, status) {
  const dizer = (texto) => { if (status) status.textContent = texto; };
  const imagens = ficheiros.filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name));

  if (!imagens.length) {
    const nomes = ficheiros.slice(0, 4).map((f) => f.name).join(", ");
    dizer(`keine gültige Bilddatei in ${ficheiros.length} Dateien (${nomes})`);
    aviso("Nur JPG, PNG und WebP. HEIC (iPhone) muss vorher umgewandelt werden.", true, 9000);
    return;
  }
  const ignorados = ficheiros.length - imagens.length;

  let enviadas = 0;
  let recusadas = 0;
  const t0 = Date.now();
  bloquearAcoes(true);

  for (let i = 0; i < imagens.length; i += LOTE) {
    const lote = imagens.slice(i, i + LOTE);
    const dados = new FormData();
    lote.forEach((f) => dados.append("arquivos", f, f.name));
    dizer(`sende ${Math.min(i + LOTE, imagens.length)}/${imagens.length}…`);
    try {
      const r = await api("POST", `/api/galeria/${slug}/fotos`, dados);
      r.resultados.forEach((res) => (res.ok ? enviadas++ : recusadas++));
    } catch (erro) {
      recusadas += lote.length;
      dizer(`Stapel ${i + 1}–${i + lote.length} fehlgeschlagen: ${erro.message}`);
      aviso("Fehlgeschlagen: " + erro.message, true, 12000);
    }
  }

  const segundos = Math.round((Date.now() - t0) / 1000);
  bloquearAcoes(false);
  await carregar();

  const caixa = document.querySelector(`.galeria[data-slug="${CSS.escape(slug)}"] .status-upload`);
  if (caixa) {
    caixa.textContent = `${enviadas} gesendet, ${recusadas} abgelehnt` +
      (ignorados ? `, ${ignorados} übersprungen` : "") + ` in ${segundos}s`;
  }
  aviso(`${enviadas} Fotos verarbeitet (Wasserzeichen + max. ${kb(LIMITE_FOTO)}).`);
}

// -------------------------------------------------------------- visualizador

let vizGaleria = null;
let vizIndice = 0;

function abrirVisualizador(g, indice) {
  vizGaleria = g;
  vizIndice = indice;
  $("#visualizador").hidden = false;
  mostrarFoto();
}

function mostrarFoto() {
  const f = vizGaleria.fotos[vizIndice];
  const img = $("#vizImagem");
  img.src = urlSite(f.arquivo);
  $("#vizContador").textContent = `${vizIndice + 1} / ${vizGaleria.fotos.length}`;
  const grande = DEMO ? (window.HBS_GRANDES || {})[f.arquivo] : null;
  $("#vizInfo").textContent =
    `${f.largura}×${f.altura} · ${kb(f.bytes)}` +
    (f.ano_marca ? ` · Wasserzeichen © HBS ${f.ano_marca}` : " · ohne Wasserzeichen") +
    (DEMO && grande && !grande.grande ? " · reduziertes Bild (Demo)" : "") +
    (f.adicionado ? ` · hochgeladen ${dataHora(f.adicionado)}` : "");
  $("#vizAnterior").disabled = vizIndice === 0;
  $("#vizProximo").disabled = vizIndice === vizGaleria.fotos.length - 1;
}

function fecharVisualizador() {
  $("#visualizador").hidden = true;
  vizGaleria = null;
}

function fotoAnterior() {
  if (vizIndice > 0) { vizIndice--; mostrarFoto(); }
}

function proximaFoto() {
  if (vizGaleria && vizIndice < vizGaleria.fotos.length - 1) { vizIndice++; mostrarFoto(); }
}

$("#vizFechar").addEventListener("click", fecharVisualizador);
$("#vizAnterior").addEventListener("click", fotoAnterior);
$("#vizProximo").addEventListener("click", proximaFoto);
$("#visualizador").addEventListener("click", (e) => {
  if (e.target.id === "visualizador") fecharVisualizador();
});

document.addEventListener("keydown", (e) => {
  if ($("#visualizador").hidden) return;
  if (e.key === "Escape") fecharVisualizador();
  if (e.key === "ArrowLeft") fotoAnterior();
  if (e.key === "ArrowRight") proximaFoto();
});

$("#formGaleria").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const dados = {
    titulo: form.titulo.value.trim(),
    data: form.data.value,
    slug: form.slug.value.trim() || null,
  };
  try {
    await api("POST", "/api/galeria", dados);
    form.reset();
    await carregar();
    aviso("Ordner angelegt. Jetzt die Fotos senden.");
  } catch (erro) {
    aviso("Fehlgeschlagen: " + erro.message, true);
  }
});

// ------------------------------------------------------------------ publicar

$("#btnPublicar").addEventListener("click", async () => {
  if (!confirm("Website erzeugen und auf GitHub Pages veröffentlichen?")) return;
  const botao = $("#btnPublicar");
  botao.disabled = true;
  botao.textContent = "wird veröffentlicht…";
  try {
    const r = await api("POST", "/api/publicar", {});
    if (r.nada) {
      aviso("Nichts zu veröffentlichen — die Website ist aktuell.");
    } else {
      aviso(`Veröffentlicht: ${r.alterados} Dateien geändert.\n${r.url}`, false, 12000);
    }
  } catch (erro) {
    aviso("Fehlgeschlagen: " + erro.message, true, 15000);
  } finally {
    botao.disabled = false;
    botao.textContent = "Website veröffentlichen";
  }
});

// --------------------------------------------------------------------- abas

$$(".aba").forEach((aba) => {
  aba.addEventListener("click", () => {
    $$(".aba").forEach((a) => a.classList.toggle("ativa", a === aba));
    $$(".painel").forEach((p) => { p.hidden = p.id !== "aba-" + aba.dataset.aba; });
  });
});

// ---------------------------------------------------------------------- fim

// atalhos de endereço: ?aba=galerias e ?editar=b-0003 (útil em demonstração)
async function iniciar() {
  await carregar();
  const params = new URLSearchParams(location.search);
  const aba = params.get("aba");
  if (aba) {
    const botao = $$(".aba").find((b) => b.dataset.aba === aba);
    if (botao) botao.click();
  }
  const alvoMarca = params.get("marca");
  if (alvoMarca) {
    const g = DADOS.galerias.find((x) => x.slug === alvoMarca);
    const linha = document.querySelector(`.galeria[data-slug="${CSS.escape(alvoMarca)}"]`);
    const botaoMarca = linha && linha.querySelector('[data-acao="marca"]');
    if (g && botaoMarca) {
      linha.open = true;
      aplicarMarca(g, botaoMarca, linha.querySelector(".status-upload"));
    }
  }
  const ver = params.get("ver");
  if (ver) {
    const g = DADOS.galerias.find((x) => x.slug === ver);
    if (g && g.fotos.length) abrirVisualizador(g, Number(params.get("foto") || 0));
  }
  const editar = params.get("editar");
  if (editar) {
    const b = DADOS.banners.find((x) => x.id === editar);
    if (b) abrirCrop(b);
  }
}

ligarEntradasGlobais();
iniciar().catch((erro) => aviso("Fehler beim Laden: " + erro.message, true));
