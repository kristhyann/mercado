import { Component, type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, preloadScreens } from './App';
import { destroyDatabase } from './data/db';
import { install } from './pwa/install';
import { updates } from './pwa/serviceWorker';
import { bootApp } from './state/boot';
import { AppContext } from './ui/context';
import { Button } from './ui/controls';
import './styles.css';

function Failure({ title, detail, erase }: { title: string; detail: string; erase?: boolean }) {
  return (
    <main className="mx-auto max-w-md px-6 py-20">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-muted">{detail}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button tone="primary" onClick={() => window.location.reload()}>
          Tentar de novo
        </Button>
        {erase && (
          <Button
            tone="danger"
            onClick={() => {
              if (window.confirm('Apagar todas as plataformas, configurações e o histórico deste aparelho?')) {
                void destroyDatabase().finally(() => window.location.reload());
              }
            }}
          >
            Apagar dados locais
          </Button>
        )}
      </div>
    </main>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <Failure title="Algo deu errado nesta tela" detail="Seus dados continuam salvos. Recarregue para voltar." />
    ) : (
      this.props.children
    );
  }
}

const container = document.getElementById('root');
if (!container) throw new Error('#root ausente');
const root = createRoot(container);

install.listen();
updates.register().catch((error: unknown) => console.error('Falha ao registrar o Service Worker', error));

bootApp().then(
  (store) => {
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <AppContext value={store}>
            <App />
          </AppContext>
        </ErrorBoundary>
      </StrictMode>,
    );
    // Depois da primeira tela, para não disputar rede e processador com ela.
    window.setTimeout(preloadScreens, 4_000);
  },
  (error: unknown) => {
    console.error('Falha ao iniciar', error);
    root.render(
      <Failure
        erase
        title="Não foi possível abrir os dados locais"
        detail="O navegador pode estar em modo privado, sem espaço ou com os dados danificados."
      />,
    );
  },
);
