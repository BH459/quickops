import { DatabaseSync } from 'node:sqlite';
import seed from '../seed.json';
import { assign, type Agent, type NewRequest, type Request } from './rules';

export function openDb(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY, name TEXT NOT NULL, skills TEXT NOT NULL, capacity INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, title TEXT NOT NULL, priority INTEGER NOT NULL,
      skill TEXT NOT NULL, effortPoints INTEGER NOT NULL, createdAt TEXT NOT NULL,
      agentId TEXT REFERENCES agents(id), reason TEXT)`);
  tx(db, () => {
    if (db.prepare('SELECT 1 FROM agents').get()) return;
    for (const a of seed.agents)
      db.prepare('INSERT INTO agents VALUES (?,?,?,?)').run(a.id, a.name, JSON.stringify(a.skills), a.capacity);
    for (const r of seed.requests) insert(db, r.id, r as NewRequest, r.createdAt);
  });
  return db;
}

function tx<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function insert(db: DatabaseSync, id: string, r: NewRequest, createdAt: string) {
  db.prepare('INSERT INTO requests (id,title,priority,skill,effortPoints,createdAt) VALUES (?,?,?,?,?,?)')
    .run(id, r.title, r.priority, r.skill, r.effortPoints, createdAt);
}

export const listAgents = (db: DatabaseSync): Agent[] =>
  db.prepare('SELECT * FROM agents ORDER BY id').all().map((a: any) => ({ ...a, skills: JSON.parse(a.skills) }));

export const listRequests = (db: DatabaseSync): Request[] =>
  db.prepare('SELECT * FROM requests ORDER BY priority, createdAt, id').all().map((r: any) => ({ ...r }));

export const createRequest = (db: DatabaseSync, r: NewRequest) =>
  tx(db, () => {
    const { n } = db.prepare('SELECT COALESCE(MAX(CAST(SUBSTR(id,2) AS INTEGER)),100)+1 AS n FROM requests').get() as { n: number };
    insert(db, `R${n}`, r, new Date().toISOString());
    return listRequests(db).find(x => x.id === `R${n}`)!;
  });

export const runAssignment = (db: DatabaseSync) =>
  tx(db, () => {
    const before = listRequests(db);
    const after = assign(listAgents(db), before);
    const update = db.prepare('UPDATE requests SET agentId=?, reason=? WHERE id=? AND agentId IS NULL');
    for (const r of after) update.run(r.agentId, r.reason, r.id);
    const unassigned = after.filter(r => !r.agentId);
    return {
      assignedCount: before.filter(r => !r.agentId).length - unassigned.length,
      unassignedIds: unassigned.map(r => r.id),
      unassigned: unassigned.map(r => ({ id: r.id, reason: r.reason })),
    };
  });

let shared: DatabaseSync | undefined;
export const getDb = () => (shared ??= openDb(process.env.DB_PATH ?? 'quickops.db'));
