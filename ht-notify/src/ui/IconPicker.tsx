import { ImagePlus, Trash2 } from 'lucide-react';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import type { Platform } from '../domain/types';
import {
  clampCrop,
  type Crop,
  decodeImage,
  drawCrop,
  exportIcon,
  ImageError,
  INITIAL_CROP,
  MAX_ZOOM,
} from '../image/icon';
import { Button, ErrorNote } from './controls';
import { PlatformAvatar } from './platform';
import { Sheet } from './Sheet';

const PREVIEW = 512;

function Cropper({
  image,
  onDone,
  onClose,
}: {
  image: ImageBitmap;
  onDone: (icon: string) => void;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [crop, setCrop] = useState<Crop>(INITIAL_CROP);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (canvas.current) drawCrop(canvas.current, image, crop);
  }, [image, crop]);

  const change = (update: (crop: Crop) => Crop) =>
    setCrop((current) => clampCrop(update(current), image.width, image.height));

  /** Desloca em fração do quadro visível. */
  const pan = (dx: number, dy: number) =>
    change((current) => {
      const side = Math.min(image.width, image.height) / current.zoom;
      return { ...current, x: current.x - (dx * side) / image.width, y: current.y - (dy * side) / image.height };
    });

  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const last = pointers.current.get(event.pointerId);
    if (!last) return;
    const before = spread();
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size > 1) {
      const ratio = before > 0 ? spread() / before : 1;
      change((current) => ({ ...current, zoom: current.zoom * ratio }));
    } else {
      const size = event.currentTarget.clientWidth;
      pan((event.clientX - last.x) / size, (event.clientY - last.y) / size);
    }
  };
  const release = (event: PointerEvent) => pointers.current.delete(event.pointerId);

  return (
    <Sheet
      title="Ajustar imagem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button
            tone="primary"
            onClick={() => {
              try {
                onDone(exportIcon(image, crop));
              } catch (reason) {
                setError(reason instanceof ImageError ? reason.message : 'Não foi possível processar a imagem.');
              }
            }}
          >
            Usar imagem
          </Button>
        </>
      }
    >
      <canvas
        ref={canvas}
        width={PREVIEW}
        height={PREVIEW}
        tabIndex={0}
        role="img"
        aria-label="Recorte da imagem. Arraste, ou use as setas, para enquadrar."
        className="mx-auto block aspect-square w-full max-w-72 cursor-grab touch-none rounded-[28%] bg-sunken active:cursor-grabbing"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(event) => {
          const steps: Record<string, [number, number]> = {
            ArrowLeft: [0.04, 0],
            ArrowRight: [-0.04, 0],
            ArrowUp: [0, 0.04],
            ArrowDown: [0, -0.04],
          };
          const step = steps[event.key];
          if (step) {
            event.preventDefault();
            pan(...step);
          }
        }}
      />
      <label className="mt-5 block text-sm font-semibold">
        Zoom
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          onChange={(event) => {
            const zoom = Number(event.target.value);
            change((current) => ({ ...current, zoom }));
          }}
          className="mt-2 block h-8 w-full accent-signal"
        />
      </label>
      <ErrorNote>{error}</ErrorNote>
    </Sheet>
  );
}

interface IconPickerProps {
  platform: Pick<Platform, 'name' | 'color' | 'icon'>;
  onChange: (icon: string | null) => void;
}

export function IconPicker({ platform, onChange }: IconPickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  // Libera a memória da imagem original ao trocar ou fechar.
  useEffect(() => () => image?.close(), [image]);

  const load = async (file: File) => {
    setLoading(true);
    setError(undefined);
    try {
      setImage(await decodeImage(file));
    } catch (reason) {
      setError(reason instanceof ImageError ? reason.message : 'Não foi possível abrir a imagem.');
    }
    setLoading(false);
  };

  return (
    <div>
      <div className="flex items-center gap-4">
        <PlatformAvatar platform={platform} size={72} />
        <div className="flex flex-wrap gap-2">
          <Button icon={ImagePlus} busy={loading} onClick={() => input.current?.click()}>
            {platform.icon ? 'Trocar ícone' : 'Escolher ícone'}
          </Button>
          {platform.icon && (
            <Button tone="quiet" icon={Trash2} onClick={() => onChange(null)}>
              Remover
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          data-testid="icon-file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Permite escolher o mesmo arquivo de novo.
            event.target.value = '';
            if (file) void load(file);
          }}
        />
      </div>
      <div className="mt-2 space-y-1">
        <ErrorNote>{error}</ErrorNote>
        <p className="text-sm text-muted">
          PNG, JPG ou WEBP de até 10 MB. Aparece no conteúdo da notificação; o ícone do app e o nome do emissor são
          definidos pelo sistema e não mudam.
        </p>
      </div>
      {image && (
        <Cropper
          image={image}
          onClose={() => setImage(null)}
          onDone={(icon) => {
            onChange(icon);
            setImage(null);
          }}
        />
      )}
    </div>
  );
}
