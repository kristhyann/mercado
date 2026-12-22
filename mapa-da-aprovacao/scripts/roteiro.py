"""Etapa 1. Gera o roteiro para aprovação e o texto limpo para o ElevenLabs.
python3 scripts/roteiro.py DP-TGC-001 -> roteiros/<ID>.md e roteiros/<ID>-narracao.txt
"""
import json, os, re, sys

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
# Siglas e números escritos como se fala.
PRONUNCIA = [
    (r"\*", ""), (r"\bGCM\b", "gê cê ême"), (r"\bSTJ\b", "ésse tê jota"), (r"\bSTF\b", "ésse tê éfe"),
    (r"\bPIX\b", "pix"), (r"inciso IV\b", "inciso quarto"), (r"inciso II\b", "inciso segundo"),
    (r"parágrafo 2º", "parágrafo segundo"), (r"artigo 4º", "artigo quarto"), (r"[“”]", ""),
]


def falar(t):
    for a, b in PRONUNCIA:
        t = re.sub(a, b, t)
    return t


def carregar(id_):
    banco = json.load(open(os.path.join(RAIZ, "banco/questoes.json"), encoding="utf-8"))
    return next((q for q in banco if q["id"] == id_), None) or sys.exit(f"Questão {id_} não existe.")


def trechos(q):
    """Partes da narração, na ordem falada. O importador de áudio corta exatamente nestes pontos."""
    ce = q["formato"] == "certo_errado"
    certa = next(a for a in q["alternativas"] if a["letra"] == q["gabarito"])
    alts = ["Certo ou errado?"] if ce else [f"Letra {a['letra']}: {a['texto']}." for a in q["alternativas"]]
    r = [
        ("gancho", q["gancho"]),
        ("questao", "\n\n".join([q["enunciado"], *alts])),
        ("convite", "Comente a sua resposta."),
        ("resposta", f"Gabarito: {certa['texto'].lower()}." if ce else f"Gabarito: letra {certa['letra']}."),
        *((f"passo{i}", e["texto"]) for i, e in enumerate(q["explicacao"])),
        ("fim", q["encerramento"]),
    ]
    return [(n, falar(t)) for n, t in r]


def main():
    q = carregar(sys.argv[1])
    ts = trechos(q)
    texto = "\n\n".join(t for _, t in ts) + "\n"
    limpo = lambda t: t.replace("*", "")
    base = os.path.join(RAIZ, "roteiros", q["id"])
    open(base + "-narracao.txt", "w", encoding="utf-8").write(texto)
    nomes = {"porque": "Por que é essa", "pegadinha": "A pegadinha", "fundamento": "O fundamento", "macete": "Para não esquecer"}
    linhas = [
        f"# Roteiro {q['id']} — {q['subassunto']}", "",
        f"{q['disciplina']} · {q['dificuldade']} · questão autoral · conceito: {q['conceito']}", "",
        f"**Gancho:** {limpo(q['gancho'])}", "", f"**Enunciado:** {limpo(q['enunciado'])}", "",
        *[f"- {a['letra']}) {a['texto']}" for a in q["alternativas"]], "",
        "**Contagem:** 10 segundos exatos, com a questão na tela.", "",
        f"**Gabarito:** {q['gabarito']}", "",
        *[f"- **{nomes[e['tipo']]}:** {limpo(e['texto'])}" for e in q["explicacao"]], "",
        f"**CTA:** {q['encerramento']}", "", f"**Fundamento:** {'; '.join(q['referencias'])}", "",
        "## Cenas", "", *([f"- {c}" for c in q["cenas"]] if q.get("cenas") else ["PENDENTE: planejar as cenas antes de apresentar o roteiro."]), "",
        "## Narração", "", f"Arquivo pronto para o ElevenLabs: `{q['id']}-narracao.txt`", "",
    ]
    open(base + ".md", "w", encoding="utf-8").write("\n".join(linhas))
    print("\n".join(linhas), "\n--- NARRAÇÃO ---\n\n" + texto)


if __name__ == "__main__":
    main()
