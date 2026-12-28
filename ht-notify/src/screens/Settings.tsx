import { Check, Download, RefreshCw, RotateCcw, ShieldCheck, TriangleAlert, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type BackupData, parseBackup, serializeBackup } from '../domain/backup';
import { LIMITS } from '../domain/limits';
import type { AlertPrefs, IntervalConfig, Theme } from '../domain/types';
import { validateInterval } from '../domain/validation';
import { type Check as DiagnosticCheck, runDiagnostics } from '../pwa/diagnostics';
import { updates } from '../pwa/serviceWorker';
import { useObservable } from '../state/observable';
import { useApp } from '../ui/context';
import { ActionButton, Button, ErrorNote, Field, PageTitle, Section, Segmented, Switch } from '../ui/controls';
import { downloadText, fileStamp } from '../ui/format';
import { IntervalFields } from '../ui/IntervalFields';
import { InstallButton } from '../ui/InstallButton';
import { Confirm } from '../ui/Sheet';

const THEMES: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'auto', label: 'Automático' },
];

function AlertSettings() {
  const { store, state } = useApp();
  const { alerts } = state.settings;
  const update = (patch: Partial<AlertPrefs>) => void store.updateSettings({ alerts: { ...alerts, ...patch } });
  const muted = alerts.silent || !alerts.sound;
  return (
    <Section title="Som e vibração">
      <div>
        <Switch
          label="Notificação silenciosa"
          hint="Chega à bandeja sem som nem vibração."
          checked={alerts.silent}
          onChange={(silent) => update({ silent })}
        />
        <Switch
          label="Som"
          hint="Usa o som padrão do sistema."
          checked={alerts.sound && !alerts.silent}
          disabled={alerts.silent}
          onChange={(sound) => update({ sound })}
        />
        <Switch
          label="Vibração"
          hint={
            muted && !alerts.silent ? 'O navegador não permite vibrar com o som desligado.' : 'Onde houver suporte.'
          }
          checked={alerts.vibrate && !muted}
          disabled={muted}
          onChange={(vibrate) => update({ vibrate })}
        />
      </div>
      <p className="text-sm text-muted">
        O volume, o modo Não perturbe e o canal de notificações do aparelho têm prioridade. Mudanças valem para as
        próximas execuções.
      </p>
    </Section>
  );
}

function IntervalSettings() {
  const { store, state } = useApp();
  const [draft, setDraft] = useState<IntervalConfig>(state.settings.defaultInterval);
  return (
    <Section title="Intervalo sugerido">
      <p className="text-sm text-muted">Preenche cada nova programação.</p>
      <IntervalFields
        interval={validateInterval(draft) === null ? state.settings.defaultInterval : draft}
        onChange={(interval) => {
          setDraft(interval);
          if (validateInterval(interval) === null) void store.updateSettings({ defaultInterval: interval });
        }}
      />
    </Section>
  );
}

