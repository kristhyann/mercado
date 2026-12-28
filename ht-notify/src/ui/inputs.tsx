import { useState } from 'react';
import { formatCents, parseCents } from '../domain/money';

interface InputA11y {
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string | undefined;
  'aria-label'?: string;
}

interface MoneyInputProps extends InputA11y {
  cents: number;
  onChange: (cents: number) => void;
  onEnter?: () => void;
  className?: string;
}

/** Digitação no padrão dos apps brasileiros: 1990 vira R$ 19,90. Nunca passa por decimal. */
export function MoneyInput({ cents, onChange, onEnter, className = 'field', ...a11y }: MoneyInputProps) {
  return (
    <input
      {...a11y}
      className={`${className} tabular-nums`}
      inputMode="numeric"
      autoComplete="off"
      value={formatCents(cents)}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '').slice(-11);
        onChange(Number.parseInt(digits || '0', 10));
      }}
      onPaste={(event) => {
        const pasted = parseCents(event.clipboardData.getData('text'));
        if (pasted !== null) {
          event.preventDefault();
          onChange(pasted);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && onEnter) {
          event.preventDefault();
          onEnter();
        }
      }}
    />
  );
}

interface NumberInputProps extends InputA11y {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number | 'any';
  className?: string;
}

/** Permite apagar o campo enquanto digita; vazio vira NaN e a validação acusa. */
export function NumberInput({ value, onChange, min, max, step = 1, className = 'field', ...a11y }: NumberInputProps) {
  return (
    <input
      {...a11y}
      type="number"
      inputMode="numeric"
      className={`${className} tabular-nums`}
      min={min}
      max={max}
      step={step}
      value={Number.isNaN(value) ? '' : value}
      onChange={(event) => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
    />
  );
}

const UNITS = [
  { ms: 1_000, label: 'segundos' },
  { ms: 60_000, label: 'minutos' },
  { ms: 3_600_000, label: 'horas' },
] as const;

/** A maior unidade que representa o tempo sem fração. */
const bestUnit = (ms: number): number => UNITS.findLast((unit) => ms >= unit.ms && ms % unit.ms === 0)?.ms ?? 1_000;

interface DurationInputProps extends InputA11y {
  ms: number;
  onChange: (ms: number) => void;
}

export function DurationInput({ ms, onChange, 'aria-label': label = 'Intervalo', ...a11y }: DurationInputProps) {
  const [unit, setUnit] = useState(() => bestUnit(ms));
  const [known, setKnown] = useState(ms);
  if (!Object.is(known, ms)) {
    // Mudou por fora (opção rápida, backup): escolhe a unidade que lê melhor.
    setKnown(ms);
    setUnit(bestUnit(ms));
  }
  const emit = (next: number) => {
    setKnown(next);
    onChange(next);
  };
  return (
    <div className="flex gap-2">
      <NumberInput
        {...a11y}
        aria-label={label}
        min={0}
        max={86_400}
        step="any"
        value={Number.isNaN(ms) ? ms : Number((ms / unit).toFixed(2))}
        onChange={(amount) => emit(Math.round(amount * unit))}
      />
      <select
        aria-label={`Unidade: ${label}`}
        className="field w-32!"
        value={unit}
        onChange={(event) => {
          const next = Number(event.target.value);
          setUnit(next);
          emit(Math.round((ms / unit) * next));
        }}
      >
        {UNITS.map((option) => (
          <option key={option.ms} value={option.ms}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
