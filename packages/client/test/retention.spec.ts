import { it, expect } from 'vitest';
import { retention, type VersionRecord } from '@/services/localVersions';
const now = new Date(2026, 5, 8, 15, 30, 30).getTime();
function row(minutes: number, extra: Partial<VersionRecord> = {}): VersionRecord {
  return {
    filePath: 'a',
    size: 1,
    id: String(minutes),
    content: 'x',
    kind: 'minute',
    bucket: 0,
    createdAt: now - minutes * 60000,
    ...extra,
  };
}
it('groups automatic versions every five minutes today, hourly for three days and daily thereafter', () => {
  const ages = [0, 0.01, 9, 9.01, 10, 10.01, 11, 59, 60, 60.01, 65, 1440, 1441, 1500, 6000, 6001];
  expect(
    ages
      .map((n) => row(n))
      .filter(retention(now))
      .map((v) => Number(v.id)),
  ).toEqual([0, 9, 11, 59, 65, 1440, 1500, 6000]);
});
it('preserves checkpoints and newest content even when over budget', () => {
  const keep = retention(now, 1);
  expect(keep(row(0, { checkpoint: 'manual' }))).toBe(true);
  expect(keep(row(1))).toBe(true);
  expect(keep(row(2))).toBe(false);
  expect(keep(row(3, { checkpoint: 'history' }))).toBe(true);
  expect(keep(row(4, { checkpoint: 'ai' }))).toBe(true);
});
it('keeps different drafts apart across midnight', () => {
  const keep = retention(now);
  expect(keep(row(1440, { draftId: 'a' }))).toBe(true);
  expect(keep(row(1441, { draftId: 'b' }))).toBe(true);
  expect(keep(row(1442, { draftId: 'a' }))).toBe(false);
});
it('keeps every accepted model edit independently of ordinary versions and the storage budget', () => {
  const keep = retention(now, 1);
  expect(keep(row(0))).toBe(true);
  expect(keep(row(0.01, { aiModel: 'a' }))).toBe(true);
  expect(keep(row(0.02, { aiModel: 'a' }))).toBe(true);
  expect(keep(row(6000, { aiModel: 'b' }))).toBe(true);
  expect(keep(row(6001, { aiModel: 'a' }))).toBe(true);
});
