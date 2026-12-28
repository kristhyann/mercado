import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { HistoryRecord, Platform, Program, Run, Settings } from '../domain/types';

interface Schema extends DBSchema {
  platforms: { key: string; value: Platform };
  kv: { key: string; value: Settings | Program };
  runs: { key: string; value: Run; indexes: { createdAt: number } };
  history: { key: string; value: HistoryRecord; indexes: { at: number; status: string } };
  /** Códigos já usados; sobrevivem à limpeza do histórico para nunca se repetirem. */
  codes: { key: string; value: { code: string } };
}

export type Database = IDBPDatabase<Schema>;
export const DB_NAME = 'ht-notify';

export function openDatabase(name = DB_NAME): Promise<Database> {
  return openDB<Schema>(name, 1, {
    upgrade(db) {
      db.createObjectStore('platforms', { keyPath: 'id' });
      db.createObjectStore('kv');
      db.createObjectStore('runs', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
      const history = db.createObjectStore('history', { keyPath: 'id' });
      history.createIndex('at', 'at');
      history.createIndex('status', 'status');
      db.createObjectStore('codes', { keyPath: 'code' });
    },
    blocking(_current, _blocked, event) {
      // Outra aba precisa atualizar ou apagar o banco: libera em vez de travá-la.
      (event.target as IDBDatabase).close();
    },
  });
}

export const destroyDatabase = (): Promise<void> => deleteDB(DB_NAME);

export function describeStorageError(error: unknown): string {
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  if (name === 'QuotaExceededError') {
    return 'O armazenamento do aparelho está cheio. Limpe o histórico ou libere espaço.';
  }
  if (name === 'InvalidStateError') return 'A conexão com os dados foi encerrada. Recarregue o aplicativo.';
  return 'Não foi possível gravar os dados neste aparelho.';
}
