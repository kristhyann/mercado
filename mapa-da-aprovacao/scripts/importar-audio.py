"""Etapa 3. Analisa o áudio enviado pelo usuário e o divide nos trechos do roteiro.
python3 scripts/importar-audio.py DP-TGC-001 caminho/do/audio.mp3 [--modelo ~/.cache/mapa-whisper]

Transcreve com tempos por palavra, compara com o roteiro, corta só no meio das pausas e aplica um único
ganho ao arquivo todo (sem comprimir, acelerar ou tratar a voz). Requer: pip install faster-whisper
"""
import argparse, datetime, difflib, hashlib, json, os, re, subprocess, sys, unicodedata

sys.path.insert(0, os.path.dirname(__file__))
from roteiro import RAIZ, carregar, falar, trechos

FIDELIDADE_MINIMA = 0.85


def norma(p):
    p = unicodedata.normalize("NFD", p.lower())
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in p if unicodedata.category(c) != "Mn"))


def palavras(t):
    return [p for p in (norma(x) for x in t.split()) if p]


def alinhar(roteiro, ditas):
    """Tempo (inicio, fim) de cada palavra do roteiro; as não reconhecidas são interpoladas."""
    tempo = [None] * len(roteiro)
    sm = difflib.SequenceMatcher(None, roteiro, [d[0] for d in ditas], autojunk=False)
    iguais = 0
    for op, a0, a1, b0, b1 in sm.get_opcodes():
        if op == "equal":
            iguais += a1 - a0
            for k in range(a1 - a0):
                tempo[a0 + k] = ditas[b0 + k][1:]
        elif op == "replace":
            ini, fim, n = ditas[b0][1], ditas[b1 - 1][2], a1 - a0
            for k in range(n):
                tempo[a0 + k] = (ini + (fim - ini) * k / n, ini + (fim - ini) * (k + 1) / n)
    for i, t in enumerate(tempo):
        if t is None:
            ant = tempo[i - 1][1] if i else 0.0
            prox = next((x[0] for x in tempo[i + 1:] if x), ant)
            tempo[i] = (ant, max(ant, prox))
    return tempo, iguais / len(roteiro), sm


