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
}

/** Digitação no padrão dos apps brasileiros: 1990 vira R$ 19,90. Nunca passa por decimal. */
export function MoneyInput({ cents, onChange, onEnter, ...a11y }: MoneyInputProps) {
  return (
    <input
      {...a11y}
      className="field tabular-nums"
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
}

/** Permite apagar o campo enquanto digita; vazio vira NaN e a validação acusa. */
export function NumberInput({ value, onChange, min, max, ...a11y }: NumberInputProps) {
  return (
    <input
      {...a11y}
      type="number"
      inputMode="numeric"
      className="field tabular-nums"
      min={min}
      max={max}
      step={1}
      value={Number.isNaN(value) ? '' : value}
      onChange={(event) => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
    />
  );
}

const MINUTE = 60_000;

interface DurationInputProps extends InputA11y {
  ms: number;
  onChange: (ms: number) => void;
}

export function DurationInput({ ms, onChange, 'aria-label': label = 'Intervalo', ...a11y }: DurationInputProps) {
  const [unit, setUnit] = useState(ms >= MINUTE && ms % MINUTE === 0 ? MINUTE : 1000);
  return (
    <div className="flex gap-2">
      <NumberInput
        {...a11y}
        aria-label={label}
        min={1}
        max={86_400}
        value={Number.isNaN(ms) ? ms : Number((ms / unit).toFixed(2))}
        onChange={(amount) => onChange(Math.round(amount * unit))}
      />
      <select
        aria-label={`Unidade: ${label}`}
        className="field w-32!"
        value={unit}
        onChange={(event) => {
          const next = Number(event.target.value);
          onChange(Math.round((ms / unit) * next));
          setUnit(next);
        }}
      >
        <option value={1000}>segundos</option>
        <option value={MINUTE}>minutos</option>
      </select>
    </div>
  );
}
