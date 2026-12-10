import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { parseLeg } from '../model/legs';
import type { Leg } from '../model/types';

interface Schema extends DBSchema {
  legs: { key: string; value: Leg };
}

let dbPromise: Promise<IDBPDatabase<Schema>> | undefined;
function db() {
  dbPromise ??= openDB<Schema>('flight-path-visualizer', 1, {
    upgrade(d) {
      d.createObjectStore('legs', { keyPath: 'id' });
    },
  });
  return dbPromise;
}

export async function listLegs(): Promise<Leg[]> {
  return (await db()).getAll('legs');
}
export async function getLeg(id: string): Promise<Leg | undefined> {
  return (await db()).get('legs', id);
}
export async function putLeg(leg: Leg): Promise<void> {
  await (await db()).put('legs', leg);
}
export async function deleteLeg(id: string): Promise<void> {
  await (await db()).delete('legs', id);
}

export interface ExportFile {
  app: 'flight-path-visualizer';
  version: 1;
  exportedAt: string;
  legs: Leg[];
}

export async function exportLegs(): Promise<ExportFile> {
  return { app: 'flight-path-visualizer', version: 1, exportedAt: new Date().toISOString(), legs: await listLegs() };
}

/** Imports legs from parsed JSON (export file or bare array). Same id overwrites. */
export async function importLegs(data: unknown): Promise<{ imported: number; skipped: number }> {
  const list = Array.isArray(data) ? data : (data as ExportFile | undefined)?.legs;
  if (!Array.isArray(list)) throw new Error('Not a flight export file.');
  const d = await db();
  const tx = d.transaction('legs', 'readwrite');
  let imported = 0;
  let skipped = 0;
  for (const item of list) {
    const leg = parseLeg(item);
    if (leg) {
      await tx.store.put(leg);
      imported++;
    } else skipped++;
  }
  await tx.done;
  return { imported, skipped };
}

/** Test helper. */
export async function clearLegs(): Promise<void> {
  await (await db()).clear('legs');
}
