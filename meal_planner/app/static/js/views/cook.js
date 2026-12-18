// Cooking mode: one step at a time in large type, full screen, and the screen stays on
// (Screen Wake Lock API, where the browser offers it: secure context, not every webview).
// Durations in a step ("20 Minuten köcheln") become timer buttons (decision 0030); timers are
// kept on the device and survive a reload (decision 0032).
import { api } from '../api.js';
import { $, on, openDialog, toast } from '../core.js';
import { fmt, html } from '../format.js';
import { icon } from '../icons.js';
import { showRecipe } from './recipe.js';

let cook = null; // { r, servings, step }
let lock = null;

// --- Timers: keep running when the step or the dialog changes; ring and vibrate at the end ---
// "20 Minuten", "1 Std.", "10-12 Min." (the lower number: check then), "30 Sekunden".
const DURATION = /(\d+(?:[,.]\d+)?)(?:\s*(?:-|–|bis)\s*(\d+(?:[,.]\d+)?))?\s*(Stunden|Stunde|Std\.?|Minuten|Minute|Min\.?|Sekunden|Sek\.?)(?![a-zäöü])/gi;
const UNIT_S = { s: 1, m: 60, h: 3600 };
const UNIT_LABEL = { s: 'Sek.', m: 'Min.', h: 'Std.' };
const unitOf = (word) => {
  const w = word.toLowerCase();
  return w.startsWith('s') && !w.startsWith('st') ? 's' : w.startsWith('st') ? 'h' : 'm';
};
export function durations(text) {
  return [...text.matchAll(DURATION)].map(([, from, to, word]) => {
    const unit = unitOf(word);
    return { seconds: Math.round(parseFloat(from.replace(',', '.')) * UNIT_S[unit]), label: `${from}${to ? `–${to}` : ''} ${UNIT_LABEL[unit]}` };
  }).filter((d) => d.seconds > 0);
}

// Stored with their end time, so a reload or an app restart picks them up again; one that ended
// meanwhile rings at once.
const STORE = 'cookTimers';
function loadTimers() {
  try {
    const list = JSON.parse(localStorage.getItem(STORE));
    return Array.isArray(list) ? list.filter((t) => t && Number.isFinite(t.end) && typeof t.label === 'string') : [];
  } catch {
    return [];
  }
}
const saveTimers = () => {
  try {
    if (timers.length) localStorage.setItem(STORE, JSON.stringify(timers));
    else localStorage.removeItem(STORE);
  } catch { /* storage full or blocked: timers still run until the page closes */ }
};
let timers = loadTimers(); // { id, label, end }
let nextTimer = Math.max(0, ...timers.map((t) => t.id)) + 1;
let ticker = null;
const left = (t) => Math.max(0, Math.ceil((t.end - Date.now()) / 1000));
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const timerChips = () => html`${timers.map((t) => html`
  <button class="chip on timer" data-act="stopTimer" data-id="${t.id}" title="Timer beenden" aria-label="Timer ${t.label} beenden">
    ${icon('timer')}${clock(left(t))}</button>`)}`;

function ring() {
  navigator.vibrate?.([300, 150, 300, 150, 300]);
  try {
    const ctx = new AudioContext();
    for (let i = 0; i < 3; i++) {
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.value = 880;
      gain.gain.value = 0.2;
      tone.connect(gain).connect(ctx.destination);
      tone.start(ctx.currentTime + i * 0.4);
      tone.stop(ctx.currentTime + i * 0.4 + 0.25);
    }
  } catch { /* no audio: the snackbar and vibration remain */ }
}
// Outside the cooking mode (closed, or after a reload) running timers sit in a strip at the top
// that pushes the page down (body.has-timers), so it covers nothing.
function timerBar() {
  let bar = document.getElementById('timerbar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'timerbar';
    bar.className = 'timers';
    document.body.append(bar);
  }
  return bar;
}
function renderTimers() {
  const box = $('#timers');
  if (box) box.innerHTML = String(timerChips());
  const bar = timerBar();
  bar.hidden = !timers.length || !!cook;
  bar.innerHTML = bar.hidden ? '' : String(timerChips());
  document.body.classList.toggle('has-timers', !bar.hidden);
}
function tick() {
  const ended = timers.filter((x) => !left(x));
  for (const t of ended) {
    ring();
    toast(`Timer „${t.label}“ ist abgelaufen.`, { ms: 15000 });
  }
  timers = timers.filter((t) => left(t));
  if (ended.length) saveTimers();
  renderTimers();
  if (!timers.length) ticker = clearInterval(ticker);
}
const runTimers = () => {
  ticker ||= setInterval(tick, 1000);
  tick();
};
on('startTimer', (el) => {
  timers.push({ id: nextTimer++, label: el.dataset.label, end: Date.now() + el.dataset.seconds * 1000 });
  saveTimers();
  runTimers();
});
on('stopTimer', (el) => {
  timers = timers.filter((t) => t.id !== +el.dataset.id);
  saveTimers();
  tick();
});
// Timers from before a reload; also when the add-on page was in the background meanwhile.
if (timers.length) runTimers();
document.addEventListener('visibilitychange', () => { if (!document.hidden && timers.length) runTimers(); });

