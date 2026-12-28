import { CalendarClock, ChevronDown, Play, Plus, RotateCcw, Send, X } from 'lucide-react';
import { useState } from 'react';
import { EVENTS, eventsForMode, KIND_MODE_LABEL, withKindMode } from '../domain/events';
import { LIMITS } from '../domain/limits';
import { VARIABLES } from '../domain/message';
import { formatCents, isValidCents } from '../domain/money';
import { cleanPrefix } from '../domain/orderCode';
import { projectedDuration, projectedTotal } from '../domain/planner';
import { isOpen } from '../domain/runMachine';
import type { EventId, FirstShot, KindMode, Pick, ValueConfig } from '../domain/types';
import { validateProgram } from '../domain/validation';
import { useApp, useNow } from '../ui/context';
import {
  ActionButton,
  Button,
  Chip,
  ErrorNote,
  Field,
  IconButton,
  PageTitle,
  Section,
  Segmented,
  Switch,
} from '../ui/controls';
import { fileStamp, formatDuration, formatEnd, formatMoneyRange, formatRange } from '../ui/format';
import { IntervalFields } from '../ui/IntervalFields';
import { MoneyInput, NumberInput } from '../ui/inputs';
import { NotificationPreview } from '../ui/platform';
import { previewOf } from '../ui/preview';
import { go } from '../ui/router';

const KIND_OPTIONS = (Object.keys(KIND_MODE_LABEL) as KindMode[]).map((value) => ({
  value,
  label: KIND_MODE_LABEL[value],
}));
const PICK_OPTIONS: { value: Pick; label: string }[] = [
  { value: 'sequence', label: 'Em ordem' },
  { value: 'random', label: 'Aleatório' },
];
const VALUE_OPTIONS = [
  { value: 'fixed', label: 'Fixo' },
  { value: 'random', label: 'Aleatório' },
  { value: 'list', label: 'Lista' },
] as const;
const FIRST_OPTIONS: { value: FirstShot; label: string }[] = [
  { value: 'immediate', label: 'Imediato' },
  { value: 'delayed', label: 'Após o intervalo' },
];
const QUANTITIES = [1, 10, 25, 50, 100];

/** Ao trocar de modo, aproveita o que já foi preenchido. */
function switchValueMode(value: ValueConfig, mode: ValueConfig['mode']): ValueConfig {
  const cents =
    value.mode === 'fixed' ? value.cents : value.mode === 'random' ? value.minCents : (value.cents[0] ?? 1990);
  if (mode === 'fixed') return { mode, cents };
  if (mode === 'random') return { mode, minCents: cents, maxCents: Math.max(9790, cents + 1000) };
  return { mode, cents: [cents], pick: 'sequence' };
}

function ValueFields({ value, onChange }: { value: ValueConfig; onChange: (value: ValueConfig) => void }) {
  const [adding, setAdding] = useState(0);
  return (
    <>
      <Segmented
        label="Modo de valor"
        hideLabel
        value={value.mode}
        options={VALUE_OPTIONS}
        onChange={(mode) => onChange(switchValueMode(value, mode))}
      />
      {value.mode === 'fixed' && (
        <Field label="Valor de cada notificação">
          {(props) => <MoneyInput {...props} cents={value.cents} onChange={(cents) => onChange({ ...value, cents })} />}
        </Field>
      )}
      {value.mode === 'random' && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="Valor mínimo">
            {(props) => (
              <MoneyInput {...props} cents={value.minCents} onChange={(minCents) => onChange({ ...value, minCents })} />
            )}
          </Field>
          <Field label="Valor máximo">
            {(props) => (
              <MoneyInput {...props} cents={value.maxCents} onChange={(maxCents) => onChange({ ...value, maxCents })} />
            )}
          </Field>
        </div>
      )}
      {value.mode === 'list' && <ListFields value={value} adding={adding} setAdding={setAdding} onChange={onChange} />}
    </>
  );
}

