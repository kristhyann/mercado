# Conferência automática do vídeo final, ANTES de entregar.
# uso: python3 conferir_video.py <pasta-do-video>   (lê <pasta>/final.mp4 e <pasta>/capa.jpg)
# Sai com código 1 se algo obrigatório falhar. Não altera nenhum arquivo.
import json, subprocess, sys, os, re
import numpy as np
d = sys.argv[1]; v = os.path.join(d, 'final.mp4'); erros, avisos = [], []
if not os.path.exists(v): print('ERRO sem final.mp4'); sys.exit(1)
pr = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', v], capture_output=True, text=True).stdout)
vs = [s for s in pr['streams'] if s['codec_type'] == 'video']; au = [s for s in pr['streams'] if s['codec_type'] == 'audio']
dur = float(pr['format']['duration'])
if not vs: erros.append('sem faixa de vídeo')
else:
    s = vs[0]; fr = s['r_frame_rate'].split('/'); fps = float(fr[0]) / float(fr[1]); afr = s['avg_frame_rate'].split('/'); afps = float(afr[0]) / max(1, float(afr[1]))
    if (s['width'], s['height']) != (1080, 1920): erros.append(f"resolução {s['width']}x{s['height']} (precisa 1080x1920, 9:16)")
    if abs(fps - 30) > .01 or abs(afps - 30) > .2: erros.append(f'FPS {fps:.2f} / médio {afps:.2f} (precisa 30 constante)')
    if s.get('pix_fmt') != 'yuv420p': erros.append(f"pix_fmt {s.get('pix_fmt')} (precisa yuv420p para tocar em todo celular)")
    if s.get('codec_name') != 'h264': erros.append(f"codec {s.get('codec_name')} (precisa h264)")
if not au: erros.append('sem áudio')
else:
    a = au[0]
    if a.get('codec_name') != 'aac' or a.get('sample_rate') != '48000': avisos.append(f"áudio {a.get('codec_name')} {a.get('sample_rate')} Hz (padrão AAC 48 kHz)")
    if abs(float(a.get('duration', dur)) - float(vs[0].get('duration', dur))) > .3: erros.append('áudio e vídeo com durações diferentes (voz cortada ou tela congelada no fim)')
if not (30 <= dur <= 62): avisos.append(f'duração {dur:.1f} s (ideal 35–50 s; quiz/temas longos até ~60 s)')
# quadros pretos e congelados
out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', v, '-vf', 'blackdetect=d=0.05:pix_th=0.08,freezedetect=n=0.001:d=1.2', '-an', '-f', 'null', '-'], capture_output=True, text=True).stderr
for m in re.finditer(r'black_start:([\d.]+) black_end:([\d.]+)', out): erros.append(f'tela preta {float(m[1]):.2f}–{float(m[2]):.2f} s')
fz = re.findall(r'freeze_start: ([\d.]+)', out); fe = re.findall(r'freeze_end: ([\d.]+)', out)
for i, a0 in enumerate(fz):
    b0 = float(fe[i]) if i < len(fe) else dur
    if b0 < dur - 3.5: avisos.append(f'imagem parada {float(a0):.2f}–{b0:.2f} s (render travou? cena sem movimento?)')
# flicker: brilho médio por quadro (em 64x114) → salto isolado que volta no quadro seguinte
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', v, '-vf', 'scale=64:114,format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, 114, 64).astype(np.float32); Y = fr.mean((1, 2))
for i in range(1, len(Y) - 1):
    a1, a2 = Y[i] - Y[i - 1], Y[i + 1] - Y[i]
    if abs(a1) > 18 and abs(a2) > 18 and a1 * a2 < 0: avisos.append(f'piscada de brilho no quadro {i} ({i / 30:.2f} s): {Y[i - 1]:.0f}→{Y[i]:.0f}→{Y[i + 1]:.0f}')
# quadro duplicado/ausente: diferença zero isolada entre quadros com movimento (render pulou ou repetiu quadro)
df = np.abs(np.diff(fr, axis=0)).mean((1, 2))
for i in range(1, len(df) - 1):
    if df[i] < .02 and df[i - 1] > 1.5 and df[i + 1] > 1.5: avisos.append(f'quadro repetido em {(i + 1) / 30:.2f} s (tranco no movimento)')
# volume
ln = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', v, '-af', 'loudnorm=print_format=json', '-vn', '-f', 'null', '-'], capture_output=True, text=True).stderr
try:
    L = json.loads(ln[ln.rindex('{'):ln.rindex('}') + 1]); I, tp = float(L['input_i']), float(L['input_tp'])
    if abs(I + 14) > 1.5: avisos.append(f'volume {I:.1f} LUFS (padrão -14)')
    if tp > -0.5: avisos.append(f'pico {tp:.1f} dBTP (risco de estalo; use loudnorm TP=-1)')
except Exception: avisos.append('não consegui medir o volume')
# capa
c = os.path.join(d, 'capa.jpg')
if not os.path.exists(c): erros.append('sem capa.jpg (entrega sempre tem capa)')
else:
    from PIL import Image
    if Image.open(c).size != (1080, 1920): erros.append(f'capa {Image.open(c).size} (precisa 1080x1920)')
if not os.path.exists(os.path.join(d, 'titulos.txt')): erros.append('sem titulos.txt')
print(f'CONFERÊNCIA {os.path.basename(os.path.abspath(d))}: {dur:.1f} s, {len(Y)} quadros')
for e in erros: print('ERRO', e)
for a in avisos[:25]: print('AVISO', a)
if len(avisos) > 25: print(f'… +{len(avisos) - 25} avisos')
print('OK' if not erros else 'CORRIGIR antes de entregar'); sys.exit(1 if erros else 0)