def main():
    p = argparse.ArgumentParser()
    p.add_argument("id")
    p.add_argument("audio")
    p.add_argument("--modelo", default=os.path.expanduser("~/.cache/mapa-whisper"))
    a = p.parse_args()
    import numpy as np
    from faster_whisper import WhisperModel

    q = carregar(a.id)
    partes = trechos(q)
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.audio]))
    # Decodifica com o FFmpeg: o decodificador próprio do faster-whisper quebra com versões novas do PyAV.
    pcm = subprocess.check_output(["ffmpeg", "-v", "error", "-i", a.audio, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"])
    segs, _ = WhisperModel(a.modelo, compute_type="int8").transcribe(np.frombuffer(pcm, np.float32), language="pt", word_timestamps=True, beam_size=5)
    brutas = [w for s in segs for w in s.words]
    ditas = [(norma(w.word), w.start, w.end) for w in brutas if norma(w.word)]
    if not ditas:
        sys.exit("Nenhuma fala reconhecida no áudio.")
    roteiro, limites = [], []
    for nome, texto in partes:
        ini = len(roteiro)
        roteiro += palavras(texto)
        limites.append((nome, ini, len(roteiro)))
    tempo, fid, sm = alinhar(roteiro, ditas)

    print(f"Duração: {dur:.1f} s | fidelidade ao roteiro: {fid:.0%}\nTranscrição: {''.join(w.word for w in brutas).strip()}")
    for op, a0, a1, b0, b1 in sm.get_opcodes():
        if op != "equal":
            print(f"  diferença em {ditas[min(b0, len(ditas) - 1)][1]:.1f} s: roteiro '{' '.join(roteiro[a0:a1])}' | áudio '{' '.join(d[0] for d in ditas[b0:b1])}'")
    if fid < FIDELIDADE_MINIMA:
        sys.exit("O áudio difere demais do roteiro aprovado. Conferir com o usuário antes de continuar.")

    # Pausas reais: o corte vai para o meio da pausa mais próxima da troca de trecho.
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", a.audio, "-af", "silencedetect=n=-38dB:d=0.08,volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
    ini_s = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", log)]
    fim_s = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
    pausas = [(max(0, i), f) for i, f in zip(ini_s, fim_s + [dur])]
    cortes = [0.0]
    for (_, _, e), (nome, _, _) in zip(limites, limites[1:]):
        alvo = (tempo[e - 1][1] + tempo[e][0]) / 2
        perto = [x for x in pausas if x[0] - 0.35 <= alvo <= x[1] + 0.35]
        if not perto:
            sys.exit(f"Sem pausa para cortar antes de '{nome}' (~{alvo:.1f} s). Cortar aqui comeria a fala: pedir nova geração ou ajustar à mão.")
        i, f = max(perto, key=lambda x: x[1] - x[0])
        cortes.append((i + f) / 2)
    cortes.append(dur)
    if cortes != sorted(cortes):
        sys.exit("Cortes fora de ordem: conferir a transcrição.")

    dest = os.path.join(RAIZ, "public/audio", a.id)
    os.makedirs(dest, exist_ok=True)
    med = subprocess.run(["ffmpeg", "-hide_banner", "-i", a.audio, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", med)[-1])
    pico = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", med)[-1])
    ganho = min(-16 - lufs, -2 - pico)
    saida = {}
    for (nome, i0, i1), c0, c1, (_, texto) in zip(limites, cortes, cortes[1:], partes):
        # Mantém uma respiração curta nas pontas; o resto da pausa vira tempo de cena.
        c0 = max(c0, tempo[i0][0] - 0.25)
        c1 = min(c1, tempo[i1 - 1][1] + 0.35)
        arq = f"audio/{a.id}/{nome}.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a.audio, "-af",
                        f"atrim={c0:.3f}:{c1:.3f},asetpts=PTS-STARTPTS,volume={ganho:.2f}dB,afade=d=0.01,areverse,afade=d=0.01,areverse",
                        "-ar", "48000", os.path.join(RAIZ, "public", arq)], check=True)
        saida[nome] = {"arquivo": arq, "duracao": round(c1 - c0, 3), "texto": texto}
        rel = lambda k: round(tempo[k][0] - c0, 3)
        # Tempo de cada palavra como aparece na tela (sigla na tela = várias palavras faladas).
        alvo = {"gancho": q["gancho"], "questao": q["enunciado"], "fim": q["encerramento"]}.get(nome)
        if nome.startswith("passo"):
            alvo = q["explicacao"][int(nome[5:])]["texto"]
        if alvo:
            k, inicios = i0, []
            for w in alvo.split():
                inicios.append(rel(min(k, i1 - 1)))
                k += len(palavras(falar(w)))
            saida[nome]["palavras"] = inicios
            if nome == "questao":
                blocos = []
                for bloco in texto.split("\n\n")[1:]:
                    blocos.append(rel(k))
                    k += len(palavras(bloco))
                saida[nome]["alternativas"] = blocos if len(blocos) > 1 else blocos * 2
    if saida["convite"]["duracao"] > 9:
        sys.exit("O convite não cabe na contagem de 10 s.")
    json.dump({"origem": os.path.basename(a.audio), "sha256": hashlib.sha256(open(a.audio, "rb").read()).hexdigest(),
               "importado": datetime.date.today().isoformat(), "duracaoOriginal": round(dur, 2), "fidelidade": round(fid, 3),
               "ganhoDb": round(ganho, 2), "trechos": saida},
              open(os.path.join(dest, "narracao.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for n, t in saida.items():
        print(f"  {n:9} {t['duracao']:6.2f} s")


main()
