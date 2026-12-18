// Recipe dialogs: detail view, editor (decision 0009) and import.
import { api } from '../api.js';
import { $, closeDialog, on, openDialog, render, state } from '../core.js';
import { addDays, fmt, html, iso, monday, num, parseAmount } from '../format.js';
import { icon } from '../icons.js';
import { NEW_COLLECTION_MISSING, collectionPicker, currentCollection, pickedCollection } from './collections.js';

// --- Detail -------------------------------------------------------------------------------
// Opened from the planner (data-servings set), amounts are scaled to the planned servings.
async function showRecipe(id, servings) {
  const r = await api('recipes/' + id);
  const factor = servings && r.servings ? servings / r.servings : 1;
  const source = /^https?:\/\//.test(r.source_url || '')
    ? html` · <a href="${r.source_url}" target="_blank" rel="noopener">Original ansehen</a>` : '';
  openDialog(html`
    ${r.thumbnail ? html`<img class="hero" src="${r.thumbnail}">` : ''}
    <h3 tabindex="-1" autofocus>${r.title}</h3><small>${servings || r.servings} Portionen${source}</small>
    ${stars(r, servings)}
    <h4>Zutaten</h4>
    <ul>${r.ingredients.map((i) => html`<li><b>${i.amount == null ? '' : fmt(i.amount * factor, i.unit)}</b> ${i.name}${i.note ? html` <small>(${i.note})</small>` : ''}</li>`)}</ul>
    <h4>Zubereitung</h4>
    <ol>${r.steps.map((s) => html`<li>${s}</li>`)}</ol>
    <div class="actions">
      ${servings ? '' : html`<button class="btn" data-act="planRecipe" data-id="${r.id}" data-servings="${r.servings}">${icon('plan')}Einplanen</button>
      <button class="btn secondary" data-act="listRecipe" data-id="${r.id}">${icon('cartPlus')}Auf die Einkaufsliste</button>`}
      <button class="btn secondary" data-act="editRecipe" data-id="${r.id}">${icon('edit')}Bearbeiten</button>
      <button class="btn secondary" data-act="closeDialog">Schließen</button>
    </div>`);
}
on('showRecipe', (el) => showRecipe(+el.dataset.id, +el.dataset.servings || null));

// Rating: 1-5 stars for the household; tapping the current rating removes it.
const stars = (r, servings) => html`
  <div class="stars" role="group" aria-label="Bewertung">${[1, 2, 3, 4, 5].map((n) => html`
    <button class="icon-btn ${n <= (r.rating || 0) ? 'on' : ''}" data-act="rateRecipe" data-id="${r.id}" data-rating="${n}"
      data-current="${r.rating ?? ''}" data-servings="${servings ?? ''}" title="${n} ${n === 1 ? 'Stern' : 'Sterne'}" aria-label="${n} ${n === 1 ? 'Stern' : 'Sterne'}">${icon(n <= (r.rating || 0) ? 'star' : 'starOutline')}</button>`)}
  </div>`;

on('rateRecipe', async (el) => {
  const rating = +el.dataset.rating === +el.dataset.current ? null : +el.dataset.rating;
  await api(`recipes/${el.dataset.id}/rating`, 'PUT', { rating });
  await showRecipe(+el.dataset.id, +el.dataset.servings || null);
  return render(); // cards show the rating
});

// From the collections: put a recipe on the list without planning it.
on('listRecipe', async (el) => {
  await api('shopping/recipes', 'POST', { recipe_id: +el.dataset.id });
  openDialog(html`<p>Das Rezept ist jetzt auf der Einkaufsliste.</p><div class="actions"><button class="btn" data-act="closeDialog">OK</button></div>`);
});

// From the collections: plan a recipe on one of the next two weeks' days.
const PLAN_DAYS = 14;
const longDay = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