function ListFields({
  value,
  adding,
  setAdding,
  onChange,
}: {
  value: Extract<ValueConfig, { mode: 'list' }>;
  adding: number;
  setAdding: (cents: number) => void;
  onChange: (value: ValueConfig) => void;
}) {
  const add = () => {
    if (!isValidCents(adding) || value.cents.length >= LIMITS.valueList) return;
    onChange({ ...value, cents: [...value.cents, adding] });
    setAdding(0);
  };
  return (
    <>
      <ul className="grid gap-2 sm:grid-cols-2">
        {value.cents.map((cents, index) => (
          <li key={index} className="flex gap-1">
            <MoneyInput
              aria-label={`Valor ${index + 1} da lista`}
              cents={cents}
              onChange={(next) => onChange({ ...value, cents: value.cents.with(index, next) })}
            />
            <IconButton
              icon={X}
              label={`Remover ${formatCents(cents)}`}
              onClick={() => onChange({ ...value, cents: value.cents.toSpliced(index, 1) })}
            />
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <MoneyInput aria-label="Novo valor" cents={adding} onChange={setAdding} onEnter={add} />
        <Button icon={Plus} disabled={!isValidCents(adding) || value.cents.length >= LIMITS.valueList} onClick={add}>
          Adicionar
        </Button>
      </div>
      <Segmented
        label="Ordem dos valores"
        value={value.pick}
        options={PICK_OPTIONS}
        onChange={(pick) => onChange({ ...value, pick })}
      />
    </>
  );
}

const toLocalInput = (at: number | null): string => {
  if (at === null || !Number.isFinite(at)) return '';
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${fileStamp(at)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export function Notifications() {
  const { store, state } = useApp();
  const { program, run } = state;
  const now = useNow(5_000);
  const [submitted, setSubmitted] = useState(false);
  const errors = validateProgram(program, now);
  const valid = Object.keys(errors).length === 0;
  const busy = run !== null && isOpen(run.status);
  const platform = store.platform(program.platformId);
  const update = store.updateProgram;
  const available = eventsForMode(program.kindMode);
  const startsAt = program.startAt ?? now;
  const duration = projectedDuration(program.interval, program.quantity, program.firstShot);

  const toggleEvent = (id: EventId, on: boolean) =>
    update({ events: on ? [...program.events, id] : program.events.filter((item) => item !== id) });

  const launch = async () => {
    setSubmitted(true);
    if (valid && (await store.launch())) go('inicio');
  };

  return (
    <>
      <PageTitle
        title="Notificações"
        aside={
          <Button tone="quiet" icon={RotateCcw} aria-label="Nova programação" onClick={store.newProgram}>
            Nova
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
        <aside className="space-y-4 lg:sticky lg:top-8 lg:order-2">
          <NotificationPreview platform={platform} content={previewOf(program, platform)} />
          <ActionButton icon={Send} className="w-full" disabled={!valid && !errors.startAt} action={store.sendTest}>
            Enviar teste pelo sistema
          </ActionButton>
        </aside>

        <div>
          <Section title="Conteúdo">
            <Field label="Plataforma">
              {(props) => (
                <select
                  {...props}
                  className="field"
                  value={platform.id}
                  onChange={(event) => void store.selectPlatform(event.target.value)}
                >
                  {state.platforms.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Segmented
              label="Tipo"
              value={program.kindMode}
              options={KIND_OPTIONS}
              onChange={(kindMode) => update(withKindMode(program, kindMode))}
            />
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold">Eventos</legend>
              <div className="flex flex-wrap gap-2">
                {available.map((id) => (
                  <label
                    key={id}
                    className="flex min-h-11 cursor-pointer items-center rounded-full border border-control px-4 text-sm font-semibold transition has-checked:border-ink has-checked:bg-ink has-checked:text-bg has-focus-visible:outline-2 has-focus-visible:outline-focus"
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={program.events.includes(id)}
                      onChange={(event) => toggleEvent(id, event.target.checked)}
                    />
                    {EVENTS[id].label}
                  </label>
                ))}
              </div>
            </fieldset>
            <ErrorNote>{errors.events}</ErrorNote>
            {program.events.length > 1 && (
              <Segmented
                label="Ordem dos eventos"
                value={program.eventPick}
                options={PICK_OPTIONS}
                onChange={(eventPick) => update({ eventPick })}
              />
            )}
            {program.events.includes('custom') && (
              <Field
                label="Mensagem personalizada"
                error={errors.customMessage}
                hint={`Campos automáticos: ${VARIABLES.join(' ')}`}
              >
                {(props) => (
                  <textarea
                    {...props}
                    rows={2}
                    className="field h-auto! py-3"
                    maxLength={LIMITS.message}
                    value={program.customMessage}
                    onChange={(event) => update({ customMessage: event.target.value })}
                  />
                )}
              </Field>
            )}
          </Section>

          <Section title="Valor">
            <ValueFields value={program.value} onChange={(value) => update({ value })} />
            <ErrorNote>{errors.value}</ErrorNote>
          </Section>

          <Section title="Quantidade">
            <Field
              label="Notificações individuais"
              error={errors.quantity}
              hint={`Até ${LIMITS.quantity.max}. A execução termina sozinha ao completar.`}
            >
              {(props) => (
                <NumberInput
                  {...props}
                  {...LIMITS.quantity}
                  value={program.quantity}
                  onChange={(quantity) => update({ quantity })}
                />
              )}
            </Field>
            <div className="flex flex-wrap gap-2">
              {QUANTITIES.map((quantity) => (
                <Chip
                  key={quantity}
                  pressed={program.quantity === quantity}
                  aria-label={`${quantity} ${quantity === 1 ? 'notificação' : 'notificações'}`}
                  onClick={() => update({ quantity })}
                  className="min-w-14"
                >
                  {quantity}
                </Chip>
              ))}
            </div>
          </Section>

          <Section title="Intervalo e início">
            <IntervalFields interval={program.interval} onChange={(interval) => update({ interval })} />
            {program.interval.mode !== 'manual' && (
              <Segmented
                label="Primeiro disparo"
                value={program.firstShot}
                options={FIRST_OPTIONS}
                onChange={(firstShot) => update({ firstShot })}
              />
            )}
            <Switch
              label="Programar horário de início"
              hint="O app precisa continuar aberto até lá."
              checked={program.startAt !== null}
              onChange={(on) => update({ startAt: on ? Math.ceil((Date.now() + 5 * 60_000) / 60_000) * 60_000 : null })}
            />
            {program.startAt !== null && (
              <Field label="Data e horário" error={errors.startAt}>
                {(props) => (
                  <input
                    {...props}
                    type="datetime-local"
                    className="field"
                    value={toLocalInput(program.startAt)}
                    onChange={(event) => update({ startAt: new Date(event.target.value).getTime() })}
                  />
                )}
              </Field>
            )}
            {duration && !errors.interval && !errors.quantity && !errors.startAt && (
              <dl className="flex justify-between gap-4 rounded-xl bg-sunken px-4 py-3 text-sm" data-testid="forecast">
                <div>
                  <dt className="text-muted">Duração prevista</dt>
                  <dd className="font-bold tabular-nums">{formatRange(duration, formatDuration)}</dd>
                </div>
                <div className="text-right">
                  <dt className="text-muted">Último disparo</dt>
                  <dd className="font-bold tabular-nums">
                    {formatEnd({ min: startsAt + duration.min, max: startsAt + duration.max })}
                  </dd>
                </div>
              </dl>
            )}
          </Section>

          <details className="group border-t border-line" open={errors.order ? true : undefined}>
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-lg font-bold tracking-tight [&::-webkit-details-marker]:hidden">
              Código do pedido
              <ChevronDown size={20} aria-hidden className="text-muted transition group-open:rotate-180" />
            </summary>
            <div className="pb-6">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Prefixo extra" hint="Depois de DEMO e da data.">
                  {(props) => (
                    <input
                      {...props}
                      className="field uppercase"
                      autoComplete="off"
                      autoCapitalize="characters"
                      maxLength={LIMITS.orderPrefix}
                      value={program.order.prefix}
                      onChange={(event) =>
                        update({ order: { ...program.order, prefix: cleanPrefix(event.target.value) } })
                      }
                    />
                  )}
                </Field>
                <Field label="Parte aleatória" error={errors.order} hint="Número de caracteres.">
                  {(props) => (
                    <NumberInput
                      {...props}
                      {...LIMITS.orderLength}
                      value={program.order.length}
                      onChange={(length) => update({ order: { ...program.order, length } })}
                    />
                  )}
                </Field>
              </div>
            </div>
          </details>

          <div className="border-t border-line pt-5">
            {valid && (
              <p className="mb-4 text-muted" data-testid="summary">
                Total simulado previsto:{' '}
                <strong className="text-ink">
                  {formatMoneyRange(projectedTotal(program.value, program.quantity))}
                </strong>
                .
              </p>
            )}
            {submitted && !valid && <ErrorNote>Corrija os campos destacados para continuar.</ErrorNote>}
            {busy && (
              <p className="mb-3 text-sm text-muted">
                Já existe uma execução em aberto. Conclua ou cancele na tela Início para começar outra.
              </p>
            )}
            <ActionButton
              tone="primary"
              className="w-full"
              icon={program.startAt === null ? Play : CalendarClock}
              disabled={busy}
              action={launch}
            >
              {program.startAt === null ? 'Iniciar agora' : 'Programar início'}
            </ActionButton>
          </div>
        </div>
      </div>
    </>
  );
}
