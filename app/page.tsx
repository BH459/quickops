'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { SKILLS, validate, type Agent, type Request } from '../lib/rules';

const PRIORITY = ['', '1 High', '2 Medium', '3 Low'];
const REASON = { no_matching_skill: 'No agent has this skill', no_capacity: 'No skilled agent has enough capacity' };

async function api(url: string, init?: RequestInit) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.errors ? Object.values(data.errors).join(' ') : `Server error (${res.status}).`);
  return data;
}

export default function Page() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [requests, setRequests] = useState<Request[]>([]);
  const [priority, setPriority] = useState('all');
  const [state, setState] = useState('all');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState({ text: '', error: false });

  const load = useCallback(async () => {
    const [a, r] = await Promise.all([api('/api/agents'), api('/api/requests')]);
    setAgents(a);
    setRequests(r);
  }, []);

  async function act(fn: () => Promise<string>) {
    setBusy(true);
    setMessage({ text: '', error: false });
    try {
      setMessage({ text: await fn(), error: false });
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { act(async () => { await load(); return ''; }); }, [load]);

  const run = () => act(async () => {
    const s = await api('/api/assignments/run', { method: 'POST' });
    await load();
    const why = s.unassigned.map((u: { id: string; reason: keyof typeof REASON }) => `${u.id}: ${REASON[u.reason]}`);
    return `Assigned ${s.assignedCount}. ${why.length ? `Still unassigned. ${why.join('; ')}.` : 'Nothing is left unassigned.'}`;
  });

  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const input = { title: f.get('title'), priority: Number(f.get('priority')), skill: f.get('skill'), effortPoints: Number(f.get('effortPoints')) };
    const checked = validate(input);
    if ('errors' in checked) return setMessage({ text: Object.values(checked.errors).join(' '), error: true });
    act(async () => {
      const r = await api('/api/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
      form.reset();
      await load();
      return `Added ${r.id}.`;
    });
  }

  const shown = requests.filter(r =>
    (priority === 'all' || r.priority === Number(priority)) &&
    (state === 'all' || (state === 'assigned') === Boolean(r.agentId)));

  return (
    <main>
      <header>
        <h1>QuickOps queue</h1>
        <button onClick={run} disabled={busy}>Run assignment</button>
      </header>
      <p role="status" className={message.error ? 'error' : 'ok'}>{busy ? 'Loading…' : message.text}</p>

      <ul className="agents">
        {agents.map(a => {
          const used = requests.filter(r => r.agentId === a.id).reduce((n, r) => n + r.effortPoints, 0);
          return (
            <li key={a.id}>
              <b>{a.name}</b> {a.skills.join(', ')}
              <meter min={0} max={a.capacity} value={used} aria-label={`${a.name} load`} />
              {used} of {a.capacity} points used
            </li>
          );
        })}
      </ul>

      <form onSubmit={add} noValidate>
        <label className="wide">Title<input name="title" maxLength={120} /></label>
        <label>Priority<select name="priority" defaultValue="2">{[1, 2, 3].map(p => <option key={p} value={p}>{PRIORITY[p]}</option>)}</select></label>
        <label>Skill<select name="skill">{SKILLS.map(s => <option key={s}>{s}</option>)}</select></label>
        <label>Effort (1–5)<input name="effortPoints" type="number" min={1} max={5} defaultValue={1} /></label>
        <button disabled={busy}>Add request</button>
      </form>

      <div className="filters">
        <label>Show priority<select value={priority} onChange={e => setPriority(e.target.value)}>
          <option value="all">All</option>{[1, 2, 3].map(p => <option key={p} value={p}>{PRIORITY[p]}</option>)}
        </select></label>
        <label>Show assignment<select value={state} onChange={e => setState(e.target.value)}>
          <option value="all">All</option><option value="assigned">Assigned</option><option value="unassigned">Unassigned</option>
        </select></label>
      </div>

      <table>
        <thead><tr><th>Request</th><th>Priority</th><th>Skill</th><th>Effort</th><th>Assignment</th></tr></thead>
        <tbody>
          {shown.map(r => (
            <tr key={r.id} className={`p${r.priority}`}>
              <td data-label="Request">{r.id} {r.title}</td>
              <td data-label="Priority">{PRIORITY[r.priority]}</td>
              <td data-label="Skill">{r.skill}</td>
              <td data-label="Effort">{r.effortPoints}</td>
              <td data-label="Assignment">
                {r.agentId ? agents.find(a => a.id === r.agentId)?.name : r.reason ? <span className="error">{REASON[r.reason]}</span> : 'Not run yet'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!busy && !shown.length && <p>No requests match these filters.</p>}
    </main>
  );
}
