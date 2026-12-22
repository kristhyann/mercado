"""Efeitos sonoros sintetizados do zero (sem amostras de terceiros). Saída: public/sons."""
import array, math, os, random, wave

SR = 48000
DEST = os.path.join(os.path.dirname(__file__), "..", "public", "sons")


def salvar(nome, dur, fn, pico=0.8):
    s = [fn(i / SR) for i in range(int(dur * SR))]
    n = int(0.01 * SR)
    for i in range(n):
        s[-1 - i] *= i / n
    m = max(map(abs, s))
    with wave.open(os.path.join(DEST, nome + ".wav"), "wb") as w:
        w.setparams((1, 2, SR, 0, "NONE", ""))
        w.writeframes(array.array("h", [int(x / m * pico * 32767) for x in s]).tobytes())


def tom(f, t, queda, ini=0.0):
    t -= ini
    return 0 if t < 0 else math.sin(2 * math.pi * f * t) * math.exp(-t * queda) * min(1, t / 0.003)


random.seed(7)
filtro = [0.0]


def sopro(t):
    k = 0.03 + 0.12 * math.sin(math.pi * min(1, t / 0.32))
    filtro[0] += k * (random.uniform(-1, 1) - filtro[0])
    return filtro[0] * math.sin(math.pi * min(1, t / 0.32)) ** 2


os.makedirs(DEST, exist_ok=True)
salvar("tique", 0.12, lambda t: tom(1100, t, 55) + 0.4 * tom(2200, t, 90), 0.5)
salvar("tique-final", 0.16, lambda t: tom(1480, t, 38) + 0.4 * tom(2960, t, 70), 0.6)
salvar("acerto", 0.9, lambda t: tom(659.3, t, 6) + tom(830.6, t, 6, 0.09) + tom(987.8, t, 5, 0.18) + 0.3 * tom(1975.5, t, 8, 0.18))
salvar("passagem", 0.32, sopro, 0.7)
salvar("abertura", 0.8, lambda t: tom(110, t, 7) + 0.5 * tom(164.8, t, 7) + 0.25 * tom(659.3, t, 9, 0.05))