on('planRecipe', (el) => {
  const days = Array.from({ length: PLAN_DAYS }, (_, i) => addDays(new Date(), i));
  const prefix = ['Heute, ', 'Morgen, '];
  openDialog(html`
    <h3>Einplanen</h3>
    <div class="two">
      <label>Tag<select id="pd">${days.map((d, i) => html`<option value="${iso(d)}">${prefix[i] || ''}${longDay(d)}</option>`)}</select></label>
      <label>Portionen<input id="ps" type="number" min="1" max="100" value="${el.dataset.servings}"></label>
    </div>
    <div class="actions">
      <button class="btn secondary" data-act="showRecipe" data-id="${el.dataset.id}">Zurück</button>
      <button class="btn" data-act="savePlannedRecipe" data-id="${el.dataset.id}">${icon('plan')}Einplanen</button>
    </div>`);
});

on('savePlannedRecipe', async (el) => {
  const day = $('#pd').value;
  await api('plan', 'POST', { day, recipe_id: +el.dataset.id, servings: +$('#ps').value || null });
  openDialog(html`
    <p>Eingeplant für ${longDay(new Date(day + 'T12:00'))}.</p>
    <div class="actions">
      <button class="btn secondary" data-act="closeDialog">OK</button>
      <button class="btn" data-act="openPlannerAt" data-day="${day}">Zum Planer</button>
    </div>`);
});

on('openPlannerAt', (el) => {
  state.tab = 'plan';
  state.week = monday(new Date(el.dataset.day + 'T12:00'));
  closeDialog();
  return render();
});

on('deleteRecipe', async (el) => {
  if (!confirm('Rezept löschen?')) return;
  await api('recipes/' + el.dataset.id, 'DELETE');
  return render();
});

// --- Editor -------------------------------------------------------------------------------
let meta = null; // { units, categories } from the server
const loadMeta = async () => (meta ||= await api('meta'));

function ingredientRow(i = {}) {
  const options = (values, selected) => values.map((v) => html`<option ${v === selected ? html`selected` : ''}>${v}</option>`);
  $('#ei').insertAdjacentHTML('beforeend', String(html`
    <div class="ing">
      <input class="ia" inputmode="decimal" placeholder="Menge" value="${num(i.amount)}">
      <select class="iu"><option value="">–</option>${options(meta.units, i.unit)}</select>
      <input class="in" placeholder="Zutat" value="${i.name}">
      <button class="icon-btn" data-act="removeIngredient" title="Zutat entfernen" aria-label="Zutat entfernen">${icon('close')}</button>
      <select class="ic">${options(meta.categories, i.category || 'Sonstiges')}</select>
      <input class="io" placeholder="Hinweis (optional)" value="${i.note}">
    </div>`));
}
on('addIngredient', () => ingredientRow());
on('removeIngredient', (el) => el.closest('.ing').remove());

async function editRecipe(id) {
  const [, collections, r] = await Promise.all([loadMeta(), api('collections'), id ? api('recipes/' + id) : null]);
  const v = r || { title: '', servings: 2, collection: currentCollection(), source_url: '', ingredients: [], steps: [] };
  openDialog(html`
    <h3>${id ? 'Rezept bearbeiten' : 'Neues Rezept'}</h3>
    <label>Titel<input id="et" value="${v.title}"></label>
    <div class="two">
      <label>Portionen<input id="es" type="number" min="1" max="100" value="${v.servings}"></label>
      <label>Sammlung${collectionPicker('ec', collections.map((c) => c.name), v.collection)}</label>
    </div>
    <label>Quelle (Link, optional)<input id="eu" type="url" value="${v.source_url}"></label>
    <h4>Zutaten</h4><div id="ei"></div>
    <div class="actions"><button class="btn secondary" data-act="addIngredient">${icon('plus')}Zutat hinzufügen</button></div>
    <h4>Zubereitung</h4><textarea id="ez" rows="6" placeholder="Ein Schritt pro Zeile">${v.steps.join('\n')}</textarea>
    <p id="em" class="err"></p>
    <div class="actions">
      <button class="btn secondary" data-act="closeDialog">Abbrechen</button>
      <button class="btn" data-act="saveRecipe" data-id="${id || ''}">Speichern</button>
    </div>`);
  (v.ingredients.length ? v.ingredients : [{}]).forEach(ingredientRow);
}
on('editRecipe', (el) => editRecipe(el.dataset.id ? +el.dataset.id : null));

