"""Gera no GitHub as páginas que o admin mexe — sem espelho, só com o estado.

Roda no GitHub Actions a cada commit que altere `verwaltung/estado.json` ou
`media/`. Substitui **apenas** as regiões marcadas:

    <!--HBS:BANNER:INICIO--> … <!--HBS:BANNER:FIM-->      (index.html)
    <!--HBS:BILDER:INICIO--> … <!--HBS:BILDER:FIM-->      (bilder/index.html)
    <!--HBS:GALERIA:INICIO--> … <!--HBS:GALERIA:FIM-->    (bilder/<slug>/index.html)

O resto da página (cabeçalho, menu, texto, rodapé) não é tocado — é o que
mantém isto pequeno e sem risco de estragar as 180 páginas.

Duplicação consciente: as marcas e o HTML têm de coincidir com `_build/retrofit.py`.
Se um dia divergirem, o teste `_tools/testar.py` apanha.
"""
from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ESTADO = RAIZ / "verwaltung" / "estado.json"
BILDER = RAIZ / "bilder"


def esc(texto) -> str:
    return html.escape(str(texto), quote=True)


def prefixo(destino: Path) -> str:
    """Caminho relativo da página até à raiz do site."""
    return "../" * (len(destino.relative_to(RAIZ).parts) - 1)


def carregar() -> dict:
    if not ESTADO.exists():
        print(f"sem estado em {ESTADO}")
        sys.exit(1)
    return json.loads(ESTADO.read_text(encoding="utf-8"))


def ordenadas(estado: dict) -> list[dict]:
    def chave(g: dict) -> tuple[int, int]:
        try:
            numero = int(str(g.get("data") or "0").replace("-", ""))
        except ValueError:
            numero = 0
        return (1 if g.get("extra") else 0, -numero)

    return sorted(estado.get("galerias", []), key=chave)


# ------------------------------------------------------------------ banners

def bloco_banner(estado: dict, prefix: str = "") -> str:
    slides = [b for b in estado.get("banners", []) if b.get("ativo", True)]
    figs = []
    for i, b in enumerate(slides):
        foco = round(float(b.get("crop", {}).get("y", 0.42)) * 100, 1)
        pos = f' style="object-position:50% {foco}%"'
        fonte = prefix + esc(b.get("arquivo_site", ""))
        if i < 3:
            ansioso = ' fetchpriority="high"' if i == 0 else ""
            img = (f'<img src="{fonte}" alt="{esc(b.get("legenda", ""))}"{ansioso}{pos} '
                   f'decoding="async">')
        else:
            img = (f'<img data-src="{fonte}" alt="{esc(b.get("legenda", ""))}"{pos} '
                   f'decoding="async">')
        ativo = " is-active" if i == 0 else ""
        figs.append(f'<figure class="slide{ativo}">{img}'
                    f'<figcaption>{esc(b.get("legenda", ""))}</figcaption></figure>')

    dots = "".join(f'<button type="button" class="dot{" is-active" if i == 0 else ""}" '
                   f'aria-label="Bild {i + 1}"></button>' for i in range(len(slides)))
    return (f'<section class="banner" aria-label="Bilder aus dem Verein">'
            f'<div class="banner__track">{"".join(figs)}</div>'
            f'<div class="banner__dots">{dots}</div>'
            f'<div class="banner__arrows">'
            f'<button type="button" class="arrow" data-dir="-1" aria-label="Vorheriges Bild">‹</button>'
            f'<button type="button" class="arrow" data-dir="1" aria-label="Nächstes Bild">›</button>'
            f'</div></section>')


# ------------------------------------------------------------------ galerias

def bloco_galeria(galeria: dict, destino: Path) -> str:
    prefix = prefixo(destino)
    fotos = galeria.get("fotos", [])
    cartoes = "".join(
        f'<a class="ph" href="{prefix}{esc(f["arquivo"])}" target="_blank" rel="noopener">'
        f'<img src="{prefix}{esc(f["miniatura"])}" alt="" loading="lazy" decoding="async"></a>'
        for f in fotos)
    return (f'<p class="lede">{len(fotos)} Bilder · '
            f'<a href="{prefix}bilder/index.html">zurück zur Übersicht</a></p>'
            f'<div class="gallery">{cartoes}</div>')


def cartao(galeria: dict, prefix: str) -> str:
    fotos = galeria.get("fotos", [])
    capa = (f'{prefix}{esc(fotos[min(2, len(fotos) - 1)]["miniatura"])}' if fotos
            else f'{prefix}assets/sem-foto.svg')
    legenda = f'{len(fotos)} Bilder' if fotos else "noch keine Bilder"
    return (f'<a class="album" href="{prefix}bilder/{esc(galeria["slug"])}/index.html">'
            f'<img src="{capa}" alt="" loading="lazy" decoding="async">'
            f'<span><strong>{esc(galeria["titulo"])}</strong>'
            f'<small>{legenda}</small></span></a>')


