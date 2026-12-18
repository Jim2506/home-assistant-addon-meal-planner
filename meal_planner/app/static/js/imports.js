// Background imports (decision 0026): the import dialog closes at once, the server imports in
// the background. This polls until the imports started on this device are finished and
// announces each one; views listen to importEvents ('done', 'failed', 'changed').
import { api } from './api.js';

const KEY = 'importJobs'; // ids of this device's running imports; survives a reload
const POLL_MS = 3000;
export const importEvents = new EventTarget();
let running = []; // jobs of this device still running, as last seen
let timer = null;

const mine = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
};
const remember = (ids) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(ids));
  } catch { /* private mode: not kept across a reload */ }
};
const emit = (type, job) => importEvents.dispatchEvent(new CustomEvent(type, { detail: job }));
const schedule = () => { timer ||= setTimeout(poll, POLL_MS); };

export const runningImports = () => running;

export function trackImport(job) {
  remember([...mine(), job.id]);
  running = [...running, job];
  emit('changed');
  schedule();
}

async function poll() {
  timer = null;
  const ids = mine();
  if (!ids.length) return;
  let jobs;
  try {
    jobs = await api('imports');
  } catch {
    return schedule(); // offline for a moment: try again
  }
  const left = [];
  running = [];
  for (const id of ids) {
    const job = jobs.find((j) => j.id === id);
    if (!job) continue; // add-on restarted meanwhile: the job is gone
    if (job.status === 'running') {
      left.push(id);
      running.push(job);
      continue;
    }
    api('imports/' + id, 'DELETE').catch(() => {});
    emit(job.status, job);
  }
  const added = mine().filter((id) => !ids.includes(id)); // started while this poll was waiting
  remember([...left, ...added]);
  running.push(...added.map((id) => ({ id, status: 'running' })));
  emit('changed');
  if (left.length || added.length) schedule();
}

// At start: imports started before a reload are still announced.
export const resumeImports = () => { if (mine().length) schedule(); };
