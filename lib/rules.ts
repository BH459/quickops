export const SKILLS = ['api', 'ui', 'data', 'security'] as const;
export type Skill = (typeof SKILLS)[number];
export type Reason = 'no_matching_skill' | 'no_capacity';
export type Agent = { id: string; name: string; skills: Skill[]; capacity: number };
export type NewRequest = { title: string; priority: 1 | 2 | 3; skill: Skill; effortPoints: number };
export type Request = NewRequest & { id: string; createdAt: string; agentId: string | null; reason: Reason | null };

const byId = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

export function assign(agents: Agent[], requests: Request[]): Request[] {
  const left = new Map(agents.map(a => [a.id, a.capacity]));
  for (const r of requests) if (r.agentId) left.set(r.agentId, left.get(r.agentId)! - r.effortPoints);

  const result = new Map(requests.map(r => [r.id, { ...r }]));
  const queue = [...result.values()]
    .filter(r => !r.agentId)
    .sort((a, b) => a.priority - b.priority || Date.parse(a.createdAt) - Date.parse(b.createdAt) || byId(a.id, b.id));

  for (const r of queue) {
    const skilled = agents.filter(a => a.skills.includes(r.skill));
    const [best] = skilled
      .filter(a => left.get(a.id)! >= r.effortPoints)
      .sort((a, b) => left.get(b.id)! - left.get(a.id)! || byId(a.id, b.id));
    if (best) {
      r.agentId = best.id;
      r.reason = null;
      left.set(best.id, left.get(best.id)! - r.effortPoints);
    } else {
      r.reason = skilled.length ? 'no_capacity' : 'no_matching_skill';
    }
  }
  return [...result.values()];
}

export function validate(input: unknown): { value: NewRequest } | { errors: Record<string, string> } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { errors: { body: 'Send a JSON object.' } };
  const o = input as Record<string, unknown>;
  const errors: Record<string, string> = {};
  for (const k of Object.keys(o))
    if (!['title', 'priority', 'skill', 'effortPoints'].includes(k)) errors[k] = `Unknown field: ${k}.`;
  const title = typeof o.title === 'string' ? o.title.trim() : '';
  if (title.length < 3 || title.length > 120) errors.title = 'Title must be 3 to 120 characters.';
  if (![1, 2, 3].includes(o.priority as number)) errors.priority = 'Priority must be 1, 2 or 3.';
  if (!SKILLS.includes(o.skill as Skill)) errors.skill = `Skill must be one of: ${SKILLS.join(', ')}.`;
  const e = o.effortPoints;
  if (!Number.isInteger(e) || (e as number) < 1 || (e as number) > 5) errors.effortPoints = 'Effort must be a whole number from 1 to 5.';
  if (Object.keys(errors).length) return { errors };
  return { value: { title, priority: o.priority as 1 | 2 | 3, skill: o.skill as Skill, effortPoints: e as number } };
}
