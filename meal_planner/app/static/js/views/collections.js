// Collections tab (decision 0011): grid overview, one collection, search across all recipes.
import { api } from '../api.js';
import { $, closeDialog, on, openDialog, registerView, render, state } from '../core.js';
import { html, recipeCount, thumb } from '../format.js';
import { icon } from '../icons.js';

export const DEFAULT_COLLECTION = 'Unsortiert';
let recipes = [];
let collections = [];

// Collection that new recipes go to: the one currently open, else the default.
export const currentCollection = () => (state.coll && state.coll !== '*' ? state.coll : DEFAULT_COLLECTION);

// Collection field in the import dialog and the editor: a real dropdown of all collections
// (an <input list> only suggests names matching what's already typed), plus "new collection".
// The empty value marks "new"; an empty name is never a valid collection.
// The default collection is always offered (the API hides it while it's empty).
export const collectionPicker = (id, names, selected) => html`
  <select id="${id}" data-change="collectionPicked">
    ${[...new Set([DEFAULT_COLLECTION, ...names, selected])].map((n) => html`<option value="${n}" ${n === selected ? html`selected` : ''}>${n}</option>`)}
    <option value="">+ Neue Sammlung …</option>
  </select>
  <input id="${id}-new" placeholder="Name der neuen Sammlung" hidden>`;

on('collectionPicked', (el) => {
  const name = $(`#${el.id}-new`);
  name.hidden = el.value !== '';
  if (!name.hidden) name.focus();
});

// The chosen collection name, or '' when "new" was picked without a name.
export const pickedCollection = (id) => $(`#${id}`).value || $(`#${id}-new`).value.trim();
export const NEW_COLLECTION_MISSING = 'Bitte einen Namen für die neue Sammlung eingeben.';

registerView('rec', async () => {
  [recipes, collections] = await Promise.all([api('recipes'), api('collections')]);
  if (state.coll && state.coll !== '*' && !collections.some((c) => c.name === state.coll)) state.coll = null;
  if (state.coll) return collectionView();
  return html`
    <h2>Sammlungen</h2>
    <div class="search">${icon('search')}<input id="q" type="search" placeholder="Rezepte durchsuchen …" value="${state.search}" data-input="search"></div>
    <div id="rv">${overview()}</div>
    ${addRecipeButton()}
    <button class="btn secondary block" data-act="tab" data-tab="ing">${icon('merge')}Zutaten zusammenführen</button>`;
});

// Only the results are redrawn while typing, so the search field keeps focus.
on('search', (el) => {
  state.search = el.value;
  $('#rv').innerHTML = String(overview());
});

const addRecipeButton = () => html`<button class="btn block" data-act="importDialog">${icon('plus')}Rezept hinzufügen</button>`;

// Read-only stars on cards; the detail view has the clickable ones.
export const ratingStars = (n) => html`<span class="rating" role="img" aria-label="${n} von 5 Sternen">${Array.from({ length: n }, () => icon('star'))}</span>`;

const recipeCard = (r, showCollection) => html`
  <div class="card" data-act="showRecipe" data-id="${r.id}">
    ${thumb(r.thumbnail)}<b>${r.title}<small>${r.rating ? html`${ratingStars(r.rating)} · ` : ''}${r.servings} Portionen · ${r.ingredients.length} Zutaten${showCollection ? ' · ' + r.collection : ''}</small></b>
    <button class="icon-btn" data-act="deleteRecipe" data-id="${r.id}" title="Rezept löschen" aria-label="Rezept löschen">${icon('delete')}</button>
  </div>`;

const tile = (c) => html`
  <div class="tile" data-act="openCollection" data-name="${c.name}">
    <div class="collage">${c.thumbs.length ? c.thumbs.map((t) => html`<img src="${t}" loading="lazy">`) : icon('food')}</div>
    <b>${c.label || c.name}</b><small>${recipeCount(c.count)}</small>
  </div>`;

