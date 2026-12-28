import type { IntervalConfig } from '../domain/types';
import { validateInterval } from '../domain/validation';
import { Chip, ErrorNote, Field, Segmented } from './controls';
import { formatDuration } from './format';
import { DurationInput } from './inputs';
import { QUICK_INTERVALS } from './options';

const INTERVAL_OPTIONS = [
  { value: 'manual', label: 'Manual' },
  { value: 'fixed', label: 'Fixo' },
  { value: 'random', label: 'Aleatório' },
] as const;
export function IntervalFields({
  interval,
  onChange,
}: {
  interval: IntervalConfig;
  onChange: (interval: IntervalConfig) => void;
}) {
  const setMode = (mode: IntervalConfig['mode']) => {
    const base = interval.mode === 'fixed' ? interval.ms : interval.mode === 'random' ? interval.minMs : 30_000;
    if (mode === 'manual') onChange({ mode });
    else if (mode === 'fixed') onChange({ mode, ms: base });
    else onChange({ mode, minMs: base, maxMs: base * 2 });
  };
  return (
    <>
      <Segmented label="Intervalo" hideLabel value={interval.mode} options={INTERVAL_OPTIONS} onChange={setMode} />
      {interval.mode === 'manual' && (
        <p className="text-sm text-muted">Cada notificação sai quando você toca em Disparar, na tela Início.</p>
      )}
      {interval.mode === 'fixed' && (
        <div role="group" aria-label="Opções rápidas de intervalo" className="grid grid-cols-4 gap-2">
          {QUICK_INTERVALS.map(({ ms, name }) => (
            <Chip key={ms} aria-label={name} pressed={interval.ms === ms} onClick={() => onChange({ ...interval, ms })}>
              {formatDuration(ms)}
            </Chip>
          ))}
        </div>
      )}
      {interval.mode === 'fixed' && (
        <Field label="Tempo entre notificações">
          {(props) => (
            <DurationInput
              {...props}
              aria-label="Tempo entre notificações"
              ms={interval.ms}
              onChange={(ms) => onChange({ ...interval, ms })}
            />
          )}
        </Field>
      )}
      {interval.mode === 'random' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mínimo">
            {(props) => (
              <DurationInput
                {...props}
                aria-label="Intervalo mínimo"
                ms={interval.minMs}
                onChange={(minMs) => onChange({ ...interval, minMs })}
              />
            )}
          </Field>
          <Field label="Máximo">
            {(props) => (
              <DurationInput
                {...props}
                aria-label="Intervalo máximo"
                ms={interval.maxMs}
                onChange={(maxMs) => onChange({ ...interval, maxMs })}
              />
            )}
          </Field>
        </div>
      )}
      <ErrorNote>{validateInterval(interval) ?? undefined}</ErrorNote>
    </>
  );
}
