import { ChevronDown, Check } from 'lucide-react';
import { useState } from 'react';
import type { NotificationContent } from '../domain/message';
import { firstGrapheme } from '../domain/text';
import type { Platform } from '../domain/types';
import { useApp } from './context';
import { Sheet } from './Sheet';

/** Preto ou branco, o que tiver mais contraste sobre a cor da plataforma. */
export function readableOn(hex: string): string {
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

type AvatarSource = Pick<Platform, 'name' | 'color' | 'icon'>;

export function PlatformAvatar({ platform, size = 44 }: { platform: AvatarSource; size?: number }) {
  const box = { width: size, height: size };
  return platform.icon ? (
    <img src={platform.icon} alt="" style={box} className="shrink-0 rounded-[28%] object-cover" />
  ) : (
    <span
      aria-hidden
      style={{ ...box, backgroundColor: platform.color, color: readableOn(platform.color), fontSize: size * 0.42 }}
      className="grid shrink-0 place-items-center rounded-[28%] font-bold uppercase"
    >
      {firstGrapheme(platform.name)}
    </span>
  );
}

/** Desligado durante uma execução, que segue com a plataforma com que começou. */
export function PlatformSwitcher({ disabled = false }: { disabled?: boolean }) {
  const { store, state } = useApp();
  const [open, setOpen] = useState(false);
  const active = disabled && state.run ? state.run.config.platform : store.platform(state.settings.activePlatformId);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="flex min-h-12 min-w-0 items-center gap-3 rounded-xl py-1 pr-2 text-left transition hover:bg-sunken"
      >
        <PlatformAvatar platform={active} size={40} />
        <span className="min-w-0">
          <span className="sr-only">Trocar plataforma: </span>
          <span className="block truncate text-lg font-bold tracking-tight">{active.name}</span>
        </span>
        {!disabled && <ChevronDown size={18} className="shrink-0 text-muted" aria-hidden />}
      </button>
      {open && (
        <Sheet title="Trocar plataforma" onClose={() => setOpen(false)}>
          <ul className="space-y-1">
            {state.platforms.map((platform) => (
              <li key={platform.id}>
                <button
                  type="button"
                  aria-pressed={platform.id === active.id}
                  onClick={() => {
                    void store.selectPlatform(platform.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-sunken"
                >
                  <PlatformAvatar platform={platform} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{platform.name}</span>
                  {platform.id === active.id && <Check size={20} className="text-ok" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}

/** Prévia visual. Usa o mesmo texto da notificação real, mas não passa pelo sistema. */
export function NotificationPreview({ content, platform }: { content: NotificationContent; platform: Platform }) {
  return (
    <figure aria-label="Prévia dentro do aplicativo">
      <div className="flex gap-3 rounded-2xl border border-line bg-surface p-3.5">
        <div className="min-w-0 flex-1">
          <p className="mb-0.5 flex items-center gap-1.5 text-xs text-muted">
            <img src="/icons/icon.svg" alt="" className="size-4 rounded" />
            HT Notify · prévia
          </p>
          <p className="font-semibold break-words" data-testid="preview-title">
            {content.title}
          </p>
          <p className="text-sm break-words whitespace-pre-line text-muted" data-testid="preview-body">
            {content.body}
          </p>
        </div>
        <PlatformAvatar platform={platform} size={40} />
      </div>
    </figure>
  );
}
