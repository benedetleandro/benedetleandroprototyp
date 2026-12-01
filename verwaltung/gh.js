/* Admin do site HBS — versão que escreve directamente no repositório do GitHub.
 *
 * Sem servidor: o browser lê `verwaltung/estado.json`, comprime e marca as fotos
 * num canvas, e grava tudo por um único commit (Git Data API). O GitHub Actions
 * reconstrói as páginas a seguir.
 *
 * Token: fine-grained PAT com "Contents: Read and write" só neste repositório,
 * guardado no localStorage DESTE browser. Quem tiver o token pode alterar o repo.
 */
"use strict";

const GH = {
  dono: "benedetleandro",
  repo: "benedetleandroprototyp",
  ramo: "main",
  chaveToken: "hbs-gh-token",
  chaveEstado: "hbs-gh-estado",
};

function ghToken() {
  try {
    return localStorage.getItem(GH.chaveToken) || "";
  } catch {
    return "";
  }
}

function ghGuardarToken(token) {
  try {
    if (token) localStorage.setItem(GH.chaveToken, token);
    else localStorage.removeItem(GH.chaveToken);
  } catch {
    /* modo privado */
  }
}

async function ghFetch(rota, opcoes = {}) {
  const cabecalhos = Object.assign(
    { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    opcoes.headers || {},
  );
  const token = ghToken();
  if (token) cabecalhos.Authorization = `Bearer ${token}`;
  const resposta = await fetch(`https://api.github.com${rota}`, { ...opcoes, headers: cabecalhos });
  if (!resposta.ok && resposta.status !== 404) {
    const corpo = await resposta.text();
    throw new Error(`GitHub ${resposta.status}: ${corpo.slice(0, 160)}`);
  }
  return resposta;
}

/* Confirma o token e devolve o utilizador. */
async function ghEntrar(token) {
  ghGuardarToken(token.trim());
  const util = await ghFetch("/user");
  if (!util.ok) {
    ghGuardarToken("");
    throw new Error("Token nicht akzeptiert.");
  }
  const dados = await util.json();
  const repo = await ghFetch(`/repos/${GH.dono}/${GH.repo}`);
  if (!repo.ok) {
    ghGuardarToken("");
    throw new Error("Repository nicht erreichbar.");
  }
  return { utilizador: dados.login, repo: (await repo.json()).full_name };
}

/* Lê o estado: tenta o repositório; sem token usa o cópia local da demo. */
async function ghLerEstado() {
  const guardado = sessionStorage.getItem(GH.chaveEstado);
  if (guardado) {
    try {
      return JSON.parse(guardado);
    } catch {
      sessionStorage.removeItem(GH.chaveEstado);
    }
  }
  const resposta = await ghFetch(
    `/repos/${GH.dono}/${GH.repo}/contents/verwaltung/estado.json?ref=${GH.ramo}`);
  if (resposta.ok) {
    const corpo = await resposta.json();
    const texto = new TextDecoder().decode(
      Uint8Array.from(atob(corpo.content.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
    const estado = JSON.parse(texto);
    sessionStorage.setItem(GH.chaveEstado, JSON.stringify(estado));
    return estado;
  }
  if (window.HBS_DADOS) return window.HBS_DADOS;
  throw new Error("estado.json nicht gefunden.");
}

function ghEsquecerEstado() {
  try {
    sessionStorage.removeItem(GH.chaveEstado);
  } catch {
    /* ignorar */
  }
}

/* Um commit com vários ficheiros (Git Data API): blobs → tree → commit → ref. */
async function ghCommit(mensagem, ficheiros) {
  const ref = await (await ghFetch(`/repos/${GH.dono}/${GH.repo}/git/ref/heads/${GH.ramo}`)).json();
  const base = ref.object.sha;
  const commitBase = await (await ghFetch(
    `/repos/${GH.dono}/${GH.repo}/git/commits/${base}`)).json();

  const entradas = [];
  for (const f of ficheiros) {
    if (f.base64 === null) {
      entradas.push({ path: f.caminho, mode: "100644", type: "blob", sha: null });
      continue;
    }
    const blob = await (await ghFetch(`/repos/${GH.dono}/${GH.repo}/git/blobs`, {
      method: "POST",
      body: JSON.stringify({ content: f.base64, encoding: "base64" }),
    })).json();
    entradas.push({ path: f.caminho, mode: "100644", type: "blob", sha: blob.sha });
  }

  const tree = await (await ghFetch(`/repos/${GH.dono}/${GH.repo}/git/trees`, {
    method: "POST",
    body: JSON.stringify({ base_tree: commitBase.tree.sha, tree: entradas }),
  })).json();

  const novo = await (await ghFetch(`/repos/${GH.dono}/${GH.repo}/git/commits`, {
    method: "POST",
    body: JSON.stringify({ message: mensagem, tree: tree.sha, parents: [base] }),
  })).json();

  await ghFetch(`/repos/${GH.dono}/${GH.repo}/git/refs/heads/${GH.ramo}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: novo.sha }),
  });

  ghEsquecerEstado();
  return novo.sha;
}

/* ----------------------------------------------------- imagem, no browser */

function textoMarca(ano) {
  return `© HBS ${ano || new Date().getFullYear()}`;
}

function desenharMarca(ctx, largura, altura, ano) {
  const tamanho = Math.max(12, Math.round(largura * 0.026));
  ctx.font = `bold ${tamanho}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  const margem = Math.max(5, Math.round(largura * 0.016));
  ctx.lineWidth = Math.max(1, Math.round(tamanho / 14));
  ctx.strokeStyle = "rgba(0,0,0,.85)";
  ctx.fillStyle = "#fff";
  ctx.strokeText(textoMarca(ano), largura - margem, altura - margem);
  ctx.fillText(textoMarca(ano), largura - margem, altura - margem);
}

async function imagemDeFicheiro(ficheiro) {
  const url = URL.createObjectURL(ficheiro);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* Reproduz o que o Pillow fazia: cabe em 500 KB, piso de qualidade 55,
   e só reduz dimensões se nem na mínima couber. */
async function comprimir(canvas, limite = 500 * 1024, minimo = 55, maximo = 88) {
  let largura = canvas.width;
  let altura = canvas.height;
  for (let reducao = 0; reducao <= 6; reducao++) {
    let baixo = minimo;
    let alto = maximo;
    let achado = null;
    while (baixo <= alto) {
      const qualidade = Math.round((baixo + alto) / 2);
      const dados = canvas.toDataURL("image/jpeg", qualidade / 100);
      if (Math.round((dados.length - 23) * 3 / 4) <= limite) {
        achado = { dados, qualidade };
        baixo = qualidade + 1;
      } else {
        alto = qualidade - 1;
      }
    }
    if (achado) return { ...achado, largura, altura, reducoes: reducao };

    largura = Math.round(largura * 0.85);
    altura = Math.round(altura * 0.85);
    const menor = document.createElement("canvas");
    menor.width = largura;
    menor.height = altura;
    menor.getContext("2d").drawImage(canvas, 0, 0, largura, altura);
    canvas = menor;
  }
  return { dados: canvas.toDataURL("image/jpeg", minimo / 100), qualidade: minimo,
           largura, altura, reducoes: 6, acimaDoLimite: true };
}

function base64DeDataUrl(url) {
  return url.slice(url.indexOf(",") + 1);
}

/* Prepara a foto da galeria: marca d'água + limite de 500 KB + miniatura 480 px. */
async function prepararFoto(ficheiro, ano) {
  const img = await imagemDeFicheiro(ficheiro);
  const grande = document.createElement("canvas");
  grande.width = img.naturalWidth;
  grande.height = img.naturalHeight;
  const ctx = grande.getContext("2d");
  ctx.drawImage(img, 0, 0);
  desenharMarca(ctx, grande.width, grande.height, ano);
  const jpg = await comprimir(grande);

  const lado = 480;
  const escala = Math.min(1, lado / grande.width);
  const mini = document.createElement("canvas");
  mini.width = Math.round(grande.width * escala);
  mini.height = Math.round(grande.height * escala);
  mini.getContext("2d").drawImage(grande, 0, 0, mini.width, mini.height);
  const miniJpg = mini.toDataURL("image/jpeg", 0.8);

  return {
    grande: base64DeDataUrl(jpg.dados),
    miniatura: base64DeDataUrl(miniJpg),
    largura: jpg.largura,
    altura: jpg.altura,
    qualidade: jpg.qualidade,
    bytes: Math.round((jpg.dados.length - 23) * 3 / 4),
    reducoes: jpg.reducoes,
  };
}

/* Banner: recorta 2000×667 do original conforme o enquadramento guardado. */
async function prepararBanner(ficheiro, crop) {
  const img = await imagemDeFicheiro(ficheiro);
  const larguraSaida = 2000;
  const alturaSaida = 667;
  const escalaBase = Math.max(larguraSaida / img.naturalWidth, alturaSaida / img.naturalHeight);
  const escala = escalaBase * Math.max(1, crop.zoom || 1);
  const visivelL = larguraSaida / escala;
  const visivelA = alturaSaida / escala;
  const x0 = Math.min(Math.max(0, crop.x * img.naturalWidth - visivelL / 2),
                      Math.max(0, img.naturalWidth - visivelL));
  const y0 = Math.min(Math.max(0, crop.y * img.naturalHeight - visivelA / 2),
                      Math.max(0, img.naturalHeight - visivelA));

  const canvas = document.createElement("canvas");
  canvas.width = larguraSaida;
  canvas.height = alturaSaida;
  canvas.getContext("2d").drawImage(img, x0, y0, visivelL, visivelA, 0, 0, larguraSaida, alturaSaida);
  return base64DeDataUrl(canvas.toDataURL("image/jpeg", 0.84));
}

window.HBS_GH = {
  GH, ghToken, ghGuardarToken, ghEntrar, ghLerEstado, ghEsquecerEstado, ghCommit,
  prepararFoto, prepararBanner, base64DeDataUrl, imagemDeFicheiro,
  ativo: () => Boolean(ghToken()),
};
