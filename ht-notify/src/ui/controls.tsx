import type { LucideIcon } from 'lucide-react';
import { type ButtonHTMLAttributes, type ReactNode, useId, useState } from 'react';

type Tone = 'primary' | 'plain' | 'quiet' | 'danger' | 'console';

const TONES: Record<Tone, string> = {
  primary: 'bg-signal text-on-signal hover:brightness-95',
  plain: 'border border-control bg-surface text-ink hover:bg-sunken',
  quiet: 'text-ink hover:bg-sunken',
  danger: 'border border-bad text-bad hover:bg-bad/10',
  console: 'bg-white/12 text-white hover:bg-white/20',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: Tone;
  icon?: LucideIcon;
  busy?: boolean;
}

export function Button({ tone = 'plain', icon: Icon, busy, children, className = '', ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled ?? busy}
      aria-busy={busy}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${TONES[tone]} ${className}`}
    >
      {Icon && <Icon size={19} aria-hidden className={busy ? 'animate-pulse' : ''} />}
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
}

export function IconButton({ icon: Icon, label, className = '', ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={`grid size-11 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-sunken hover:text-ink active:scale-95 disabled:pointer-events-none disabled:opacity-40 ${className}`}
    >
      <Icon size={20} aria-hidden />
    </button>
  );
}

/** Botão que bloqueia novos toques até a ação terminar. */
export function ActionButton({
  action,
  ...rest
}: Omit<ButtonProps, 'onClick' | 'busy'> & { action: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      {...rest}
      busy={busy}
      onClick={() => {
        setBusy(true);
        void action().finally(() => setBusy(false));
      }}
    />
  );
}

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | undefined;
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode;
}

export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? 'text-bad' : 'text-muted'}`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function ErrorNote({ children }: { children: string | undefined }) {
  return children ? (
    <p role="alert" className="text-sm text-bad">
      {children}
    </p>
  ) : null;
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  hideLabel?: boolean;
}

/** Radios nativos: setas do teclado e leitores de tela funcionam sem código extra. */
export function Segmented<T extends string>({ label, value, options, onChange, hideLabel }: SegmentedProps<T>) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? 'sr-only' : 'mb-1.5 text-sm font-semibold'}>{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-xl bg-sunken p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 text-center text-sm font-semibold whitespace-nowrap text-muted transition has-checked:bg-surface has-checked:text-ink has-checked:shadow-sm dark:has-checked:bg-[#36434e] has-focus-visible:outline-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  pressed: boolean;
}

/** Atalho que preenche um campo; fica marcado quando o valor atual é o dele. */
export function Chip({ pressed, className = '', ...rest }: ChipProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-pressed={pressed}
      className={`min-h-11 rounded-full border border-control px-3 text-sm font-semibold whitespace-nowrap tabular-nums transition active:scale-95 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-bg ${className}`}
    />
  );
}

interface SwitchProps {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export function Switch({ label, hint, checked, disabled, onChange }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="text-sm text-muted">
            {hint}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full border-2 transition disabled:opacity-40 ${checked ? 'border-ok bg-ok' : 'border-control bg-sunken'}`}
      >
        <span
          className={`absolute top-1 left-1 size-5 rounded-full transition-transform ${checked ? 'translate-x-6 bg-surface' : 'bg-control'}`}
        />
      </button>
    </div>
  );
}

export function PageTitle({ title, note, aside }: { title: string; note?: string; aside?: ReactNode }) {
  return (
    <header className="mb-5 flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
      {aside}
    </header>
  );
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-t border-line py-5 first-of-type:border-t-0 first-of-type:pt-0">
      <div className="mb-3 flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {aside}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}
