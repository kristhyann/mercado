import { Download } from 'lucide-react';
import { useState } from 'react';
import { detectGuide, install, INSTALL_STEPS } from '../pwa/install';
import { useObservable } from '../state/observable';
import { Button } from './controls';
import { Sheet } from './Sheet';

/** Some quando o app já está instalado e aberto como aplicativo. */
export function InstallButton({ compact = false }: { compact?: boolean }) {
  const { installed } = useObservable(install);
  const [guide, setGuide] = useState(false);
  if (installed) return null;
  return (
    <>
      <Button
        icon={Download}
        aria-label="Instalar aplicativo"
        className={compact ? 'shrink-0 max-sm:w-12 max-sm:px-0' : ''}
        onClick={() => {
          void install.prompt().then((outcome) => {
            if (outcome === 'unavailable') setGuide(true);
          });
        }}
      >
        <span className={compact ? 'max-sm:hidden' : ''}>Instalar aplicativo</span>
      </Button>
      {guide && (
        <Sheet title="Instalar o HT Notify" onClose={() => setGuide(false)}>
          <ol className="space-y-3">
            {INSTALL_STEPS[detectGuide(navigator.userAgent, navigator.maxTouchPoints)].map((step, index) => (
              <li key={step} className="flex gap-3">
                <span className="font-bold tabular-nums">{index + 1}.</span>
                {step}
              </li>
            ))}
          </ol>
        </Sheet>
      )}
    </>
  );
}