def bloco_bilder(estado: dict) -> str:
    prefix = prefixo(RAIZ / "bilder" / "index.html")
    galerias = ordenadas(estado)
    principais = [g for g in galerias if not g.get("extra")]
    extras = [g for g in galerias if g.get("extra")]
    texto = (f'<p class="lede">Bilder aus dem Verein — {len(principais)} Galerien, '
             f'von 2012 bis heute.</p>'
             f'<div class="albums">{"".join(cartao(g, prefix) for g in principais)}</div>')
    if extras:
        texto += ('<h2>Aus dem Jubiläumsjahr 2025</h2>'
                  f'<div class="albums">{"".join(cartao(g, prefix) for g in extras)}</div>')
    return texto


# --------------------------------------------------------------------- páginas

def substituir(texto: str, marca: str, novo: str) -> str:
    padrao = re.compile(rf"(<!--HBS:{marca}:INICIO-->).*?(<!--HBS:{marca}:FIM-->)", re.S)
    if not padrao.search(texto):
        raise SystemExit(f"marca {marca} não encontrada")
    return padrao.sub(lambda m: m.group(1) + novo + m.group(2), texto, count=1)


def escrever(destino: Path, texto: str) -> bool:
    if destino.exists() and destino.read_text(encoding="utf-8") == texto:
        return False
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(texto, encoding="utf-8")
    return True


def pagina_nova(galeria: dict, modelo: Path, destino: Path) -> str:
    """Cria a página de uma galeria nova a partir de uma existente.

    Copia a estrutura (cabeçalho, menu, rodapé) e troca o que identifica a
    página: título, migalhas, `<title>` e o item ativo da lista lateral.
    """
    texto = modelo.read_text(encoding="utf-8")
    modelo_slug = modelo.parent.name
    titulo = galeria["titulo"]
    prefix = prefixo(destino)

    texto = re.sub(r"<title>.*?</title>", f"<title>{esc(titulo)} — HBS</title>", texto, count=1)
    texto = re.sub(r"<h1>.*?</h1>", f"<h1>{esc(titulo)}</h1>", texto, count=1)
    # migalhas: o último item passa a ser o novo título
    texto = re.sub(r'(<nav class="breadcrumb".*?</nav>)',
                   lambda m: re.sub(r"<span[^>]*>[^<]*</span>\s*$",
                                    f"<span>{esc(titulo)}</span>", m.group(1), count=1),
                   texto, count=1, flags=re.S)
    # lista lateral: tira o ativo do modelo e põe no novo
    texto = texto.replace(f'<li class=is-active><a href="{prefix}bilder/{modelo_slug}/index.html">',
                          f'<li><a href="{prefix}bilder/{modelo_slug}/index.html">')
    texto = texto.replace(f'<li><a href="{prefix}bilder/{esc(galeria["slug"])}/index.html">',
                          f'<li class=is-active><a href="{prefix}bilder/{esc(galeria["slug"])}/index.html">')
    return substituir(texto, "GALERIA", bloco_galeria(galeria, destino))


def main() -> int:
    estado = carregar()
    mudou = 0

    # o banner aparece em TODAS as páginas: trocar em cada uma que tenha a marca
    for pagina in RAIZ.rglob("*.html"):
        if "verwaltung" in pagina.parts or "_tools" in pagina.parts:
            continue
        texto = pagina.read_text(encoding="utf-8")
        if "HBS:BANNER:INICIO" not in texto:
            continue
        banner = bloco_banner(estado, prefixo(pagina))
        mudou += escrever(pagina, substituir(texto, "BANNER", banner))

    indice = BILDER / "index.html"
    if indice.exists():
        texto = indice.read_text(encoding="utf-8")
        mudou += escrever(indice, substituir(texto, "BILDER", bloco_bilder(estado)))

    existentes = sorted(p for p in BILDER.glob("*/index.html"))
    modelo = existentes[0] if existentes else None
    if modelo is None:
        print("sem página modelo para criar galerias novas")
        return 1

    for galeria in estado.get("galerias", []):
        destino = BILDER / galeria["slug"] / "index.html"
        if destino.exists():
            texto = destino.read_text(encoding="utf-8")
            if "HBS:GALERIA:INICIO" in texto:
                mudou += escrever(destino, substituir(texto, "GALERIA",
                                                      bloco_galeria(galeria, destino)))
        else:
            mudou += escrever(destino, pagina_nova(galeria, modelo, destino))

    admin = RAIZ / "verwaltung" / "admin.json"
    if admin.exists():
        resumo = {
            "banners": len(estado.get("banners", [])),
            "galerias": len(estado.get("galerias", [])),
            "fotos": sum(len(g.get("fotos", [])) for g in estado.get("galerias", [])),
        }
        mudou += escrever(admin, json.dumps(resumo, ensure_ascii=False, indent=1) + "\n")

    print(f"páginas alteradas: {mudou}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
