/** The page may only say what the recording holds. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { TOLD } from '../src/data/calls.ts';

const evening = JSON.parse(await readFile(new URL('../src/data/evening.json', import.meta.url)));

test('every call is told, in order, with words that were really said', () => {
  assert.deepEqual(
    TOLD.map((t) => t.name),
    evening.calls.map((c) => c.name),
  );
  TOLD.forEach((t, i) => {
    const turns = evening.calls[i].turns.filter((x) => x.who === 'customer');
    if (t.quote)
      assert.ok(
        turns.some((x) => x.text.includes(t.quote)),
        t.quote,
      );
    if (t.key)
      assert.ok(
        turns.some((x) => x.kind === 'key' && x.text === t.key),
        t.name,
      );
    if (t.missed) assert.equal(turns[0].kind, 'no_answer');
  });
});

test('no technician is in two places at once, at any moment of the evening', () => {
  for (const desk of [evening.before, ...evening.calls.map((c) => c.desk)]) {
    const places = desk.visits
      .filter((v) => v.day)
      .map((v) => `${v.technician_id} ${v.day} ${v.slot}`);
    assert.equal(new Set(places).size, places.length);
  }
});

test('the numbers in the morning are the numbers in the recording', () => {
  const { visits, tomorrow } = evening.calls.at(-1).desk;
  const there = visits.filter((v) => v.day === tomorrow);
  assert.equal(there.filter((v) => v.status === 'confirmed').length, 8);
  assert.equal(there.filter((v) => v.status === 'on_hold').length, 3);
  assert.equal(12 - there.length, 1);
});
