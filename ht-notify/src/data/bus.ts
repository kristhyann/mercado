export type Topic = 'config' | 'run' | 'history';

/** Avisa esta aba e as demais que um conjunto de dados mudou no IndexedDB. */
export class Bus {
  private readonly listeners = new Set<(topic: Topic) => void>();
  private readonly channel =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('ht-notify');

  constructor() {
    this.channel?.addEventListener('message', (event: MessageEvent<Topic>) => this.notify(event.data));
  }

  emit(topic: Topic): void {
    this.notify(topic);
    this.channel?.postMessage(topic);
  }

  subscribe(listener: (topic: Topic) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  close(): void {
    this.listeners.clear();
    this.channel?.close();
  }

  private notify(topic: Topic): void {
    for (const listener of this.listeners) listener(topic);
  }
}