// Search matches title and ingredient names; without search text: the collection grid.
function overview() {
  const q = state.search.trim().toLowerCase();
  if (q) {
    const hits = recipes.filter((r) => r.title.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q)));
    return hits.length ? hits.map((r) => recipeCard(r, true)) : html`<p class="empty">Keine Rezepte gefunden.</p>`;
  }
  const all = { name: '*', label: 'Alle Rezepte', count: recipes.length, thumbs: recipes.filter((r) => r.thumbnail).slice(0, 3).map((r) => r.thumbnail) };
  return html`<div class="grid">${[all, ...collections].map(tile)}
    <div class="tile new" data-act="newCollection">${icon('newFolder')}Sammlung erstellen</div></div>`;
}

function collectionView() {
  const all = state.coll === '*';
  const coll = collections.find((c) => c.name === state.coll);
  const shown = all ? recipes : recipes.filter((r) => r.collection.toLowerCase() === state.coll.toLowerCase());
  const editable = !all && state.coll !== DEFAULT_COLLECTION;
  return html`
    <div class="hd">
      <button class="icon-btn" data-act="openCollection" data-name="" title="Zurück" aria-label="Zurück">${icon('back')}</button>
      <h2>${all ? 'Alle Rezepte' : state.coll}</h2>
      ${editable ? html`<button class="icon-btn" data-act="collectionMenu" data-id="${coll.id}" title="Sammlung bearbeiten" aria-label="Sammlung bearbeiten">${icon('more')}</button>` : ''}
    </div>
    ${shown.length ? shown.map((r) => recipeCard(r, all)) : html`<p class="empty">Noch keine Rezepte in dieser Sammlung.</p>`}
    ${addRecipeButton()}`;
}

on('openCollection', (el) => {
  state.coll = el.dataset.name || null;
  return render();
});

// --- Create, rename, delete ---------------------------------------------------------------
function nameDialog(title, value, id) {
  openDialog(html`
    <h3>${title}</h3>
    <input id="cn" value="${value}" placeholder="Name der Sammlung" data-enter="saveCollection" data-id="${id ?? ''}">
    <p id="cm" class="err"></p>
    <div class="actions"><button class="btn secondary" data-act="closeDialog">Abbrechen</button><button class="btn" data-act="saveCollection" data-id="${id ?? ''}">Speichern</button></div>`);
  $('#cn').focus();
}
on('newCollection', () => nameDialog('Neue Sammlung', ''));
on('renameCollection', (el) => nameDialog('Sammlung umbenennen', byId(el.dataset.id).name, el.dataset.id));
on('saveCollection', async (el) => {
  const name = $('#cn').value.trim();
  if (!name) return ($('#cm').textContent = 'Bitte einen Namen eingeben.');
  const id = el.dataset.id;
  try {
    const saved = await api(id ? 'collections/' + id : 'collections', id ? 'PUT' : 'POST', { name });
    state.coll = saved.name;
    closeDialog();
    return render();
  } catch (e) {
    if (e.offline) throw e;
    $('#cm').textContent = e.message;
  }
});

const byId = (id) => collections.find((c) => c.id === +id);
on('collectionMenu', (el) => {
  const c = byId(el.dataset.id);
  openDialog(html`
    <h3>${c.name}</h3><p class="mut">${recipeCount(c.count)}</p>
    <div class="actions">
      <button class="btn danger" data-act="deleteCollection" data-id="${c.id}">${icon('delete')}Löschen</button>
      <button class="btn secondary" data-act="closeDialog">Abbrechen</button>
      <button class="btn" data-act="renameCollection" data-id="${c.id}">${icon('edit')}Umbenennen</button>
    </div>`);
});
on('deleteCollection', async (el) => {
  const c = byId(el.dataset.id);
  const moved = c.count ? ` ${recipeCount(c.count)} ${c.count === 1 ? 'wird' : 'werden'} nach „${DEFAULT_COLLECTION}“ verschoben.` : '';
  if (!confirm(`Sammlung „${c.name}“ löschen?${moved}`)) return;
  await api('collections/' + c.id, 'DELETE');
  state.coll = null;
  closeDialog();
  return render();
});