// Reads the form; returns the request body or a German error message.
function readEditor() {
  const ingredients = [];
  for (const row of document.querySelectorAll('#ei .ing')) {
    const field = (c) => row.querySelector(c).value.trim();
    const name = field('.in');
    const amount = parseAmount(field('.ia'));
    if (!name && amount == null) continue; // empty row
    if (!name) return { error: 'Bei einer Zutat fehlt der Name.' };
    if (Number.isNaN(amount) || amount < 0) return { error: `Menge bei „${name}“ ist keine Zahl.` };
    ingredients.push({ name, amount, unit: field('.iu') || null, category: field('.ic'), note: field('.io') || null });
  }
  const body = {
    title: $('#et').value.trim(),
    servings: +$('#es').value,
    collection: pickedCollection('ec'),
    source_url: $('#eu').value.trim() || null,
    ingredients,
    steps: $('#ez').value.split('\n').map((s) => s.trim()).filter(Boolean),
  };
  if (!body.title) return { error: 'Bitte einen Titel eingeben.' };
  if (!body.collection) return { error: NEW_COLLECTION_MISSING };
  if (!(body.servings >= 1)) return { error: 'Portionen müssen mindestens 1 sein.' };
  return { body };
}

on('saveRecipe', async (el) => {
  const { body, error } = readEditor();
  if (error) return ($('#em').textContent = error);
  const id = el.dataset.id;
  try {
    const saved = await api(id ? 'recipes/' + id : 'recipes', id ? 'PUT' : 'POST', body);
    await render();
    await showRecipe(saved.id);
  } catch (e) {
    if (e.offline) throw e;
    $('#em').textContent = e.message;
  }
});

// --- Import -------------------------------------------------------------------------------
// Fetching a post (yt-dlp alone may take 90 s) plus the model's answer can take minutes.
const IMPORT_TIMEOUT_MS = 5 * 60 * 1000;

on('importDialog', async () => {
  const collections = await api('collections');
  openDialog(html`
    <h3>Rezept hinzufügen</h3>
    <input id="u" placeholder="Link (Instagram oder Rezeptseite)">
    <textarea id="c" rows="4" placeholder="Optional: Beschreibungstext einfügen, falls der Link nicht klappt"></textarea>
    <label>Sammlung${collectionPicker('k', collections.map((c) => c.name), currentCollection())}</label>
    <p id="m"></p>
    <div class="actions">
      <button class="btn secondary" data-act="editRecipe">${icon('edit')}Manuell eingeben</button>
      <button class="btn secondary" data-act="closeDialog">Abbrechen</button>
      <button class="btn" id="ib" data-act="importRecipe">${icon('import')}Importieren</button>
    </div>`);
});

on('importRecipe', async () => {
  const message = $('#m');
  const collection = pickedCollection('k');
  if (!collection) {
    message.textContent = NEW_COLLECTION_MISSING;
    return;
  }
  message.textContent = 'Importiere … (kann ein bis zwei Minuten dauern)';
  $('#ib').disabled = true;
  try {
    await api('recipes/import', 'POST', {
      url: $('#u').value.trim() || null,
      caption: $('#c').value.trim() || null,
      collection,
    }, { timeout: IMPORT_TIMEOUT_MS });
    closeDialog();
    await render();
  } catch (e) {
    message.textContent = 'Fehlgeschlagen: ' + e.message;
    $('#ib').disabled = false;
  }
});
