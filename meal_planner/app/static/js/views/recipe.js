// Recipe dialogs: detail view, editor (decision 0009) and import.
import { api } from '../api.js';
import { $, ask, closeDialog, on, openDialog, render, state, toast } from '../core.js';
import { addDays, fmt, html, iso, monday, num, parseAmount, placeholder } from '../format.js';
import { icon } from '../icons.js';
import { NEW_COLLECTION_MISSING, collectionPicker, currentCollection, pickedCollection } from './collections.js';

// --- Detail -------------------------------------------------------------------------------
// Opened from the planner (data-servings set), amounts are scaled to the planned servings and
// the plan/list actions are left out (the planner card has them).
// The − / + stepper scales the amounts for this view only; Einplanen / Einkaufsliste take the
// servings shown.
let shown = null; // { r, servings } of the open recipe

const ingredientList = (r, servings) => {
  const factor = servings && r.servings ? servings / r.servings : 1;
  return r.ingredients.map((i) => html`
    <li><span class="amt">${i.amount == null ? '' : fmt(i.amount * factor, i.unit)}</span>
      <span>${i.name}${i.note ? html` <small>${i.note}</small>` : ''}</span></li>`);
};

async function showRecipe(id, servings, view = servings) {
  const r = await api('recipes/' + id);
  shown = { r, servings: view || r.servings };
  const source = /^https?:\/\//.test(r.source_url || '')
    ? html`<a class="chip" href="${r.source_url}" target="_blank" rel="noopener">${icon('external')}Original</a>` : '';
  openDialog(html`
    <div class="hero">
      ${r.thumbnail ? html`<img src="${r.thumbnail}" alt="">` : placeholder(r.title, 'ph big')}
      <button class="icon-btn over" data-act="closeDialog" title="Schließen" aria-label="Schließen">${icon('close')}</button>
      <button class="icon-btn over right" data-act="editRecipe" data-id="${r.id}" title="Bearbeiten" aria-label="Bearbeiten">${icon('edit')}</button>
    </div>
    <h3 tabindex="-1" autofocus>${r.title}</h3>
    <div class="chips">
      <span class="chip stepper" role="group" aria-label="Portionen">
        ${icon('people')}
        <button class="icon-btn" data-act="scaleRecipe" data-delta="-1" title="Weniger Portionen" aria-label="Weniger Portionen"
          ${shown.servings <= 1 ? html`disabled` : ''}>${icon('minus')}</button>
        <span id="rs">${shown.servings} Portionen</span>
        <button class="icon-btn" data-act="scaleRecipe" data-delta="1" title="Mehr Portionen" aria-label="Mehr Portionen"
          ${shown.servings >= 100 ? html`disabled` : ''}>${icon('plus')}</button>
      </span>
      ${r.servings_guessed && !servings ? html`<button class="chip warn" data-act="editRecipe" data-id="${r.id}"
        title="Das Rezept nennt keine Portionen; angenommen sind ${r.servings}. Im Editor prüfen.">Portionen geschätzt</button>` : ''}
      <span class="chip">${icon('folder')}${r.collection}</span>
      ${source}
    </div>
    ${stars(r, servings)}
    <h4>Zutaten</h4>
    <ul class="ingredients" id="ri">${ingredientList(r, shown.servings)}</ul>
    ${r.steps.length ? html`<h4>Zubereitung</h4><ol class="steps">${r.steps.map((s) => html`<li>${s}</li>`)}</ol>` : ''}
    ${servings ? '' : html`
      <div class="actions sticky">
        <button class="btn secondary" data-act="listRecipe" data-id="${r.id}">${icon('cartPlus')}Einkaufsliste</button>
        <button class="btn" data-act="planRecipe" data-id="${r.id}">${icon('plan')}Einplanen</button>
      </div>`}`);
}
// data-servings: opened from the planner (planned servings); data-view: servings shown before.
on('showRecipe', (el) => showRecipe(+el.dataset.id, +el.dataset.servings || null, +el.dataset.view || undefined));

