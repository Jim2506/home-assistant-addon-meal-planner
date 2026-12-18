// Cooking mode: one step at a time in large type, full screen, and the screen stays on
// (Screen Wake Lock API, where the browser offers it: secure context, not every webview).
import { api } from '../api.js';
import { $, on, openDialog } from '../core.js';
import { fmt, html } from '../format.js';
import { icon } from '../icons.js';
import { showRecipe } from './recipe.js';

let cook = null; // { r, servings, step }
let lock = null;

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
    </div>
    <h3>${r.title}</h3>
    <p class="cook-step" aria-live="polite">${r.steps[step]}</p>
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