async function keepAwake() {
  if (lock || !navigator.wakeLock) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch {
    lock = null; // denied (battery saver, not visible): the screen just times out as usual
  }
}
function letSleep() {
  cook = null;
  lock?.release().catch(() => {});
  lock = null;
  renderTimers();
}
// The browser drops the lock when the page is hidden; take it again on return.
document.addEventListener('visibilitychange', () => { if (cook && !document.hidden) keepAwake(); });

function show() {
  const { r, servings, step } = cook;
  const factor = servings && r.servings ? servings / r.servings : 1;
  const last = step === r.steps.length - 1;
  openDialog(html`
    <div class="cook-hd">
      <button class="icon-btn" data-act="stopCooking" data-id="${r.id}" title="Kochmodus beenden" aria-label="Kochmodus beenden">${icon('close')}</button>
      <span>Schritt ${step + 1} von ${r.steps.length}</span>
      <span id="timers" class="timers">${timerChips()}</span>
    </div>
    <h3>${r.title}</h3>
    ${r.notes ? html`<p class="notice">${icon('note')}<span>${r.notes}</span></p>` : ''}
    <p class="cook-step" aria-live="polite">${r.steps[step]}</p>
    <div class="chips">${durations(r.steps[step]).map((d) => html`
      <button class="chip" data-act="startTimer" data-seconds="${d.seconds}" data-label="${d.label}">${icon('timer')}Timer ${d.label}</button>`)}</div>
    <details class="cook-ing"><summary>Zutaten für ${servings} Portionen</summary>
      <ul class="ingredients">${r.ingredients.map((i) => html`
        <li><span class="amt">${i.amount == null ? '' : fmt(i.amount * factor, i.unit)}</span> <span>${i.name}${i.prep ? html` <small>${i.prep}</small>` : ''}</span></li>`)}</ul>
    </details>
    ${navigator.wakeLock ? html`<p class="mut cook-awake">Der Bildschirm bleibt an, solange der Kochmodus offen ist.</p>` : ''}
    <div class="actions sticky">
      <button class="btn secondary" data-act="cookStep" data-delta="-1" ${step === 0 ? html`disabled` : ''}>${icon('prev')}Zurück</button>
      ${last
        ? html`<button class="btn" data-act="stopCooking" data-id="${r.id}">${icon('check')}Fertig</button>`
        : html`<button class="btn" data-act="cookStep" data-delta="1">Weiter${icon('next')}</button>`}
    </div>`, { cls: 'cooking' });
  renderTimers();
}

on('cook', async (el) => {
  const r = await api('recipes/' + el.dataset.id);
  if (!r.steps.length) return;
  cook = { r, servings: +el.dataset.servings || r.servings, step: 0 };
  show();
  await keepAwake();
  $('#dlg').addEventListener('close', letSleep, { once: true });
});
on('cookStep', (el) => {
  cook.step = Math.min(cook.r.steps.length - 1, Math.max(0, cook.step + +el.dataset.delta));
  show();
});
// Back to the recipe (the dialog stays open, so release the lock here).
on('stopCooking', (el) => {
  const servings = cook?.servings;
  letSleep();
  return showRecipe(+el.dataset.id, null, servings);
});