const megabytes = (bytes: number) =>
  `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;

interface StorageUsage {
  used: number;
  quota: number;
  persisted: boolean;
}

async function measureStorage(): Promise<StorageUsage | null> {
  if (!('storage' in navigator)) return null;
  const [estimate, persisted] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted()]);
  return { used: estimate.usage ?? 0, quota: estimate.quota ?? 0, persisted };
}

function StorageSettings() {
  const { store, state } = useApp();
  const [usage, setUsage] = useState<StorageUsage | null>(null);

  useEffect(() => {
    measureStorage().then(setUsage, () => {});
  }, []);

  return (
    <Section title="Armazenamento">
      <Field label="Registros mantidos no histórico" hint="Ao passar do limite, os mais antigos saem.">
        {(props) => (
          <select
            {...props}
            className="field"
            value={state.settings.historyLimit}
            onChange={(event) => void store.updateSettings({ historyLimit: Number(event.target.value) })}
          >
            {LIMITS.history.map((limit) => (
              <option key={limit} value={limit}>
                {limit.toLocaleString('pt-BR')}
              </option>
            ))}
          </select>
        )}
      </Field>
      {usage && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {megabytes(usage.used)} em uso de {megabytes(usage.quota)} disponíveis.{' '}
            {usage.persisted && 'Dados protegidos contra limpeza automática.'}
          </p>
          {!usage.persisted && (
            <ActionButton
              icon={ShieldCheck}
              action={async () => {
                const granted = await navigator.storage.persist().catch(() => false);
                store.toasts.show(
                  granted ? 'Dados protegidos' : 'O navegador ainda não liberou. Instale o app e tente de novo.',
                  granted ? 'ok' : 'bad',
                );
                setUsage(await measureStorage());
              }}
            >
              Proteger dados
            </ActionButton>
          )}
        </div>
      )}
    </Section>
  );
}

function BackupSettings() {
  const { store, state } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ data: BackupData; skipped: number } | null>(null);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string>();

  const read = async (file: File) => {
    setError(undefined);
    setPending(null);
    if (file.size > LIMITS.backupBytes) {
      setError('O arquivo é grande demais.');
      return;
    }
    const result = parseBackup(await file.text());
    if (result.ok) setPending(result);
    else setError(result.error);
  };

  return (
    <Section title="Backup">
      <p className="text-sm text-muted">
        Inclui configurações, plataformas, ícones e a programação atual. O histórico tem exportação própria.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          icon={Download}
          onClick={() => {
            const { settings, platforms, program } = state;
            downloadText(
              `ht-notify-backup-${fileStamp(Date.now())}.json`,
              serializeBackup({ settings, platforms, program }, Date.now()),
              'application/json',
            );
          }}
        >
          Exportar backup
        </Button>
        <Button icon={Upload} onClick={() => input.current?.click()}>
          Importar backup
        </Button>
        <Button tone="danger" icon={RotateCcw} onClick={() => setResetting(true)}>
          Redefinir configurações
        </Button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          hidden
          data-testid="backup-file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) read(file).catch(() => setError('Não foi possível ler o arquivo.'));
          }}
        />
      </div>
      <ErrorNote>{error}</ErrorNote>
      {pending && (
        <Confirm
          title="Importar este backup?"
          text={`As configurações atuais serão substituídas por ${pending.data.platforms.length} plataforma(s).${
            pending.skipped > 0 ? ` ${pending.skipped} item(ns) inválido(s) ficarão de fora.` : ''
          }`}
          confirm="Substituir"
          onClose={() => setPending(null)}
          onConfirm={() => void store.replaceConfig(pending.data)}
        />
      )}
      {resetting && (
        <Confirm
          title="Redefinir configurações?"
          text="Plataformas, ícones, preferências e a programação voltam ao padrão. O histórico é mantido."
          confirm="Redefinir"
          onClose={() => setResetting(false)}
          onConfirm={() => void store.resetConfig()}
        />
      )}
    </Section>
  );
}

const CHECK_LOOK = {
  ok: { icon: Check, style: 'text-ok', label: 'Certo' },
  warn: { icon: TriangleAlert, style: 'text-muted', label: 'Atenção' },
  bad: { icon: X, style: 'text-bad', label: 'Problema' },
} as const;

function Diagnostics() {
  const [checks, setChecks] = useState<DiagnosticCheck[]>([]);
  useEffect(() => {
    let alive = true;
    runDiagnostics()
      .then((result) => alive && setChecks(result))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return (
    <Section title="Compatibilidade deste aparelho">
      <ul className="divide-y divide-line">
        {checks.map(({ label, state: level, detail }) => {
          const { icon: Icon, style, label: spoken } = CHECK_LOOK[level];
          return (
            <li key={label} className="flex items-start gap-3 py-3">
              <Icon size={20} className={`mt-0.5 shrink-0 ${style}`} aria-label={spoken} role="img" />
              <span>
                <span className="block font-medium">{label}</span>
                <span className="block text-sm text-muted">{detail}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export function Settings() {
  const { store, state } = useApp();
  const updateReady = useObservable(updates);
  const running = state.run?.status === 'running';
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Configurações" />
      <Section title="Geral">
        <Segmented
          label="Tema"
          value={state.settings.theme}
          options={THEMES}
          onChange={(theme) => void store.updateSettings({ theme })}
        />
        <Field label="Plataforma padrão">
          {(props) => (
            <select
              {...props}
              className="field"
              value={state.settings.activePlatformId}
              onChange={(event) => void store.selectPlatform(event.target.value)}
            >
              {state.platforms.map((platform) => (
                <option key={platform.id} value={platform.id}>
                  {platform.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <p className="text-sm text-muted">Moeda: real brasileiro (R$ 1.234,56).</p>
      </Section>
      <AlertSettings />
      <IntervalSettings />
      <StorageSettings />
      <BackupSettings />
      <Diagnostics key={state.permission} />
      <Section title="Sobre">
        <p className="text-muted">
          HT Notify {__APP_VERSION__}. Tudo fica neste aparelho: nada é enviado para servidores.
        </p>
        <p className="text-muted">
          Os disparos dependem do app aberto. Com ele em segundo plano o sistema pode atrasá-los, e com ele fechado não
          acontecem.
        </p>
        <div className="flex flex-wrap gap-2">
          <InstallButton />
          {updateReady && (
            <Button tone="primary" icon={RefreshCw} disabled={running} onClick={() => updates.apply()}>
              Atualizar agora
            </Button>
          )}
        </div>
      </Section>
    </div>
  );
}
