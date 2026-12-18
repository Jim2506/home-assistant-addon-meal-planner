// Shopping list tab: renders cache + pending queue, syncs in the background (decision 0010).
import { api } from '../api.js';
import { $, on, registerView, render, setApp, state } from '../core.js';
import { dayShort, fmt, html, recipeCount, sleep } from '../format.js';
import * as list from '../shopping-store.js';

const POLL_MS = 5000;
let shownSig = '';

// Don't redraw while another tab is shown, the app is hidden, a dialog is open or the user types.
const busy = () => state.tab !== 'shop' || document.hidden || $('#dlg').open || document.activeElement?.id === 'n';

async function refresh() {
  await list.sync();
  if (!busy() && list.current().sig !== shownSig) setApp(build());
}
const refreshQuietly = () => refresh().catch((e) => console.warn(e));

// Tab switch: wait briefly for fresh data, otherwise show the cache and let the sync update it.
registerView('shop', async () => {
  const syncing = refresh();
  await Promise.race([syncing, sleep(list.hasCache() ? 1500 : 8000)]);
  return build();
});

function build() {
  const { data, sig } = list.current();
  const { items, recipes } = data;
  const pending = list.queue().length;
  shownSig = sig;

  const itemRow = (i) => html`
    <label class="row ${i.checked ? 'done' : ''}">
      <span>${i.name}${i.pending ? html` <small class="mut" title="noch nicht übertragen">⏳</small>` : ''}</span>
      <span class="q">${i.manual && i.amount == null ? '' : fmt(i.amount, i.unit)}</span>
      <input type="checkbox" data-change="checkItem" data-name="${i.name}" data-unit="${i.unit ?? ''}" ${i.checked ? html`checked` : ''}>
    </label>`;
  const open = items.filter((i) => !i.checked);
  const done = items.filter((i) => i.checked);
  const categories = [...new Set(open.map((i) => i.category))]; // server sorts in store order

  return html`
    <div class="hd"><h2>Einkaufsliste</h2>${recipes.length || items.length ? html`<button class="g" data-act="clearList">Liste leeren</button>` : ''}</div>
    ${list.isOnline() ? '' : html`<p class="off">Offline – ${pending
      ? `${pending} ${pending === 1 ? 'Änderung wird' : 'Änderungen werden'} übertragen, sobald wieder Verbindung besteht.`
      : 'die Liste zeigt den letzten Stand.'}</p>`}
    ${recipes.length ? html`
      <details ${state.recipesOpen ? html`open` : ''} data-toggle="toggleListRecipes">
        <summary>Für ${recipeCount(recipes.length)}</summary>
        ${recipes.map((r) => html`<div class="row"><span>${r.title} <small class="mut">· ${r.servings} Port.${r.day ? ' · ' + dayShort(r.day) : ''}</small></span>
          <button class="g" data-act="unlistRecipe" data-id="${r.id}">✕</button></div>`)}
      </details>` : ''}
    ${items.length ? '' : html`<p class="row mut">Die Liste ist leer. Im Planer mit 🛒 Rezepte hinzufügen.</p>`}
    ${categories.map((c) => html`<h4>${c}</h4>${open.filter((i) => i.category === c).map(itemRow)}`)}
    ${done.length ? html`<h4>Erledigt <button class="g" data-act="clearChecked" title="Erledigte entfernen">🗑</button></h4>${done.map(itemRow)}` : ''}
    <div class="row"><input id="n" placeholder="Artikel hinzufügen …" data-enter="addItem"><button data-act="addItem">+</button></div>`;
}

// Offline-capable changes: show immediately, sync in the background.
function change(op) {
  list.enqueue(op);
  if (state.tab === 'shop') setApp(build());
  refreshQuietly();
}
on('checkItem', (el) => change({ k: 'check', name: el.dataset.name, unit: el.dataset.unit || null, checked: el.checked }));
on('addItem', () => {
  const name = $('#n').value.trim();
  if (name) change({ k: 'add', name });
});
on('clearChecked', () => change({ k: 'clear' }));
on('toggleListRecipes', (el) => { state.recipesOpen = el.open; });

// Removing recipes or emptying the list needs the server (the list is rebuilt there).
async function needsServer(request) {
  try {
    await list.flush();
    await request();
    await list.fetchList();
    await render();
  } catch (e) {
    if (!e.offline) throw e;
    list.markOffline();
    alert('Dafür ist eine Verbindung zu Home Assistant nötig.');
  }
}
on('clearList', () => confirm('Ganze Einkaufsliste leeren?') && needsServer(() => api('shopping', 'DELETE')));
on('unlistRecipe', (el) => needsServer(() => api('shopping/recipes/' + el.dataset.id, 'DELETE')));

// Keep the list live (several phones) and the queue flushed.
export function startSync() {
  setInterval(() => { if (!busy()) refreshQuietly(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshQuietly(); });
  window.addEventListener('online', refreshQuietly);
  if (list.queue().length) list.flush(); // changes left over from an earlier session
}
