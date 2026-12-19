#!/usr/bin/env python3
"""Controle de qualidade de um currículo em PDF.

Uso: python3 curriculos/ferramentas/verificar.py curriculo.pdf

Verifica: integridade do arquivo, tamanho A4, número de páginas, texto
selecionável, fontes incorporadas, texto fora das margens e dados sensíveis
(CPF/RG). Também gera PNGs de cada página (150 dpi) para revisão visual.
"""
import re
import sys

import pymupdf

A4 = (595.0, 842.0)
MARGEM_MIN = 18  # pontos (~6 mm) – nenhum texto deve ficar mais perto da borda


def main(caminho: str) -> int:
    problemas, avisos = [], []
    try:
        doc = pymupdf.open(caminho)
    except Exception as e:  # arquivo corrompido
        print(f"ERRO: PDF ilegível ({e})")
        return 1

    print(f"Arquivo: {caminho}\nPáginas: {doc.page_count}")
    if doc.page_count > 2:
        problemas.append("mais de 2 páginas")
    elif doc.page_count == 2:
        avisos.append("2 páginas — confirme se é realmente necessário")

    texto_total = ""
    for i, pg in enumerate(doc, 1):
        w, h = pg.rect.width, pg.rect.height
        if abs(w - A4[0]) > 2 or abs(h - A4[1]) > 2:
            problemas.append(f"página {i} não é A4 ({w:.0f}x{h:.0f} pt)")
        texto_total += pg.get_text()
        for x0, y0, x1, y1, txt, *_ in pg.get_text("words"):
            if x0 < MARGEM_MIN or y0 < MARGEM_MIN or x1 > w - MARGEM_MIN or y1 > h - MARGEM_MIN:
                problemas.append(f"página {i}: texto encostado/fora da margem: '{txt}'")
                break
        pix = pg.get_pixmap(dpi=150)
        saida = re.sub(r"\.pdf$", "", caminho, flags=re.I) + f"-pagina{i}.png"
        pix.save(saida)
        print(f"Prévia: {saida}")
        if i == doc.page_count and doc.page_count > 1 and len(pg.get_text().strip()) < 200:
            avisos.append(f"página {i} quase vazia — tente caber em uma página")

    if len(texto_total.strip()) < 100:
        problemas.append("texto não selecionável (PDF parece imagem)")

    fontes = {f[3] for pg in doc for f in pg.get_fonts()}
    nao_incorporadas = [f for pg in doc for f in pg.get_fonts() if f[1] == "n/a"]
    print(f"Fontes: {', '.join(sorted(fontes))}")
    if nao_incorporadas:
        problemas.append("há fontes não incorporadas")

    if re.search(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b", texto_total) or re.search(r"\bCPF\b", texto_total, re.I):
        problemas.append("possível CPF no documento")
    if re.search(r"\bRG\b", texto_total):
        problemas.append("possível RG no documento")

    for a in avisos:
        print(f"AVISO: {a}")
    for p in problemas:
        print(f"PROBLEMA: {p}")
    print("RESULTADO:", "REPROVADO" if problemas else "APROVADO")
    return 1 if problemas else 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
