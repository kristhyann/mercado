import { Copy, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { newPlatform } from '../domain/defaults';
import { LIMITS } from '../domain/limits';
import { DEFAULT_MESSAGE, renderMessage, VARIABLES } from '../domain/message';
import { formatCents, isValidCents } from '../domain/money';
import { newId } from '../domain/random';
import { cleanText } from '../domain/text';
import type { Platform } from '../domain/types';
import { KIND_LABEL } from '../domain/events';
import { useApp } from '../ui/context';
import { Button, Field, IconButton, PageTitle, Segmented } from '../ui/controls';
import { formatDateTime } from '../ui/format';
import { IconPicker } from '../ui/IconPicker';
import { MoneyInput } from '../ui/inputs';
import { NotificationPreview, PlatformAvatar } from '../ui/platform';
import { Confirm, Sheet } from '../ui/Sheet';

const COLORS = ['#1f7a5c', '#0b57d0', '#7a3fc0', '#c2185b', '#d1490c', '#f2b705', '#37474f', '#111111'];

const KIND_OPTIONS = [
  { value: 'sale', label: KIND_LABEL.sale },
  { value: 'commission', label: KIND_LABEL.commission },
] as const;

function PlatformEditor({ initial, isNew, onClose }: { initial: Platform; isNew: boolean; onClose: () => void }) {
  const { store } = useApp();
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const patch = (change: Partial<Platform>) => setDraft((current) => ({ ...current, ...change }));

  const nameError = cleanText(draft.name, LIMITS.platformName) ? undefined : 'Dê um nome à plataforma.';
  const valueError = isValidCents(draft.defaultValueCents)
    ? undefined
    : `Use um valor entre ${formatCents(LIMITS.cents.min)} e ${formatCents(LIMITS.cents.max)}.`;

  const save = async () => {
    setSubmitted(true);
    if (nameError || valueError) return;
    setSaving(true);
    const saved = await store.savePlatform({
      ...draft,
      name: cleanText(draft.name, LIMITS.platformName),
      defaultTitle: cleanText(draft.defaultTitle, LIMITS.title),
      defaultMessage: cleanText(draft.defaultMessage, LIMITS.message) || DEFAULT_MESSAGE,
      updatedAt: Date.now(),
    });
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <Sheet
      title={isNew ? 'Nova plataforma' : 'Editar plataforma'}
      onClose={onClose}
      dismissable={false}
      footer={
        <>
          <Button onClick={onClose}>Descartar</Button>
          <Button tone="primary" busy={saving} onClick={() => void save()}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <IconPicker platform={{ ...draft, name: draft.name || '?' }} onChange={(icon) => patch({ icon })} />
        <Field label="Nome" error={submitted ? nameError : undefined}>
          {(props) => (
            <input
              {...props}
              className="field"
              maxLength={LIMITS.platformName}
              value={draft.name}
              onChange={(event) => patch({ name: event.target.value })}
            />
          )}
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Cor de identificação</legend>
          <div className="flex flex-wrap items-center gap-2">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Cor ${color}`}
                aria-pressed={draft.color === color}
                onClick={() => patch({ color })}
                style={{ backgroundColor: color }}
                className="size-10 rounded-full border border-control ring-offset-2 ring-offset-surface aria-pressed:ring-3 aria-pressed:ring-ink"
              />
            ))}
            <label className="flex h-10 items-center gap-2 text-sm font-medium">
              <input
                type="color"
                value={draft.color}
                onChange={(event) => patch({ color: event.target.value })}
                className="size-10 rounded-lg"
              />
              Outra
            </label>
          </div>
        </fieldset>
        <Field label="Título da notificação" hint="Deixe em branco para usar o nome da plataforma.">
          {(props) => (
            <input
              {...props}
              className="field"
              maxLength={LIMITS.title}
              placeholder={draft.name}
              value={draft.defaultTitle}
              onChange={(event) => patch({ defaultTitle: event.target.value })}
            />
          )}
        </Field>
        <Field label="Mensagem padrão" hint={`Campos automáticos: ${VARIABLES.join(' ')}`}>
          {(props) => (
            <textarea
              {...props}
              className="field h-auto! py-3"
              rows={2}
              maxLength={LIMITS.message}
              value={draft.defaultMessage}
              onChange={(event) => patch({ defaultMessage: event.target.value })}
            />
          )}
        </Field>
        <Segmented
          label="Tipo de recebimento padrão"
          value={draft.defaultKind}
          options={KIND_OPTIONS}
          onChange={(defaultKind) => patch({ defaultKind })}
        />
        <Field label="Valor padrão" error={valueError}>
          {(props) => (
            <MoneyInput
              {...props}
              cents={draft.defaultValueCents}
              onChange={(defaultValueCents) => patch({ defaultValueCents })}
            />
          )}
        </Field>
        <NotificationPreview
          platform={{ ...draft, name: draft.name || '?' }}
          content={renderMessage({
            platform: draft,
            event: 'pix_approved',
            kind: draft.defaultKind,
            valueCents: draft.defaultValueCents,
            orderCode: 'DEMO0000EXEMPLO',
            customMessage: '',
          })}
        />
      </div>
    </Sheet>
  );
}

export function Platforms() {
  const { store, state } = useApp();
  const [editing, setEditing] = useState<{ platform: Platform; isNew: boolean } | null>(null);
  const [deleting, setDeleting] = useState<Platform | null>(null);
  const activeId = state.settings.activePlatformId;

  return (
    <>
      <PageTitle
        title="Plataformas"
        aside={
          <Button
            tone="primary"
            icon={Plus}
            disabled={state.platforms.length >= LIMITS.platforms}
            onClick={() => setEditing({ platform: { ...newPlatform(newId(), Date.now()), name: '' }, isNew: true })}
          >
            Nova
          </Button>
        }
      />
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
        {state.platforms.map((platform) => (
          <li key={platform.id} className="py-3" data-testid="platform">
            <div className="flex items-center gap-3">
              <PlatformAvatar platform={platform} size={44} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{platform.name}</p>
                <p className="text-sm text-muted">
                  {KIND_LABEL[platform.defaultKind]},{' '}
                  <span className="whitespace-nowrap">{formatCents(platform.defaultValueCents)}</span>
                </p>
              </div>
              {platform.id === activeId && (
                <span className="shrink-0 rounded-full bg-sunken px-3 py-1 text-sm font-semibold">Padrão</span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <p className="text-xs text-muted">
                Criada em {formatDateTime(platform.createdAt)}, editada em {formatDateTime(platform.updatedAt)}
              </p>
              <div className="-mr-2 ml-auto flex flex-wrap justify-end">
                <IconButton
                  icon={Star}
                  label={`Usar ${platform.name} como padrão`}
                  disabled={platform.id === activeId}
                  onClick={() => void store.selectPlatform(platform.id)}
                />
                <IconButton
                  icon={Pencil}
                  label={`Editar ${platform.name}`}
                  onClick={() => setEditing({ platform, isNew: false })}
                />
                <IconButton
                  icon={Copy}
                  label={`Duplicar ${platform.name}`}
                  onClick={() => void store.duplicatePlatform(platform)}
                />
                <IconButton
                  icon={Trash2}
                  label={`Excluir ${platform.name}`}
                  disabled={state.platforms.length === 1}
                  onClick={() => setDeleting(platform)}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
      {editing && <PlatformEditor initial={editing.platform} isNew={editing.isNew} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm
          title={`Excluir ${deleting.name}?`}
          text="Os registros do histórico são mantidos, e uma execução em andamento segue com a cópia que ela guardou."
          confirm="Excluir"
          onClose={() => setDeleting(null)}
          onConfirm={() => void store.deletePlatform(deleting.id)}
        />
      )}
    </>
  );
}