// Only the amounts and the number are redrawn.
on('scaleRecipe', (el) => {
  shown.servings = Math.min(100, Math.max(1, shown.servings + +el.dataset.delta));
  $('#ri').innerHTML = String(ingredientList(shown.r, shown.servings));
  $('#rs').textContent = `${shown.servings} Portionen`;
  const [less, more] = el.closest('.stepper').querySelectorAll('button');
  less.disabled = shown.servings <= 1;
  more.disabled = shown.servings >= 100;
});

// Rating: 1-5 stars for the household; tapping the current rating removes it.
const stars = (r, servings) => html`
  <div class="stars" role="group" aria-label="Bewertung">${[1, 2, 3, 4, 5].map((n) => html`
    <button class="icon-btn ${n <= (r.rating || 0) ? 'on' : ''}" data-act="rateRecipe" data-id="${r.id}" data-rating="${n}"
      data-current="${r.rating ?? ''}" data-servings="${servings ?? ''}" title="${n} ${n === 1 ? 'Stern' : 'Sterne'}" aria-label="${n} ${n === 1 ? 'Stern' : 'Sterne'}">${icon(n <= (r.rating || 0) ? 'star' : 'starOutline')}</button>`)}
  </div>`;

on('rateRecipe', async (el) => {
  const rating = +el.dataset.rating === +el.dataset.current ? null : +el.dataset.rating;
  await api(`recipes/${el.dataset.id}/rating`, 'PUT', { rating });
  await showRecipe(+el.dataset.id, +el.dataset.servings || null, shown?.servings);
  return render(); // cards show the rating
});

