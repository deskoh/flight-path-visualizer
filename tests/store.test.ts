import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearLegs, deleteLeg, exportLegs, getLeg, importLegs, listLegs, putLeg } from '../src/store/legs';
import type { Leg } from '../src/model/types';

const leg = (id: string, over: Partial<Leg> = {}): Leg => ({
  id, from: 'SYD', to: 'SCL', depLocal: '2026-12-10T11:00', arrLocal: '2026-12-10T10:30', createdAt: 1, updatedAt: 1, ...over,
});

describe('leg store', () => {
  beforeEach(() => clearLegs());

  it('adds, edits and deletes', async () => {
    await putLeg(leg('a'));
    await putLeg(leg('b', { to: 'AKL' }));
    expect((await listLegs()).length).toBe(2);
    await putLeg({ ...(await getLeg('b'))!, to: 'MEL', updatedAt: 2 });
    expect((await getLeg('b'))!.to).toBe('MEL');
    await deleteLeg('a');
    expect((await listLegs()).map((l) => l.id)).toEqual(['b']);
  });

  it('round-trips export/import and skips malformed rows', async () => {
    await putLeg(leg('a'));
    const file = await exportLegs();
    await clearLegs();
    const res = await importLegs({ ...file, legs: [...file.legs, { from: 'SYD' }] });
    expect(res).toEqual({ imported: 1, skipped: 1 });
    expect((await getLeg('a'))!.from).toBe('SYD');
    await expect(importLegs({ nope: true })).rejects.toThrow();
  });
});
