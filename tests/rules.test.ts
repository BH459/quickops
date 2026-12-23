import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assign, validate, type Agent, type Request } from '../lib/rules';
import { listRequests, openDb, runAssignment } from '../lib/db';

const agent = (id: string, capacity = 3): Agent => ({ id, name: id, skills: ['api'], capacity });
const req = (id: string, o: Partial<Request> = {}): Request =>
  ({ id, title: 'Test', priority: 1, skill: 'api', effortPoints: 2, createdAt: '2026-11-10T09:00:00Z', agentId: null, reason: null, ...o });

test('skill mismatch', () => {
  assert.equal(assign([agent('A1')], [req('R1', { skill: 'security' })])[0].reason, 'no_matching_skill');
});

test('insufficient capacity counts existing assignments', () => {
  const out = assign([agent('A1')], [req('R1', { agentId: 'A1' }), req('R2')]);
  assert.equal(out[1].reason, 'no_capacity');
});

test('most remaining capacity wins, then lowest agent ID', () => {
  assert.equal(assign([agent('A1', 3), agent('A2', 4)], [req('R1')])[0].agentId, 'A2');
  assert.equal(assign([agent('A2'), agent('A1')], [req('R1')])[0].agentId, 'A1');
});

test('order is priority, createdAt, ID', () => {
  const winner = (list: Request[]) => assign([agent('A1', 2)], list).find(r => r.agentId)!.id;
  assert.equal(winner([req('R1', { priority: 2 }), req('R2')]), 'R2');
  assert.equal(winner([req('R1'), req('R2', { createdAt: '2026-11-10T08:00:00Z' })]), 'R2');
  assert.equal(winner([req('R2'), req('R1')]), 'R1');
});

test('validation rejects bad input', () => {
  const good = { title: 'Fix it', priority: 1, skill: 'api', effortPoints: 1 };
  assert.ok('value' in validate(good));
  for (const bad of [{ title: '  a ' }, { title: 'x'.repeat(121) }, { priority: '1' }, { skill: 'ops' }, { effortPoints: 1.5 }, { effortPoints: 6 }, { agentId: 'A1' }])
    assert.ok('errors' in validate({ ...good, ...bad }), JSON.stringify(bad));
  assert.ok('errors' in validate(null));
});

test('seed data: expected result, idempotent rerun, survives reopen', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'qo-')), 'test.db');
  let db = openDb(path);
  assert.equal(runAssignment(db).assignedCount, 6);
  const first = listRequests(db);
  assert.deepEqual(Object.fromEntries(first.map(r => [r.id, r.agentId ?? r.reason])), {
    R101: 'A2', R102: 'A1', R103: 'A3', R104: 'A2', R105: 'no_matching_skill',
    R106: 'no_capacity', R107: 'A1', R108: 'no_capacity', R109: 'A2',
  });
  db.close();
  db = openDb(path);
  assert.equal(runAssignment(db).assignedCount, 0);
  assert.deepEqual(listRequests(db), first);
  db.close();
});
