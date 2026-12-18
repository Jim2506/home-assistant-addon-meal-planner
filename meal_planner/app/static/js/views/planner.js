// Planner tab: one week, meals per day, cart toggle per meal.
import { api } from '../api.js';
import { $, closeDialog, on, openDialog, registerView, render, state } from '../core.js';
import { addDays, html, iso, thumb } from '../format.js';
import { icon } from '../icons.js';

const short = (d) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
const cartLabel = (p) => (p.list_id ? 'Von der Einkaufsliste nehmen' : 'Auf die Einkaufsliste');
const long = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

registerView('plan', async () => {
  const entries = await api('plan?start=' + iso(state.week));
  const days = Array.from({ length: 7 }, (_, i) => addDays(state.week, i));
  const today = iso(new Date());
  const meal = (p) => html`
    <div class="card" data-act="showRecipe" data-id="${p.recipe_id}" data-servings="${p.servings}">
      ${thumb(p.thumbnail)}<b>${p.title}<small>${p.servings} Portionen</small></b>
      <button class="icon-btn cart ${p.list_id ? 'on' : ''}" title="${cartLabel(p)}" aria-label="${cartLabel(p)}" aria-pressed="${p.list_id ? 'true' : 'false'}"
        data-act="toggleCart" data-plan="${p.id}" data-list="${p.list_id ?? ''}">${icon(p.list_id ? 'cartCheck' : 'cart')}</button>
      <button class="icon-btn" data-act="deletePlan" data-id="${p.id}" title="Aus dem Plan entfernen" aria-label="Aus dem Plan entfernen">${icon('close')}</button>
    </div>`;
  return html`
    <h2>Planer</h2>
    <div class="wk">
      <button class="icon-btn" data-act="shiftWeek" data-days="-7" title="Vorige Woche" aria-label="Vorige Woche">${icon('prev')}</button>
      <b>${short(days[0])} – ${short(days[6])}</b>
      <button class="icon-btn" data-act="shiftWeek" data-days="7" title="Nächste Woche" aria-label="Nächste Woche">${icon('next')}</button>
    </div>
    ${days.map((d) => html`
      <div class="day ${iso(d) === today ? 'today' : ''}">
        <h4>${long(d)}</h4>
        <button class="icon-btn" data-act="planDialog" data-day="${iso(d)}" title="Rezept planen" aria-label="Rezept planen am ${long(d)}">${icon('plus')}</button>
      </div>
      ${entries.filter((p) => p.day === iso(d)).map(meal)}`)}
    <button class="btn block" data-act="weekToList">${icon('cartPlus')}Woche auf die Einkaufsliste</button>`;
});

on('shiftWeek', (el) => {
  state.week = addDays(state.week, +el.dataset.days);
  return render();
});

on('planDialog', async (el) => {
  const recipes = await api('recipes');
  if (!recipes.length) return alert('Erst ein Rezept importieren.');
  openDialog(html`
    <h3>Rezept planen</h3>
    <p class="mut">${long(new Date(el.dataset.day + 'T12:00'))}</p>
    <label>Rezept<select id="r" data-change="planRecipeChanged">${recipes.map((r) => html`<option value="${r.id}" data-servings="${r.servings}">${r.title}</option>`)}</select></label>
    <label>Portionen<input id="s" type="number" min="1" value="${recipes[0].servings}"></label>
    <div class="actions">
      <button class="btn secondary" data-act="closeDialog">Abbrechen</button>
      <button class="btn" data-act="savePlan" data-day="${el.dataset.day}">Speichern</button>
    </div>`);
});
on('planRecipeChanged', (el) => { $('#s').value = el.selectedOptions[0].dataset.servings; });
on('savePlan', async (el) => {
  await api('plan', 'POST', { day: el.dataset.day, recipe_id: +$('#r').value, servings: +$('#s').value });
  closeDialog();
  return render();
});
on('deletePlan', async (el) => {
  await api('plan/' + el.dataset.id, 'DELETE');
  return render();
});

// Toggle one planned meal on/off the shopping list.
on('toggleCart', async (el) => {
  const listId = el.dataset.list;
  await (listId ? api('shopping/recipes/' + listId, 'DELETE') : api('shopping/recipes', 'POST', { plan_id: +el.dataset.plan }));
  return render();
});

// Put the displayed week on the list; in the current week only from today on.
on('weekToList', async () => {
  const start = iso(state.week);
  const end = iso(addDays(state.week, 7));
  const today = iso(new Date());
  await api('shopping/recipes/range', 'POST', { start: today > start && today < end ? today : start, end });
  state.tab = 'shop';
  return render();
});
