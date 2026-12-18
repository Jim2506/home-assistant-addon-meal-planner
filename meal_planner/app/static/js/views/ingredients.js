// Ingredients page (decision 0016): merge differently named ingredients across all recipes,
// e.g. "Knoblauchzehen" into "Knoblauch". Opened from the collections overview.
import { api } from '../api.js';
import { $, closeDialog, on, openDialog, registerView, render } from '../core.js';
import { html } from '../format.js';

let ingredients = []; // { name, recipes, category }, sorted by name
const selected = new Set(); // names as listed
let filter = '';

const byName = (a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });
const recipesText = (n) => (n === 1 ? 'in 1 Rezept' : `in ${n} Rezepten`);

registerView('ing', async () => {
  ingredients = (await api('ingredients')).sort(byName);
  for (const name of [...selected]) if (!ingredients.some((i) => i.name === name)) selected.delete(name);
  return html`
    <div class="hd"><button class="g" data-act="tab" data-tab="rec" title="Zurück">‹</button><h2>Zutaten</h2></div>
    <p class="row mut">Gleiche Zutaten mit verschiedenen Namen auswählen und zusammenführen, z. B. „Knoblauch“ und „Knoblauchzehen“. Das ändert die Zutat in allen Rezepten.</p>
    <div class="row"><input id="iq" type="search" placeholder="Zutaten filtern …" value="${filter}" data-input="filterIngredients"></div>
    <div id="il">${rows()}</div>
    <div id="ia" class="bar">${actionBar()}</div>`;
}, 'rec');

function rows() {
  const q = filter.trim().toLowerCase();
  const shown = q ? ingredients.filter((i) => i.name.toLowerCase().includes(q) || selected.has(i.name)) : ingredients;
  if (!ingredients.length) return html`<p class="row mut">Noch keine Rezepte mit Zutaten.</p>`;
  if (!shown.length) return html`<p class="row mut">Keine Zutat gefunden.</p>`;
  return shown.map((i) => html`
    <label class="row">
      <span>${i.name} <small class="mut">· ${recipesText(i.recipes)}</small></span>
      <input type="checkbox" data-change="selectIngredient" data-name="${i.name}" ${selected.has(i.name) ? html`checked` : ''}>
    </label>`);
}

function actionBar() {
  if (!selected.size) return '';
  const label = selected.size === 1 ? 'Umbenennen' : `${selected.size} zusammenführen`;
  return html`<button data-act="mergeDialog">${label}</button> <button class="g" data-act="clearIngredientSelection">Auswahl aufheben</button>`;
}

// Only list and bar are redrawn, so the filter field keeps focus.
on('filterIngredients', (el) => {
  filter = el.value;
  $('#il').innerHTML = String(rows());
});
on('selectIngredient', (el) => {
  if (el.checked) selected.add(el.dataset.name);
  else selected.delete(el.dataset.name);
  $('#ia').innerHTML = String(actionBar());
});
on('clearIngredientSelection', () => {
  selected.clear();
  return render();
});

// Target name: one of the selected names (default: the most used) or a different one.
on('mergeDialog', () => {
  const chosen = ingredients.filter((i) => selected.has(i.name)).sort((a, b) => b.recipes - a.recipes);
  const single = chosen.length === 1;
  openDialog(html`
    <h3>${single ? 'Zutat umbenennen' : 'Zutaten zusammenführen'}</h3>
    ${single ? '' : html`<p>${chosen.map((i) => i.name).join(', ')}</p>`}
    <label>Neuer Name
      ${single ? '' : html`<select id="mt" data-change="mergeTargetPicked">
        ${chosen.map((i) => html`<option value="${i.name}">${i.name}</option>`)}
        <option value="">Anderer Name …</option>
      </select>`}
      <input id="mt-new" placeholder="Neuer Name" value="${single ? chosen[0].name : ''}" ${single ? '' : html`hidden`}>
    </label>
    <p class="mut">Varianten wie „Schmelzkäse light“ → „Schmelzkäse“ bleiben als Hinweis („light“) an der Zutat erhalten.</p>
    <p id="me" class="err"></p>
    <button data-act="mergeIngredients">${single ? 'Umbenennen' : 'Zusammenführen'}</button>
    <button class="g" data-act="closeDialog">Abbrechen</button>`);
});
on('mergeTargetPicked', (el) => {
  const name = $('#mt-new');
  name.hidden = el.value !== '';
  if (!name.hidden) name.focus();
});

on('mergeIngredients', async () => {
  const target = $('#mt')?.value || $('#mt-new').value.trim();
  if (!target) {
    $('#me').textContent = 'Bitte einen Namen eingeben.';
    return;
  }
  const { recipes } = await api('ingredients/merge', 'POST', { names: [...selected], target });
  selected.clear();
  filter = '';
  await render();
  openDialog(html`<p>„${target}“ in ${recipes === 1 ? '1 Rezept' : `${recipes} Rezepten`} angepasst.</p><button data-act="closeDialog">OK</button>`);
});