// From the collections: put a recipe on the list without planning it.
on('listRecipe', async (el) => {
  await api('shopping/recipes', 'POST', { recipe_id: +el.dataset.id, servings: shown.servings });
  toast('Auf der Einkaufsliste', { action: 'Ansehen', run: () => { closeDialog(); state.tab = 'shop'; return render(); } });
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
      <label>Portionen<input id="ps" type="number" min="1" max="100" value="${shown.servings}"></label>
    </div>
    <div class="actions">
      <button class="btn secondary" data-act="showRecipe" data-id="${el.dataset.id}" data-view="${shown.servings}">Zurück</button>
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

// From the editor. Also removes the recipe from plan and shopping list.
on('deleteRecipe', async (el) => {
  if (!(await ask(`„${el.dataset.title}“ löschen? Es wird auch aus Planer und Einkaufsliste entfernt.`, { ok: 'Löschen', danger: true }))) return;
  await api('recipes/' + el.dataset.id, 'DELETE');
  closeDialog();
  await render();
  toast('Rezept gelöscht');
});

// --- Editor -------------------------------------------------------------------------------
let meta = null; // { units, categories } from the server
const loadMeta = async () => (meta ||= await api('meta'));

function ingredientRow(i = {}) {
  const options = (values, selected) => values.map((v) => html`<option ${v === selected ? html`selected` : ''}>${v}</option>`);
  $('#ei').insertAdjacentHTML('beforeend', String(html`
    <div class="ing">
      <input class="ia" inputmode="decimal" placeholder="Menge" aria-label="Menge" value="${num(i.amount)}">
      <select class="iu" aria-label="Einheit"><option value="">–</option>${options(meta.units, i.unit)}</select>
      <input class="in" placeholder="Zutat" aria-label="Zutat" value="${i.name}">
      <button class="icon-btn" data-act="removeIngredient" title="Zutat entfernen" aria-label="Zutat entfernen">${icon('close')}</button>
      <select class="ic" aria-label="Kategorie">${options(meta.categories, i.category || 'Sonstiges')}</select>
      <input class="io" placeholder="Hinweis" aria-label="Hinweis" value="${i.note}">
    </div>`));
}
on('addIngredient', () => ingredientRow());
on('removeIngredient', (el) => el.closest('.ing').remove());

// --- Photo: chosen in the editor, uploaded on save ----------------------------------------------
// null: unchanged, a Blob: new photo, 'remove': delete the current one.
let photoChange = null;
const PHOTO_MAX_PX = 1600;
const PHOTO_TIMEOUT_MS = 30000;

// Any image the browser can open (iPhone HEIC included), scaled down and re-encoded as JPEG.
async function shrinkPhoto(file) {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) throw new Error('Das Bild lässt sich nicht öffnen.');
  const scale = Math.min(1, PHOTO_MAX_PX / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(
    (b) => (b ? resolve(b) : reject(new Error('Das Bild lässt sich nicht umwandeln.'))), 'image/jpeg', 0.85));
}

const photoPreview = (src, title) => (src ? html`<img src="${src}" alt="">` : placeholder(title));

on('photoPicked', async (el) => {
  const file = el.files[0];
  el.value = ''; // the same file can be picked again
  if (!file) return;
  photoChange = await shrinkPhoto(file);
  $('#ep').innerHTML = String(photoPreview(URL.createObjectURL(photoChange)));
  $('#ep-remove').hidden = false;
});
on('removePhoto', (el) => {
  photoChange = 'remove';
  $('#ep').innerHTML = String(photoPreview(null, $('#et').value));
  el.hidden = true;
});

async function savePhoto(id) {
  if (photoChange instanceof Blob) await api(`recipes/${id}/photo`, 'PUT', photoChange, { timeout: PHOTO_TIMEOUT_MS });
  else if (photoChange === 'remove') await api(`recipes/${id}/photo`, 'DELETE');
  photoChange = null;
}

async function editRecipe(id) {
  const [, collections, r] = await Promise.all([loadMeta(), api('collections'), id ? api('recipes/' + id) : null]);
  const v = r || { title: '', servings: 2, collection: currentCollection(), source_url: '', ingredients: [], steps: [], thumbnail: null };
  photoChange = null;
  openDialog(html`
    <h3>${id ? 'Rezept bearbeiten' : 'Neues Rezept'}</h3>
    <div class="photo">
      <div id="ep">${photoPreview(v.thumbnail, v.title)}</div>
      <div class="photo-actions">
        <label class="btn secondary">${icon('camera')}Foto wählen<input id="ef" type="file" accept="image/*" data-change="photoPicked" hidden></label>
        <button class="btn danger" id="ep-remove" data-act="removePhoto" ${v.thumbnail ? '' : html`hidden`}>${icon('delete')}Entfernen</button>
      </div>
    </div>
    <label>Titel<input id="et" value="${v.title}"></label>
    <div class="two">
      <label>Portionen<input id="es" type="number" min="1" max="100" value="${v.servings}">${v.servings_guessed
        ? html`<span class="hint">Nicht im Rezept angegeben, bitte prüfen.</span>` : ''}</label>
      <label>Sammlung${collectionPicker('ec', collections.map((c) => c.name), v.collection)}</label>
    </div>
    <label>Quelle (Link, optional)<input id="eu" type="url" value="${v.source_url}"></label>
    <h4>Zutaten</h4><div id="ei"></div>
    <button class="btn secondary add-ing" data-act="addIngredient">${icon('plus')}Zutat hinzufügen</button>
    <h4>Zubereitung</h4><textarea id="ez" rows="6" placeholder="Ein Schritt pro Zeile">${v.steps.join('\n')}</textarea>
    <p id="em" class="err"></p>
    ${id ? html`<button class="btn danger" data-act="deleteRecipe" data-id="${id}" data-title="${v.title}">${icon('delete')}Rezept löschen</button>` : ''}
    <div class="actions sticky">
      <button class="btn secondary" data-act="${id ? 'showRecipe' : 'closeDialog'}" data-id="${id || ''}">Abbrechen</button>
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
    el.dataset.id = saved.id; // saving again (photo upload failed) must not create a second recipe
    try {
      await savePhoto(saved.id);
    } catch (e) {
      if (!e.offline) e.message = 'Rezept gespeichert, das Foto aber nicht: ' + e.message;
      throw e;
    }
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
